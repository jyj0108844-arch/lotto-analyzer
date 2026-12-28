// BZM NIGHT RIDE — UI wiring, input, persistence, sharing.
import { SoundEngine } from './audio.js?v=8';
import { Game } from './game.js?v=8';
import { BIKES, WEATHERS, BIKE_ORDER, WEATHER_ORDER } from './config.js?v=8';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(Number(n) || 0).toLocaleString('ko-KR');

const BEST_KEY = 'bzm-night-ride-best-v1';
const MUTE_KEY = 'bzm-night-ride-muted-v1';
const BIKE_KEY = 'bzm-night-ride-bike-v1';
const WEATHER_KEY = 'bzm-night-ride-weather-v1';

function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (e) {
    /* storage unavailable */
  }
}

// ---- error surface --------------------------------------------------------
const errorBox = $('error-box');
function showFatal(msg) {
  if (!errorBox) return;
  errorBox.hidden = false;
  errorBox.textContent = '게임을 불러오는 중 문제가 발생했습니다: ' + msg;
}
window.__errors = [];
window.addEventListener('error', (e) => {
  const msg = String((e && e.message) || 'Unknown error');
  window.__errors.push(msg);
  showFatal(msg);
});
window.addEventListener('unhandledrejection', (e) => {
  const msg = String((e && e.reason) || 'Unhandled rejection');
  window.__errors.push(msg);
  showFatal(msg);
});

// ---- audio & game ---------------------------------------------------------
const audio = new SoundEngine();
let best = Number(load(BEST_KEY, '0')) || 0;
let muted = load(MUTE_KEY, '0') === '1';
audio.muted = muted;

let lastScreen = 'start';
let game = null;
let selectedBike = load(BIKE_KEY, 'supersport');
if (!BIKES[selectedBike]) selectedBike = 'supersport';
let selectedWeather = load(WEATHER_KEY, 'clear');
if (!WEATHERS[selectedWeather]) selectedWeather = 'clear';

try {
  game = new Game($('game-canvas'), audio, {
    onGameOver: handleGameOver,
    onToken: handleToken,
    onEvent: handleEvent,
    onFrame: updateHud,
  });
} catch (err) {
  showFatal('WebGL 초기화 실패 — ' + (err && err.message ? err.message : err));
  throw err;
}

