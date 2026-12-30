/* 아라유 기타 선생 v4 — 내 연습곡 저장소 (IndexedDB · 기기 안에서만 · 서버/외부 전송 0건)
 * DB명: arayu-guitar-library / Store: songs (keyPath: 'id')
 * 레코드: id, createdAt, updatedAt, title, audioBlob, audioMime, audioSize, songData, settings
 * settings: { keyShift, capo, autoCapo, easyFingering, playMode, strumPreset, speed }
 */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var DB_NAME = 'arayu-guitar-library', DB_VER = 1, STORE = 'songs';
  var dbPromise = null;

  function makeErr(msg) { var e = new Error(msg); e.friendly = true; return e; }
  function clampInt(v, a, b, d) { v = parseInt(v, 10); if (!isFinite(v)) v = d; return Math.max(a, Math.min(b, v)); }
  function clampNum(v, a, b, d) { v = +v; if (!isFinite(v)) v = d; return Math.max(a, Math.min(b, v)); }
  function hasIDB() { try { return !!(root.indexedDB); } catch (e) { return false; } }

  function newId() {
    try { if (root.crypto && root.crypto.randomUUID) return 'song-' + root.crypto.randomUUID(); } catch (e) { }
    return 'song-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* 사람이 읽는 한글 오류 안내 (용량 부족 · iOS 사파리 저장 제한 등) */
  function explainError(e) {
    var name = (e && e.name) || '';
    var msg = (e && e.message) || String(e || '');
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota/i.test(name + ' ' + msg)) {
      return '💾 저장 공간이 부족해요. 「내 연습곡」에서 안 쓰는 곡을 지우거나, 폰·PC의 저장 공간을 조금 비운 뒤 다시 해 주세요.';
    }
    if (name === 'SecurityError' || name === 'NotAllowedError' || name === 'InvalidStateError') {
      return '💾 지금 브라우저에서는 저장이 막혀 있어요. (시크릿·비공개 모드에서는 저장되지 않아요) 일반 창에서 열어 주세요. 아이폰 사파리는 「설정 > 사파리 > 방문 기록 및 웹 사이트 데이터 지우기」로 공간을 비우면 도움이 돼요.';
    }
    if (/indexeddb|저장소/i.test(msg)) {
      return '💾 ' + msg + ' 아이폰 사파리의 시크릿 모드에서는 저장이 안 될 수 있어요. 일반 창에서 열어 주세요.';
    }
    return '💾 저장하지 못했어요: ' + (msg || '알 수 없는 오류') + ' 잠시 뒤 다시 해 보거나, 브라우저를 새로고침해 주세요.';
  }
  function wrapErr(e) {
    if (e && e.friendly) return e;
    var err = new Error(explainError(e)); err.friendly = true; err.cause = e; return err;
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!hasIDB()) { reject(makeErr('이 브라우저에서는 저장소(IndexedDB)를 쓸 수 없어요. 아이폰 사파리 시크릿 모드라면 일반 창에서 열어 주세요.')); return; }
      var req;
      try { req = root.indexedDB.open(DB_NAME, DB_VER); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var st = db.createObjectStore(STORE, { keyPath: 'id' });
          st.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { try { db.close(); } catch (e) { } dbPromise = null; };
        resolve(db);
      };
      req.onerror = function () { reject(req.error || makeErr('저장소를 열지 못했어요.')); };
      req.onblocked = function () { reject(makeErr('저장소가 다른 창에서 쓰이고 있어요. 다른 창을 닫고 다시 해 주세요.')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function normSettings(s) {
    s = s || {};
    return {
      keyShift: clampInt(s.keyShift, -6, 6, 0), capo: clampInt(s.capo, 0, 7, 0), autoCapo: !!s.autoCapo,
      easyFingering: s.easyFingering !== false, playMode: s.playMode === 'game' ? 'game' : 'normal',
      strumPreset: String(s.strumPreset || 'strum'), speed: clampNum(s.speed, 0.5, 1, 1)
    };
  }
  function normRecord(r) {
    r = r || {};
    var now = Date.now(), blob = r.audioBlob || null;
    return {
      id: r.id || newId(), createdAt: r.createdAt || now, updatedAt: r.updatedAt || now,
      title: String(r.title || '이름 없는 곡').slice(0, 80),
      audioBlob: blob, audioMime: blob ? String(r.audioMime || blob.type || 'audio/mpeg') : '',
      audioSize: blob ? (blob.size || 0) : 0,
      songData: r.songData || null, settings: normSettings(r.settings)
    };
  }
  function metaOf(v) {
    var sd = v.songData || {};
    return {
      id: v.id, createdAt: v.createdAt, updatedAt: v.updatedAt, title: v.title,
      hasAudio: !!v.audioBlob, audioMime: v.audioMime || '', audioSize: v.audioSize || 0,
      bpm: sd.bpm, key: sd.key, chordCount: (sd.chords || []).length, duration: sd.duration,
      settings: v.settings || null
    };
  }
  function putRecord(rec) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t;
        try { t = db.transaction(STORE, 'readwrite'); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(rec); };
        t.onerror = function () { reject(t.error || makeErr('저장하지 못했어요.')); };
        t.onabort = function () { reject(t.error || makeErr('저장이 취소됐어요. (저장 공간이 부족할 수 있어요)')); };
        try { t.objectStore(STORE).put(rec); } catch (e) { reject(e); }
      });
    }).catch(function (e) { throw wrapErr(e); });
  }

  /* 목록 (오디오 Blob은 빼고 가벼운 정보만, 최근에 바꾼 곡이 위로) */
  function list() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var out = [], t;
        try { t = db.transaction(STORE, 'readonly'); } catch (e) { reject(e); return; }
        var r = t.objectStore(STORE).openCursor();
        r.onsuccess = function () {
          var c = r.result;
          if (c) { out.push(metaOf(c.value)); c.continue(); }
        };
        t.oncomplete = function () { out.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }); resolve(out); };
        t.onerror = function () { reject(t.error || r.error); };
        t.onabort = function () { reject(t.error || r.error); };
      });
    }).catch(function (e) { throw wrapErr(e); });
  }

  /* 곡 하나 (audioBlob 포함) */
  function get(id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t;
        try { t = db.transaction(STORE, 'readonly'); } catch (e) { reject(e); return; }
        var r = t.objectStore(STORE).get(id);
        r.onsuccess = function () { resolve(r.result || null); };
        r.onerror = function () { reject(r.error || makeErr('곡을 읽지 못했어요.')); };
      });
    }).catch(function (e) { throw wrapErr(e); });
  }

  /* 새 곡 저장 → 저장된 레코드를 돌려줘요 (createdAt/updatedAt을 안 주면 지금 시각) */
  function save(record) {
    return putRecord(normRecord(record));
  }

  /* 일부만 고치기 (제목 · 코드 · 설정 등) → 바뀐 레코드를 돌려줘요 */
  function update(id, patch) {
    patch = patch || {};
    return get(id).then(function (cur) {
      if (!cur) throw makeErr('저장된 곡을 찾을 수 없어요. 목록에서 다시 골라 주세요.');
      var merged = {};
      Object.keys(cur).forEach(function (k) { merged[k] = cur[k]; });
      Object.keys(patch).forEach(function (k) {
        if (k === 'id' || k === 'createdAt' || k === 'updatedAt') return;
        if (k === 'settings' && patch.settings && typeof patch.settings === 'object') {
          merged.settings = {};
          Object.keys(cur.settings || {}).forEach(function (sk) { merged.settings[sk] = cur.settings[sk]; });
          Object.keys(patch.settings).forEach(function (sk) { merged.settings[sk] = patch.settings[sk]; });
        } else merged[k] = patch[k];
      });
      merged.id = cur.id; merged.createdAt = cur.createdAt; merged.updatedAt = Date.now();
      if (patch.settings) merged.settings = normSettings(merged.settings);
      if (patch.audioBlob !== undefined) {
        merged.audioBlob = patch.audioBlob || null;
        merged.audioMime = patch.audioBlob ? String(patch.audioMime || (patch.audioBlob.type || '') || 'audio/mpeg') : '';
        merged.audioSize = patch.audioBlob ? (patch.audioBlob.size || 0) : 0;
      }
      return putRecord(normRecord(merged));
    });
  }

  /* 지우기 */
  function remove(id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t;
        try { t = db.transaction(STORE, 'readwrite'); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(true); };
        t.onerror = function () { reject(t.error || makeErr('지우지 못했어요.')); };
        t.onabort = function () { reject(t.error || makeErr('지우지 못했어요.')); };
        try { t.objectStore(STORE).delete(id); } catch (e) { reject(e); }
      });
    }).catch(function (e) { throw wrapErr(e); });
  }

  /* 남은 저장 공간 어림값 */
  function estimateStorage() {
    var st = root.navigator && root.navigator.storage;
    if (!st || !st.estimate) return Promise.resolve({ usage: 0, quota: 0, available: 0, supported: false });
    return st.estimate().then(function (e) {
      var usage = (e && e.usage) || 0, quota = (e && e.quota) || 0;
      return { usage: usage, quota: quota, available: Math.max(0, quota - usage), supported: true };
    }).catch(function () { return { usage: 0, quota: 0, available: 0, supported: false }; });
  }

  Ara.Library = {
    DB_NAME: DB_NAME, STORE: STORE,
    list: list, get: get, save: save, update: update, 'delete': remove, remove: remove,
    estimateStorage: estimateStorage, explainError: explainError, newId: newId
  };
})(window);
