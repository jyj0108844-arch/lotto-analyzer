/* 아라유 기타 선생 - v5: 16:9 가로 영상 모드 + 통기타 위 2D 양손 애니메이션 (Canvas 2D, 외부 라이브러리 0)
 * v7: 세로 화면에서 항상 보이는 버튼 바 · 「🔄 가로로 크게 보기」를 누르면 화면 회전이 안 되는 폰에서도 CSS 90° 회전으로 꽉 채움 · 안내 토스트 중복 제거 */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var C = Ara.Chords;

  var FC = { 1: '#ffe600', 2: '#ff9a3c', 3: '#4fe3a1', 4: '#6db8ff' };
  var STYLE_CYCLE = ['strum', 'easy4', 'arp'];
  var RATE_CYCLE = [0.5, 0.75, 0.9, 1];

  var VM = { active: false };
  var api = null, el = {}, geo = null, bg = null, dpr = 1;
  var stageCv = null, sctx = null, tabCv = null, tctx = null;
  var vmT = 0, lastNow = 0;
  var last = { seg: null, nxt: null, idx: -9, capo: -1, style: '', song: null };
  var ovlTimer = 0, ovlShown = false;
  var LH = { cur: null, anim: null, entry: null };
  var RH = { y: 0, inited: false, lastNow: 0, lastDir: 'D' };
  var lastRate = -1, lastGameOn = null;
  var forcedRot = false; /* v7: 화면 회전 잠금·iOS 등으로 가로 고정이 안 될 때 CSS 90° 회전 중인지 */

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function rateLabel(r) { return (Math.round(r * 100) / 100).toFixed(2).replace(/0$/, '') + '×'; }
  function rr(c, x, y, w, h, r) {
    var tl, tr, br, bl;
    if (Array.isArray(r)) { tl = r[0]; tr = r[1]; br = r[2]; bl = r[3]; } else tl = tr = br = bl = r || 0;
    c.beginPath();
    c.moveTo(x + tl, y); c.lineTo(x + w - tr, y); c.quadraticCurveTo(x + w, y, x + w, y + tr);
    c.lineTo(x + w, y + h - br); c.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    c.lineTo(x + bl, y + h); c.quadraticCurveTo(x, y + h, x, y + h - bl);
    c.lineTo(x, y + tl); c.quadraticCurveTo(x, y, x + tl, y);
    c.closePath();
  }

  /* ---------- 초기화 / 진입 / 나가기 ---------- */
  function init(apiObj) {
    api = apiObj;
    ['videoMode', 'vmStage', 'vmTab', 'vmCur', 'vmNext', 'vmCapo', 'vmStyle', 'vmTopBar', 'vmExit', 'vmPlay', 'vmStyleBtn',
      'vmRateBtn', 'vmCapoBtn', 'vmGameBtn', 'vmTitle', 'vmHud',
      'vmPbarTop', 'vmPbarBottom', 'vmRotateTop', 'vmPlayBig', 'vmExitBig', 'vmStyleBig', 'vmRateBig', 'vmCapoBig', 'vmGameBig', 'vmRotBtn'
    ].forEach(function (id) { el[id] = document.getElementById(id); });
    stageCv = el.vmStage; sctx = stageCv.getContext('2d');
    tabCv = el.vmTab; tctx = tabCv.getContext('2d');

    el.vmExit.addEventListener('click', function (e) { e.stopPropagation(); exit(); });
    el.vmPlay.addEventListener('click', function (e) { e.stopPropagation(); api.togglePlay(); });
    el.vmStyleBtn.addEventListener('click', function (e) { e.stopPropagation(); cycleStyle(); });
    el.vmRateBtn.addEventListener('click', function (e) { e.stopPropagation(); cycleRate(); });
    el.vmCapoBtn.addEventListener('click', function (e) { e.stopPropagation(); cycleCapo(); });
    el.vmGameBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleGame(); });
    /* v7: 세로 화면 위·아래 버튼 바 + 가로로 강제 회전 */
    if (el.vmRotateTop) el.vmRotateTop.addEventListener('click', function (e) { e.stopPropagation(); goLandscape(); });
    if (el.vmRotBtn) el.vmRotBtn.addEventListener('click', function (e) { e.stopPropagation(); leaveForcedRotate(); });
    if (el.vmPlayBig) el.vmPlayBig.addEventListener('click', function (e) { e.stopPropagation(); api.togglePlay(); });
    if (el.vmExitBig) el.vmExitBig.addEventListener('click', function (e) { e.stopPropagation(); exit(); });
    if (el.vmStyleBig) el.vmStyleBig.addEventListener('click', function (e) { e.stopPropagation(); cycleStyle(); });
    if (el.vmRateBig) el.vmRateBig.addEventListener('click', function (e) { e.stopPropagation(); cycleRate(); });
    if (el.vmCapoBig) el.vmCapoBig.addEventListener('click', function (e) { e.stopPropagation(); cycleCapo(); });
    if (el.vmGameBig) el.vmGameBig.addEventListener('click', function (e) { e.stopPropagation(); toggleGame(); });
    el.videoMode.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      if (forcedRot) { toggleOverlay(); return; }
      try { if (root.matchMedia && root.matchMedia('(orientation: portrait)').matches) return; } catch (err) { }
      toggleOverlay();
    });
    var aud = api.getAudio();
    aud.addEventListener('play', updatePlayBtn);
    aud.addEventListener('pause', updatePlayBtn);
    aud.addEventListener('ended', updatePlayBtn);
    document.addEventListener('keydown', function (e) {
      if (!VM.active) return;
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); exit(); }
    });
    root.addEventListener('resize', onViewportChange);
    root.addEventListener('orientationchange', onViewportChange);
  }

  /* ---------- v7: 가로로 강제 회전 / 세로로 되돌리기 ---------- */
  function isPortrait() {
    try { return !!(root.matchMedia && root.matchMedia('(orientation: portrait)').matches); } catch (e) { return false; }
  }
  function setForcedRotate(on) {
    if (!VM.active) return;
    forcedRot = !!on;
    el.videoMode.classList.toggle('rot', forcedRot);
    geo = null;
    try { root.scrollTo(0, 0); } catch (e) { }
  }
  /* 「🔄 가로로 크게 보기」: (1) 전체화면 + 화면 가로 고정을 시도하고, (2) 안 되면(회전 잠금·iOS 등) CSS 90° 회전 */
  function goLandscape() {
    if (!VM.active) return;
    var rootEl = document.documentElement;
    var fs = null;
    try {
      if (!document.fullscreenElement && rootEl.requestFullscreen) fs = rootEl.requestFullscreen({ navigationUI: 'hide' });
    } catch (e) { fs = null; }
    Promise.resolve(fs).catch(function () { return null; }).then(function () {
      var lock = null;
      try {
        if (!forcedRot && root.screen && screen.orientation && typeof screen.orientation.lock === 'function') lock = screen.orientation.lock('landscape');
      } catch (e) { lock = null; }
      return Promise.resolve(lock).catch(function () { return null; });
    }).then(function () {
      setTimeout(function () {
        if (!VM.active) return;
        if (isPortrait()) setForcedRotate(true); /* 화면이 실제로 가로로 안 돌아갔으면 CSS 로 90° 회전 */
        showOverlay();
      }, 260);
    });
  }
  /* 「🔄 세로로 보기」: 강제 회전을 풀고 세로 화면 버튼 바로 돌아가요 */
  function leaveForcedRotate() {
    if (!VM.active) return;
    setForcedRotate(false);
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) { }
    try { if (root.screen && screen.orientation && typeof screen.orientation.unlock === 'function') screen.orientation.unlock(); } catch (e) { }
    hideOverlay();
  }
  function onViewportChange() {
    if (!VM.active) return;
    geo = null;
    /* 진짜로 폰이 가로로 돌아갔으면 CSS 회전은 풀고 네이티브 가로 화면으로 */
    if (forcedRot && !isPortrait()) { forcedRot = false; el.videoMode.classList.remove('rot'); }
  }

  function showOverlay() {
    el.videoMode.classList.add('ovl');
    ovlShown = true;
    clearTimeout(ovlTimer);
    ovlTimer = setTimeout(hideOverlay, 3000);
  }
  function hideOverlay() {
    el.videoMode.classList.remove('ovl');
    ovlShown = false;
    clearTimeout(ovlTimer);
  }
  function toggleOverlay() { if (ovlShown) hideOverlay(); else showOverlay(); }

  function updatePlayBtn() {
    var aud = api.getAudio();
    var txt = aud.paused ? '▶ 재생' : '⏸ 일시정지';
    el.vmPlay.textContent = txt;
    if (el.vmPlayBig) el.vmPlayBig.textContent = txt;
  }
  function updateStyleBtn() {
    var S = api.getS();
    var st = api.STYLES[S.style] || api.STYLES.strum;
    var txt = '🎸 주법: ' + st.badge + ' ▸';
    el.vmStyleBtn.textContent = txt;
    if (el.vmStyleBig) el.vmStyleBig.textContent = txt;
  }
  function cycleStyle() {
    var S = api.getS();
    var i = STYLE_CYCLE.indexOf(S.style);
    api.setStyle(STYLE_CYCLE[(i + 1) % STYLE_CYCLE.length]);
    updateStyleBtn();
  }
  function cycleRate() {
    var cur = api.getAudio().playbackRate || 1, next = RATE_CYCLE[0];
    for (var i = 0; i < RATE_CYCLE.length; i++) { if (RATE_CYCLE[i] > cur + 0.001) { next = RATE_CYCLE[i]; break; } }
    api.setRate(next);
  }
  function cycleCapo() {
    var S = api.getS();
    api.setCapo((S.capo + 1) % 8);
  }
  function toggleGame() {
    var G = api.getGame();
    api.setGame(!G.on);
  }

  function enter() {
    var S = api.getS();
    if (!S.song) { api.toast('먼저 데모 곡이나 노래를 불러와 주세요'); return; }
    if (VM.active) return;
    VM.active = true;
    el.videoMode.hidden = false;
    document.body.classList.add('video-on');
    geo = null; bg = null;
    last = { seg: null, nxt: null, idx: -9, capo: -1, style: '', song: null };
    LH = { cur: null, anim: null, entry: null };
    RH.inited = false; RH.lastDir = 'D';
    lastRate = -1; lastGameOn = null;
    forcedRot = false; el.videoMode.classList.remove('rot');
    vmT = api.getAudio().currentTime; lastNow = performance.now();
    updatePlayBtn();
    updateStyleBtn();
    /* v7: 전역 안내 토스트(이전 화면의 토스트)를 숨겨서 기타 지판 위에 겹치지 않게 */
    try { if (api.hideToast) api.hideToast(); else { var tt = document.getElementById('toast'); if (tt) tt.hidden = true; } } catch (e) { }
    showOverlay();
  }

  function exit() {
    if (!VM.active) return;
    VM.active = false;
    el.videoMode.hidden = true;
    document.body.classList.remove('video-on');
    clearTimeout(ovlTimer); ovlShown = false;
    el.videoMode.classList.remove('ovl');
    forcedRot = false; el.videoMode.classList.remove('rot');
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    } catch (e) { }
    try {
      if (root.screen && screen.orientation && typeof screen.orientation.unlock === 'function') screen.orientation.unlock();
    } catch (e) { }
  }

  /* ---------- 무대 좌표 계산 ---------- */
  function computeGeo(w, h) {
    var cy = h * 0.56;
    var gap = Math.min(h * 0.058, w * 0.0205);
    var nutX = w * 0.085;
    var x12 = w * 0.435;
    var L = (x12 - nutX) * 2;
    var g = {
      w: w, h: h, cy: cy, gap: gap, nutX: nutX, x12: x12, L: L,
      fbTop: cy - 2.5 * gap - gap * 0.95,
      fbBottom: cy + 2.5 * gap + gap * 0.95,
      holeX: w * 0.668, holeR: Math.min(h * 0.152, w * 0.063),
      bridgeX: w * 0.862,
      bodyX0: w * 0.425, bodyX1: w * 0.986
    };
    g.fretX = function (f) { return nutX + L * (1 - Math.pow(2, -f / 12)); };
    g.fretC = function (f) { return (g.fretX(f - 1) + g.fretX(f)) / 2; };
    g.stringY = function (i) { return cy + (i - 2.5) * gap; };
    g.boardEnd = g.fretX(20) + gap * 0.9;
    g.strumX = g.holeX + g.holeR * 0.28;
    g.pluckX = g.holeX;
    return g;
  }
  function arpXFor(g, str, bassStr) {
    if (str === bassStr) return g.pluckX - g.gap * 0.90;
    if (str === 3) return g.pluckX + g.gap * 0.16;
    if (str === 4) return g.pluckX + g.gap * 0.58;
    if (str === 5) return g.pluckX + g.gap * 1.00;
    return g.pluckX;
  }

  function ensureStage() {
    if (!geo) {
      dpr = Math.min(2, root.devicePixelRatio || 1);
    }
    /* v7: CSS 90° 회전(rot) 중에도 실제 캔버스 크기를 얻도록 회전 전 레이아웃 크기(clientWidth/Height)를 씀 */
    var w = Math.round(stageCv.clientWidth || 0), h = Math.round(stageCv.clientHeight || 0);
    if (w < 10 || h < 10) return;
    if (geo && geo.w === w && geo.h === h) return;
    dpr = Math.min(2, root.devicePixelRatio || 1);
    stageCv.width = Math.round(w * dpr); stageCv.height = Math.round(h * dpr);
    geo = computeGeo(w, h);
    buildBackground();
    if (LH.entry) setHandTarget(LH.entry, true);
    RH.inited = false;
  }

  /* ---------- 배경 + 통기타 정물 (한 번만 그려 캐시) ---------- */
  function bodyPath(c, g) {
    var pts = [
      [0.428, 0.0], [0.452, 0.212], [0.505, 0.298], [0.578, 0.316], [0.640, 0.262], [0.684, 0.250],
      [0.742, 0.316], [0.818, 0.382], [0.906, 0.352], [0.962, 0.245], [0.986, 0.105], [0.993, 0.0]
    ];
    var out = [], i;
    for (i = 0; i < pts.length; i++) out.push([g.w * pts[i][0], g.cy - g.h * pts[i][1]]);
    for (i = pts.length - 1; i >= 0; i--) out.push([g.w * pts[i][0], g.cy + g.h * pts[i][1]]);
    var n = out.length;
    c.beginPath();
    c.moveTo((out[n - 1][0] + out[0][0]) / 2, (out[n - 1][1] + out[0][1]) / 2);
    for (i = 0; i < n; i++) {
      var p = out[i], q = out[(i + 1) % n];
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    c.closePath();
  }

  function buildBackground() {
    var g = geo, w = g.w, h = g.h;
    bg = document.createElement('canvas');
    bg.width = Math.round(w * dpr); bg.height = Math.round(h * dpr);
    var c = bg.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 어두운 목재 스튜디오 배경 */
    var bgGrad = c.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#20130a'); bgGrad.addColorStop(0.55, '#160d07'); bgGrad.addColorStop(1, '#0c0704');
    c.fillStyle = bgGrad; c.fillRect(0, 0, w, h);
    var spot = c.createRadialGradient(w * 0.60, h * 0.50, h * 0.05, w * 0.60, h * 0.50, w * 0.55);
    spot.addColorStop(0, 'rgba(255,196,110,.22)'); spot.addColorStop(0.45, 'rgba(255,170,90,.07)'); spot.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = spot; c.fillRect(0, 0, w, h);

    /* 바닥 그림자 */
    c.save(); c.translate(w * 0.66, h * 0.95); c.scale(1, 0.15);
    var sh = c.createRadialGradient(0, 0, 10, 0, 0, w * 0.36);
    sh.addColorStop(0, 'rgba(0,0,0,.7)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh; c.beginPath(); c.arc(0, 0, w * 0.36, 0, 6.3); c.fill();
    c.restore();

    drawHeadstockBG(c, g);
    drawBodyBG(c, g);
    drawFretboardBG(c, g);

    /* 비네트 */
    var vg = c.createRadialGradient(w * 0.6, h * 0.5, h * 0.30, w * 0.6, h * 0.5, w * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  }

  function drawHeadstockBG(c, g) {
    var x1 = g.nutX - 2, x0 = g.w * 0.006;
    var top1 = g.cy - g.gap * 3.05, bot1 = g.cy + g.gap * 3.05;
    var top0 = g.cy - g.gap * 2.45, bot0 = g.cy + g.gap * 2.45;
    var k = g.w * 0.012;
    c.save();
    c.beginPath();
    c.moveTo(x1, top1); c.lineTo(x0 + k, top0);
    c.quadraticCurveTo(x0, top0, x0, top0 + k);
    c.lineTo(x0, bot0 - k); c.quadraticCurveTo(x0, bot0, x0 + k, bot0);
    c.lineTo(x1, bot1); c.closePath();
    var hg = c.createLinearGradient(0, top0, 0, bot0);
    hg.addColorStop(0, '#4d2a15'); hg.addColorStop(0.5, '#6b3b1c'); hg.addColorStop(1, '#3a1e0e');
    c.fillStyle = hg; c.fill();
    c.strokeStyle = '#f2ddb4'; c.lineWidth = Math.max(2, g.h * 0.007); c.stroke();
    c.clip();
    /* 나뭇결 */
    for (var i = 0; i < 9; i++) {
      var by = top0 + (i + 0.5) * (bot0 - top0) / 9;
      c.beginPath(); c.moveTo(x0, by);
      c.quadraticCurveTo((x0 + x1) / 2, by + Math.sin(i * 1.9) * g.gap * 0.15, x1, by);
      c.strokeStyle = i % 2 ? 'rgba(30,14,6,.28)' : 'rgba(255,210,150,.08)'; c.lineWidth = 1.2; c.stroke();
    }
    c.restore();
    /* 튜너 기둥 6개 (3줄 x 2) */
    for (i = 0; i < 6; i++) {
      var y = g.stringY(i);
      var px = x1 - g.gap * (1.45 + (i % 3) * 0.65);
      c.beginPath(); c.arc(px, y, Math.max(2.6, g.gap * 0.20), 0, 6.3);
      c.fillStyle = '#e8dcc4'; c.fill();
      c.strokeStyle = 'rgba(30,15,6,.7)'; c.lineWidth = 1.2; c.stroke();
      /* 튜너 날개 */
      c.beginPath(); c.ellipse(px - g.gap * 0.55, y, g.gap * 0.30, g.gap * 0.14, 0, 0, 6.3);
      c.fillStyle = '#c9b896'; c.fill();
    }
  }

  function drawBodyBG(c, g) {
    var w = g.w, h = g.h;
    /* 그림자 */
    c.save();
    c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 26; c.shadowOffsetY = 10; c.shadowOffsetX = 6;
    bodyPath(c, g); c.fillStyle = '#7a451d'; c.fill();
    c.restore();
    /* 바디 우드 + 선버스트 */
    c.save();
    bodyPath(c, g); c.clip();
    var sg = c.createRadialGradient(g.holeX, g.cy - h * 0.04, h * 0.02, g.holeX, g.cy, w * 0.31);
    sg.addColorStop(0, '#e7ad62'); sg.addColorStop(0.40, '#c6823c'); sg.addColorStop(0.76, '#8c5121'); sg.addColorStop(1, '#593214');
    c.fillStyle = sg; c.fillRect(w * 0.40, 0, w * 0.62, h);
    /* 가로 나뭇결 */
    for (var i = 0; i < 40; i++) {
      var baseY = g.cy - h * 0.37 + i * (h * 0.74 / 39);
      c.beginPath();
      var first = true;
      for (var x = w * 0.42; x <= w * 0.998; x += 14) {
        var yy = baseY + Math.sin(x * 0.012 + i * 1.7) * (h * 0.0055) + Math.sin(x * 0.033 + i * 0.9) * (h * 0.0022);
        if (first) { c.moveTo(x, yy); first = false; } else c.lineTo(x, yy);
      }
      c.strokeStyle = i % 2 ? 'rgba(60,30,10,.16)' : 'rgba(255,220,160,.05)';
      c.lineWidth = 1; c.stroke();
    }
    /* 위/아래 입체 음영 */
    var vg = c.createLinearGradient(0, g.cy - h * 0.40, 0, g.cy + h * 0.40);
    vg.addColorStop(0, 'rgba(0,0,0,.45)'); vg.addColorStop(0.18, 'rgba(0,0,0,.05)');
    vg.addColorStop(0.5, 'rgba(255,220,170,.08)'); vg.addColorStop(0.82, 'rgba(0,0,0,.05)'); vg.addColorStop(1, 'rgba(0,0,0,.5)');
    c.fillStyle = vg; c.fillRect(w * 0.40, 0, w * 0.62, h);
    /* 픽가드 */
    c.save();
    c.translate(g.holeX + g.holeR * 0.95, g.cy + g.holeR * 0.62); c.rotate(-0.42);
    c.beginPath(); c.ellipse(0, 0, g.holeR * 1.12, g.holeR * 0.60, 0, 0, 6.3);
    c.fillStyle = 'rgba(30,15,8,.72)'; c.fill();
    c.strokeStyle = 'rgba(255,210,150,.15)'; c.lineWidth = 1.5; c.stroke();
    c.restore();
    c.restore();
    /* 바인딩 */
    bodyPath(c, g); c.strokeStyle = '#f2ddb4'; c.lineWidth = Math.max(2, h * 0.007); c.stroke();
    bodyPath(c, g); c.strokeStyle = 'rgba(50,25,10,.35)'; c.lineWidth = 1; c.stroke();

    /* 로제트 링 */
    var rx = g.holeX, ry = g.cy, R = g.holeR;
    c.save();
    var rings = [[R + 2.5, 2.4, '#3a2412'], [R + 7, 1.4, '#e8d2a8'], [R + 11.5, 4.2, '#7a4423'], [R + 17, 1.4, '#e8d2a8'], [R + 20.5, 2, '#3a2412']];
    rings.forEach(function (rg) {
      c.beginPath(); c.arc(rx, ry, rg[0], 0, 6.3);
      c.strokeStyle = rg[2]; c.lineWidth = rg[1]; c.stroke();
    });
    /* 로제트 무늬 눈금 */
    c.strokeStyle = '#f0dfbd'; c.lineWidth = Math.max(1, R * 0.028);
    for (var k = 0; k < 48; k++) {
      var an = k * Math.PI * 2 / 48;
      c.beginPath();
      c.moveTo(rx + Math.cos(an) * (R + 12.5), ry + Math.sin(an) * (R + 12.5));
      c.lineTo(rx + Math.cos(an) * (R + 15.5), ry + Math.sin(an) * (R + 15.5));
      c.stroke();
    }
    c.restore();

    /* 사운드홀 */
    c.save();
    var hg = c.createRadialGradient(rx - R * 0.15, ry + R * 0.18, R * 0.05, rx, ry, R);
    hg.addColorStop(0, '#000000'); hg.addColorStop(0.72, '#0d0704'); hg.addColorStop(1, '#24140a');
    c.beginPath(); c.arc(rx, ry, R, 0, 6.3); c.fillStyle = hg; c.fill();
    c.strokeStyle = '#d9bc8c'; c.lineWidth = Math.max(2, R * 0.055); c.stroke();
    c.restore();

    /* 브릿지 */
    var bx = g.bridgeX;
    var bw = Math.max(16, g.gap * 1.15), bh = 5 * g.gap + 2.7 * g.gap;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    rr(c, bx - bw * 0.42, g.cy - bh / 2, bw, bh, g.gap * 0.28);
    var brg = c.createLinearGradient(bx - bw / 2, 0, bx + bw / 2, 0);
    brg.addColorStop(0, '#3f2412'); brg.addColorStop(0.5, '#2a170c'); brg.addColorStop(1, '#1d0f07');
    c.fillStyle = brg; c.fill();
    c.restore();
    rr(c, bx - bw * 0.42, g.cy - bh / 2, bw, bh, g.gap * 0.28);
    c.strokeStyle = '#6b4527'; c.lineWidth = 1.6; c.stroke();
    /* 새들(흰 줄 받침) */
    var sw = Math.max(3, g.gap * 0.16);
    rr(c, bx - sw / 2, g.cy - 2.5 * g.gap - g.gap * 0.55, sw, 5 * g.gap + 1.1 * g.gap, sw * 0.45);
    c.fillStyle = '#f6eedd'; c.fill();
  }

  function drawFretboardBG(c, g) {
    var x0 = g.nutX, x1 = g.boardEnd, top = g.fbTop, bot = g.fbBottom;
    var rad = g.gap * 0.5;
    c.save();
    /* 지판 그림자 */
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    rr(c, x0 - 2, top, x1 - x0 + 2, bot - top, [0, rad, rad, 0]);
    c.fillStyle = '#33200f'; c.fill();
    c.restore();

    /* 지판 바탕 */
    rr(c, x0 - 2, top, x1 - x0 + 2, bot - top, [0, rad, rad, 0]);
    var fg = c.createLinearGradient(0, top, 0, bot);
    fg.addColorStop(0, '#4f2f19'); fg.addColorStop(0.45, '#3d2414'); fg.addColorStop(1, '#26150b');
    c.fillStyle = fg; c.fill();

    /* 지판 결 + 인레이 */
    c.save();
    rr(c, x0 - 2, top, x1 - x0 + 2, bot - top, [0, rad, rad, 0]); c.clip();
    for (var i = 0; i < 12; i++) {
      var yy = top + (i + 0.5) * (bot - top) / 12;
      c.beginPath(); c.moveTo(x0, yy);
      c.quadraticCurveTo((x0 + x1) / 2, yy + Math.sin(i * 1.3) * g.gap * 0.10, x1, yy);
      c.strokeStyle = i % 2 ? 'rgba(20,10,4,.25)' : 'rgba(255,210,150,.05)'; c.lineWidth = 1; c.stroke();
    }
    function inlay(f, dy) {
      c.beginPath(); c.arc(g.fretC(f), g.cy + dy, g.gap * 0.40, 0, 6.3);
      c.fillStyle = 'rgba(240,227,200,.88)'; c.fill();
    }
    [3, 5, 7, 9, 15].forEach(function (f) { inlay(f, 0); });
    inlay(12, -g.gap * 1.15); inlay(12, g.gap * 1.15);
    inlay(17, 0); inlay(19, 0);
    c.restore();

    /* 프렛 와이어 1~20 */
    for (var f = 1; f <= 20; f++) {
      var x = g.fretX(f);
      c.beginPath(); c.moveTo(x + 1.6, top + 1); c.lineTo(x + 1.6, bot - 1);
      c.strokeStyle = 'rgba(12,6,3,.6)'; c.lineWidth = Math.max(2.6, g.gap * 0.13); c.stroke();
      c.beginPath(); c.moveTo(x, top + 0.5); c.lineTo(x, bot - 0.5);
      c.strokeStyle = '#ded7c8'; c.lineWidth = Math.max(1.5, g.gap * 0.078); c.stroke();
    }
    /* 너트 */
    var nw = Math.max(5, g.gap * 0.32);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
    rr(c, x0 - nw, top - g.gap * 0.16, nw + 1.5, bot - top + g.gap * 0.32, nw * 0.4);
    var ng = c.createLinearGradient(x0 - nw, 0, x0 + 1, 0);
    ng.addColorStop(0, '#fff8e8'); ng.addColorStop(1, '#d5c4a2');
    c.fillStyle = ng; c.fill();
    c.restore();
    rr(c, x0 - nw, top - g.gap * 0.16, nw + 1.5, bot - top + g.gap * 0.32, nw * 0.4);
    c.strokeStyle = 'rgba(40,20,8,.5)'; c.lineWidth = 1; c.stroke();

    /* 프렛 번호 (지판 아래) */
    c.save();
    c.font = '700 ' + Math.max(9, Math.round(g.gap * 0.42)) + 'px "Malgun Gothic","맑은 고딕",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    [3, 5, 7, 9, 12, 15].forEach(function (f) {
      var tx = g.fretC(f), ty = bot + g.gap * 0.72;
      c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(String(f), tx + 1, ty + 1.5);
      c.fillStyle = 'rgba(250,232,200,.78)'; c.fillText(String(f), tx, ty);
    });
    c.restore();
  }

  /* ---------- 왼손: 코드 운지 (손바닥 + 손가락 4개, 230ms 보간) ---------- */
  function targetState(entry, snapPos) {
    var g = geo, S = api.getS();
    var out = { 1: { a: 0 }, 2: { a: 0 }, 3: { a: 0 }, 4: { a: 0 } };
    if (!entry || !entry.frets || !g) return out;
    var off = S.capo || 0;
    var bar = entry.barre;
    var byF = { 1: [], 2: [], 3: [], 4: [] };
    for (var i = 0; i < 6; i++) {
      var f = entry.frets[i]; if (f <= 0) continue;
      var fg = entry.fingers[i] || 1;
      if (bar && f === bar.fret && i >= bar.i0 && i <= bar.i1) continue;
      (byF[fg] || byF[1]).push({ i: i, f: f });
    }
    for (var k = 1; k <= 4; k++) {
      var list = byF[k]; if (!list.length) continue;
      var f0 = list[0].f;
      var grp = list.filter(function (it) { return it.f === f0; });
      var phy = clamp(f0 + off, 1, 20);
      var x = g.fretC(phy);
      var ya = g.stringY(grp[0].i), yb = g.stringY(grp[grp.length - 1].i);
      out[k] = { a: 1, x: x, y: (ya + yb) / 2, s0: Math.min(ya, yb), s1: Math.max(ya, yb) };
    }
    if (bar) {
      var phyB = clamp(bar.fret + off, 1, 20);
      var xb = g.fretC(phyB);
      var y0 = g.stringY(bar.i0), y1 = g.stringY(bar.i1);
      out[1] = { a: 1, x: xb, y: (y0 + y1) / 2, s0: Math.min(y0, y1), s1: Math.max(y0, y1), barre: 1 };
    }
    return out;
  }

  function setHandTarget(entry, snap) {
    if (!geo) return;
    var tgt = targetState(entry);
    var now = performance.now();
    var from = {}, to = {};
    for (var k = 1; k <= 4; k++) {
      var c = LH.cur ? LH.cur[k] : null;
      var t = tgt[k];
      if (c && c.a > 0.02) from[k] = { a: c.a, x: c.x, y: c.y, s0: c.s0, s1: c.s1 };
      else if (t.a > 0) from[k] = { a: 0, x: t.x, y: t.y - geo.gap * 0.55, s0: t.s0 - geo.gap * 0.55, s1: t.s1 - geo.gap * 0.55 };
      else from[k] = { a: 0, x: geo.nutX, y: geo.cy, s0: geo.cy, s1: geo.cy };
      if (t.a > 0) to[k] = { a: t.a, x: t.x, y: t.y, s0: t.s0, s1: t.s1 };
      else to[k] = { a: 0, x: from[k].x, y: from[k].y, s0: from[k].s0, s1: from[k].s1 };
    }
    if (snap) { LH.cur = to; LH.anim = null; return; }
    LH.anim = { t0: now, dur: 230, from: from, to: to };
    if (!LH.cur) LH.cur = to;
  }

  function stepHand(now) {
    if (!LH.anim) return;
    var an = LH.anim;
    var p = clamp((now - an.t0) / an.dur, 0, 1);
    var e = easeInOutCubic(p);
    var cur = {};
    for (var k = 1; k <= 4; k++) {
      var f = an.from[k], t = an.to[k];
      cur[k] = { a: lerp(f.a, t.a, e), x: lerp(f.x, t.x, e), y: lerp(f.y, t.y, e), s0: lerp(f.s0, t.s0, e), s1: lerp(f.s1, t.s1, e) };
    }
    LH.cur = cur;
    if (p >= 1) { LH.cur = an.to; LH.anim = null; }
  }

  function drawLeftHand(c) {
    var g = geo, gap = g.gap, cur = LH.cur;
    if (!cur) return;
    var sx = 0, sw = 0, k;
    for (k = 1; k <= 4; k++) { var f = cur[k]; if (f && f.a > 0.03) { sx += f.x * f.a; sw += f.a; } }
    if (sw < 0.03) return;
    var palmX = clamp(sx / sw + gap * 0.18, g.nutX + gap * 0.6, g.boardEnd);
    var palmY = g.fbTop - gap * 1.22;

    /* 팔뚝 (위쪽 밖으로) */
    var ax = palmX - gap * 1.5, ay = palmY - gap * 0.1;
    c.save();
    c.beginPath();
    c.moveTo(ax - gap * 1.25, ay + gap * 0.15);
    c.quadraticCurveTo(ax - gap * 2.3, ay - gap * 1.7, ax - gap * 3.34, -gap * 1.2);
    c.lineTo(ax + gap * 0.42, -gap * 1.2);
    c.quadraticCurveTo(ax + gap * 0.55, ay - gap * 1.5, ax + gap * 1.15, ay - gap * 0.25);
    c.closePath();
    var ag = c.createLinearGradient(ax - gap * 3, 0, ax + gap * 1.4, 0);
    ag.addColorStop(0, '#d99c6d'); ag.addColorStop(0.55, '#f2c79e'); ag.addColorStop(1, '#dcab80');
    c.fillStyle = ag; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = Math.max(1.2, gap * 0.075); c.lineJoin = 'round'; c.stroke();
    c.restore();

    /* 손바닥 */
    c.save();
    c.beginPath();
    c.ellipse(palmX, palmY - gap * 0.12, gap * 2.12, gap * 1.10, -0.04, 0, Math.PI * 2);
    var pg = c.createLinearGradient(0, palmY - gap * 1.3, 0, palmY + gap * 1.0);
    pg.addColorStop(0, '#ffe1c2'); pg.addColorStop(0.45, '#efc097'); pg.addColorStop(1, '#c6885a');
    c.fillStyle = pg; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = Math.max(1.2, gap * 0.075); c.stroke();
    /* 손등 하이라이트 */
    c.beginPath(); c.ellipse(palmX - gap * 0.35, palmY - gap * 0.55, gap * 1.35, gap * 0.42, -0.05, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,240,222,.28)'; c.fill();
    c.restore();

    for (k = 4; k >= 1; k--) {
      var st = cur[k]; if (!st || st.a <= 0.02) continue;
      drawLeftFinger(c, k, st, palmX, palmY);
    }
  }

  function drawLeftFinger(c, k, st, palmX, palmY) {
    var g = geo, gap = g.gap;
    var col = FC[k] || '#ffe600';
    var kx = palmX + (k - 2.5) * gap * 1.04;
    var ky = palmY + (Math.abs(k - 2.5) > 1 ? gap * 0.14 : -gap * 0.06);
    var top = st.s0 - gap * 0.36, bot = st.s1 + gap * 0.36;
    var x = st.x, wF = gap * 0.80;
    var single = Math.abs(top - bot) < gap * 0.05;
    c.save();
    c.globalAlpha = st.a;
    c.lineCap = 'round'; c.lineJoin = 'round';
    function fp() {
      c.beginPath(); c.moveTo(kx, ky);
      if (single) c.lineTo(x, (top + bot) / 2);
      else { c.lineTo(x, top); c.lineTo(x, bot); }
    }
    /* 그림자 */
    c.save(); c.translate(gap * 0.10, gap * 0.16); fp(); c.strokeStyle = 'rgba(0,0,0,.32)'; c.lineWidth = wF + gap * 0.22; c.stroke(); c.restore();
    /* 테두리 */
    fp(); c.strokeStyle = 'rgba(26,14,8,.85)'; c.lineWidth = wF + gap * 0.20; c.stroke();
    /* 손가락 색 (손가락 번호 색과 일치) */
    fp(); c.strokeStyle = col; c.lineWidth = wF; c.stroke();
    /* 광택 */
    fp(); c.strokeStyle = 'rgba(255,255,255,.30)'; c.lineWidth = wF * 0.24; c.stroke();
    /* 손가락 번호 배지 */
    var ncx = x, ncy = single ? (top + bot) / 2 : top + gap * 0.02;
    c.beginPath(); c.arc(ncx, ncy, gap * 0.37, 0, Math.PI * 2);
    c.fillStyle = 'rgba(20,12,6,.90)'; c.fill();
    c.strokeStyle = col; c.lineWidth = Math.max(1.5, gap * 0.09); c.stroke();
    c.fillStyle = '#fff'; c.font = '900 ' + Math.round(gap * 0.5) + 'px "Malgun Gothic","맑은 고딕",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(k), ncx, ncy + gap * 0.03);
    c.textBaseline = 'alphabetic';
    c.restore();
  }

  /* ---------- 오른손: 스트로크(피크) / 아르페지오(손가락 뜯기) ---------- */
  function drawArm(c, x0, y0, x1, y1, w) {
    c.save(); c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = w * 1.10; c.stroke();
    c.strokeStyle = '#e8b68c'; c.lineWidth = w; c.stroke();
    c.strokeStyle = 'rgba(255,228,198,.30)'; c.lineWidth = w * 0.3; c.stroke();
    c.restore();
  }

  function drawRightHandStrum(c) {
    var g = geo, gap = g.gap;
    var x = g.strumX, y = RH.y;
    var palmX = x + gap * 2.7, palmY = y + gap * 0.15;

    drawArm(c, palmX + gap * 0.35, palmY + gap * 0.45, Math.min(g.w * 0.99, palmX + gap * 2.6), g.h + gap * 1.6, gap * 2.3);

    /* 주먹 */
    c.save();
    c.translate(palmX, palmY); c.rotate(0.28);
    c.beginPath(); c.ellipse(0, 0, gap * 1.92, gap * 1.6, 0, 0, Math.PI * 2);
    var fg = c.createLinearGradient(0, -gap * 1.6, 0, gap * 1.6);
    fg.addColorStop(0, '#ffe0c0'); fg.addColorStop(0.45, '#f2c79e'); fg.addColorStop(1, '#c98f60');
    c.fillStyle = fg; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.62)'; c.lineWidth = Math.max(1.2, gap * 0.075); c.stroke();
    c.restore();

    /* 피크 */
    c.save();
    c.translate(x, y);
    if (RH.lastDir === 'U') c.scale(1, -1);
    c.rotate(0.10);
    c.beginPath();
    c.moveTo(-gap * 0.52, -gap * 0.50);
    c.quadraticCurveTo(gap * 0.05, -gap * 0.52, gap * 0.26, -gap * 0.28);
    c.quadraticCurveTo(gap * 0.18, gap * 0.12, -gap * 0.16, gap * 0.66);
    c.quadraticCurveTo(-gap * 0.46, gap * 0.12, -gap * 0.52, -gap * 0.50);
    c.closePath();
    var pk = c.createLinearGradient(-gap * 0.5, -gap * 0.5, gap * 0.2, gap * 0.6);
    pk.addColorStop(0, '#fff36b'); pk.addColorStop(1, '#ffc400');
    c.fillStyle = pk; c.fill();
    c.strokeStyle = '#1b1208'; c.lineWidth = Math.max(1.4, gap * 0.085); c.stroke();
    c.restore();

    /* 엄지 (피크를 잡은) */
    c.save();
    c.translate(x + gap * 0.72, y + gap * 0.06); c.rotate(0.5);
    c.beginPath(); c.ellipse(0, 0, gap * 0.84, gap * 0.52, 0, 0, Math.PI * 2);
    c.fillStyle = '#f7d3ac'; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = Math.max(1.1, gap * 0.065); c.stroke();
    c.restore();
    /* 검지 손끝 */
    c.beginPath(); c.arc(x + gap * 0.98, y - gap * 0.40, gap * 0.5, 0, Math.PI * 2);
    c.fillStyle = '#f7d3ac'; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = Math.max(1.1, gap * 0.065); c.stroke();
  }

  function drawRightHandArp(c, st) {
    var g = geo, gap = g.gap;
    var palmX = g.holeX + g.holeR * 0.95 + gap * 1.70, palmY = g.cy + gap * 0.85;
    var bassStr = st.bassStr;

    drawArm(c, palmX + gap * 0.45, palmY + gap * 0.95, Math.min(g.w * 0.99, palmX + gap * 2.5), g.h + gap * 1.6, gap * 2.1);

    /* 손바닥 (사운드홀 오른쪽, 줄 위에 얹친 모양) */
    c.save();
    c.translate(palmX, palmY); c.rotate(0.10);
    c.beginPath(); c.ellipse(0, 0, gap * 1.58, gap * 1.32, 0, 0, Math.PI * 2);
    var pg = c.createLinearGradient(0, -gap * 1.3, 0, gap * 1.3);
    pg.addColorStop(0, '#ffe1c2'); pg.addColorStop(0.45, '#efc097'); pg.addColorStop(1, '#c6885a');
    c.fillStyle = pg; c.fill();
    c.strokeStyle = 'rgba(58,28,12,.62)'; c.lineWidth = Math.max(1.2, gap * 0.075); c.stroke();
    c.restore();

    var fdefs = [
      { key: 'thumb', x: g.pluckX - gap * 0.90, str: bassStr, kx: palmX - gap * 1.12, ky: palmY - gap * 0.48, w: gap * 0.74 },
      { key: 'i', x: g.pluckX + gap * 0.16, str: 3, kx: palmX - gap * 0.95, ky: palmY - gap * 0.45, w: gap * 0.58 },
      { key: 'm', x: g.pluckX + gap * 0.58, str: 4, kx: palmX - gap * 0.35, ky: palmY - gap * 0.72, w: gap * 0.60 },
      { key: 'a', x: g.pluckX + gap * 1.00, str: 5, kx: palmX + gap * 0.30, ky: palmY - gap * 0.82, w: gap * 0.54 }
    ];
    function fingerFor(str) {
      if (str === bassStr) return 'thumb';
      if (str === 3) return 'i';
      if (str === 4) return 'm';
      if (str === 5) return 'a';
      return 'i';
    }
    var activeKey = st.arpStr >= 0 ? fingerFor(st.arpStr) : '';
    var dip = st.arpStr >= 0 ? Math.sin(Math.PI * clamp(st.arpP, 0, 1)) : 0;

    for (var k = fdefs.length - 1; k >= 0; k--) {
      var f = fdefs[k];
      var active = f.key === activeKey;
      var ty = g.stringY(f.str) + (active ? dip * gap * 0.55 : 0);
      var tx = f.x, kx = f.kx, ky = f.ky, w = f.w;
      var cpx = (kx + tx) / 2 - gap * 0.10, cpy = (ky + ty) / 2 - gap * 0.50;
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      function fp() { c.beginPath(); c.moveTo(kx, ky); c.quadraticCurveTo(cpx, cpy, tx, ty); }
      c.save(); c.translate(gap * 0.08, gap * 0.14); fp(); c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = w + gap * 0.2; c.stroke(); c.restore();
      fp(); c.strokeStyle = 'rgba(26,14,8,.85)'; c.lineWidth = w + gap * 0.18; c.stroke();
      fp(); c.strokeStyle = active ? '#ffe58a' : '#f2c79e'; c.lineWidth = w; c.stroke();
      fp(); c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = w * 0.24; c.stroke();
      c.beginPath(); c.arc(tx, ty, w * 0.58, 0, Math.PI * 2);
      c.fillStyle = active ? '#fff3a8' : '#f9d9b6'; c.fill();
      c.strokeStyle = 'rgba(58,28,12,.6)'; c.lineWidth = Math.max(1, gap * 0.06); c.stroke();
      c.restore();
    }
  }

  /* ---------- 줄 (진동 · 개방현 밝게 / 뮤트 줄 어둡게) ---------- */
  function drawStrings(c, entry, isArp, st, vib, glow) {
    var g = geo, gap = g.gap;
    var frets = entry && entry.frets ? entry.frets : null;
    var k = gap / 24.24;
    var baseW = [4.0, 3.4, 2.9, 2.3, 1.9, 1.5];
    for (var i = 0; i < 6; i++) {
      var y = g.stringY(i);
      var f = frets ? frets[i] : 1;
      var muted = f < 0, open = f === 0;
      var w = Math.max(1.0, baseW[i] * k);
      var col = muted ? 'rgba(122,114,106,.55)' : (i < 3 ? '#e8c890' : '#f0f4f8');
      c.save();
      c.lineCap = 'round';
      /* 튜너 → 너트 짧은 줄 */
      var tunerX = g.nutX - gap * (1.45 + (i % 3) * 0.65);
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(tunerX, y); c.lineTo(g.nutX, y); c.stroke();

      /* 그림자 */
      if (!muted) {
        c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = w + 1.5;
        c.beginPath(); c.moveTo(g.nutX, y + 1.6); c.lineTo(g.bridgeX, y + 1.6); c.stroke();
      }
      /* 줄 (진동 곡선) */
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(g.nutX, y);
      if (Math.abs(vib[i]) > 0.04) {
        var px = (isArp && st.arpStr === i) ? arpXFor(g, i, st.bassStr) : g.strumX;
        c.quadraticCurveTo(px, y + vib[i] * 2, g.bridgeX, y);
      } else c.lineTo(g.bridgeX, y);
      c.stroke();

      /* 반짝 + 밝은 줄 */
      if (glow[i] > 0.03) {
        var gx = (isArp && st.arpStr === i) ? arpXFor(g, i, st.bassStr) : g.strumX;
        var gg = c.createRadialGradient(gx, y, 0, gx, y, gap * 1.65);
        gg.addColorStop(0, 'rgba(255,236,130,' + (0.62 * glow[i]).toFixed(3) + ')');
        gg.addColorStop(1, 'rgba(255,236,130,0)');
        c.fillStyle = gg; c.beginPath(); c.arc(gx, y, gap * 1.65, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,248,180,' + (0.85 * glow[i]).toFixed(3) + ')'; c.lineWidth = w * 1.25;
        c.beginPath(); c.moveTo(g.nutX, y);
        if (Math.abs(vib[i]) > 0.04) c.quadraticCurveTo(gx, y + vib[i] * 2, g.bridgeX, y); else c.lineTo(g.bridgeX, y);
        c.stroke();
      }

      /* 개방현 O / 뮤트 줄 X 표시 (너트 왼쪽) */
      if (open) {
        var hg = c.createRadialGradient(g.nutX + gap * 0.35, y, 0, g.nutX + gap * 0.35, y, gap * 1.0);
        hg.addColorStop(0, 'rgba(255,240,170,.42)'); hg.addColorStop(1, 'rgba(255,240,170,0)');
        c.fillStyle = hg; c.beginPath(); c.arc(g.nutX + gap * 0.35, y, gap * 1.0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(g.nutX - gap * 0.85, y, gap * 0.25, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = Math.max(1.6, gap * 0.09); c.stroke();
      } else if (muted) {
        var mx = g.nutX - gap * 0.85, my = y, ms = gap * 0.22;
        c.strokeStyle = 'rgba(190,180,170,.85)'; c.lineWidth = Math.max(1.6, gap * 0.085);
        c.beginPath(); c.moveTo(mx - ms, my - ms); c.lineTo(mx + ms, my + ms); c.moveTo(mx + ms, my - ms); c.lineTo(mx - ms, my + ms); c.stroke();
      }
      c.restore();
    }
    /* 브릿지 핀 (줄 위에 얹기) */
    for (var i2 = 0; i2 < 6; i2++) {
      var py = g.stringY(i2);
      c.beginPath(); c.arc(g.bridgeX + g.gap * 0.62, py, Math.max(2.2, g.gap * 0.20), 0, Math.PI * 2);
      c.fillStyle = '#f1e5cc'; c.fill();
      c.strokeStyle = 'rgba(30,15,6,.75)'; c.lineWidth = Math.max(1, g.gap * 0.05); c.stroke();
    }
  }

  function drawCapo(c, n) {
    var g = geo, gap = g.gap;
    var cx = g.fretX(n) - gap * 0.40;
    var cw = gap * 0.86, ch = (g.fbBottom - g.fbTop) + gap * 1.0;
    c.save();
    rr(c, cx - cw / 2, g.fbTop - gap * 0.5, cw, ch, gap * 0.32);
    c.fillStyle = '#1b1410'; c.fill();
    c.strokeStyle = '#ffe600'; c.lineWidth = Math.max(1.6, gap * 0.085); c.stroke();
    rr(c, cx - cw * 0.16, g.fbTop - gap * 0.30, cw * 0.32, ch - gap * 0.40, gap * 0.14);
    c.fillStyle = 'rgba(255,230,0,.5)'; c.fill();
    c.restore();
  }

  /* ---------- 반짝 효과 ---------- */
  function star(c, x, y, r, alpha) {
    if (alpha <= 0.02) return;
    c.save(); c.globalAlpha = alpha; c.translate(x, y);
    c.fillStyle = '#fff8b0';
    c.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, rad = i % 2 ? r * 0.34 : r;
      var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.fill();
    c.restore();
  }

  function drawEffects(c, st) {
    var g = geo, gap = g.gap;
    if (st.mode === 'strum') {
      if (!st.strokeActive) return;
      var sgn = RH.lastDir === 'U' ? -1 : 1;
      star(c, g.strumX - gap * 0.05, RH.y + sgn * gap * 0.72, gap * 0.82, 0.95);
      star(c, g.strumX + gap * 0.52, RH.y + sgn * gap * 0.18, gap * 0.46, 0.75);
      c.save();
      c.strokeStyle = 'rgba(255,230,0,.55)'; c.lineWidth = Math.max(2, gap * 0.12); c.lineCap = 'round';
      c.beginPath(); c.moveTo(g.strumX + gap * 0.18, RH.y - sgn * gap * 1.25); c.lineTo(g.strumX - gap * 0.12, RH.y - sgn * gap * 0.30);
      c.stroke(); c.restore();
    } else if (st.arpStr >= 0) {
      var p = st.arpP, sy = g.stringY(st.arpStr), ax = arpXFor(g, st.arpStr, st.bassStr);
      c.save();
      c.globalAlpha = clamp(1 - p, 0, 1);
      c.strokeStyle = '#ffe600'; c.lineWidth = Math.max(2, gap * 0.13);
      c.beginPath(); c.arc(ax, sy, gap * (0.55 + p * 1.45), 0, Math.PI * 2); c.stroke();
      c.restore();
      star(c, ax + gap * 0.05, sy, gap * 0.8, clamp(1 - p * 0.85, 0, 1));
    }
  }

  /* ---------- 무대 그리기 (매 프레임) ---------- */
  function lastEventIdx(evs, t) {
    var lo = 0, hi = evs.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (evs[mid].t <= t + 1e-6) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function drawStage(t, now) {
    var g = geo, c = sctx, S = api.getS();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, stageCv.width, stageCv.height);
    c.drawImage(bg, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    var idx = Math.max(0, S.curIdx), seg = S.segs[idx];
    var entry = seg ? seg.entry : null;
    var evs = S.events;
    var beatSec = 60 / (S.song.bpm || 90);
    var strokeDur = clamp(beatSec * 0.5, 0.14, 0.30);
    var isArp = S.style === 'arp';
    var evIdx = lastEventIdx(evs, t);
    var act = evIdx >= 0 ? evs[evIdx] : null;
    var actAge = act ? t - act.t : 99;

    /* 줄 진동: 오디오 시간 기준으로 결정 (일시정지·시크에도 안정적) */
    var vib = [0, 0, 0, 0, 0, 0], glow = [0, 0, 0, 0, 0, 0];
    for (var j = evIdx; j >= 0; j--) {
      var e = evs[j], age = t - e.t;
      if (age > 1.25) break;
      if (e.arp) {
        if (age >= 0) {
          var v = 5.4 * Math.exp(-age * 5.2) * Math.sin(age * Math.PI * 2 * 9.0);
          if (Math.abs(v) > Math.abs(vib[e.str])) vib[e.str] = v;
          var gl = Math.exp(-age * 8.5); if (gl > glow[e.str]) glow[e.str] = gl;
        }
      } else if (e.kind === 'D' || e.kind === 'U') {
        var down = e.kind === 'D';
        for (var i = 0; i < 6; i++) {
          var frac = down ? i / 5 : (5 - i) / 5;
          var tt = age - frac * strokeDur;
          if (tt < 0) continue;
          var v2 = 4.8 * Math.exp(-tt * 5.4) * Math.sin(tt * Math.PI * 2 * 9.5 + i * 0.5);
          if (Math.abs(v2) > Math.abs(vib[i])) vib[i] = v2;
          var gl2 = Math.exp(-tt * 9); if (gl2 > glow[i]) glow[i] = gl2;
        }
      }
    }

    /* 오른손 상태 */
    var st = { mode: isArp ? 'arp' : 'strum', bassStr: 0, arpStr: -1, arpP: 0, strokeActive: false, dir: null, handTargetY: g.cy };
    if (isArp) {
      var pat = entry ? C.arpPattern(entry) : null;
      st.bassStr = pat ? pat[0].str : 0;
      if (act && act.arp && actAge >= 0 && actAge < strokeDur * 1.05) {
        st.arpStr = act.str; st.arpP = clamp(actAge / (strokeDur * 0.95), 0, 1);
      }
    } else {
      if (act && (act.kind === 'D' || act.kind === 'U') && actAge >= 0 && actAge < strokeDur) {
        st.strokeActive = true; st.dir = act.kind; st.strokeP = actAge / strokeDur;
        RH.lastDir = act.kind;
        var y0 = g.stringY(0) - g.gap * 1.08, y1 = g.stringY(5) + g.gap * 1.08;
        st.handTargetY = act.kind === 'D' ? lerp(y0, y1, st.strokeP) : lerp(y1, y0, st.strokeP);
      }
      var dt = Math.min(0.05, Math.max(0.001, (now - RH.lastNow) / 1000)); RH.lastNow = now;
      if (!RH.inited) { RH.y = st.handTargetY; RH.inited = true; }
      else if (st.strokeActive) RH.y = st.handTargetY;
      else RH.y += (st.handTargetY - RH.y) * (1 - Math.exp(-dt * 26));
    }

    drawStrings(c, entry, isArp, st, vib, glow);
    if (S.capo > 0) drawCapo(c, S.capo);
    drawLeftHand(c);
    if (isArp) drawRightHandArp(c, st); else drawRightHandStrum(c);
    drawEffects(c, st);
  }

  /* ---------- 코드 카드 / 배지 갱신 ---------- */
  function updateCards(seg, nxt) {
    var S = api.getS();
    el.vmCur.innerHTML = api.cardHTML(seg, '지금');
    el.vmNext.innerHTML = api.cardHTML(nxt, '다음');
    el.vmCapo.textContent = 'Capo.' + S.capo;
    el.vmCapo.classList.toggle('zero', S.capo === 0);
    var st = api.STYLES[S.style] || api.STYLES.strum;
    el.vmStyle.textContent = st.badge;
    el.vmStyle.className = 'style-badge' + (S.style === 'arp' ? ' arp' : (S.style === 'strum' ? '' : ' easy'));
    el.vmCapoBtn.textContent = 'Capo.' + S.capo + ' ▸';
    if (el.vmCapoBig) el.vmCapoBig.textContent = 'Capo.' + S.capo + ' ▸';
    updateStyleBtn();
    el.vmTitle.textContent = S.song.title;
  }

  /* ---------- 매 프레임 (app.js tick에서 호출) ---------- */
  function frame(audioT) {
    if (!VM.active) return;
    var S = api.getS(), aud = api.getAudio();
    if (!S.song || !S.segs.length) return;
    var now = performance.now();
    var playing = !aud.paused && !aud.ended;
    if (!playing) { vmT = audioT; lastNow = now; }
    else {
      var dtA = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      vmT += dtA * (aud.playbackRate || 1);
      if (Math.abs(vmT - audioT) > 0.15) vmT = audioT;
      lastNow = now;
    }
    ensureStage();
    if (!geo) return;

    var idx = Math.max(0, S.curIdx), seg = S.segs[idx], nxt = S.segs[idx + 1];
    if (seg !== last.seg || nxt !== last.nxt || idx !== last.idx || S.capo !== last.capo || S.style !== last.style || S.song !== last.song) {
      last = { seg: seg, nxt: nxt, idx: idx, capo: S.capo, style: S.style, song: S.song };
      updateCards(seg, nxt);
    }
    if ((seg && seg.entry) !== LH.entry) {
      LH.entry = seg ? seg.entry : null;
      setHandTarget(LH.entry, !LH.cur);
    }
    stepHand(now);

    var rate = aud.playbackRate || 1;
    if (rate !== lastRate) {
      lastRate = rate;
      var rt = '⏩ 속도 ' + rateLabel(rate) + ' ▸';
      el.vmRateBtn.textContent = rt;
      if (el.vmRateBig) el.vmRateBig.textContent = rt;
    }
    var G = api.getGame();
    if (G.on !== lastGameOn) {
      lastGameOn = G.on;
      var gt = G.on ? '🎮 리듬게임 ON' : '🎮 리듬게임';
      el.vmGameBtn.textContent = gt; el.vmGameBtn.classList.toggle('on', !!G.on);
      if (el.vmGameBig) { el.vmGameBig.textContent = gt; el.vmGameBig.classList.toggle('on', !!G.on); }
    }
    if (G.on) { el.vmHud.hidden = false; el.vmHud.textContent = '🎮 점수 ' + G.score + ' · 콤보 ' + G.combo; }
    else if (!el.vmHud.hidden) el.vmHud.hidden = true;

    drawStage(vmT, now);
    api.drawTabTo(tabCv, tctx, vmT);
  }

  VM.init = init;
  VM.enter = enter;
  VM.exit = exit;
  VM.frame = frame;
  VM.isActive = function () { return VM.active; };
  VM.toggle = function () { if (VM.active) exit(); else enter(); };
  Ara.VideoMode = VM;
})(typeof self !== 'undefined' ? self : globalThis);