// ---- v2 bike / weather selectors -----------------------------------------
function applySelectorUI() {
  document.querySelectorAll('.seg-btn[data-bike]').forEach((b) => {
    const on = b.dataset.bike === selectedBike;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('.seg-btn[data-weather]').forEach((b) => {
    const on = b.dataset.weather === selectedWeather;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const desc = $('bike-desc');
  if (desc) desc.textContent = BIKES[selectedBike].feel;
  document.body.dataset.bike = selectedBike;
  document.body.dataset.weather = selectedWeather;
}

function selectBike(id) {
  if (!BIKES[id]) return;
  selectedBike = id;
  save(BIKE_KEY, id);
  game.setBike(id);
  applySelectorUI();
}

function selectWeather(id) {
  if (!WEATHERS[id]) return;
  selectedWeather = id;
  save(WEATHER_KEY, id);
  game.setWeather(id);
  applySelectorUI();
}

document.querySelectorAll('.seg-btn[data-bike]').forEach((b) => {
  b.addEventListener('click', () => {
    audio.init();
    audio.click();
    selectBike(b.dataset.bike);
  });
});
document.querySelectorAll('.seg-btn[data-weather]').forEach((b) => {
  b.addEventListener('click', () => {
    audio.init();
    audio.click();
    selectWeather(b.dataset.weather);
  });
});

// apply saved (or default) selections immediately
game.setBike(selectedBike);
game.setWeather(selectedWeather);
applySelectorUI();

window.__BZM = {
  game,
  audio,
  get best() {
    return best;
  },
  get bike() {
    return selectedBike;
  },
  get weather() {
    return selectedWeather;
  },
  selectBike,
  selectWeather,
};

// ---- screens --------------------------------------------------------------
const screens = {
  start: $('screen-start'),
  pause: $('screen-pause'),
  over: $('screen-over'),
};
const hud = $('hud');

function setScreen(name) {
  lastScreen = name;
  document.body.dataset.screen = name;
  screens.start.classList.toggle('hidden', name !== 'start');
  screens.pause.classList.toggle('hidden', name !== 'pause');
  screens.over.classList.toggle('hidden', name !== 'over');
  hud.classList.toggle('hidden', !(name === 'playing' || name === 'pause'));
}

// ---- best / mute UI -------------------------------------------------------
let lastBestShown = -1;
function updateBestLabels() {
  $('start-best').textContent = fmt(best);
  $('hud-best').textContent = fmt(best);
  lastBestShown = best;
}
function applyMuteUI() {
  document.body.classList.toggle('muted', muted);
  document.querySelectorAll('.sound-btn').forEach((b) => b.setAttribute('aria-pressed', muted ? 'true' : 'false'));
}
function toggleMute() {
  muted = !muted;
  audio.init();
  audio.setMuted(muted);
  save(MUTE_KEY, muted ? '1' : '0');
  applyMuteUI();
  showToast(muted ? '소리 꺼짐' : '소리 켜짐');
}

// ---- toast ----------------------------------------------------------------
let toastTimer = 0;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1700);
}

// ---- game flow ------------------------------------------------------------
function clearInput() {
  pointers.clear();
  keys.left = false;
  keys.right = false;
  keys.nitro = false;
  document.querySelectorAll('.hold-btn').forEach((b) => b.classList.remove('active'));
  syncInput();
}

function blurActive() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
}

function startGame() {
  blurActive();
  audio.init();
  audio.click();
  clearInput();
  $('flash').classList.remove('on');
  game.start();
  setScreen('playing');
  updateBestLabels();
}

function pauseGame() {
  if (game.state !== 'playing') return;
  blurActive();
  game.pause();
  audio.click();
  clearInput();
  setScreen('pause');
}

function resumeGame() {
  if (game.state !== 'paused') return;
  blurActive();
  audio.init();
  audio.click();
  game.resume();
  setScreen('playing');
}

function quitToMenu() {
  blurActive();
  audio.click();
  clearInput();
  game.toMenu();
  setScreen('start');
  updateBestLabels();
}

function handleGameOver(stats) {
  clearInput();
  const isNew = stats.score > best;
  if (isNew) {
    best = stats.score;
    save(BEST_KEY, best);
  }
  $('final-score').textContent = fmt(stats.score);
  $('new-best').classList.toggle('hidden', !isNew);
  $('stat-best').textContent = fmt(best);
  $('stat-dist').textContent = fmt(stats.distance) + ' m';
  $('stat-speed').textContent = stats.topSpeed + ' km/h';
  $('stat-combo').textContent = '×' + stats.comboMax;
  const url = location.href.split('?')[0].split('#')[0];
  const bikeLabel = BIKES[selectedBike].label;
  const weatherLabel = WEATHERS[selectedWeather].label;
  const shareText =
    '🏍️ BZM NIGHT RIDE — ' + fmt(stats.score) + '점 (' + bikeLabel + ' · ' + weatherLabel + ')\n' +
    '거리 ' + fmt(stats.distance) + 'm · 최고 ' + stats.topSpeed + 'km/h · 최대 콤보 ×' + stats.comboMax + '\n' +
    '바즐모 야간 라이딩, 최고 기록에 도전해봐!\n' + url;
  $('share-text').value = shareText;
  setScreen('over');
  updateBestLabels();
  if (isNew) showToast('NEW BEST! ' + fmt(best) + '점');
}

async function shareResult() {
  const ta = $('share-text');
  const text = ta.value;
  audio.click();
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (e) {
    /* fall through to execCommand */
  }
  if (!ok) {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      /* ignore */
    }
  }
  showToast(ok ? '공유 문구를 복사했어요!' : '문구를 길게 눌러 복사해 주세요');
}

// ---- callbacks from Game --------------------------------------------------
function handleToken(combo, gain) {
  const el = $('combo');
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
  const sc = $('score');
  sc.classList.remove('pop');
  void sc.offsetWidth;
  sc.classList.add('pop');
  if (combo > 1 && combo % 5 === 0) showToast('COMBO ×' + combo + '! +' + gain);
}

function handleEvent(type) {
  if (type === 'crash') {
    const fl = $('flash');
    fl.classList.remove('on');
    void fl.offsetWidth;
    fl.classList.add('on');
  } else if (type === 'cone') {
    showToast('콘 충돌! 속도가 줄었어요');
  }
}

// ---- HUD ------------------------------------------------------------------
let lastScoreShown = -1;
let lastSpeedShown = -1;
let lastFuelShown = -1;
let lastComboShown = -1;
let lastNitroActive = false;
let lastBoostClass = false;

function updateHud(g) {
  const sc = Math.floor(g.score);
  if (sc !== lastScoreShown) {
    lastScoreShown = sc;
    $('score').textContent = fmt(sc);
  }
  const kmh = Math.round(g.speed * 3.6);
  if (kmh !== lastSpeedShown) {
    lastSpeedShown = kmh;
    $('speed').textContent = kmh;
    $('speed-fill').style.width = Math.min(100, (kmh / (g.maxKmh || 290)) * 100).toFixed(1) + '%';
  }
  const fuel = Math.round(g.fuel);
  if (fuel !== lastFuelShown || g.boosting !== lastNitroActive) {
    lastFuelShown = fuel;
    lastNitroActive = g.boosting;
    $('nitro-fill').style.width = Math.max(0, Math.min(100, g.fuel)).toFixed(1) + '%';
    const nw = $('nitro-wrap');
    nw.classList.toggle('low', g.fuel < 18);
    nw.classList.toggle('active', g.boosting);
  }
  const boosting = g.boostT > 0.35;
  if (boosting !== lastBoostClass) {
    lastBoostClass = boosting;
    document.body.classList.toggle('boosting', boosting);
  }
  const combo = g.combo;
  if (combo !== lastComboShown) {
    lastComboShown = combo;
    $('combo').classList.toggle('show', combo >= 2);
    $('combo-x').textContent = '×' + combo;
    const mult = 1 + Math.min(combo, 20) * 0.1;
    $('combo-mult').textContent = '점수 ×' + mult.toFixed(1);
  }
  if (combo >= 2) {
    $('combo-bar').style.width = Math.max(0, Math.min(1, g.comboTime / (g.comboTimeMax || 3.0))) * 100 + '%';
  }
}

