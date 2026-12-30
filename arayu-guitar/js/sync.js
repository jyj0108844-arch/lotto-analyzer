/* 아라유 기타 선생 v6 — 가족 방 코드 자동 동기화 (Firebase RTDB REST · 선택 기능)
 * · 방 코드(영문·숫자 6~12자) + Firebase RTDB 주소만 localStorage에 저장해요. (토큰·시크릿·DB키 하드코딩 없음)
 * · RTDB 주소가 비어 있으면 기본값(DEFAULT_URL = arayu_guitar_v1)을 써요. 방 코드는 기본값 없이 사용자가 직접 넣어요.
 * · 주고받는 것: 코드 타임라인 · BPM · 키 · 제목 · 설정만.  음원(audioBlob / MP3)은 절대 올리지 않아요!
 * · 병합 규칙: updatedAt이 더 최신인 쪽이 이겨요.
 */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var LIB = Ara.Library;
  var CFG_KEY = 'arayu_sync_cfg', LAST_KEY = 'arayu_sync_last';
  /* v6: 기본 Firebase RTDB 주소 (arayu_guitar_v1 · 방 코드는 기본값 없음) */
  var DEFAULT_URL = 'https://richman-company-board-default-rtdb.asia-southeast1.firebasedatabase.app/arayu_guitar_v1';
  var syncBusy = null;

  function makeErr(msg, friendly) { var e = new Error(msg); e.friendly = friendly !== false; return e; }
  function trimSlash(u) { return String(u || '').trim().replace(/\/+$/, ''); }
  var HTTPS_URL = /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?(\/[A-Za-z0-9._~\/-]*)?$/;

  function validateRoom(room) {
    room = String(room || '').trim();
    if (!room) return { ok: false, error: '방 코드를 넣어 주세요. (영문·숫자 6~12자, 예: AraYu2026)' };
    if (!/^[A-Za-z0-9]{6,12}$/.test(room)) return { ok: false, error: '방 코드는 영문과 숫자만 6~12자로 정해 주세요. (예: AraYu2026)' };
    return { ok: true, room: room };
  }
  function validateUrl(url) {
    url = trimSlash(url) || DEFAULT_URL; /* v6: 비어 있으면 기본 주소 */
    if (url.length > 300 || !HTTPS_URL.test(url)) return { ok: false, error: '주소는 https:// 로 시작하는 Firebase RTDB 주소여야 해요.' };
    return { ok: true, url: url };
  }

  function getConfig() {
    try {
      var o = JSON.parse(root.localStorage.getItem(CFG_KEY) || 'null') || {};
      return { room: String(o.room || ''), url: String(o.url || DEFAULT_URL) };
    } catch (e) { return { room: '', url: DEFAULT_URL }; }
  }
  function setConfig(room, url) {
    var vr = validateRoom(room); if (!vr.ok) return vr;
    var vu = validateUrl(url); if (!vu.ok) return vu;
    var cfg = { room: vr.room, url: vu.url };
    try { root.localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* 저장소가 막혀도 동기화는 됩니다 */ }
    return { ok: true, config: cfg };
  }
  function isConfigured() {
    var c = getConfig();
    return validateRoom(c.room).ok && validateUrl(c.url).ok;
  }
  function getLastSync() { try { return +root.localStorage.getItem(LAST_KEY) || 0; } catch (e) { return 0; } }
  function setLastSync(ts) { try { root.localStorage.setItem(LAST_KEY, String(ts)); } catch (e) { } }

  /* 동기화 페이로드: 화이트리스트만! (audioBlob · audioMime · audioSize 절대 포함 안 함) */
  function buildPayload(rec) {
    if (!rec || !rec.songData) return null;
    var s = rec.settings || {}, sd = rec.songData;
    return {
      id: String(rec.id),
      title: String(rec.title || sd.title || '이름 없는 곡'),
      createdAt: +rec.createdAt || 0, updatedAt: +rec.updatedAt || 0,
      songData: {
        title: String(sd.title || rec.title || '이름 없는 곡'),
        bpm: +sd.bpm || 90, key: String(sd.key || ''), capo: +sd.capo || 0, shift: +sd.shift || 0,
        duration: +sd.duration || 0,
        chords: (sd.chords || []).map(function (c) { return { time: +c.time, duration: +c.duration, chord: String(c.chord), strum: String(c.strum || 'DDUUDU') }; })
      },
      settings: {
        keyShift: +s.keyShift || 0, capo: +s.capo || 0, autoCapo: !!s.autoCapo,
        easyFingering: s.easyFingering !== false, playMode: s.playMode === 'game' ? 'game' : 'normal',
        strumPreset: String(s.strumPreset || 'strum'), speed: +s.speed || 1
      }
    };
  }
  function sanitizeRemote(r) {
    if (!r || typeof r !== 'object' || !r.songData || !Array.isArray(r.songData.chords) || !r.songData.chords.length) return null;
    var id = String(r.id || '');
    if (!id || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) return null;
    var chords = r.songData.chords.filter(function (c) { return c && typeof c.chord === 'string' && isFinite(+c.time); })
      .map(function (c) { return { time: +c.time, duration: isFinite(+c.duration) ? +c.duration : 0, chord: c.chord, strum: String(c.strum || 'DDUUDU') }; })
      .sort(function (a, b) { return a.time - b.time; });
    if (!chords.length) return null;
    var s = r.settings || {};
    return {
      id: id, title: String(r.title || r.songData.title || '이름 없는 곡').slice(0, 80),
      createdAt: +r.createdAt || Date.now(), updatedAt: +r.updatedAt || 0,
      songData: { title: String(r.songData.title || r.title || '이름 없는 곡'), bpm: +r.songData.bpm || 90, key: String(r.songData.key || chords[0].chord), capo: +r.songData.capo || 0, shift: +r.songData.shift || 0, duration: +r.songData.duration || 0, chords: chords },
      settings: {
        keyShift: +s.keyShift || 0, capo: +s.capo || 0, autoCapo: !!s.autoCapo, easyFingering: s.easyFingering !== false,
        playMode: s.playMode === 'game' ? 'game' : 'normal', strumPreset: String(s.strumPreset || 'strum'), speed: +s.speed || 1
      }
    };
  }

  function roomUrl(cfg) { return trimSlash(cfg.url) + '/rooms/' + encodeURIComponent(cfg.room) + '.json'; }
  function songUrl(cfg, id) { return trimSlash(cfg.url) + '/rooms/' + encodeURIComponent(cfg.room) + '/songs/' + encodeURIComponent(id) + '.json'; }

  function request(url, opts) {
    opts = opts || {};
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) { } }, 12000) : 0;
    return Promise.resolve().then(function () {
      return root.fetch(url, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts.body, cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw makeErr('가족 방에 들어갈 권한이 없어요. Firebase 규칙의 arayu_guitar_v1 > rooms 읽기·쓰기가 허용되어 있는지, 방 코드가 영문·숫자 6~12자인지 확인해 주세요.', true);
        throw makeErr('가족 방 응답 오류 (' + res.status + ')', true);
      }
      return res.text();
    }).catch(function (e) {
      clearTimeout(timer);
      if (e && e.friendly) throw e;
      if (e && e.name === 'AbortError') throw makeErr('가족 방 응답이 늦어요. 인터넷 연결을 확인하고 다시 해 주세요.', true);
      throw makeErr('가족 방에 연결하지 못했어요. 인터넷 연결과 Firebase RTDB 주소를 확인해 주세요.', true);
    });
  }

  function fetchRoom(cfg) {
    return request(roomUrl(cfg), { method: 'GET' }).then(function (t) {
      try { return JSON.parse(t); } catch (e) { throw makeErr('가족 방 응답을 읽지 못했어요.', true); }
    });
  }
  function putSong(cfg, payload) {
    return request(songUrl(cfg, payload.id), { method: 'PUT', body: JSON.stringify(payload) });
  }

  /* 올리기 + 받기 + 병합(updatedAt 최신 우선) */
  function doSync(cfg) {
    return fetchRoom(cfg).then(function (room) {
      var remoteSongs = (room && typeof room === 'object' && room.songs && typeof room.songs === 'object') ? room.songs : {};
      return LIB.list().then(function (localList) {
        var localById = {}; localList.forEach(function (m) { localById[m.id] = m; });
        var pulled = 0, pushed = 0, updatedIds = [], skipped = 0, unchanged = 0;
        var ids = Object.keys(remoteSongs);
        var chain = Promise.resolve();

        ids.forEach(function (id) {
          chain = chain.then(function () {
            var rs = sanitizeRemote(remoteSongs[id]); if (!rs || rs.id !== id) { skipped++; return; }
            var lm = localById[id];
            if (!lm) {
              return LIB.save({ id: id, title: rs.title, createdAt: rs.createdAt, updatedAt: rs.updatedAt || Date.now(), songData: rs.songData, settings: rs.settings, audioBlob: null }).then(function () {
                pulled++; updatedIds.push(id);
              });
            }
            if ((rs.updatedAt || 0) > (lm.updatedAt || 0) + 1) {
              return LIB.get(id).then(function (full) {
                return LIB.save({ id: id, title: rs.title, createdAt: lm.createdAt, updatedAt: rs.updatedAt, songData: rs.songData, settings: rs.settings, audioBlob: full ? full.audioBlob : null, audioMime: full ? full.audioMime : '' });
              }).then(function () { pulled++; updatedIds.push(id); });
            }
            if ((lm.updatedAt || 0) > (rs.updatedAt || 0) + 1) {
              return LIB.get(id).then(function (full) {
                var p = buildPayload(full); if (!p) return;
                return putSong(cfg, p).then(function () { pushed++; });
              });
            }
            unchanged++;
          });
        });

        /* 이 기기에만 있는 곡 올리기 */
        localList.forEach(function (m) {
          if (remoteSongs[m.id]) return;
          chain = chain.then(function () {
            return LIB.get(m.id).then(function (full) {
              var p = buildPayload(full); if (!p) return;
              return putSong(cfg, p).then(function () { pushed++; });
            });
          });
        });

        return chain.then(function () {
          var now = Date.now(); setLastSync(now);
          return { ok: true, pulled: pulled, pushed: pushed, skipped: skipped, unchanged: unchanged, updatedIds: updatedIds, at: now };
        });
      });
    });
  }

  function syncNow() {
    var cfg = getConfig();
    var vr = validateRoom(cfg.room); if (!vr.ok) return Promise.resolve({ ok: false, error: vr.error });
    var vu = validateUrl(cfg.url); if (!vu.ok) return Promise.resolve({ ok: false, error: vu.error });
    if (syncBusy) return syncBusy;
    syncBusy = doSync({ room: vr.room, url: vu.url }).then(function (r) { syncBusy = null; return r; }, function (e) {
      syncBusy = null;
      var msg = (e && e.friendly) ? e.message : ('가족 방과 동기화하지 못했어요: ' + ((e && e.message) || e));
      return { ok: false, error: msg };
    });
    return syncBusy;
  }

  function explainError(e) {
    if (e && e.friendly) return e.message;
    return '가족 방과 동기화하지 못했어요: ' + ((e && e.message) || String(e || '')) + ' (인터넷 연결 · Firebase RTDB 주소 · 읽기/쓰기 규칙을 확인해 주세요)';
  }

  Ara.Sync = {
    CFG_KEY: CFG_KEY, LAST_KEY: LAST_KEY, DEFAULT_URL: DEFAULT_URL,
    validateRoom: validateRoom, validateUrl: validateUrl,
    getConfig: getConfig, setConfig: setConfig, isConfigured: isConfigured,
    getLastSync: getLastSync, setLastSync: setLastSync,
    buildPayload: buildPayload, syncNow: syncNow, explainError: explainError
  };
})(window);
