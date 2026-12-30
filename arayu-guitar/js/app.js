/* 아라의 기타 연습 - 화면 · 상태 · 타임라인 · 편집 · JSON · 입력(업로드/녹음/데모) */
(function () {
  'use strict';
  var A = window.Ara, C = A.Chords, AU = A.Audio, AN = A.Analyzer, G = A.Game, LIB = A.Library, SY = A.Sync, VM = A.VideoMode;
  var $ = function (id) { return document.getElementById(id); };
  var FC = { 1: '#ffe600', 2: '#ff9a3c', 3: '#4fe3a1', 4: '#6db8ff' };
  var isFile = location.protocol === 'file:';

  var S = {
    song: null, kind: 'none', shift: 0, capo: 0, easy: true, flip: false, autoCapo: false, style: 'strum',
    loopA: null, loopB: null, loopOn: false, segs: [], events: [], diff: null, rec: null,
    curIdx: -1, zoom: 1, demoIdx: -1, selRow: -1, drag: null, ended: false, libraryId: null, autoVideo: true
  };
  var aud = new Audio();
  aud.preload = 'auto';
  function setPitchKeep() { aud.preservesPitch = true; aud.mozPreservesPitch = true; aud.webkitPreservesPitch = true; }
  setPitchKeep();
  var urlToRevoke = null, demoCache = {};
  var curBlob = null, curAudioMime = '', libSaveTimer = 0, libRestoring = false;

  /* ---------- 작은 도우미 ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmt(t) { t = Math.max(0, t || 0); var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var toastTimer = 0;
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3200);
  }
  function hideToast() { clearTimeout(toastTimer); var t = $('toast'); if (t) t.hidden = true; }
  function banner(msg, keep) {
    var b = $('banner'); b.textContent = msg; b.hidden = !msg; if (msg && !keep) setTimeout(function () { b.hidden = true; }, 12000);
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function duration() { return S.song ? S.song.duration : 0; }

  /* ---------- 곡 정리 / 재계산 ---------- */
  function normalizeSong(o) {
    if (!o || !Array.isArray(o.chords) || !o.chords.length) throw new Error('코드가 하나도 없어요.');
    var chords = o.chords.map(function (c) {
      if (c == null || typeof c.chord !== 'string' || !isFinite(+c.time)) throw new Error('코드마다 시작 시간과 코드 이름이 있어야 해요.');
      return { time: +c.time, duration: isFinite(+c.duration) ? +c.duration : 0, chord: c.chord, strum: (c.strum || 'DDUUDU') };
    }).sort(function (a, b) { return a.time - b.time; });
    var dur = isFinite(+o.duration) && +o.duration > 0 ? +o.duration : (chords[chords.length - 1].time + (chords[chords.length - 1].duration || 4));
    var song = {
      title: String(o.title || '이름 없는 곡'), bpm: clamp(+o.bpm || 90, 40, 220), key: String(o.key || chords[0].chord),
      capo: clamp(parseInt(o.capo, 10) || 0, 0, 7), duration: dur, chords: chords, shift: clamp(parseInt(o.shift, 10) || 0, -6, 6)
    };
    if (o.demo) song.demo = o.demo;
    fixDurations(song);
    return song;
  }
  function fixDurations(song) {
    var cs = song.chords;
    for (var i = 0; i < cs.length; i++) {
      var end = i + 1 < cs.length ? cs[i + 1].time : Math.max(song.duration, cs[i].time + (cs[i].duration || 1));
      if (i + 1 === cs.length && cs[i].duration > 0 && Math.abs(cs[i].time + cs[i].duration - song.duration) < 0.01) end = cs[i].time + cs[i].duration;
      cs[i].duration = round3(Math.max(0.1, end - cs[i].time));
      cs[i].time = round3(cs[i].time);
    }
  }
  function rebuild() {
    var song = S.song; if (!song) return;
    S.rec = C.recommendCapo(song.chords, S.shift, false);
    if (S.autoCapo) S.capo = S.rec.capo;
    var soundSharp = C.keyPrefersSharp(C.transpose(song.key, S.shift)), shapeSharp = C.keyPrefersSharp(C.transpose(song.key, S.shift - S.capo));
    S.segs = song.chords.map(function (c, i) {
      var sound = C.respell(C.transpose(c.chord, S.shift), soundSharp), shape = C.respell(C.canonical(C.transpose(c.chord, S.shift - S.capo)), shapeSharp);
      return { i: i, t: c.time, d: c.duration, orig: c.chord, sound: sound, shape: shape, entry: C.getChord(shape, S.easy), strum: c.strum };
    });
    S.events = S.style === 'arp' ? C.arpEvents(S.segs, song.bpm) : C.strumEvents(song.chords, song.bpm, S.style);
    S.diff = C.difficulty(song.chords, S.shift, S.capo, S.easy);
    G.setNotes(S.events, S.segs);
    S.curIdx = -1;
    updateStaticUI();
    renderEditTable();
    scheduleLibSave();
  }
  function segAt(t) {
    var segs = S.segs, lo = 0, hi = segs.length - 1;
    if (!segs.length) return -1;
    if (t < segs[0].t) return 0;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (segs[mid].t <= t) lo = mid; else hi = mid - 1; }
    return lo;
  }

  /* ---------- 정적 UI(난이도·카포·키·곡 정보) ---------- */
  function updateStaticUI() {
    var d = S.diff;
    $('diffDots').textContent = d.dots;
    $('diffText').textContent = d.label + ' · 바레 ' + d.barreCount + '곳 · 전환 ' + d.changes + '번';
    $('diffBadge').title = d.text + (S.easy ? ' (약식 운지 기준)' : ' (정식 운지 기준)');
    $('diffDots').setAttribute('aria-label', '난이도 5단계 중 ' + d.level + '단계');
    $('diffBadge').dataset.level = d.level;
    $('capoBadge').textContent = 'Capo.' + S.capo;
    $('capoBadge').classList.toggle('zero', S.capo === 0);
    $('capoSel').value = String(S.capo);
    $('keyText').textContent = (S.shift > 0 ? '+' : '') + S.shift;
    $('chkEasy').checked = S.easy;
    if ($('chkAutoVideo')) $('chkAutoVideo').checked = !!S.autoVideo;
    $('chkAutoCapo').checked = S.autoCapo;
    var soundKey = C.transpose(S.song.key, S.shift);
    $('songMeta').innerHTML = '<b>' + esc(S.song.title) + '</b> · BPM ' + Math.round(S.song.bpm) + ' · 키 ' + esc(soundKey) + (S.kind === 'silent' ? ' · 🔇 소리 없이 타이머' : '');
    var msg = '💡 추천: ' + C.capoMessage(S.rec.capo, S.song.key, S.shift);
    if (S.rec.capo === S.capo) msg += ' ✅ 지금 설정과 같아요';
    $('capoMsg').textContent = msg;
    $('capoNote').textContent = S.capo > 0 ? ('📍 카포를 ' + S.capo + '프렛에 끼운 상태예요. 화면의 코드 이름과 모양은 카포 기준이고, 실제로 나는 소리 코드는 코드표에 작게 써 있어요.') : '';
    $('btnFlip').textContent = S.flip ? '↕ 지판 뒤집기 (뒤집힘)' : '↕ 지판 뒤집기';
    updateStyleUI();
    renderFret(); renderCards(); updateAB();
  }

  /* ---------- 주법(스트로크 · 쉬운 주법 · 아르페지오) ---------- */
  var STYLES = {
    strum: { badge: '스트로크', desc: '원곡 스트로크 · 코드마다 자기 패턴', toast: '🎸 원곡 스트로크로 쳐요' },
    basic: { badge: '기본 ∏∏V∏', desc: '기본 ∏∏V∏ · 쉬운 기본 스트로크 (∏ ∏ V ∏)', toast: '∏∏V∏ 쉬운 기본 주법으로 바꿨어요' },
    easy8: { badge: '8다운업', desc: '8다운업 · 8분음표로 아래·위 번갈아 (∏ V ∏ V ∏ V ∏ V)', toast: '∏V 8다운업 주법으로 바꿨어요' },
    easy4: { badge: '4다운', desc: '쉬운 4다운 · 한 박에 한 번 아래로만 (∏ ∏ ∏ ∏)', toast: '∏∏∏∏ 쉬운 4다운 주법으로 바꿨어요' },
    arp: { badge: '아르페지오', desc: '아르페지오 · 한 줄씩 뜯기 (8분음표)', toast: '🎶 아르페지오 주법 — 한 줄씩 뜯어요' }
  };
  function updateStyleUI() {
    var st = S.style, segOn = st === 'strum' || st === 'basic' || st === 'easy8';
    document.querySelectorAll('#styleSeg .style').forEach(function (b) {
      var v = b.dataset.style;
      var on = (v === 'strum' && segOn) || (v === 'easy4' && st === 'easy4') || (v === 'arp' && st === 'arp');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('.preset').forEach(function (b) {
      var on = b.dataset.style === st;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var badge = $('styleBadge');
    if (badge) { badge.textContent = STYLES[st].badge; badge.className = 'style-badge' + (st === 'arp' ? ' arp' : (st === 'strum' ? '' : ' easy')); }
    var note = $('styleNote'); if (note) note.textContent = STYLES[st].desc;
  }
  function setStyle(st, quiet) {
    if (!STYLES[st]) st = 'strum';
    S.style = st;
    if (S.song) rebuild(); else updateStyleUI();
    if (!quiet) toast(STYLES[st].toast);
  }

  /* ---------- 지판 SVG ---------- */
  function fretSVG(cur, nxt, narrow) {
    var sp = narrow ? 40 : 34, top = narrow ? 36 : 32, left = narrow ? 88 : 80, r = narrow ? 17 : 16;
    var all = [];
    [cur, nxt].forEach(function (e) { if (e) e.frets.forEach(function (v) { if (v > 0) all.push(v); }); });
    var maxF = all.length ? Math.max.apply(null, all) : 0, minF = all.length ? Math.min.apply(null, all) : 1;
    var lo = 1, hi = Math.max(12, maxF);
    if (narrow) { lo = minF <= 2 ? 1 : minF; hi = Math.max(lo + 3, maxF); }
    var fw = narrow ? 150 : 0;
    function bx(n) { return narrow ? left + (n - (lo - 1)) * fw : left + 2000 * (1 - Math.pow(2, -n / 12)); }
    var W = bx(hi) + 34, H = top + 5 * sp + 58;
    function ys(i) { return top + (S.flip ? i : 5 - i) * sp; }
    function xm(f) { return (bx(f - 1) + bx(f)) / 2; }
    var s = [];
    s.push('<svg viewBox="0 0 ' + W.toFixed(0) + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="기타 지판" preserveAspectRatio="xMidYMid meet">');
    s.push('<defs><linearGradient id="fb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2c17"/><stop offset="1" stop-color="#33200f"/></linearGradient></defs>');
    s.push('<rect x="' + bx(lo - 1) + '" y="' + (top - sp * 0.55) + '" width="' + (bx(hi) - bx(lo - 1)) + '" height="' + (5 * sp + sp * 1.1) + '" rx="6" fill="url(#fb)" stroke="#6b4527" stroke-width="2"/>');
    // 인레이
    for (var n = lo; n <= hi; n++) {
      var mx = xm(n);
      if (n === 3 || n === 5 || n === 7 || n === 9 || n === 15) s.push('<circle cx="' + mx + '" cy="' + (top + 2.5 * sp) + '" r="7" fill="#7a5532" opacity=".75"/>');
      if (n === 12) { s.push('<circle cx="' + mx + '" cy="' + (top + 1.5 * sp) + '" r="7" fill="#7a5532" opacity=".75"/><circle cx="' + mx + '" cy="' + (top + 3.5 * sp) + '" r="7" fill="#7a5532" opacity=".75"/>'); }
    }
    // 프렛선
    for (n = lo - 1; n <= hi; n++) {
      var thick = (n === 0 && lo === 1);
      s.push('<line x1="' + bx(n) + '" y1="' + (top - sp * 0.5) + '" x2="' + bx(n) + '" y2="' + (top + 5 * sp + sp * 0.5) + '" stroke="' + (thick ? '#f4ead8' : '#b9a88f') + '" stroke-width="' + (thick ? 8 : 2.5) + '"/>');
    }
    // 줄 (0=6번줄 굵음)
    for (var i = 0; i < 6; i++) {
      s.push('<line x1="' + bx(lo - 1) + '" y1="' + ys(i) + '" x2="' + bx(hi) + '" y2="' + ys(i) + '" stroke="' + (i < 3 ? '#e2c28a' : '#e9eef2') + '" stroke-width="' + (1 + (5 - i) * 0.55).toFixed(2) + '"/>');
      s.push('<text x="' + (narrow ? 10 : 8) + '" y="' + (ys(i) + 5) + '" class="sn">' + (6 - i) + '번</text>');
    }
    // 프렛 번호
    for (n = lo; n <= hi; n++) s.push('<text x="' + xm(n) + '" y="' + (top + 5 * sp + 44) + '" text-anchor="middle" class="fn">' + n + '</text>');
    if (narrow && lo > 1) s.push('<text x="' + (left - 10) + '" y="' + (top - 14) + '" text-anchor="end" class="fn">' + lo + '프렛~</text>');
    // 다음 코드 미리보기 (반투명)
    function marks(e, preview) {
      if (!e) return;
      var bar = e.barre;
      if (bar) {
        var y0 = Math.min(ys(bar.i0), ys(bar.i1)) - r, y1 = Math.max(ys(bar.i0), ys(bar.i1)) + r, x = xm(bar.fret);
        if (preview) s.push('<rect x="' + (x - r) + '" y="' + y0 + '" width="' + (2 * r) + '" height="' + (y1 - y0) + '" rx="' + r + '" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-dasharray="7 5"/>');
        else s.push('<rect x="' + (x - r) + '" y="' + y0 + '" width="' + (2 * r) + '" height="' + (y1 - y0) + '" rx="' + r + '" fill="' + FC[1] + '" stroke="#1b1208" stroke-width="2.5"/>');
      }
      for (var k = 0; k < 6; k++) {
        var f = e.frets[k];
        if (f <= 0 || f < lo || f > hi) continue;
        var inBar = bar && f === bar.fret && k >= bar.i0 && k <= bar.i1;
        var cx = xm(f), cy = ys(k), fg = e.fingers[k] || 1;
        if (preview) {
          if (cur && cur.frets[k] === f) continue;
          if (inBar) continue;
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.75)" stroke-width="3" stroke-dasharray="6 4"/>');
          s.push('<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" class="mk pv">' + fg + '</text>');
        } else if (inBar) {
          if (k === bar.i0) s.push('<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" class="mk">1</text>');
        } else {
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + FC[fg] + '" stroke="#1b1208" stroke-width="2.5"/>');
          s.push('<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" class="mk">' + fg + '</text>');
        }
      }
    }
    marks(nxt, true);
    marks(cur, false);
    // O / X
    if (cur) for (i = 0; i < 6; i++) {
      var ox = bx(lo - 1) - (narrow ? 30 : 30), oy = ys(i);
      if (cur.frets[i] < 0) s.push('<text x="' + ox + '" y="' + (oy + 8) + '" text-anchor="middle" class="xo x">X</text>');
      else if (cur.frets[i] === 0) s.push('<circle cx="' + ox + '" cy="' + oy + '" r="9" fill="none" stroke="#fff" stroke-width="3.5"/>');
    }
    s.push('</svg>');
    return s.join('');
  }
  function renderFret() {
    if (!S.segs.length) return;
    var idx = Math.max(0, S.curIdx), cur = S.segs[idx], nx = S.segs[idx + 1];
    var wrap = $('fretWrap'), narrow = (wrap.clientWidth || 1000) < 720;
    wrap.innerHTML = fretSVG(cur && cur.entry, nx && nx.entry, narrow);
    $('nextHint').textContent = nx ? ('다음: ' + nx.shape + ' (반투명 점선)') : '마지막 코드예요';
  }

  /* ---------- 코드 다이어그램 (v3: 바레는 둥근 막대(필), X·O 깔끔, 다음 코드는 회색 반투명) ---------- */
  function diagramSVG(e, kind) {
    if (!e) return '<svg viewBox="0 0 180 232"><text x="90" y="120" text-anchor="middle" font-size="60" fill="#999">?</text></svg>';
    var isNext = kind === 'next';
    var x0 = 36, sx = 21.6, y0 = 58, sy = 30;
    var ink = isNext ? 'rgba(255,255,255,.88)' : '#17110b', strc = isNext ? 'rgba(255,255,255,.40)' : '#6b5a49';
    var s = ['<svg viewBox="0 0 180 232" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(e.name) + ' 코드표">'];
    var base = e.base, bar = e.barre, i;
    /* 프렛 선 6줄(맨 위 = 너트) */
    for (var r = 0; r <= 5; r++) {
      var isNut = (r === 0 && base === 1);
      s.push('<line x1="' + x0 + '" y1="' + (y0 + r * sy) + '" x2="' + (x0 + 5 * sx) + '" y2="' + (y0 + r * sy) + '" stroke="' + (isNut ? ink : strc) + '" stroke-width="' + (isNut ? 6.5 : 2) + '" stroke-linecap="round"/>');
    }
    for (i = 0; i < 6; i++) s.push('<line x1="' + (x0 + i * sx) + '" y1="' + y0 + '" x2="' + (x0 + i * sx) + '" y2="' + (y0 + 5 * sy) + '" stroke="' + strc + '" stroke-width="' + (1.4 + (5 - i) * 0.25) + '"/>');
    if (base > 1) s.push('<text x="' + (x0 - 14) + '" y="' + (y0 + sy * 0.5 + 7) + '" text-anchor="end" class="dfr" fill="' + ink + '">' + base + 'fr</text>');
    /* 바레: 둥근 막대(필) */
    if (bar) {
      var row = bar.fret - base, yy = y0 + (row + 0.5) * sy;
      var bx0 = x0 + bar.i0 * sx - 11, bx1 = x0 + bar.i1 * sx + 11;
      s.push('<rect x="' + bx0 + '" y="' + (yy - 11) + '" width="' + (bx1 - bx0) + '" height="22" rx="11" fill="' + (isNext ? 'rgba(235,232,228,.42)' : FC[1]) + '" stroke="' + (isNext ? 'rgba(255,255,255,.55)' : '#17110b') + '" stroke-width="1.8"/>');
    }
    for (i = 0; i < 6; i++) {
      var f = e.frets[i], cx = x0 + i * sx;
      if (f < 0) {
        s.push('<path d="M' + (cx - 6) + ' ' + (y0 - 22) + 'L' + (cx + 6) + ' ' + (y0 - 10) + 'M' + (cx + 6) + ' ' + (y0 - 22) + 'L' + (cx - 6) + ' ' + (y0 - 10) + '" stroke="' + ink + '" stroke-width="2.8" stroke-linecap="round" fill="none"/>');
      } else if (f === 0) {
        s.push('<circle cx="' + cx + '" cy="' + (y0 - 16) + '" r="7" fill="none" stroke="' + ink + '" stroke-width="2.8"/>');
      } else {
        var inBar = bar && f === bar.fret && i >= bar.i0 && i <= bar.i1;
        var cy = y0 + (f - base + 0.5) * sy, fg = e.fingers[i] || 1;
        if (inBar) { if (i === bar.i0) s.push('<text x="' + cx + '" y="' + (cy + 5.5) + '" text-anchor="middle" class="dmk" fill="' + (isNext ? '#ffffff' : '#17110b') + '">1</text>'); continue; }
        s.push('<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="' + (isNext ? 'rgba(236,232,226,.40)' : FC[fg]) + '" stroke="' + (isNext ? 'rgba(255,255,255,.6)' : '#17110b') + '" stroke-width="2.2"/>');
        s.push('<text x="' + cx + '" y="' + (cy + 5.5) + '" text-anchor="middle" class="dmk" fill="' + (isNext ? '#ffffff' : '#17110b') + '">' + fg + '</text>');
      }
    }
    /* 줄 번호 6..1 */
    for (i = 0; i < 6; i++) s.push('<text x="' + (x0 + i * sx) + '" y="' + (y0 + 5 * sy + 22) + '" text-anchor="middle" class="dsn" fill="' + ink + '" opacity=".55">' + (6 - i) + '</text>');
    s.push('</svg>');
    return s.join('');
  }
  function cardHTML(seg, label) {
    if (!seg) return '<div class="clabel">' + label + '</div><div class="cname">끝!</div><div class="cdiag"></div>';
    var snd = seg.sound !== seg.shape ? '<div class="csound">실제 소리 ' + esc(seg.sound) + '</div>' : '<div class="csound">&nbsp;</div>';
    var easyTag = (S.easy && seg.entry && seg.entry.isEasy) ? '<span class="etag">약식</span>' : '';
    return '<div class="clabel">' + label + etagSafe(easyTag) + '</div><div class="cname">' + esc(seg.shape) + '</div>' + snd + '<div class="cdiag">' + diagramSVG(seg.entry, label === '지금' ? 'cur' : 'next') + '</div>';
  }
  function etagSafe(x) { return x; }
  function renderCards() {
    if (!S.segs.length) return;
    var idx = Math.max(0, S.curIdx);
    $('curCard').innerHTML = cardHTML(S.segs[idx], '지금');
    $('nextCard').innerHTML = cardHTML(S.segs[idx + 1], '다음');
  }

  /* ---------- 타브 타임라인 (Canvas) — v3: ∏/V 기호줄 · 슬래시 · 리듬빔 · 아르페지오 ---------- */
  var cv = $('tabCanvas'), cx2 = cv.getContext('2d');
  function pps() { return 56 * (S.song ? S.song.bpm : 90) / 60 * S.zoom; }
  var TAB_H = 262;
  /* 눈금 → 코드 이름 → ∏/V 기호 줄 → 6줄 타브 → 리듬 빔(8분·16분) */
  var ROW = { ruler: 24, name: 52, sub: 66, sym: 84, tab0: 106, gap: 19, beam1: 247, beam2: 238 };
  function tabRoundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function tabNum(c, x, y, txt, col) {
    var w = 20, h = 18;
    c.fillStyle = 'rgba(21,13,7,.94)'; tabRoundRect(c, x - w / 2, y - h / 2 - 1, w, h, 4); c.fill();
    c.fillStyle = col; c.font = 'bold 15px "Malgun Gothic","맑은 고딕",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(txt, x, y + 0.5);
    c.textBaseline = 'alphabetic';
  }
  function drawDownSym(c, x, y, w, h) { /* ∏ : 아래로(다운) 스트로크 */
    c.beginPath(); c.moveTo(x - w / 2, y + h / 2); c.lineTo(x - w / 2, y - h / 2); c.lineTo(x + w / 2, y - h / 2); c.lineTo(x + w / 2, y + h / 2); c.stroke();
  }
  function drawUpSym(c, x, y, w, h) { /* V : 위로(업) 스트로크 */
    c.beginPath(); c.moveTo(x - w / 2, y - h / 2); c.lineTo(x, y + h / 2); c.lineTo(x + w / 2, y - h / 2); c.stroke();
  }
  /* v5: 어떤 캔버스에든(본 화면 타브 / 영상 모드 타브) 그릴 수 있게 분리. cssH 가 262보다 작으면 비율을 줄여 그려요. */
  function drawTabCore(c, cvEl, cssW, cssH, t) {
    var dpr = window.devicePixelRatio || 1;
    if (!cssW || !cssH) return;
    var pw = Math.round(cssW * dpr), phh = Math.round(cssH * dpr);
    if (cvEl.width !== pw || cvEl.height !== phh) { cvEl.width = pw; cvEl.height = phh; }
    var scale = cssH < TAB_H ? cssH / TAB_H : 1;
    var offY = scale === 1 ? (cssH - TAB_H) / 2 : 0;
    var w = cssW / scale, h = TAB_H;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, pw, phh);
    c.setTransform(dpr * scale, 0, 0, dpr * scale, 0, offY * dpr);
    if (!S.song) return;
    var tTop = 0, tBot = h;
    var P = pps(), ph = Math.round(w * 0.2);
    function xAt(tt) { return ph + (tt - t) * P; }
    function tAt(x) { return t + (x - ph) / P; }
    var tl = tAt(-40), tr = tAt(w + 40);
    // A-B 띠
    var a = S.loopA, b = S.loopB;
    if (S.drag && S.drag.type === 'select') { a = Math.min(S.drag.t0, S.drag.t1); b = Math.max(S.drag.t0, S.drag.t1); }
    if (a != null && b != null) {
      c.fillStyle = S.loopOn || (S.drag && S.drag.type === 'select') ? 'rgba(255,230,0,.16)' : 'rgba(255,255,255,.08)';
      c.fillRect(xAt(a), tTop, xAt(b) - xAt(a), h);
      c.fillStyle = '#ffe600'; c.fillRect(xAt(a) - 1, tTop, 3, h); c.fillRect(xAt(b) - 1, tTop, 3, h);
      c.font = 'bold 13px "Malgun Gothic",sans-serif'; c.textAlign = 'left'; c.fillText('A', xAt(a) + 5, 17);
      c.textAlign = 'right'; c.fillText('B', xAt(b) - 5, 17);
    } else if (a != null) {
      c.fillStyle = '#ffe600'; c.fillRect(xAt(a) - 1, tTop, 3, h); c.font = 'bold 13px "Malgun Gothic"'; c.textAlign = 'left'; c.fillText('A', xAt(a) + 5, 17);
    }
    // 눈금
    c.font = '12px "Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.55)';
    var step = P >= 40 ? 5 : 10, s0 = Math.max(0, Math.floor(tl / step) * step);
    for (var s = s0; s <= tr; s += step) { var xx = xAt(s); c.fillRect(xx, 0, 1, 7); if (s % step === 0) c.fillText(fmt(s), xx, 20); }
    // 타브 6줄
    c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = 1.4;
    for (var i = 0; i < 6; i++) { var y = ROW.tab0 + i * ROW.gap; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }

    var beatSec = 60 / S.song.bpm, barSec = 4 * beatSec;
    var cur = segAt(t);
    var nextEvIdx = -1;
    for (var e = 0; e < S.events.length; e++) { if (S.events[e].t >= t - 0.02) { nextEvIdx = e; break; } }
    var isArp = S.style === 'arp';

    for (var k = 0; k < S.segs.length; k++) {
      var sg = S.segs[k], x1 = xAt(sg.t), x2 = xAt(sg.t + sg.d);
      if (x2 < -60) continue; if (x1 > w + 60) break;
      var active = k === cur;
      var chordData = S.song.chords[k] || { strum: 'DDUUDU' };
      var pat = isArp ? C.arpPattern(sg.entry) : C.strumPattern(chordData, S.style);
      if (!pat || !pat.length) continue;
      var n = pat.length, slotSec = barSec / n, slotPx = slotSec * P;
      var off = Math.min(13, Math.max(9, slotPx * 0.42));
      var anchor = x1 + off; /* 코드 첫 박(숫자 세로줄) 가로 위치 */

      /* 박 눈금(아주 흐리게) — 어디가 쉬는 박자인지 한눈에 */
      c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1;
      for (var bt = sg.t + beatSec; bt < sg.t + sg.d - 1e-3; bt += beatSec) {
        var bx = xAt(bt); c.beginPath(); c.moveTo(bx, ROW.tab0 - 12); c.lineTo(bx, ROW.beam1 + 6); c.stroke();
      }
      /* 코드 구분선 */
      c.strokeStyle = active ? 'rgba(255,230,0,.9)' : 'rgba(255,255,255,.30)'; c.lineWidth = active ? 2.5 : 1.5;
      c.beginPath(); c.moveTo(x1, ROW.tab0 - 14); c.lineTo(x1, ROW.beam1 + 8); c.stroke();

      /* 코드 이름 (첫 박 숫자줄 위에 가운데 정렬) */
      c.textAlign = 'center';
      c.font = 'bold 26px "Malgun Gothic",sans-serif';
      var nameW = c.measureText(sg.shape).width, maxW = Math.max(64, (x2 - x1) - 12);
      if (nameW > maxW) c.font = 'bold ' + Math.max(15, Math.floor(26 * maxW / nameW)) + 'px "Malgun Gothic",sans-serif';
      c.fillStyle = active ? '#ffe600' : '#ffffff'; c.globalAlpha = active ? 1 : (x2 < ph ? 0.5 : 0.9);
      c.fillText(sg.shape, anchor + 2, ROW.name);
      c.globalAlpha = 1;
      if (sg.sound !== sg.shape) { c.font = '11px "Malgun Gothic",sans-serif'; c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('(소리 ' + sg.sound + ')', anchor + 2, ROW.sub); }

      /* 이 코드 구간의 첫 이벤트 위치 (S.events는 시간순) */
      var lo = 0, hi = S.events.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (S.events[mid].t < sg.t - 0.002) lo = mid + 1; else hi = mid; }
      var ei = lo;

      var stems = [], slotsPerBeat = n / 4, nSlots = Math.max(1, Math.round(sg.d / slotSec));
      for (var j = 0; j < nSlots; j++) {
        var tt = sg.t + j * slotSec;
        var ev = null, ch = null;
        if (isArp) {
          if (ei < S.events.length && Math.abs(S.events[ei].t - tt) < 0.002) { ev = S.events[ei]; ei++; }
        } else {
          ch = pat.charAt(j % n);
          if (ch !== '-' && ei < S.events.length && Math.abs(S.events[ei].t - tt) < 0.002) { ev = S.events[ei]; ei++; }
        }
        var x = xAt(tt) + (j === 0 ? off : 0);
        if (x < -40) continue;
        if (x > w + 40) break;

        var passed = tt < t - 0.02;
        var isNext = !!(ev && nextEvIdx >= 0 && S.events[nextEvIdx] === ev);
        var col = passed ? 'rgba(255,255,255,.30)' : (isNext ? '#ffe600' : (active ? '#ffffff' : 'rgba(255,255,255,.88)'));
        var numCol = isArp ? col : (passed ? 'rgba(255,255,255,.30)' : '#ffffff');
        var note = (G.on && ev) ? findNote(ev.t) : null;
        if (note && note.judged) col = note.judged === 'PERFECT' ? '#ffd23d' : note.judged === 'GOOD' ? '#4fe3a1' : '#ff5d5d';
        var beatOf = Math.floor(j / slotsPerBeat);

        if (isArp) {
          /* 아르페지오: 줄 하나씩 뜯는 숫자 + 기둥 + 8분음표 빔 */
          var nt = pat[j % 8];
          if (!nt) continue;
          var ny = ROW.tab0 + (5 - nt.str) * ROW.gap;
          tabNum(c, x, ny, String(nt.fret), col);
          c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'butt';
          c.beginPath(); c.moveTo(x, ny + 11); c.lineTo(x, ROW.beam1); c.stroke();
          stems.push({ x: x, j: j, beat: beatOf, col: col });
        } else if (ch === '-') {
          /* 쉬는 박자: 아주 작은 점 */
          c.fillStyle = passed ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.30)';
          c.beginPath(); c.arc(x, ROW.sym, 2.2, 0, 6.3); c.fill();
        } else {
          var sw = Math.min(17, Math.max(8, slotPx * 0.56)), sh = Math.min(13, Math.max(7, sw * 0.8));
          c.strokeStyle = col; c.lineWidth = Math.max(2.6, sw * 0.2); c.lineCap = 'round'; c.lineJoin = 'round';
          if (ch === 'D') drawDownSym(c, x, ROW.sym, sw, sh); else drawUpSym(c, x, ROW.sym, sw, sh);
          if (note && !note.judged) { c.strokeStyle = 'rgba(120,230,255,.75)'; c.lineWidth = 2; c.beginPath(); c.arc(x, ROW.sym, sw * 0.7 + 6, 0, 6.3); c.stroke(); }

          if (j === 0) {
            /* 코드가 바뀌는 첫 박: 6줄 프렛 숫자 세로 배치 */
            var lowY = ROW.tab0, lowCol = numCol;
            for (var st = 0; st < 6; st++) {
              var fv = sg.entry ? sg.entry.frets[st] : -1;
              var nyy = ROW.tab0 + (5 - st) * ROW.gap;
              if (fv < 0) tabNum(c, x, nyy, 'x', passed ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.42)');
              else { tabNum(c, x, nyy, String(fv), numCol); lowY = nyy; lowCol = numCol; }
            }
            c.strokeStyle = lowCol; c.lineWidth = 2.6; c.lineCap = 'butt';
            c.beginPath(); c.moveTo(x, lowY + 11); c.lineTo(x, ROW.beam1); c.stroke();
          } else {
            /* 이어지는 스트로크 박: 숫자 대신 기울어진 슬래시(/) + 기둥 */
            var yb = ROW.tab0 + 3 * ROW.gap, yt = yb - ROW.gap * 1.18, sw2 = Math.min(16, Math.max(8, slotPx * 0.55));
            c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
            c.beginPath(); c.moveTo(x, yb); c.lineTo(x + sw2, yt); c.stroke();
            c.lineCap = 'butt';
            c.beginPath(); c.moveTo(x, yb); c.lineTo(x, ROW.beam1); c.stroke();
          }
          stems.push({ x: x, j: j, beat: beatOf, col: col });
        }
      }

      /* 리듬 빔: 같은 박(4분음표) 안의 8분·16분 음표를 막대로 연결, 외딴 8분음표는 꼬리 */
      for (var si = 0; si < stems.length; si++) {
        var s0 = stems[si], sN = stems[si + 1], sP = stems[si - 1];
        var hasNext = sN && sN.beat === s0.beat;
        var hasPrev = sP && sP.beat === s0.beat;
        if (hasNext) {
          c.strokeStyle = s0.col; c.lineWidth = 4.4; c.lineCap = 'butt';
          c.beginPath(); c.moveTo(s0.x, ROW.beam1); c.lineTo(sN.x, ROW.beam1); c.stroke();
          if (slotsPerBeat > 2 && (s0.j % 2 === 0) && sN.j === s0.j + 1) {
            c.lineWidth = 3.6;
            c.beginPath(); c.moveTo(s0.x, ROW.beam2); c.lineTo(sN.x, ROW.beam2); c.stroke();
          }
        } else if (!hasPrev && slotsPerBeat > 1) {
          c.strokeStyle = s0.col; c.lineWidth = 3.2; c.lineCap = 'round';
          c.beginPath(); c.moveTo(s0.x, ROW.beam1); c.lineTo(s0.x + 7, ROW.beam1 - 10); c.stroke();
        }
      }
    }
    // 게임 히트 이펙트
    if (G.on && G.effects.length) {
      var now = Date.now();
      G.effects.forEach(function (fx) {
        var age = (now - fx.born) / 700, ex2 = xAt(fx.t), ey2 = ROW.sym;
        c.globalAlpha = Math.max(0, 1 - age); c.strokeStyle = fx.res === 'PERFECT' ? '#ffd23d' : '#4fe3a1'; c.lineWidth = 4 * (1 - age) + 1;
        c.beginPath(); c.arc(ex2, ey2, 12 + age * 46, 0, 6.3); c.stroke();
        for (var q = 0; q < 8; q++) { var an = q * 0.785 + age; c.beginPath(); c.arc(ex2 + Math.cos(an) * (18 + age * 60), ey2 + Math.sin(an) * (18 + age * 60), 3 * (1 - age) + 1, 0, 6.3); c.fillStyle = c.strokeStyle; c.fill(); }
        c.globalAlpha = 1;
      });
    }
    // 플레이헤드
    c.save();
    c.shadowColor = '#ffe600'; c.shadowBlur = 12; c.strokeStyle = '#ffe600'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(ph, tTop); c.lineTo(ph, tBot); c.stroke();
    c.fillStyle = '#ffe600'; c.beginPath(); c.moveTo(ph - 8, tTop); c.lineTo(ph + 8, tTop); c.lineTo(ph, tTop + 11); c.closePath(); c.fill();
    c.restore();
  }
  function drawTab(t) {
    drawTabCore(cx2, cv, cv.clientWidth, cv.clientHeight, t);
  }
  function findNote(t) {
    var ns = G.notes, lo = 0, hi = ns.length - 1;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (Math.abs(ns[mid].t - t) < 1e-4) return ns[mid]; if (ns[mid].t < t) lo = mid + 1; else hi = mid - 1; }
    return null;
  }

  /* 타임라인 마우스 / 터치 */
  function evT(e) {
    var rect = cv.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top - Math.max(0, Math.round((rect.height - 262) / 2));
    var P = pps(), ph = Math.round(rect.width * 0.2), t = aud.currentTime + (x - ph) / P;
    return { x: x, y: y, t: clamp(t, 0, duration()), P: P, ph: ph };
  }
  cv.addEventListener('pointerdown', function (e) {
    if (!S.song) return;
    var p = evT(e); cv.setPointerCapture(e.pointerId);
    var xa = S.loopA != null ? p.ph + (S.loopA - aud.currentTime) * p.P : null, xb = S.loopB != null ? p.ph + (S.loopB - aud.currentTime) * p.P : null;
    if (p.y < 28) {
      if (xa != null && Math.abs(p.x - xa) < 10) S.drag = { type: 'moveA' };
      else if (xb != null && Math.abs(p.x - xb) < 10) S.drag = { type: 'moveB' };
      else S.drag = { type: 'select', t0: p.t, t1: p.t, x0: p.x };
    } else { S.drag = { type: 'scrub' }; seek(p.t); }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!S.drag) return;
    var p = evT(e), d = S.drag;
    if (d.type === 'scrub') seek(p.t);
    else if (d.type === 'select') d.t1 = p.t;
    else if (d.type === 'moveA') { S.loopA = Math.min(p.t, (S.loopB != null ? S.loopB - 0.3 : p.t)); updateAB(); }
    else if (d.type === 'moveB') { S.loopB = Math.max(p.t, (S.loopA != null ? S.loopA + 0.3 : p.t)); updateAB(); }
  });
  function endDrag(e) {
    var d = S.drag; S.drag = null; if (!d) return;
    if (d.type === 'select') {
      if (Math.abs(d.t1 - d.t0) < 0.5) seek(d.t0);
      else { S.loopA = round3(Math.min(d.t0, d.t1)); S.loopB = round3(Math.max(d.t0, d.t1)); S.loopOn = true; updateAB(); toast('구간 반복을 켰어요 (A→B)'); }
    }
  }
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  /* ---------- 재생 / 시크 / A-B ---------- */
  function seek(t) {
    if (!S.song) return;
    t = clamp(t, 0, Math.max(0, aud.duration && isFinite(aud.duration) ? Math.min(aud.duration, duration()) : duration()));
    aud.currentTime = t; S.ended = false;
    G.syncTo(t);
  }
  function togglePlay() {
    if (!S.song) return;
    if (aud.paused) {
      if (aud.ended || aud.currentTime >= duration() - 0.05) seek(0);
      var p = aud.play(); if (p && p.catch) p.catch(function (e) { toast('재생할 수 없어요: ' + e.message); });
    } else aud.pause();
  }
  function setRate(r) {
    r = clamp(Math.round(r * 100) / 100, 0.5, 1);
    aud.playbackRate = r; setPitchKeep();
    $('rate').value = r; $('rateText').textContent = r.toFixed(2) + '×';
    document.querySelectorAll('.q[data-rate]').forEach(function (b) { b.classList.toggle('on', Math.abs(+b.dataset.rate - r) < 0.001); });
    scheduleLibSave();
  }
  function updateAB() {
    var t = 'A-B 없음', a = S.loopA, b = S.loopB;
    if (a != null && b != null) t = fmt(a) + ' ~ ' + fmt(b) + (S.loopOn ? ' 반복 중' : ' (꺼짐)');
    else if (a != null) t = 'A ' + fmt(a) + ' (B를 정해요)';
    $('abText').textContent = t;
  }
  function setPlayIcon() {
    var p = !aud.paused;
    $('btnPlay').textContent = p ? '⏸' : '▶'; $('btnPlay').setAttribute('aria-label', p ? '일시정지' : '재생');
  }
  aud.addEventListener('play', setPlayIcon); aud.addEventListener('pause', setPlayIcon);
  aud.addEventListener('ended', function () {
    setPlayIcon(); S.ended = true;
    if (G.on) showResult();
  });

  /* ---------- 게임 HUD ---------- */
  var judgeTimer = 0;
  G.onJudge = function (j) {
    var el = $('hudJudge');
    var txt = j.res === 'PERFECT' ? 'PERFECT! 🔥' : j.res === 'GOOD' ? 'GOOD 👍' : j.res === 'WRONG' ? '코드가 달라요 🤔' : 'MISS';
    if (j.res === 'PERFECT' && j.combo > 0 && j.combo % 10 === 0) txt = '콤보 ' + j.combo + '! 완벽해요! 🔥';
    else if (j.res !== 'MISS' && j.res !== 'WRONG' && j.combo > 0 && j.combo % 5 === 0) txt = '콤보 ' + j.combo + '!';
    el.textContent = txt; el.className = 'hud-judge ' + j.res.toLowerCase();
    void el.offsetWidth; el.classList.add('pop');
    clearTimeout(judgeTimer); judgeTimer = setTimeout(function () { el.textContent = ''; }, 1100);
  };
  G.onChange = function () {
    $('hudScore').textContent = G.score.toLocaleString('ko-KR');
    $('hudCombo').textContent = G.combo;
  };
  function showResult() {
    var tot = G.counts.PERFECT + G.counts.GOOD + G.counts.MISS;
    if (!tot) return;
    toast('🎉 끝! 점수 ' + G.score.toLocaleString('ko-KR') + ' · 최고 콤보 ' + G.maxCombo + ' · PERFECT ' + G.counts.PERFECT + ' / GOOD ' + G.counts.GOOD + ' / MISS ' + G.counts.MISS + ' · 등급 ' + G.grade(), 9000);
  }
  function setGame(on, quiet) {
    G.on = on; $('hud').hidden = !on; $('micTgl').hidden = !on; $('btnTap').hidden = !on;
    if ($('chkGame')) $('chkGame').checked = !!on;
    document.body.classList.toggle('game', on);
    if (on) { G.reset(); G.syncTo(aud.currentTime); G.onChange(); if (!quiet) toast('🎮 ⊓ 모양(다운 스트로크) 타이밍에 J · Enter · 🎸 치기! 를 눌러요'); }
    else { if ($('chkMic').checked) { $('chkMic').checked = false; G.disableMic(); } }
    scheduleLibSave();
  }
  function doTap() {
    if (!G.on) return;
    var b = $('btnTap'); b.classList.add('hit'); setTimeout(function () { b.classList.remove('hit'); }, 90);
    var r = G.hit(aud.currentTime, null);
    if (r === null && !aud.paused) { /* 노트가 없는 곳에서 친 것: 무시 */ }
  }

  /* ---------- 메인 루프 ---------- */
  function tick() {
    requestAnimationFrame(tick);
    if (!S.song) return;
    var t = aud.currentTime;
    if (S.loopOn && S.loopA != null && S.loopB != null && S.loopB > S.loopA && !aud.paused && t >= S.loopB) { seek(S.loopA); t = S.loopA; }
    var idx = segAt(t);
    if (idx !== S.curIdx) { S.curIdx = idx; renderFret(); renderCards(); highlightRow(); }
    G.update(t, aud.playbackRate);
    var d = duration();
    $('timeText').textContent = fmt(t) + ' / ' + fmt(d);
    if (!S.seeking) $('seek').value = d ? Math.round(clamp(t / d, 0, 1) * 1000) : 0;
    if (VM && VM.active) VM.frame(t); else drawTab(t);
  }

  /* ---------- 곡 불러오기 ---------- */
  function revokeOld() { if (urlToRevoke) { URL.revokeObjectURL(urlToRevoke); urlToRevoke = null; } }
  function setAudioSrc(url, own) {
    aud.pause(); aud.src = url; aud.load(); setRate(+$('rate').value || 1);
    if (own) { revokeOld(); urlToRevoke = url; }
  }
  function loadSong(obj, opts) {
    opts = opts || {};
    clearTimeout(libSaveTimer); S.libraryId = null; curBlob = null; curAudioMime = '';
    var song = normalizeSong(obj);
    S.song = song; S.kind = opts.kind || 'file'; S.shift = song.shift || 0; S.capo = song.capo || 0; S.autoCapo = false;
    S.loopA = S.loopB = null; S.loopOn = false; S.ended = false;
    if (opts.url) setAudioSrc(opts.url, !!opts.own);
    else if (opts.silent) {
      var sr = 8000, blob = AU.wavBlob(new Float32Array(Math.ceil(sr * (song.duration + 1))), sr);
      setAudioSrc(URL.createObjectURL(blob), true);
    }
    aud.currentTime = 0;
    rebuild();
    G.reset(); G.syncTo(0);
    document.querySelectorAll('.demo').forEach(function (b) { b.classList.toggle('on', opts.demoIdx === +b.dataset.demo); });
    S.demoIdx = opts.demoIdx != null ? opts.demoIdx : -1;
    setPlayIcon();
  }
  async function loadDemo(i) {
    var d = AU.DEMOS[i]; if (!d) return;
    toast('🎸 기타 소리를 만들고 있어요…', 1500);
    await new Promise(function (r) { setTimeout(r, 30); });
    var song = AU.buildDemoSong(d);
    if (!demoCache[i]) {
      var r = AU.renderSong(song, 22050);
      demoCache[i] = URL.createObjectURL(AU.wavBlob(r.samples, r.sampleRate));
    }
    loadSong(song, { url: demoCache[i], kind: 'demo', demoIdx: i });
  }

  /* ---------- v5: 영상 모드 진입 ---------- */
  function openVideoMode() {
    if (!S.song) { toast('먼저 데모 곡이나 노래를 불러와 주세요'); return; }
    if (VM && VM.enter) VM.enter();
  }
  /* 음원 업로드·녹음·내 연습곡 열기 직후 옵션이 켜져 있으면 영상 모드로 바로 들어가요 */
  function maybeAutoVideo() {
    if (!S.autoVideo || !VM || !VM.enter) return;
    setTimeout(function () {
      if (S.autoVideo && VM && !VM.active && S.song) VM.enter();
    }, 250);
  }

  /* ---------- 분석 진행 / 업로드 / 녹음 ---------- */
  var anaCancel = false;
  function openAna(title) {
    anaCancel = false; $('anaTitle').textContent = title; $('anaBar').style.width = '0%'; $('anaPct').textContent = '0%';
    $('anaMsg').textContent = '잠깐만요! 노래를 브라우저 안에서만 분석해요. (밖으로 보내지 않아요)'; $('anaMsg').classList.remove('err');
    $('anaCancel').hidden = false; $('anaClose').hidden = true;
    if (!$('anaDlg').open) $('anaDlg').showModal();
  }
  function anaProgress(p) { var v = Math.round(clamp(p, 0, 1) * 100); $('anaBar').style.width = v + '%'; $('anaPct').textContent = v + '%'; }
  function closeAna() { if ($('anaDlg').open) $('anaDlg').close(); }
  function anaError(msg) {
    $('anaTitle').textContent = '앗, 분석하지 못했어요'; $('anaMsg').textContent = msg; $('anaMsg').classList.add('err');
    $('anaCancel').hidden = true; $('anaClose').hidden = false;
  }
  function friendly(e) {
    var m = (e && e.message) || String(e);
    if (e && (e.name === 'EncodingError' || /decod/i.test(m))) return '이 파일을 읽을 수 없어요. MP3 · WAV · M4A · OGG 파일인지 확인해 주세요. (다른 형식은 MP3로 바꿔서 올려 주세요)';
    return m;
  }
  async function analyzeBuffer(buf, title, afterUrl) {
    var song = await AN.analyzeAudioBuffer(buf, { title: title, onProgress: anaProgress, isCancelled: function () { return anaCancel; } });
    return song;
  }
  async function handleAudioFile(file) {
    openAna('📁 ' + file.name + ' 분석 중…');
    try {
      var ab = await file.arrayBuffer();
      anaProgress(0.02);
      var buf = await AU.decodeArrayBuffer(ab);
      var title = file.name.replace(/\.[^.]+$/, '');
      var song = await analyzeBuffer(buf, title);
      closeAna();
      loadSong(song, { url: URL.createObjectURL(file), own: true, kind: 'file' });
      var msg = '✅ 코드 ' + song.chords.length + '개를 찾았어요!';
      if (!song._info.bpmCertain) msg += ' (박자는 확실하지 않아서 90BPM으로 두었어요)';
      await autosaveToLibrary(file, guessMime(file), msg);
      maybeAutoVideo();
    } catch (e) {
      if (e && e.message === 'cancelled') { closeAna(); toast('분석을 취소했어요.'); return; }
      anaError(friendly(e));
    }
  }
  async function handleRecordedBlob(blob, secs) {
    openAna('🎙️ 녹음 분석 중…');
    try {
      var ab = await blob.arrayBuffer();
      var buf = await AU.decodeArrayBuffer(ab);
      var song = await analyzeBuffer(buf, '내 녹음 ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }));
      var wav = AU.wavBlob(AU.toMono(buf), buf.sampleRate);
      closeAna();
      loadSong(song, { url: URL.createObjectURL(wav), own: true, kind: 'rec' });
      await autosaveToLibrary(wav, 'audio/wav', '✅ 녹음에서 코드 ' + song.chords.length + '개를 찾았어요! (MP3 업로드가 더 정확해요)');
      maybeAutoVideo();
    } catch (e) {
      if (e && e.message === 'cancelled') { closeAna(); return; }
      anaError(friendly(e));
    }
  }
  function handleJSONText(text, nameHint) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { toast('코드표 파일을 읽지 못했어요. 코드표 파일이 맞는지 확인해 주세요.', 5000); return false; }
    var song;
    try { song = normalizeSong(obj); } catch (e) { toast('불러올 수 없어요: ' + e.message, 5000); return false; }
    var keepAudio = S.song && S.kind !== 'silent' && S.kind !== 'none' && aud.duration && isFinite(aud.duration) && Math.abs(aud.duration - song.duration) < 2.5;
    if (!obj.title && nameHint) song.title = nameHint;
    clearTimeout(libSaveTimer); S.libraryId = null;
    var keepBlob = keepAudio ? curBlob : null, keepMime = keepAudio ? curAudioMime : '';
    if (keepAudio) {
      var kind = S.kind, di = S.demoIdx;
      S.song = song; S.shift = song.shift || 0; S.capo = song.capo || 0; S.autoCapo = false; S.loopA = S.loopB = null; S.loopOn = false;
      rebuild(); G.reset(); G.syncTo(aud.currentTime); S.kind = kind; S.demoIdx = di;
      autosaveToLibrary(keepBlob, keepMime, '✅ 코드표 파일을 열었어요 (지금 소리 파일에 맞춰서)');
    } else {
      loadSong(song, { silent: true, kind: 'silent' });
      autosaveToLibrary(null, '', '✅ 코드표 파일을 열었어요. 소리는 없이 타이머로 연습해요. (같은 노래 파일을 먼저 올린 뒤 코드표 파일을 열면 소리와 함께 나와요)');
    }
    return true;
  }
  function exportObj() {
    var s = S.song;
    return { title: s.title, bpm: Math.round(s.bpm * 100) / 100, key: s.key, capo: S.capo, duration: s.duration, chords: s.chords.map(function (c) { return { time: c.time, duration: c.duration, chord: c.chord, strum: c.strum }; }), shift: S.shift };
  }
  function exportJSON() {
    if (!S.song) return;
    var blob = new Blob([JSON.stringify(exportObj(), null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (S.song.title.replace(/[\\/:*?"<>|]/g, '_') || 'chords') + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('💾 코드표 파일을 저장했어요');
  }

  /* 녹음 */
  var rec = { stream: null, mr: null, chunks: [], ctx: null, an: null, start: 0, timer: 0, raf: 0, cancelled: false };
  function recReset() {
    $('recStart').hidden = false; $('recStop').hidden = true; $('recElapsed').textContent = '0:00'; $('recLeft').textContent = '3:00'; $('recLevel').style.width = '0%';
  }
  function recCleanup() {
    clearInterval(rec.timer); cancelAnimationFrame(rec.raf);
    if (rec.stream) rec.stream.getTracks().forEach(function (t) { t.stop(); });
    if (rec.ctx) { try { rec.ctx.close(); } catch (e) { } }
    rec.stream = rec.ctx = rec.an = rec.mr = null;
  }
  async function recStart() {
    var msg = $('recMsg');
    if (isFile || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      $('recFileMsg').hidden = false;
      msg.textContent = isFile ? '마이크는 "실행하기.bat"으로 열어 주세요.' : '이 브라우저에서는 녹음을 지원하지 않아요. MP3 파일을 올려 주세요.';
      return;
    }
    try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) {
      msg.textContent = (e && e.name === 'NotAllowedError') ? '마이크 권한이 꺼져 있어요. 주소창의 자물쇠에서 마이크를 허용하거나, MP3 파일을 올려 주세요.' : '마이크를 찾을 수 없어요. 연결을 확인하거나 MP3 파일을 올려 주세요.';
      return;
    }
    rec.chunks = []; rec.cancelled = false;
    var mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0];
    rec.mr = new MediaRecorder(rec.stream, mt ? { mimeType: mt } : undefined);
    rec.mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.mr.onstop = function () {
      var secs = (Date.now() - rec.start) / 1000, chunks = rec.chunks, type = rec.mr ? rec.mr.mimeType : 'audio/webm', cancelled = rec.cancelled;
      recCleanup(); recReset();
      if (cancelled) return;
      if (secs < 5) { msg.textContent = '앗, ' + secs.toFixed(1) + '초밖에 안 됐어요. 5초 이상 녹음해야 코드를 찾을 수 있어요. 다시 해 볼까요?'; return; }
      $('recDlg').close();
      handleRecordedBlob(new Blob(chunks, { type: type }), secs);
    };
    var Ctx = window.AudioContext || window.webkitAudioContext;
    rec.ctx = new Ctx(); rec.an = rec.ctx.createAnalyser(); rec.an.fftSize = 1024;
    rec.ctx.createMediaStreamSource(rec.stream).connect(rec.an);
    var td = new Float32Array(1024);
    var meter = function () {
      rec.raf = requestAnimationFrame(meter); rec.an.getFloatTimeDomainData(td);
      var s = 0; for (var i = 0; i < td.length; i++) s += td[i] * td[i];
      $('recLevel').style.width = clamp(Math.sqrt(s / td.length) * 450, 2, 100) + '%';
    };
    meter();
    rec.start = Date.now(); rec.mr.start(250);
    $('recStart').hidden = true; $('recStop').hidden = false; msg.textContent = '녹음 중… 노래를 틀거나 기타를 쳐서 들려주세요. (최소 5초)';
    rec.timer = setInterval(function () {
      var el = (Date.now() - rec.start) / 1000;
      $('recElapsed').textContent = fmt(el); $('recLeft').textContent = fmt(Math.max(0, 180 - el));
      if (el >= 180) rec.mr && rec.mr.state !== 'inactive' && rec.mr.stop();
    }, 200);
  }
  function recStopNow() { if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); }
  function recCancel() { rec.cancelled = true; if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); else recCleanup(); recReset(); if ($('recDlg').open) $('recDlg').close(); }

  /* ---------- 코드 편집 ---------- */
  function renderEditTable() {
    var tb = $('editTable'); if (!S.song || $('editPanel').hidden) return;
    var html = '<thead><tr><th>#</th><th>시작(초)</th><th>코드 (원래 키)</th><th>화면 표시</th><th>스트럼</th><th>동작</th></tr></thead><tbody>';
    S.song.chords.forEach(function (c, i) {
      var sg = S.segs[i];
      html += '<tr data-i="' + i + '"><td>' + (i + 1) + '</td>'
        + '<td><input type="number" step="0.1" min="0" class="ei t" value="' + c.time + '" aria-label="시작 시간"></td>'
        + '<td><input type="text" list="chordNames" class="ei n" value="' + esc(c.chord) + '" aria-label="코드 이름"></td>'
        + '<td class="shown">' + esc(sg ? sg.shape : '') + (sg && sg.sound !== sg.shape ? ' <small>(소리 ' + esc(sg.sound) + ')</small>' : '') + '</td>'
        + '<td><input type="text" class="ei s" value="' + esc(c.strum) + '" size="9" aria-label="스트럼 패턴"></td>'
        + '<td><button class="btn small go" aria-label="이 코드로 이동">▶</button><button class="btn small del" aria-label="삭제">🗑</button></td></tr>';
    });
    tb.innerHTML = html + '</tbody>';
    highlightRow();
  }
  function highlightRow() {
    var rows = $('editTable').querySelectorAll('tbody tr');
    rows.forEach(function (r) { r.classList.toggle('now', +r.dataset.i === S.curIdx); });
  }
  $('editTable').addEventListener('change', function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var i = +tr.dataset.i, c = S.song.chords[i], el = e.target;
    if (el.classList.contains('n')) {
      var p = C.parseChord(el.value);
      if (!p) { toast('코드 이름을 알 수 없어요 (예: C, Am, G7, Fmaj7)'); el.value = c.chord; return; }
      c.chord = p.known ? C.chordName(p.root, p.quality) : C.chordName(p.root, '');
    } else if (el.classList.contains('t')) {
      var v = Math.max(0, +el.value || 0);
      if (i === 0) v = 0;
      c.time = v; S.song.chords.sort(function (a, b) { return a.time - b.time; });
    } else if (el.classList.contains('s')) {
      var sv = el.value.toUpperCase().replace(/[^DU\-]/g, ''); c.strum = sv || 'DDUUDU';
    }
    fixDurations(S.song); rebuild();
  });
  $('editTable').addEventListener('click', function (e) {
    var tr = e.target.closest('tr'); if (!tr) return; var i = +tr.dataset.i;
    if (e.target.closest('.go')) seek(S.song.chords[i].time + 0.01);
    else if (e.target.closest('.del')) {
      if (S.song.chords.length <= 1) { toast('코드가 하나는 있어야 해요'); return; }
      S.song.chords.splice(i, 1); if (i === 0) S.song.chords[0].time = 0; fixDurations(S.song); rebuild();
    }
  });
  $('btnAddChord').addEventListener('click', function () {
    if (!S.song) return;
    var t = round3(aud.currentTime), i = segAt(t), c = S.song.chords[i];
    if (Math.abs(c.time - t) < 0.2) { toast('이 위치엔 이미 코드가 있어요. 재생 위치를 옮겨 보세요.'); return; }
    S.song.chords.splice(i + 1, 0, { time: t, duration: 0, chord: c.chord, strum: c.strum });
    fixDurations(S.song); rebuild(); toast('➕ ' + fmt(t) + '에 코드를 추가했어요. 이름을 바꿔 보세요.');
  });

  /* ---------- 코드 사전 ---------- */
  function buildDict() {
    $('dictCount').textContent = '· 총 ' + C.count + '종';
    var tabs = $('dictTabs'); tabs.innerHTML = '';
    C.QUALS.forEach(function (q, i) {
      var b = document.createElement('button'); b.className = 'btn q' + (i === 0 ? ' on' : ''); b.textContent = C.QUAL_LABEL[q]; b.dataset.q = q;
      b.addEventListener('click', function () { tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); showDict(q); });
      tabs.appendChild(b);
    });
    showDict('');
  }
  function showDict(q) {
    var g = $('dictGrid'), html = '';
    for (var r = 0; r < 12; r++) {
      var e = C.getChord(C.chordName(r, q), false), z = e.easy;
      html += '<div class="dcard"><div class="dname">' + esc(e.name) + '</div>' + diagramSVG(e, 'cur') + (z ? '<div class="dname small">약식 ' + esc(e.name) + '</div>' + diagramSVG(z, 'cur') : '') + '</div>';
    }
    g.innerHTML = html;
  }

  /* ---------- v4: 내 연습곡 저장소 (IndexedDB · 기기 안에서만 · 서버 전송 0건) ---------- */
  var libCache = [], libUI = { editing: null, confirmDel: null }, attachTargetId = null;
  var syncRunning = false, syncDebounce = 0;

  function guessMime(file) {
    if (file && file.type) return file.type;
    var n = ((file && file.name) || '').toLowerCase();
    if (/\.wav$/.test(n)) return 'audio/wav';
    if (/\.m4a$/.test(n)) return 'audio/mp4';
    if (/\.ogg$/.test(n)) return 'audio/ogg';
    return 'audio/mpeg';
  }
  function fmtBytes(n) {
    n = +n || 0;
    if (n <= 0) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }
  function fmtSaved(ts) {
    var d = new Date(+ts || Date.now()), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function libSay(msg, isErr) {
    var el = $('libMsg'); if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('err', !!isErr);
  }
  function syncSay(msg, isErr) {
    var el = $('syncState'); if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('err', !!isErr);
  }
  function currentSettings() {
    return {
      keyShift: S.shift, capo: S.capo, autoCapo: !!S.autoCapo, easyFingering: !!S.easy,
      playMode: G.on ? 'game' : 'normal', strumPreset: S.style,
      speed: Math.round((aud.playbackRate || 1) * 100) / 100
    };
  }

  /* 바꾼 코드·키·카포·주법·속도 등을 0.5초 뒤 자동 저장 (지금 열린 내 연습곡만) */
  function scheduleLibSave() {
    if (!S.libraryId || libRestoring) return;
    clearTimeout(libSaveTimer);
    libSaveTimer = setTimeout(function () {
      libSaveTimer = 0;
      if (!S.libraryId || !S.song) return;
      LIB.update(S.libraryId, { title: S.song.title, songData: exportObj(), settings: currentSettings() }).catch(function (e) {
        toast(e && e.friendly ? e.message : LIB.explainError(e), 8000);
      });
    }, 500);
  }

  /* 분석·녹음·JSON 완료 → 자동으로 내 연습곡에 저장 */
  async function autosaveToLibrary(blob, mime, extraToast) {
    clearTimeout(libSaveTimer); libSaveTimer = 0;
    if (!S.song) return null;
    var rec = {
      title: S.song.title,
      audioBlob: blob || null,
      audioMime: blob ? (mime || blob.type || 'audio/mpeg') : '',
      audioSize: blob ? (blob.size || 0) : 0,
      songData: exportObj(),
      settings: currentSettings()
    };
    try {
      var saved = await LIB.save(rec);
      S.libraryId = saved.id;
      curBlob = blob || null; curAudioMime = saved.audioMime || '';
      await refreshLibCount();
      toast((extraToast ? extraToast + ' · ' : '') + '💾 내 연습곡에 저장했어요!', 5200);
      return saved;
    } catch (e) {
      S.libraryId = null;
      toast(e && e.friendly ? e.message : LIB.explainError(e), 9000);
      return null;
    }
  }

  async function refreshLibCount() {
    try {
      var items = await LIB.list();
      $('libCount').textContent = String(items.length);
      $('btnLibrary').classList.toggle('has', items.length > 0);
      return items;
    } catch (e) {
      $('libCount').textContent = '0';
      return null;
    }
  }

  function libItemHTML(m) {
    var st = m.settings || {};
    var isCur = S.libraryId === m.id;
    var editing = libUI.editing === m.id;
    var confirming = libUI.confirmDel === m.id;
    var styleLabel = (STYLES[st.strumPreset] && STYLES[st.strumPreset].badge) || '스트로크';
    var setLine = '키 ' + ((st.keyShift > 0 ? '+' : '') + (st.keyShift || 0)) + ' · 카포 ' + (st.capo || 0)
      + ' · ' + styleLabel + ' · ' + (+st.speed || 1).toFixed(2) + '×'
      + (st.easyFingering === false ? ' · 정식 운지' : ' · 약식 운지')
      + (st.playMode === 'game' ? ' · 리듬 게임' : '');
    var nameHtml = editing
      ? '<input type="text" class="lib-title-input" id="libTitleInput" maxlength="80" value="' + esc(m.title) + '" aria-label="곡 제목" autocomplete="off">'
      : '<div class="lib-name">' + esc(m.title) + (isCur ? '<span class="lib-tag">지금 열림</span>' : '') + '</div>';
    var acts;
    if (editing) {
      acts = '<button class="btn accent small lib-save" type="button">저장</button><button class="btn small lib-cancel" type="button">취소</button>';
    } else if (confirming) {
      acts = '<span class="lib-confirm">정말 지울까요?<button class="btn small danger lib-del-yes" type="button">삭제</button><button class="btn small lib-del-no" type="button">취소</button></span>';
    } else {
      acts = '<button class="btn accent small lib-open" type="button">▶ 열기</button>'
        + (m.hasAudio ? '' : '<button class="btn small lib-audio" type="button" title="이 곡에 맞는 MP3 파일을 연결해요">🎵 MP3 연결</button>')
        + '<button class="btn small lib-share" type="button" title="코드표 파일을 카톡 등으로 보내요">📤 코드표 보내기</button>'
        + '<button class="btn small lib-rename" type="button">✏️ 제목 바꾸기</button>'
        + '<button class="btn small lib-del" type="button">🗑 삭제</button>';
    }
    return '<div class="lib-item' + (isCur ? ' cur' : '') + '" data-id="' + esc(m.id) + '">'
      + '<div class="lib-main">' + nameHtml
      + '<div class="lib-meta">BPM ' + Math.round(m.bpm || 0) + ' · 키 ' + esc(m.key || '-') + ' · 코드 ' + (m.chordCount || 0) + '개'
      + ' · ' + (m.hasAudio ? '🎵 ' + fmtBytes(m.audioSize) : '🔇 코드만 (음원 없음)') + ' · ' + fmtSaved(m.updatedAt || m.createdAt) + ' 저장</div>'
      + '<div class="lib-set">' + esc(setLine) + '</div>'
      + '</div><div class="lib-acts">' + acts + '</div></div>';
  }
  function renderLibList() {
    var listEl = $('libList');
    if (!libCache.length) {
      listEl.innerHTML = '<div class="lib-empty">아직 저장한 연습곡이 없어요.<br>🎵 <b>노래 파일 올리기</b> · 🎙️ <b>노래 들려주기</b> · 📂 <b>코드표 파일 열기</b> 를 하면 저절로 여기에 저장돼요!</div>';
      return;
    }
    listEl.innerHTML = libCache.map(libItemHTML).join('');
    if (libUI.editing) { var inp = $('libTitleInput'); if (inp) { inp.focus(); try { inp.select(); } catch (e) { } } }
  }
  async function refreshLibrary() {
    var note = $('libNote'); note.hidden = true;
    try { libCache = await LIB.list(); }
    catch (e) {
      libCache = [];
      $('libCount').textContent = '0';
      $('libSub').textContent = '';
      note.hidden = false; note.textContent = LIB.explainError(e);
      $('libList').innerHTML = '<div class="lib-empty">저장된 목록을 불러오지 못했어요.</div>';
      return;
    }
    $('libCount').textContent = String(libCache.length);
    $('btnLibrary').classList.toggle('has', libCache.length > 0);
    $('libSub').textContent = '· ' + libCache.length + '곡';
    renderLibList();
    updateStorage();
  }
  async function updateStorage() {
    var el = $('libStorage'); if (!el) return;
    el.textContent = '용량 확인 중…';
    var est = await LIB.estimateStorage();
    if (est.supported && est.quota) el.textContent = '이 앱이 쓰는 공간 약 ' + fmtBytes(est.usage) + ' · 브라우저 남은 공간 약 ' + fmtBytes(est.available);
    else el.textContent = '남은 저장 공간은 이 브라우저에서 볼 수 없어요';
  }

  function openLibrary() {
    libUI.editing = null; libUI.confirmDel = null;
    libSay('');
    loadSyncForm();
    refreshLibrary();
    var dlg = $('libDlg');
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
  }
  function closeLibrary() {
    var dlg = $('libDlg'); if (!dlg.open) return;
    libUI.editing = null; libUI.confirmDel = null;
    if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  }

  /* 저장해 둔 곡 열기 → 오디오 Blob + 코드 + 설정 그대로 복원 */
  async function openLibrarySong(id, keepOpen) {
    var rec;
    try { rec = await LIB.get(id); }
    catch (e) { var em = LIB.explainError(e); libSay(em, true); if (!$('libDlg').open) toast(em, 8000); return false; }
    if (!rec) { libSay('저장된 곡을 찾을 수 없어요. 목록을 새로 고쳐요.', true); refreshLibrary(); return false; }
    clearTimeout(libSaveTimer); libSaveTimer = 0;
    libRestoring = true;
    try {
      var sd = rec.songData;
      if (!sd || !Array.isArray(sd.chords) || !sd.chords.length) throw new Error('저장된 코드 정보가 없어요.');
      if (rec.audioBlob) loadSong(sd, { url: URL.createObjectURL(rec.audioBlob), own: true, kind: 'file' });
      else loadSong(sd, { silent: true, kind: 'silent' });
      S.song.title = rec.title || S.song.title;
      var st = rec.settings || {};
      S.shift = clamp(parseInt(st.keyShift, 10) || 0, -6, 6);
      S.capo = clamp(parseInt(st.capo, 10) || 0, 0, 7);
      S.autoCapo = !!st.autoCapo;
      S.easy = st.easyFingering !== false;
      S.style = STYLES[st.strumPreset] ? st.strumPreset : 'strum';
      setRate(isFinite(+st.speed) ? +st.speed : 1);
      rebuild();
      setGame(st.playMode === 'game', true);
      S.libraryId = rec.id;
      curBlob = rec.audioBlob || null; curAudioMime = rec.audioMime || '';
      aud.currentTime = 0;
    } catch (e) {
      libRestoring = false;
      var msg = '열지 못했어요: ' + ((e && e.message) || e);
      libSay(msg, true); toast(msg, 7000);
      return false;
    }
    libRestoring = false;
    if (!keepOpen) { closeLibrary(); toast('💾 「' + rec.title + '」을(를) 열었어요 — 저장해 둔 설정 그대로 불러왔어요!', 4200); maybeAutoVideo(); }
    else { await refreshLibrary(); libSay('💾 「' + rec.title + '」을(를) 다시 불러왔어요.'); }
    return true;
  }

  async function renameLibrarySong(id, name) {
    name = String(name || '').trim().slice(0, 80);
    if (!name) { libSay('제목을 입력해 주세요.', true); return; }
    try {
      await LIB.update(id, { title: name });
      if (S.libraryId === id && S.song) { S.song.title = name; updateStaticUI(); }
      libUI.editing = null;
      await refreshLibrary();
      libSay('✏️ 제목을 「' + name + '」으로 바꿨어요.');
    } catch (e) { libSay(LIB.explainError(e), true); }
  }
  async function deleteLibrarySong(id) {
    var hit = libCache.filter(function (m) { return m.id === id; })[0];
    var name = (hit && hit.title) || '곡';
    try {
      await LIB.remove(id);
      if (S.libraryId === id) { S.libraryId = null; clearTimeout(libSaveTimer); libSaveTimer = 0; }
      libUI.confirmDel = null;
      await refreshLibrary();
      libSay('🗑 「' + name + '」을(를) 내 연습곡에서 지웠어요.');
    } catch (e) { libSay(LIB.explainError(e), true); }
  }

  function downloadBlob(blob, filename) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename || 'chords.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }
  /* 공유(JSON): 카톡 파일 공유(Web Share) → 안 되면 JSON 파일 저장으로 내려와요 */
  async function shareSongJSON(id) {
    var rec;
    try { rec = await LIB.get(id); } catch (e) { libSay(LIB.explainError(e), true); return; }
    if (!rec || !rec.songData) { libSay('공유할 곡 정보를 찾지 못했어요.', true); return; }
    var sd = rec.songData;
    var obj = {
      title: rec.title, bpm: Math.round(sd.bpm * 100) / 100, key: sd.key, capo: sd.capo,
      duration: sd.duration, chords: sd.chords, shift: sd.shift, settings: rec.settings
    };
    var fname = (String(rec.title || 'chords').replace(/[\\/:*?"<>|]/g, '_') || 'chords') + '.json';
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], fname, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: rec.title, text: '아라유 기타 선생 코드 파일 (' + rec.title + ')' });
        libSay('📤 「' + rec.title + '」 코드 파일을 공유했어요!');
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        /* 공유 창을 못 열면 파일 저장으로 넘어가요 */
      }
    }
    downloadBlob(blob, fname);
    libSay('📤 「' + rec.title + '」 코드표 파일을 저장했어요. 카카오톡 등으로 보내면 친구가 「📂 코드표 파일 열기」로 열 수 있어요!');
  }

  /* 코드만 있는 곡(다른 기기에서 받은 곡)에 MP3 한 번 연결하기 */
  async function attachAudioToSong(id, file) {
    libSay('🎵 MP3를 확인하는 중…');
    try {
      var ab = await file.arrayBuffer();
      var buf = await AU.decodeArrayBuffer(ab);
      var full = await LIB.get(id);
      if (!full) { libSay('저장된 곡을 찾지 못했어요.', true); return; }
      var dur = +full.songData.duration || 0;
      if (isFinite(buf.duration) && dur > 0 && Math.abs(buf.duration - dur) > 2.5) {
        libSay('🎵 이 MP3는 길이가 달라서 연결하지 않았어요. (저장된 곡 ' + fmt(dur) + ' · MP3 ' + fmt(buf.duration) + ') 길이가 맞는 파일을 골라 주세요.', true);
        return;
      }
      await LIB.update(id, { audioBlob: file, audioMime: guessMime(file) });
      if (S.libraryId === id) await openLibrarySong(id, true); else await refreshLibrary();
      libSay('🎵 MP3를 연결했어요! 이제 소리와 함께 연습할 수 있어요.');
    } catch (e) {
      libSay('🎵 MP3를 연결하지 못했어요: ' + ((e && e.message) || e), true);
    }
  }

  /* ---------- v4: 가족 방 코드 자동 동기화 (코드·설정만, 음원 X) ---------- */
  function loadSyncForm() {
    var cfg = SY.getConfig(); /* v6: url이 비어 있으면 SY.getConfig()가 기본 주소(arayu_guitar_v1)를 돌려줘요 */
    if ($('syncRoom')) $('syncRoom').value = cfg.room || '';
    if ($('syncUrl')) $('syncUrl').value = cfg.url || SY.DEFAULT_URL || '';
    updateSyncHint();
  }
  function updateSyncHint() {
    var el = $('syncState'); if (!el) return;
    var cfg = SY.getConfig();
    if (!SY.isConfigured()) { el.textContent = '아직 설정 전이에요. 방 코드를 넣으면 저절로 주고받아요.'; el.classList.remove('err'); return; }
    var last = SY.getLastSync();
    el.textContent = '가족 방 「' + cfg.room + '」 연결됨' + (last ? ' · 마지막으로 주고받은 때 ' + fmtSaved(last) : '');
    el.classList.remove('err');
  }
  async function runSync(opts) {
    opts = opts || {};
    var vr = SY.validateRoom($('syncRoom').value), vu = SY.validateUrl($('syncUrl').value);
    if (!vr.ok) { syncSay(vr.error, true); return { ok: false, error: vr.error }; }
    if (!vu.ok) { syncSay(vu.error, true); return { ok: false, error: vu.error }; }
    var saved = SY.setConfig(vr.room, vu.url);
    if (!saved.ok) { syncSay(saved.error, true); return saved; }
    if (syncRunning) return { ok: false, error: '이미 주고받는 중이에요' };
    syncRunning = true;
    syncSay('🔄 가족 방과 주고받는 중…');
    try {
      var r = await SY.syncNow();
      if (!r.ok) { syncSay(r.error || '가족 방과 주고받지 못했어요.', true); return r; }
      await refreshLibrary();
      var msg = (r.pulled > 0 || r.pushed > 0)
        ? '🔄 주고받기 완료 — 올림 ' + r.pushed + '곡 · 받음 ' + r.pulled + '곡'
        : '🔄 이미 최신이에요 — 바뀐 곡이 없어요';
      if (r.pulled > 0) {
        if (S.libraryId && r.updatedIds && r.updatedIds.indexOf(S.libraryId) >= 0) await openLibrarySong(S.libraryId, true);
        var notice = '다른 기기에서 코드만 불러왔어요 — 음원이 필요하면 MP3를 한 번 연결해 주세요';
        syncSay(msg + ' · ' + notice);
        libSay('📥 ' + notice);
        if (!$('libDlg').open) toast('📥 ' + notice, 8000);
      } else syncSay(msg);
      return r;
    } catch (e) {
      var em = SY.explainError(e); syncSay(em, true); return { ok: false, error: em };
    } finally { syncRunning = false; }
  }
  function onSyncFieldInput() {
    clearTimeout(syncDebounce);
    syncDebounce = setTimeout(function () {
      var vr = SY.validateRoom($('syncRoom').value), vu = SY.validateUrl($('syncUrl').value);
      if (!vr.ok || !vu.ok) return; /* 다 채워지면 저절로 동기화해요 */
      var saved = SY.setConfig(vr.room, vu.url); if (!saved.ok) return;
      if (!syncRunning) runSync({ quiet: true, auto: true });
    }, 1200);
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind() {
    document.querySelectorAll('.demo').forEach(function (b) { b.addEventListener('click', function () { loadDemo(+b.dataset.demo); }); });
    $('btnUpload').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) handleAudioFile(f); });
    $('btnLoadJson').addEventListener('click', function () { $('jsonInput').click(); });
    $('jsonInput').addEventListener('change', function (e) {
      var f = e.target.files[0]; e.target.value = ''; if (!f) return;
      f.text().then(function (t) { handleJSONText(t, f.name.replace(/\.json$/i, '')); });
    });
    $('btnExport').addEventListener('click', exportJSON);
    $('btnRec').addEventListener('click', function () {
      $('recFileMsg').hidden = !isFile; $('recMsg').textContent = '아래 버튼을 누르고 노래를 들려주세요.'; recReset(); $('recDlg').showModal();
    });
    $('recStart').addEventListener('click', recStart); $('recStop').addEventListener('click', recStopNow); $('recCancel').addEventListener('click', recCancel);
    $('recDlg').addEventListener('cancel', function () { recCancel(); });
    $('anaCancel').addEventListener('click', function () { anaCancel = true; });
    $('anaClose').addEventListener('click', closeAna);
    $('btnDict').addEventListener('click', function () { $('dictDlg').showModal(); });
    $('dictClose').addEventListener('click', function () { $('dictDlg').close(); });
    $('btnHelp').addEventListener('click', function () { $('helpDlg').showModal(); });
    $('helpClose').addEventListener('click', function () { $('helpDlg').close(); });

    $('btnPlay').addEventListener('click', togglePlay);
    $('seek').addEventListener('input', function () { S.seeking = true; seek(+this.value / 1000 * duration()); });
    $('seek').addEventListener('change', function () { S.seeking = false; });
    document.querySelectorAll('.q[data-rate]').forEach(function (b) { b.addEventListener('click', function () { setRate(+b.dataset.rate); }); });
    $('rate').addEventListener('input', function () { setRate(+this.value); });
    $('keyDown').addEventListener('click', function () { if (!S.song) return; S.shift = clamp(S.shift - 1, -6, 6); rebuild(); });
    $('keyUp').addEventListener('click', function () { if (!S.song) return; S.shift = clamp(S.shift + 1, -6, 6); rebuild(); });
    var sel = $('capoSel'); for (var i = 0; i <= 7; i++) { var o = document.createElement('option'); o.value = i; o.textContent = i === 0 ? '카포 없음' : i + '프렛'; sel.appendChild(o); }
    sel.addEventListener('change', function () { S.capo = +this.value; S.autoCapo = false; if (S.song) rebuild(); });
    $('btnCapoRec').addEventListener('click', function () { if (!S.song) return; S.capo = S.rec.capo; S.autoCapo = false; rebuild(); toast('💡 ' + C.capoMessage(S.rec.capo, S.song.key, S.shift)); });
    $('chkAutoCapo').addEventListener('change', function () { S.autoCapo = this.checked; if (S.song) rebuild(); });
    $('btnA').addEventListener('click', function () { if (!S.song) return; S.loopA = round3(aud.currentTime); if (S.loopB != null && S.loopB <= S.loopA) S.loopB = null; S.loopOn = S.loopB != null; updateAB(); });
    $('btnB').addEventListener('click', function () {
      if (!S.song) return; var t = round3(aud.currentTime);
      if (S.loopA == null) S.loopA = 0;
      if (t <= S.loopA) { S.loopB = S.loopA; S.loopA = t; } else S.loopB = t;
      S.loopOn = true; updateAB();
    });
    $('btnAB').addEventListener('click', function () { S.loopA = S.loopB = null; S.loopOn = false; updateAB(); });
    $('chkEasy').addEventListener('change', function () { S.easy = this.checked; if (S.song) rebuild(); });
    document.querySelectorAll('.style, .preset').forEach(function (b) { b.addEventListener('click', function () { if (S.style === b.dataset.style) { updateStyleUI(); return; } setStyle(b.dataset.style); }); });
    $('btnFlip').addEventListener('click', function () { S.flip = !S.flip; $('btnFlip').textContent = S.flip ? '↕ 지판 뒤집기 (뒤집힘)' : '↕ 지판 뒤집기'; renderFret(); });
    $('chkGame').addEventListener('change', function () { setGame(this.checked); });
    $('chkMic').addEventListener('change', async function () {
      var box = this;
      if (box.checked) {
        var ok = await G.enableMic(function () { return aud.currentTime; });
        if (!ok) { box.checked = false; banner('🎤 ' + G.micError); toast('마이크를 쓸 수 없어요. 박자 판정으로 계속해요!', 4500); }
        else toast('🎤 마이크 판정 ON! 이어폰으로 노래를 들으면 더 정확해요.', 4500);
      } else G.disableMic();
    });
    $('btnTap').addEventListener('pointerdown', function (e) { e.preventDefault(); doTap(); });
    $('btnEdit').addEventListener('click', function () { var p = $('editPanel'); p.hidden = !p.hidden; $('btnEdit').classList.toggle('on', !p.hidden); renderEditTable(); });
    $('btnCloseEdit').addEventListener('click', function () { $('editPanel').hidden = true; $('btnEdit').classList.remove('on'); });
    $('zoomIn').addEventListener('click', function () { S.zoom = clamp(S.zoom * 1.25, 0.5, 2.4); });
    $('zoomOut').addEventListener('click', function () { S.zoom = clamp(S.zoom / 1.25, 0.5, 2.4); });

    /* v4: 내 연습곡 모달 + 가족 방 동기화 */
    $('btnLibrary').addEventListener('click', openLibrary);
    $('libClose').addEventListener('click', closeLibrary);
    /* v5: 영상 모드 버튼 + 바로 보기 옵션 */
    if ($('btnVideo')) $('btnVideo').addEventListener('click', openVideoMode);
    if ($('btnVideoCtl')) $('btnVideoCtl').addEventListener('click', openVideoMode);
    if ($('chkAutoVideo')) $('chkAutoVideo').addEventListener('change', function () { S.autoVideo = this.checked; });
    $('libDlg').addEventListener('close', function () { libUI.editing = null; libUI.confirmDel = null; });
    $('libDlg').addEventListener('click', function (e) {
      if (e.target !== this) return;
      var r = this.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeLibrary();
    });
    $('libList').addEventListener('click', function (e) {
      var item = e.target.closest('.lib-item'); if (!item) return;
      var id = item.dataset.id, t = e.target;
      if (t.closest('.lib-open')) openLibrarySong(id);
      else if (t.closest('.lib-rename')) { libUI.editing = id; libUI.confirmDel = null; renderLibList(); }
      else if (t.closest('.lib-save')) renameLibrarySong(id, $('libTitleInput') ? $('libTitleInput').value : '');
      else if (t.closest('.lib-cancel')) { libUI.editing = null; renderLibList(); }
      else if (t.closest('.lib-del')) { libUI.confirmDel = id; libUI.editing = null; renderLibList(); }
      else if (t.closest('.lib-del-no')) { libUI.confirmDel = null; renderLibList(); }
      else if (t.closest('.lib-del-yes')) deleteLibrarySong(id);
      else if (t.closest('.lib-share')) shareSongJSON(id);
      else if (t.closest('.lib-audio')) { attachTargetId = id; $('libAudioInput').click(); }
    });
    $('libList').addEventListener('keydown', function (e) {
      if (!e.target.classList.contains('lib-title-input')) return;
      var item = e.target.closest('.lib-item'); var id = item && item.dataset.id;
      if (e.key === 'Enter') { e.preventDefault(); if (id) renameLibrarySong(id, e.target.value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); libUI.editing = null; renderLibList(); }
    });
    $('libAudioInput').addEventListener('change', function (e) {
      var f = e.target.files[0]; e.target.value = ''; if (f && attachTargetId) attachAudioToSong(attachTargetId, f);
    });
    $('syncNow').addEventListener('click', function () { runSync({}); });
    $('syncRoom').addEventListener('input', onSyncFieldInput);
    $('syncUrl').addEventListener('input', onSyncFieldInput);

    document.addEventListener('keydown', function (e) {
      var tg = e.target, tag = tg && tg.tagName, typ = tg && tg.type;
      var typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && typ !== 'range' && typ !== 'checkbox' && typ !== 'button') || (tg && tg.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); }
      else if (G.on && (e.code === 'KeyJ' || e.code === 'KeyF' || (e.code === 'Enter' && tag !== 'BUTTON'))) { e.preventDefault(); if (!e.repeat) doTap(); }
      else if (e.code === 'ArrowLeft' && tag !== 'INPUT') { seek(aud.currentTime - 5); }
      else if (e.code === 'ArrowRight' && tag !== 'INPUT') { seek(aud.currentTime + 5); }
    });
    document.addEventListener('keyup', function (e) { if (e.code === 'Space' && !/^(TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.target.tagName === 'INPUT' && e.target.type === 'text')) e.preventDefault(); });

    var drop = $('drop'), dc = 0;
    window.addEventListener('dragenter', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'Files') >= 0) { dc++; drop.hidden = false; } });
    window.addEventListener('dragleave', function () { dc = Math.max(0, dc - 1); if (!dc) drop.hidden = true; });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      e.preventDefault(); dc = 0; drop.hidden = true;
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      if (/\.json$/i.test(f.name)) f.text().then(function (t) { handleJSONText(t, f.name.replace(/\.json$/i, '')); });
      else handleAudioFile(f);
    });
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { renderFret(); }, 120); });
  }

  /* ---------- 시작 ---------- */
  var dl = $('chordNames'); C.allNames().forEach(function (n) { var o = document.createElement('option'); o.value = n; dl.appendChild(o); });
  chkGame.checked = false; chkMic.checked = false; chkAutoCapo.checked = false; chkEasy.checked = true;
  bind(); buildDict(); setRate(1); refreshLibCount(); loadSyncForm();
  /* v5: 영상 모드 초기화 (무대·타브 캔버스, 오버레이 버튼) */
  if (VM && VM.init) VM.init({
    getS: function () { return S; },
    getAudio: function () { return aud; },
    getGame: function () { return G; },
    drawTabTo: function (cvEl, ctx, t) { drawTabCore(ctx, cvEl, cvEl.clientWidth, cvEl.clientHeight, t); },
    cardHTML: cardHTML,
    setStyle: setStyle,
    setCapo: function (n) { S.capo = clamp(+n || 0, 0, 7); S.autoCapo = false; if (S.song) rebuild(); },
    togglePlay: togglePlay,
    setRate: setRate,
    setGame: function (on) { setGame(!!on); },
    toast: toast,
    hideToast: hideToast,
    STYLES: STYLES
  });
  if (isFile) banner('📂 index.html을 직접 열었어요. 데모 · 파일 올리기 · 코드 편집은 되지만, 마이크는 "실행하기.bat"으로 열어 주세요.', true);
  requestAnimationFrame(tick);
  loadDemo(0);
  /* 가족 방 동기화가 설정돼 있으면 앱을 열 때 저절로 받아와요 */
  if (SY && SY.isConfigured()) setTimeout(function () { runSync({ quiet: true, auto: true }); }, 900);

  window.AraApp = { S: S, aud: aud, exportObj: exportObj, handleJSONText: handleJSONText, loadDemo: loadDemo, rebuild: rebuild, seek: seek, setRate: setRate, setStyle: setStyle, setCapo: function (n) { S.capo = clamp(+n || 0, 0, 7); S.autoCapo = false; if (S.song) rebuild(); }, STYLES: STYLES, cardHTML: cardHTML, diagramSVG: diagramSVG, toast: toast, hideToast: hideToast, openVideoMode: openVideoMode, handleAudioFile: handleAudioFile, handleRecordedBlob: handleRecordedBlob, segAt: segAt, setGame: setGame, doTap: doTap, togglePlay: togglePlay, openLibrary: openLibrary, openLibrarySong: openLibrarySong, autosaveToLibrary: autosaveToLibrary, refreshLibrary: refreshLibrary, runSync: runSync, currentSettings: currentSettings, shareSongJSON: shareSongJSON, scheduleLibSave: scheduleLibSave };
})();