// ---- input ----------------------------------------------------------------
const keys = { left: false, right: false, nitro: false };
const pointers = new Map();

function syncInput() {
  if (!game) return;
  let left = keys.left;
  let right = keys.right;
  let nitro = keys.nitro;
  for (const role of pointers.values()) {
    if (role === 'left' || role === 'canvas-left') left = true;
    else if (role === 'right' || role === 'canvas-right') right = true;
    else if (role === 'nitro') nitro = true;
  }
  game.input.left = left;
  game.input.right = right;
  game.input.nitro = nitro;
}

function setKey(name, value) {
  keys[name] = value;
  syncInput();
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  const blockKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
  if (blockKeys.indexOf(code) !== -1) e.preventDefault();
  if (e.repeat) return;
  audio.init();

  if (code === 'ArrowLeft' || code === 'KeyA') {
    setKey('left', true);
  } else if (code === 'ArrowRight' || code === 'KeyD') {
    setKey('right', true);
  } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyW' || code === 'ArrowUp') {
    if (game.state === 'playing') {
      setKey('nitro', true);
    } else if (code === 'Space') {
      if (game.state === 'menu' || game.state === 'gameover') startGame();
    }
  } else if (code === 'Enter') {
    if (game.state === 'menu' || game.state === 'gameover') startGame();
    else if (game.state === 'paused') resumeGame();
  } else if (code === 'Escape' || code === 'KeyP') {
    if (game.state === 'playing') pauseGame();
    else if (game.state === 'paused') resumeGame();
  } else if (code === 'KeyM') {
    toggleMute();
  } else if (code === 'KeyR') {
    if (game.state === 'gameover' || game.state === 'paused') startGame();
  }
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') setKey('left', false);
  else if (code === 'ArrowRight' || code === 'KeyD') setKey('right', false);
  else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyW' || code === 'ArrowUp') setKey('nitro', false);
});

function bindHold(el, role) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.init();
    if (game.state !== 'playing') return;
    pointers.set(e.pointerId, role);
    try {
      el.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    el.classList.add('active');
    syncInput();
  });
  const end = (e) => {
    if (pointers.get(e.pointerId) === role) {
      pointers.delete(e.pointerId);
      el.classList.remove('active');
      syncInput();
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

bindHold($('btn-left'), 'left');
bindHold($('btn-right'), 'right');
bindHold($('btn-nitro'), 'nitro');

// tap / hold left or right half of the scene to steer (mobile-friendly)
const canvasEl = $('game-canvas');
canvasEl.addEventListener('pointerdown', (e) => {
  if (game.state !== 'playing') return;
  const role = e.clientX < window.innerWidth / 2 ? 'canvas-left' : 'canvas-right';
  pointers.set(e.pointerId, role);
  try {
    canvasEl.setPointerCapture(e.pointerId);
  } catch (err) {
    /* ignore */
  }
  syncInput();
});
function endCanvasPointer(e) {
  const role = pointers.get(e.pointerId);
  if (role === 'canvas-left' || role === 'canvas-right') {
    pointers.delete(e.pointerId);
    syncInput();
  }
}
canvasEl.addEventListener('pointerup', endCanvasPointer);
canvasEl.addEventListener('pointercancel', endCanvasPointer);
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('pointerdown', () => audio.init(), { passive: true });
window.addEventListener('touchstart', () => document.body.classList.add('is-touch'), { passive: true, once: true });

// ---- buttons --------------------------------------------------------------
$('btn-start').addEventListener('click', startGame);
$('btn-retry').addEventListener('click', startGame);
$('btn-resume').addEventListener('click', resumeGame);
$('btn-pause-restart').addEventListener('click', startGame);
$('btn-pause-home').addEventListener('click', quitToMenu);
$('btn-home').addEventListener('click', quitToMenu);
$('btn-pause').addEventListener('click', pauseGame);
$('btn-share').addEventListener('click', shareResult);
document.querySelectorAll('.sound-btn').forEach((b) => b.addEventListener('click', toggleMute));

// ---- auto pause -----------------------------------------------------------
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') pauseGame();
});
window.addEventListener('blur', () => {
  if (game.state === 'playing') pauseGame();
});

// ---- resize ---------------------------------------------------------------
let resizeTimer = 0;
function onResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => game.resize(), 60);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);

// ---- boot -----------------------------------------------------------------
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
  document.body.classList.add('is-touch');
}
applyMuteUI();
updateBestLabels();
setScreen('start');
