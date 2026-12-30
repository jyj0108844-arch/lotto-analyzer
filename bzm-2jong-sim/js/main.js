// 바즐모 2종소형 기능시험 연습장 v4 — UI · 입력 · 기록 · 공유 · 명예의 전당 · 날씨/커스터마이즈/고스트/미션
import { SoundEngine } from './audio.js?v=35';
import { Game } from './game.js?v=35';
import { COURSES, ORDER, PASS_SCORE, GUIDE_POINTS, GUIDE_REAR_POINTS, guljeolSignedDist } from './course.js?v=35';
import { Leaderboard, LB_MAX, sanitizeNick, normDiff, kstWeekStart, kstWeekEnd, kstWeekLabel, kstWeekRange, kstMonthDay } from './leaderboard.js?v=35';
import { WEATHERS, WEATHER_IDS, getWeatherPreset } from './weather.js?v=35';
import { BIKE_STYLES, HELMET_COLORS } from './entities.js?v=35';
import { drawRunMap, locatePenalty, locatePenaltyShort } from './map.js?v=35';

const $ = (id) => document.getElementById(id);
const REC_KEY = 'bzm-2jong-records-v1';
const MUTE_KEY = 'bzm-2jong-muted-v1';
const STEER_KEY = 'bzm-2jong-steer-mode-v1';
// v4
const WEATHER_KEY = 'bzm-2jong-weather-v1';
const BIKE_KEY = 'bzm-2jong-bike-v1';
const HELMET_KEY = 'bzm-2jong-helmet-v1';
const GHOST_KEY = 'bzm-2jong-ghost-v1';
const GHOST_ON_KEY = 'bzm-2jong-ghost-on-v1';
const QUALITY_KEY = 'bzm-2jong-quality-v1';
const MISSIONS_KEY = 'bzm-2jong-missions-v1';
// v4.3: 난이도 (기본 노멀 · 하드(실전))
const DIFF_KEY = 'bzm-2jong-difficulty-v1';
const isHardResult = (r) => !!r && r.difficulty === 'hard';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// v5.1: 슬라이드 핸들바 노브가 트랙 중앙에서 좌우로 움직이는 비율(0.40 = 트랙 폭의 ±40%) —
//   노브 표시(updateSteerDisplay)와 손가락 입력 매핑(sliderValueFromEvent)이 같은 눈금을 쓰도록 하나로 묶는다.
//   → 노브가 끝(10%/90% 지점)에 닿는 순간 입력이 정확히 ±1.0 = 버튼 풀 입력과 같은 각도.
const SLIDER_SPAN = 0.40;

function loadJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) { return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
}

// ---------- 오류 표면 ----------
const errBox = $('error-box');
window.__errors = [];
function showFatal(msg, stack) {
  const full = String(msg) + (stack ? '\n' + String(stack).split('\n').slice(0, 4).join(' | ') : '');
  window.__errors.push(full);
  if (errBox) {
    errBox.hidden = false;
    errBox.textContent = '오류: ' + full;
  }
}
window.addEventListener('error', (e) => showFatal((e && e.message) || 'Unknown error', e && e.error && e.error.stack));
window.addEventListener('unhandledrejection', (e) => showFatal((e && e.reason) || 'Unhandled rejection', e && e.reason && e.reason.stack));

// ---------- 오디오 ----------
const audio = new SoundEngine();
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; } })();
audio.muted = muted;

// ---------- 게임 ----------
const canvas = $('game-canvas');
let game;
try {
  game = new Game(canvas, audio, { onStart, onPenalty, onFinish, onFrame, onAutoPause, onWarning });
} catch (e) {
  showFatal(e && e.message ? e.message : String(e));
  throw e;
}

// ---------- 명예의 전당 (닉네임 + 순위표 TOP 100) ----------
const lb = new Leaderboard();

// ---------- v4: 저장된 설정 (날씨·바이크·헬멧·고스트·품질) ----------
let currentWeather = (() => { const v = loadJSON(WEATHER_KEY, 'day'); return WEATHER_IDS.includes(v) ? v : 'day'; })();
let bikeStyle = (() => { const v = loadJSON(BIKE_KEY, 'cruiser'); return BIKE_STYLES.some((b) => b.id === v) ? v : 'cruiser'; })();
let helmetColor = (() => { const v = loadJSON(HELMET_KEY, 'white'); return HELMET_COLORS.some((h) => h.id === v) ? v : 'white'; })();
let ghostOn = (() => { const v = loadJSON(GHOST_ON_KEY, true); return v !== false; })();
let qualityMode = (() => { const v = loadJSON(QUALITY_KEY, 'auto'); return (v === 'auto' || v === 'high' || v === 'light') ? v : 'auto'; })();
let difficulty = (() => { const v = loadJSON(DIFF_KEY, 'normal'); return v === 'hard' ? 'hard' : 'normal'; })();
let ghosts = loadJSON(GHOST_KEY, {});
let runWeather = currentWeather;
let runGhostUsed = false;
let ghostNewBest = false;
let lastMissions = null;

let screen = 'start';
let mode = 'full';
let records = loadJSON(REC_KEY, {});
let toastTimer = 0;
let flashTimer = 0;
let lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1, deg: null };
let boardTab = 'full';
let boardDiff = 'normal';   // v5.0: 순위표 난이도 탭 (normal | hard)
let boardView = 'week';     // v5.0: 순위표 기간 탭 (week = 이번 주 TOP 100 | hof = 1년 명예의 전당)
let boardReturn = 'start';
let guideReturn = 'start';
let lastResult = null;
let lastEntryId = null;

function setScreen(s) {
  screen = s;
  document.body.dataset.screen = s;
}

// ---------- 조작 방식 (버튼 / 슬라이드) ----------
let steerMode = 'button';
try {
  const saved = localStorage.getItem(STEER_KEY);
  if (saved === 'slide' || saved === 'button') steerMode = saved;
} catch (e) { /* ignore */ }

function applySteerMode(m, save) {
  steerMode = m === 'slide' ? 'slide' : 'button';
  game.setSteerMode(steerMode);
  document.body.dataset.steer = steerMode;
  if (save) { try { localStorage.setItem(STEER_KEY, steerMode); } catch (e) { /* ignore */ } }
  document.querySelectorAll('.steer-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.steer === steerMode));
  const hint = $('touch-hint');
  if (hint) {
    hint.innerHTML = steerMode === 'slide'
      ? '왼쪽 <b>핸들바</b>를 누른 채 좌우로 밀어 조향 · 오른쪽 <b>CLUTCH</b>/<b>GO</b> 동시에 OK'
      : '왼쪽 <b>◀ ▶</b> 조향 · 오른쪽 <b>CLUTCH</b>(천천히) / <b>GO</b>(스로틀)';
  }
  const slider = $('steer-slider');
  if (slider) {
    slider.classList.remove('steer-left', 'steer-right', 'down');
    const knob = $('ss-knob'); if (knob) knob.style.left = '50%';
    const fill = $('ss-fill'); if (fill) { fill.style.left = '50%'; fill.style.width = '0'; }
    const degEl = $('ss-deg'); if (degEl) degEl.textContent = '0°';
    slider.setAttribute('aria-valuenow', '0');
    slider.setAttribute('aria-valuetext', '정면');
  }
  lastFrame.deg = null;
}

// 조작 방식 토글 (시작 화면 + 일시정지 메뉴의 같은 버튼 세트)
document.querySelectorAll('.steer-seg .seg-btn').forEach((b) => {
  b.addEventListener('click', () => {
    audio.unlock();
    audio.uiClick();
    applySteerMode(b.dataset.steer, true);
  });
});

// ---------- 시작 화면 ----------
function renderBest() {
  const full = records.full;
  const el = $('start-best');
  if (!el) return;
  if (full && typeof full.score === 'number') {
    const stamp = full.pass ? '<span class="ok">합격</span>' : '<span class="no">불합격</span>';
    el.innerHTML = `전체 시험 최고 <b>${full.score}점</b> ${stamp} · ${Number(full.time || 0).toFixed(1)}초 <span class="plays">(${full.plays || 1}회 도전)</span>`;
  } else {
    el.innerHTML = '아직 기록이 없어요 — 첫 시험에 도전해 보세요!';
  }
  for (const id of ORDER) {
    const card = document.querySelector(`.course-card[data-mode="${id}"] .cc-best`);
    if (!card) continue;
    const rec = records[id];
    card.textContent = rec && typeof rec.score === 'number' ? `최고 ${rec.score}점 ${rec.pass ? '합격' : '불합격'}` : '기록 없음';
  }
}

const startBtns = [$('btn-full'), ...document.querySelectorAll('.course-card')];
startBtns.forEach((b) => {
  b.addEventListener('click', () => {
    audio.unlock();
    audio.uiClick();
    beginRun(b.id === 'btn-full' ? 'full' : b.dataset.mode);
  });
});

document.querySelectorAll('.sound-btn').forEach((b) => {
  b.addEventListener('click', () => toggleMute());
});
function renderMute() {
  document.querySelectorAll('.sound-btn').forEach((b) => {
    b.classList.toggle('muted', muted);
    const lbl = b.querySelector('.sb-label');
    if (lbl) lbl.textContent = muted ? '소리 꺼짐' : '소리 켜짐';
  });
}

function toggleMute() {
  muted = !muted;
  audio.setMuted(muted);
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
  renderMute();
  if (!muted) audio.uiClick();
}

// ======================================================================
//  v4: 날씨 4종 · 바이크 3종 · 헬멧 5색 · 그래픽 품질 · 고스트 토글
// ======================================================================
function persistPref(key, val) { saveJSON(key, val); }

function applyWeather(id, save = true) {
  const wid = WEATHER_IDS.includes(id) ? id : 'day';
  currentWeather = wid;
  game.setWeather(wid);
  document.body.dataset.weather = wid;
  document.querySelectorAll('[data-weather]').forEach((b) => b.classList.toggle('active', b.dataset.weather === wid));
  if (save) persistPref(WEATHER_KEY, wid);
  return wid;
}

function applyBikeStyle(id, save = true) {
  const sid = BIKE_STYLES.some((b) => b.id === id) ? id : 'cruiser';
  bikeStyle = sid;
  game.setBikeStyle(sid);
  document.querySelectorAll('[data-bike]').forEach((b) => b.classList.toggle('active', b.dataset.bike === sid));
  if (save) persistPref(BIKE_KEY, sid);
  return sid;
}

function applyHelmet(id, save = true) {
  const hid = HELMET_COLORS.some((h) => h.id === id) ? id : 'white';
  helmetColor = hid;
  game.setHelmet(hid);
  document.querySelectorAll('[data-helmet]').forEach((b) => b.classList.toggle('active', b.dataset.helmet === hid));
  if (save) persistPref(HELMET_KEY, hid);
  return hid;
}

function applyQuality(q, save = true) {
  const qid = (q === 'high' || q === 'light') ? q : 'auto';
  qualityMode = qid;
  game.setQuality(qid);
  document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('active', b.dataset.quality === qid));
  if (save) persistPref(QUALITY_KEY, qid);
  return qid;
}

// ======================================================================
//  v4.3: 난이도 — 노멀 / 하드(실전)
// ======================================================================
function updateHudDifficulty() {
  const el = $('hud-diff');
  if (!el) return;
  const hard = difficulty === 'hard';
  el.textContent = hard ? 'HARD' : 'NORMAL';
  el.classList.toggle('hard', hard);
  el.classList.toggle('normal', !hard);
  el.setAttribute('aria-label', hard ? '난이도 하드(실전)' : '난이도 노멀');
}

function applyDifficulty(id, save = true) {
  difficulty = id === 'hard' ? 'hard' : 'normal';
  game.setDifficulty(difficulty);
  document.body.dataset.difficulty = difficulty;
  document.querySelectorAll('[data-diff]').forEach((b) => {
    const on = b.dataset.diff === difficulty;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const desc = $('diff-desc');
  if (desc) {
    desc.textContent = difficulty === 'hard'
      ? '🔥 주행선 OFF · 노멀과 같은 실제 바이크 조향(38°·크롤 35°) · 무거운 핸들·반클러치 흔들림 · 엄격 판정(유예 1.2초)'
      : '🟢 하늘색 주행선으로 편하게 — 실제 바이크 조향(38°·크롤 35°) · 실제 시험장 규칙 그대로';
  }
  if (save) persistPref(DIFF_KEY, difficulty);
  updateHudDifficulty();
  updateGuideLabel();
  return difficulty;
}

document.querySelectorAll('[data-diff]').forEach((b) => {
  b.addEventListener('click', () => { audio.unlock(); audio.uiClick(); applyDifficulty(b.dataset.diff, true); });
});

function updateGhostUI() {
  const b = $('btn-ghost');
  if (!b) return;
  b.classList.toggle('active', ghostOn);
  const lbl = b.querySelector('.ghost-lbl');
  if (lbl) lbl.textContent = ghostOn ? '고스트 ON' : '고스트 OFF';
  const anyGhost = ORDER.some((m) => ghosts[m] || ghosts[m + ':hard']) || !!ghosts.full;
  b.classList.toggle('no-record', !anyGhost);
}

function toggleGhost() {
  ghostOn = !ghostOn;
  persistPref(GHOST_ON_KEY, ghostOn);
  game.setGhostEnabled(ghostOn);
  updateGhostUI();
}

function applyGhostForMode(mode) {
  // v4.3: 난이도별 고스트 (노멀: mode, 하드: mode:hard)
  const key = difficulty === 'hard' ? mode + ':hard' : mode;
  const g = ghosts[key] || null;
  game.setGhost(g);
  game.setGhostEnabled(ghostOn);
  runGhostUsed = !!(g && ghostOn);
}

// ---------- v4: 일일 미션 & 연속 합격 스트릭 ----------
function dayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
function addDaysKey(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dayKey(d);
}
function loadMissionState() {
  const today = dayKey();
  const st = loadJSON(MISSIONS_KEY, null) || {};
  const out = {
    date: st.date || today,
    progress: (st.progress && typeof st.progress === 'object') ? st.progress : {},
    streak: (st.streak && typeof st.streak === 'object') ? { count: st.streak.count || 0, last: st.streak.last || null, best: st.streak.best || 0 } : { count: 0, last: null, best: 0 },
    badges: Array.isArray(st.badges) ? st.badges : [],
  };
  if (out.date !== today) {
    out.date = today;
    out.progress = {};
  }
  // 스트릭이 어제보다 오래 끊겼으면 0으로 보여 준다 (오늘 아직 합격 전)
  if (out.streak.last && out.streak.last !== today && out.streak.last !== addDaysKey(-1)) out.streak.count = 0;
  return out;
}

const MISSION_SETS = [
  { id: 'guljeolClean', icon: '①', text: '굴절코스 무감점 통과' },
  { id: 'fullPass', icon: '🏆', text: '전체시험 90점 이상 합격' },
];
const MISSION_EXTRA = [
  { id: 'rainPerfect', icon: '🌧️', text: '비 오는 날 100점 완주' },    // 일
  { id: 'nightPass', icon: '🌙', text: '야간 시험장 90점 이상' },       // 월
  { id: 'sunsetPerfect', icon: '🌇', text: '황금 노을 100점 완주' },   // 화
  { id: 'rainPerfect', icon: '🌧️', text: '비 오는 날 100점 완주' },    // 수
  { id: 'ghostPass', icon: '👻', text: '고스트와 나란히 90점 이상' },   // 목
  { id: 'jopbeunClean', icon: '③', text: '좁은길코스 무감점 통과' },   // 금
  { id: 'slalomClean', icon: '④', text: '연속진로전환 무감점 통과' },   // 토
];

function todayMissions() {
  const extra = MISSION_EXTRA[new Date().getDay()];
  return [...MISSION_SETS, extra];
}

function evaluateMissions(result, ctx) {
  const done = {};
  const dq = !!result.dq;
  const pen = result.penalties || [];
  const score = result.score;
  const mode = result.mode;
  const weather = ctx.weather;
  const noPen = (cid) => !pen.some((p) => p.course === cid);
  if (!dq) {
    if (mode === 'guljeol' ? score === 100 : noPen('guljeol')) done.guljeolClean = true;
    if (mode === 'full' && score >= 90) done.fullPass = true;
    if (mode === 'jopbeun' ? score === 100 : noPen('jopbeun')) done.jopbeunClean = true;
    if (mode === 'slalom' ? score === 100 : noPen('slalom')) done.slalomClean = true;
    if (weather === 'rain' && score === 100) done.rainPerfect = true;
    if (weather === 'sunset' && score === 100) done.sunsetPerfect = true;
    if (weather === 'night' && score >= 90) done.nightPass = true;
    if (ctx.ghostUsed && score >= 90) done.ghostPass = true;
  }
  return done;
}

function updateMissionsAfterRun(result, ctx) {
  const st = loadMissionState();
  const ev = evaluateMissions(result, ctx);
  for (const m of todayMissions()) {
    if (ev[m.id]) st.progress[m.id] = true;
  }
  // 연속 합격 스트릭 (하루에 한 번만 +1)
  if (!result.dq && result.pass) {
    const today = dayKey();
    if (st.streak.last !== today) {
      if (st.streak.last === addDaysKey(-1)) st.streak.count = (st.streak.count || 0) + 1;
      else st.streak.count = 1;
      st.streak.last = today;
      st.streak.best = Math.max(st.streak.best || 0, st.streak.count);
    }
  }
  // 오늘 미션 3종 모두 완료 → "오늘의 미션 완성" 배지
  const allDone = todayMissions().every((m) => st.progress[m.id]);
  if (allDone && !st.badges.includes('daily-' + st.date)) {
    st.badges.push('daily-' + st.date);
    if (st.badges.length > 14) st.badges = st.badges.slice(-14);
  }
  saveJSON(MISSIONS_KEY, st);
  lastMissions = st;
  renderMissions();
  return st;
}

function renderMissions() {
  const st = loadMissionState();
  const ms = $('ms-streak');
  const mb = $('ms-best');
  if (ms) ms.textContent = `${st.streak.count || 0}일`;
  if (mb) mb.textContent = `최고 ${st.streak.best || 0}일`;
  const list = $('ms-list');
  if (list) {
    list.innerHTML = '';
    for (const m of todayMissions()) {
      const done = !!st.progress[m.id];
      const li = document.createElement('li');
      li.className = 'ms-item' + (done ? ' done' : '');
      li.innerHTML = `<span class="ms-ico">${m.icon}</span><span class="ms-txt">${esc(m.text)}</span><span class="ms-chk">${done ? '✔ 완료' : '도전'}</span>`;
      list.appendChild(li);
    }
  }
  const badges = $('ms-badges');
  if (badges) {
    const arr = [];
    const c = st.streak.best || 0;
    if (c >= 3) arr.push(['🥉', '연속 합격 3일']);
    if (c >= 7) arr.push(['🥈', '연속 합격 7일']);
    if (c >= 15) arr.push(['🥇', '연속 합격 15일']);
    if (c >= 30) arr.push(['🏆', '연속 합격 30일']);
    if (st.badges.includes('daily-' + st.date)) arr.push(['🏅', '오늘의 미션 완성!']);
    badges.innerHTML = arr.length
      ? arr.map(([i, t]) => `<span class="ms-badge">${i} ${esc(t)}</span>`).join('')
      : '<span class="ms-badge none">배지 없음 — 연속 합격 3일부터 🥉</span>';
  }
}

// ---------- v4: 결과 화면 감점 지도 + 핀 카드 ----------
function renderResultMap(result) {
  game && null;
  const canvas = $('res-map');
  if (canvas) {
    try { drawRunMap(canvas, result); } catch (e) { /* optional */ }
  }
  const list = $('res-pins');
  if (!list) return;
  list.innerHTML = '';
  const pens = (result.penalties || []).filter((p) => typeof p.x === 'number');
  if (result.dq) {
    const li = document.createElement('li');
    li.className = 'pin-row dq';
    li.textContent = `실격 — ${result.dq}`;
    list.appendChild(li);
    // v4.6: 과제 미이행 등 실격 위치도 지도 핀으로 함께 보여 준다 (있을 때만)
    if (!pens.length) return;
  } else if (!pens.length) {
    const li = document.createElement('li');
    li.className = 'pin-row none';
    li.textContent = '감점 핀 없음 — 완벽한 주행! 🎉';
    list.appendChild(li);
    return;
  }
  pens.forEach((p, i) => {
    const li = document.createElement('li');
    li.className = 'pin-row';
    const label = PENALTY_LABEL[p.reason] || p.reason;
    const isTaskFail = String(p.reason).includes('과제 미이행');
    li.innerHTML = `<span class="pin-no">${i + 1}</span><span class="pin-loc">${esc(locatePenalty(p))}</span><span class="pin-rs">${esc(label)}</span><span class="pin-tm">${Number(p.t || 0).toFixed(1)}초</span><b class="pin-pt">${isTaskFail ? '실격' : '-10'}</b>`;
    li.title = locatePenalty(p) + ' · ' + label;
    list.appendChild(li);
  });
}

function saveGhostIfBetter(result) {
  ghostNewBest = false;
  if (result.dq) return;
  const tr = result.trace;
  if (!tr || !tr.t || tr.t.length < 2) return;
  const gkey = isHardResult(result) ? result.mode + ':hard' : result.mode;
  const prev = ghosts[gkey];
  const better = !prev || result.score > (prev.score || -1) || (result.score === (prev.score || -1) && result.time < (prev.time || 1e9));
  if (!better) return;
  ghosts[gkey] = {
    score: result.score,
    time: +Number(result.time).toFixed(2),
    t: tr.t,
    x: tr.x,
    d: tr.d,
    phi: tr.phi,
    steer: tr.steer,
  };
  saveJSON(GHOST_KEY, ghosts);
  ghostNewBest = true;
  updateGhostUI();
}

// ---------- 플레이 ----------
function beginRun(m) {
  mode = m;
  // v4.2: 시작 시 자동 전체화면 요청 제거 — 안드로이드 Chrome 전체화면 시스템 토스트가 하단 조종 버튼을 가리기 때문.
  // 전체화면은 우측 상단 '전체화면' 버튼(직접 클릭)이나 F 키로만 켠다.
  lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1, deg: null };
  $('hud-score-val').textContent = '100';
  $('hud-score-val').classList.remove('low');
  hideToast();
  hidePA();
  setScreen('play');
  game.startRun(m);
  runWeather = currentWeather;
  applyGhostForMode(m);
  ghostNewBest = false;
  updateHudDifficulty();
  updateCamLabel();
  updateGuideLabel();
  applySteerMode(steerMode, false);
  // v3: 시험 시작 안내방송
  showPA('응시자, 안전 확인 후 출발하세요.', { say: '응시자, 안전 확인 후 출발하세요.', dur: 2400, chime: true });
}

function onStart() {
  // 출발 차임 시점
}

const COURSE_BY_ID = COURSES;

function onFrame(f) {
  if (screen !== 'play') return;
  if (f.score !== lastFrame.score) {
    lastFrame.score = f.score;
    const el = $('hud-score-val');
    el.textContent = String(f.score);
    el.classList.toggle('low', f.score < PASS_SCORE);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  const spd = Math.round(f.speed);
  if (spd !== lastFrame.speed) {
    lastFrame.speed = spd;
    $('hud-speed').textContent = String(spd);
  }
  const tm = fmtTime(f.time);
  if (tm !== lastFrame.time) {
    lastFrame.time = tm;
    $('hud-time').textContent = tm;
  }
  const cid = f.courseId || '';
  if (cid !== lastFrame.course) {
    lastFrame.course = cid;
    const badge = $('course-badge');
    if (cid && COURSE_BY_ID[cid]) {
      const c = COURSE_BY_ID[cid];
      badge.querySelector('.badge-icon').textContent = c.icon;
      badge.querySelector('.badge-name').textContent = c.name;
      // v3: 코스 진입 안내방송
      const pa = PA_COURSE[cid];
      if (pa && screen === 'play' && f.phase === 'run') {
        showPA(pa.text, { say: pa.say, dur: 1800 });
        audio.paTick();
      }
    } else {
      badge.querySelector('.badge-icon').textContent = '·';
      badge.querySelector('.badge-name').textContent = '연결 구간';
    }
  }
  const tiltPct = Math.round(Math.min(1, f.tilt) * 100);
  if (tiltPct !== lastFrame.tilt) lastFrame.tilt = tiltPct; // v3.1: 균형 바 HUD 제거(내부 물리는 유지)
  // v2: 현재 조향각(슬라이드 핸들바 표시)
  const deg = Math.round((f.steer || 0) * 180 / Math.PI);
  if (deg !== lastFrame.deg) {
    lastFrame.deg = deg;
    updateSteerDisplay(f.steer || 0, f.steerMax || 0.6632, deg);
  }
  // 출발 카운트다운
  const cdEl = $('hud-countdown');
  if (f.phase === 'run' && !f.moved) {
    if (lastFrame.cd !== f.countdown) {
      lastFrame.cd = f.countdown;
      cdEl.innerHTML = `출발까지 <b>${f.countdown}</b>초 — <span>GO를 눌러 출발하세요!</span>`;
    }
    cdEl.classList.remove('hidden');
  } else if (!cdEl.classList.contains('hidden')) {
    cdEl.classList.add('hidden');
  }
}

function updateSteerDisplay(steer, maxSteer, deg) {
  const slider = $('steer-slider');
  if (!slider) return;
  const norm = clamp(steer / maxSteer, -1, 1);
  const span = SLIDER_SPAN * 100; // 트랙 좌우 이동 폭(%) — sliderValueFromEvent와 같은 눈금
  const knob = $('ss-knob');
  const fill = $('ss-fill');
  const degEl = $('ss-deg');
  if (knob) knob.style.left = (50 - norm * span) + '%';
  if (fill) {
    if (norm >= 0) { fill.style.left = (50 - norm * span) + '%'; fill.style.width = (norm * span) + '%'; }
    else { fill.style.left = '50%'; fill.style.width = (-norm * span) + '%'; }
  }
  if (degEl) degEl.textContent = Math.abs(deg) + '°';
  slider.classList.toggle('steer-left', norm > 0.03);
  slider.classList.toggle('steer-right', norm < -0.03);
  slider.setAttribute('aria-valuenow', String(deg));
  slider.setAttribute('aria-valuetext', deg === 0 ? '정면' : (deg > 0 ? '왼쪽 ' + deg + '도' : '오른쪽 ' + (-deg) + '도'));
}

function onAutoPause() {
  if (screen === 'play') openPause();
}

// ---------- v3: 시험장 안내방송(PA) 배너 ----------
const PA_COURSE = {
  guljeol: { text: '① 굴절코스 진입', say: '굴절코스' },
  gokseon: { text: '② 곡선코스 진입', say: '곡선코스' },
  jopbeun: { text: '③ 좁은길코스 진입', say: '좁은길코스' },
  slalom: { text: '④ 연속진로전환코스 진입', say: '연속진로전환코스' },
};
const PENALTY_LABEL = {
  '검지선 접촉': '검지선 접촉',
  '발 땅에 닿음': '발 착지',
  '콘 접촉': '라바콘 접촉',
  '좁은길 이탈': '경로 이탈',
  '진로 미전환 (과제 미이행)': '진로 미전환 (과제 미이행)',
};
let paHideTimer = 0, paNextTimer = 0;
function showPA(text, { say = null, dur = 2200, chime = false } = {}) {
  const el = $('pa-banner');
  if (!el) return;
  const t = el.querySelector('.pa-text');
  if (t) t.textContent = text;
  el.classList.add('show');
  clearTimeout(paHideTimer);
  paHideTimer = setTimeout(() => el.classList.remove('show'), dur);
  if (chime) audio.paChime();
  if (say !== null && say !== undefined) audio.speak(say);
}
function hidePA() {
  clearTimeout(paHideTimer);
  clearTimeout(paNextTimer);
  const el = $('pa-banner');
  if (el) el.classList.remove('show');
}

// ---------- 감점 토스트 ----------
function onPenalty(p) {
  const el = $('toast');
  const label = PENALTY_LABEL[p.reason] || p.reason;
  el.innerHTML = `<b>감점 -10점</b> <span>· ${escapeHtml(label)}</span>`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
  // 화면 플래시
  const fl = $('flash');
  fl.classList.remove('on');
  void fl.offsetWidth;
  fl.classList.add('on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => fl.classList.remove('on'), 420);
  if (navigator.vibrate) {
    try { navigator.vibrate(60); } catch (e) { /* ignore */ }
  }
  if (game && game.react) game.react('penalty');
}

function hideToast() {
  $('toast').classList.remove('show');
}

// v4.6: 즉시 경고 토스트 (연속진로전환 진로 미전환 등 — 감점이 아닌 실격 경고)
function onWarning(w) {
  const el = $('toast');
  if (!el) return;
  el.innerHTML = `<b>${escapeHtml(w.reason || '경고')}</b> <span>· 즉시 실격</span>`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  const fl = $('flash');
  if (fl) {
    fl.classList.remove('on');
    void fl.offsetWidth;
    fl.classList.add('on');
  }
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => fl && fl.classList.remove('on'), 420);
  if (navigator.vibrate) {
    try { navigator.vibrate(90); } catch (e) { /* ignore */ }
  }
  if (game && game.react) game.react('penalty');
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeHtml = esc;

// ---------- 결과 ----------
const TIPS = {
  '검지선 접촉': '굴절·곡선은 모퉁이에 닿기 전에 미리 속도를 줄이고, 바깥쪽으로 크게 돌아 안쪽 검지선을 살리세요.',
  '발 땅에 닿음': '속도가 2.0km/h 아래로 떨어지면 균형을 잃어요. CLUTCH(반클러치)를 누른 채 4km/h 안팎으로 천천히 가세요.',
  '콘 접촉': '연속진로전환은 3개씩 묶인 콘의 반대쪽 빈 틈(4.5m 간격)을 일정한 리듬으로 번갈아 지나가세요.',
  '좁은길 이탈': '좁은길(폭 40cm)은 앞바퀴가 아니라 1.4m 앞을 보며 작게 조향하고, CLUTCH로 일정한 속도를 유지하세요.',
  '진로 미전환 (과제 미이행)': '연속진로전환은 3개 묶음 콘의 반대쪽 빈 틈을 1번 오른쪽 → 2번 왼쪽 → 3번 오른쪽 → 4번 왼쪽 → 5번 오른쪽 순서로 지그재그로 다 통과해야 해요.',
  '실격': '출발 신호 후 20초 안에 출발하고, 절대 시험장 경계 밖으로 나가지 마세요.',
  'PERFECT': '완벽해요! 실제 시험에서도 이대로 — 천천히, 크게, 반클러치로 — 가면 합격입니다.',
};

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function onFinish(result) {
  hideToast();
  const hardRes = isHardResult(result);
  // 기록 저장 (같은 점수면 더 빠른 시간을 남김 · 실격은 기록으로 치지 않음)
  // v4.3: 노멀은 기존 키 그대로, 하드는 mode:hard 로 따로 저장(기존 기록 유지·하위호환)
  const recKey = hardRes ? result.mode + ':hard' : result.mode;
  const prev = records[recKey] || { score: -1, time: 0, pass: false, plays: 0 };
  const isNewBest = !result.dq && result.score > (prev.score ?? -1);
  const rec = { score: prev.score ?? -1, time: prev.time || 0, pass: !!prev.pass, plays: (prev.plays || 0) + 1 };
  if (!result.dq) {
    if (result.score > rec.score) { rec.score = result.score; rec.time = result.time; }
    else if (result.score === rec.score && result.time < (rec.time || 1e9)) { rec.time = result.time; }
    if (result.pass) rec.pass = true;
  }
  records[recKey] = rec;
  saveJSON(REC_KEY, records);

  // v4: 고스트 최고 기록 저장 + 일일 미션/연속 합격 갱신
  saveGhostIfBetter(result);
  updateMissionsAfterRun(result, { weather: result.weather || runWeather, ghostUsed: runGhostUsed });

  // 결과 화면 구성
  const cname = (id) => (id && COURSES[id] ? COURSES[id].name : '시험장');
  const modeLabel = result.mode === 'full' ? '전체 시험 (4코스 연속)' : `${COURSES[result.mode].name} 집중 연습`;

  $('res-mode').textContent = modeLabel;
  // v4.3: 결과 화면 난이도 배지
  const rd = $('res-diff');
  if (rd) {
    rd.textContent = hardRes ? '🔥 HARD · 하드(실전)' : '노멀';
    rd.className = 'res-diff ' + (hardRes ? 'hard' : 'normal');
  }
  const stamp = $('res-stamp');
  if (result.dq) {
    stamp.textContent = '실격';
    stamp.className = 'stamp dq';
  } else if (result.pass) {
    stamp.textContent = result.score === 100 ? '합격 🎉' : '합격';
    stamp.className = 'stamp pass';
  } else {
    stamp.textContent = '불합격';
    stamp.className = 'stamp fail';
  }
  $('res-score').textContent = result.dq ? '실격' : String(result.score);
  $('res-score').className = 'res-score ' + (result.pass ? 'pass' : 'fail');
  const subEl = $('res-sub');
  // v4.3: 하드(실전) 합격 강조 문구
  // v4.6: 과제 미이행 실격 · 기준 점수 미만 즉시 종료(불합격) 안내
  if (result.dq) {
    const isTaskFail = String(result.dq).includes('과제 미이행');
    subEl.textContent = isTaskFail ? `${result.dq} — 과제 미이행 실격` : `사유: ${result.dq}`;
    subEl.className = 'res-sub';
  } else if (result.earlyFail) {
    subEl.textContent = '불합격입니다! 기준 점수 미만 — 그 자리에서 정지하고 하차하세요.';
    subEl.className = 'res-sub';
  } else if (hardRes && result.pass) {
    subEl.textContent = '🔥 하드(실전) 합격!';
    subEl.className = 'res-sub hard-pass';
  } else if (result.pass) {
    subEl.textContent = '90점 이상 — 합격입니다!';
    subEl.className = 'res-sub';
  } else {
    subEl.textContent = `합격 기준 90점 · ${90 - result.score}점 부족`;
    subEl.className = 'res-sub';
  }
  $('res-time').textContent = fmtTime(result.time);
  $('res-best').textContent = `${rec.score}점`;

  // 감점 내역
  const group = {};
  for (const p of result.penalties) {
    const key = p.reason;
    if (!group[key]) group[key] = { count: 0, courses: new Set() };
    group[key].count++;
    if (p.course) group[key].courses.add(cname(p.course));
  }
  const listEl = $('res-list');
  listEl.innerHTML = '';
  const keys = Object.keys(group).sort((a, b) => group[b].count - group[a].count);
  if (result.dq) {
    const li = document.createElement('li');
    li.className = 'none dqrow';
    li.textContent = `실격 — ${result.dq}`;
    listEl.appendChild(li);
  } else if (keys.length === 0) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = '감점 없음 — 100점 만점!';
    listEl.appendChild(li);
  } else {
    for (const k of keys) {
      const g = group[k];
      const li = document.createElement('li');
      li.innerHTML = `<span class="rk">${esc(k)}</span><span class="rc">${[...g.courses].join(' · ')}</span><b class="rp">${g.count}회 · -${g.count * 10}점</b>`;
      listEl.appendChild(li);
    }
  }
  $('res-tip').textContent = result.dq
    ? (String(result.dq).includes('과제 미이행') ? TIPS['진로 미전환 (과제 미이행)'] : TIPS['실격'])
    : (keys.length ? TIPS[keys[0]] || TIPS['검지선 접촉'] : TIPS['PERFECT']);

  // v4: 감점 지점 미니 지도 + 새 고스트 안내
  renderResultMap(result);
  const gn = $('res-ghost-note');
  if (gn) {
    gn.textContent = ghostNewBest ? '👻 새 고스트 기록 저장! 다음 도전 때 나란히 달려요.' : (runGhostUsed ? '👻 내 최고 기록 고스트와 함께 달렸어요.' : '');
    gn.classList.toggle('hidden', !gn.textContent);
  }

  // 공유 문구
  const share = buildShare(result, keys.map((k) => `${k} ${group[k].count}회`));
  $('share-text').value = share;
  $('btn-share').textContent = '공유 문구 복사';
  $('btn-share').classList.remove('copied');
  const nb = $('res-newbest');
  nb.classList.toggle('hidden', !(isNewBest && result.pass));

  // ---- 명예의 전당 등록 준비/자동 등록 ----
  lastResult = result;
  lastEntryId = null;
  const nick = lb.getNick();
  if ($('start-nick')) $('start-nick').value = nick;
  if ($('res-nick')) $('res-nick').value = nick;
  const regBtn = $('btn-lb-reg');
  if (result.dq) {
    if ($('res-nick')) $('res-nick').disabled = true;
    if (regBtn) regBtn.disabled = true;
    setResLbState('실격 기록은 순위에 등록되지 않아요', 'warn');
  } else {
    if ($('res-nick')) $('res-nick').disabled = false;
    if (regBtn) regBtn.disabled = false;
    if (nick) {
      registerResult(nick); // 닉네임이 이미 있으면 상시 자동 등록
    } else {
      setResLbState('닉네임을 입력하고 [순위 등록]을 누르면 명예의 전당에 올라가요', '');
    }
  }

  setScreen('result');
  renderBest();

  // v3: 종료선 통과 → 합격/불합격 안내방송 (v4: 결과 카드 위에 배너가 겹치지 않게 음성 안내만!) 
  hidePA();
  const finishMsg = result.dq
    ? (String(result.dq).includes('과제 미이행')
      ? '진로 미전환, 과제 미이행 실격입니다. 그 자리에서 정지하고 하차하세요.'
      : '실격입니다. 안전하게 정차 후 하차하세요.')
    : (result.pass ? '축하합니다. 합격입니다!'
      : (result.earlyFail ? '불합격입니다! 기준 점수 미만 — 그 자리에서 정지하고 하차하세요.' : '불합격입니다. 안전하게 정차 후 하차하세요.'));
  paNextTimer = setTimeout(() => audio.speak(finishMsg), 1950);
  if (game && game.react) game.react(result.dq ? 'fail' : (result.pass ? 'pass' : 'fail'));
}

function buildShare(result, penaltyDesc) {
  const url = 'https://jyj0108844-arch.github.io/lotto-analyzer/bzm-2jong-sim/';
  const diffTag = isHardResult(result) ? '[하드(실전)] ' : '';
  const title = `${diffTag}${result.mode === 'full' ? '바즐모 2종소형 기능시험' : `바즐모 2종소형 ${COURSES[result.mode].name}`}`;
  if (result.dq) {
    return `${title} — 실격 (${result.dq})\n다시 도전: ${url}`;
  }
  const head = `${title} — ${result.score}점 ${result.pass ? '합격!' : '불합격'}`;
  const detail = `소요시간 ${result.time.toFixed(1)}초 · 감점 ${result.penalties.length ? penaltyDesc.join(', ') : '없음 (100점 만점)'}`;
  return `${head}\n${detail}\n직접 도전해 보세요: ${url}`;
}

// 결과 화면 버튼
$('btn-retry').addEventListener('click', () => { audio.unlock(); audio.uiClick(); beginRun(mode); });
$('btn-go-home').addEventListener('click', () => { audio.uiClick(); goHome(); });
$('btn-try-full').addEventListener('click', () => { audio.unlock(); audio.uiClick(); beginRun('full'); });

function goHome() {
  // v4.2: 타이머·안내방송·토스트·엔진음·전체화면 상태까지 깔끔하게 정리하고 메인 메뉴로
  hidePA();
  hideToast();
  clearTimeout(toastTimer);
  clearTimeout(paNextTimer);
  audio.stopSpeech();
  audio.stopEngine();
  const cdEl = $('hud-countdown');
  if (cdEl) cdEl.classList.add('hidden');
  for (const k of Object.keys(game.input)) game.input[k] = false;
  sliderPointerId = null;
  document.querySelectorAll('.pad.down, #steer-slider.down').forEach((el) => el.classList.remove('down'));
  game.goHome();
  exitGameFullscreen();
  updateFullscreenLabel();
  renderBest();
  setScreen('start');
  const startEl = $('screen-start');
  if (startEl) startEl.scrollTop = 0;
  // 메인 메뉴 상태 초기화 — 남아 있는 history 상태/해시 없이 깨끗한 시작 주소로
  if (window.history && window.history.replaceState) {
    try { window.history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
  }
}

$('btn-share').addEventListener('click', async () => {
  const ta = $('share-text');
  const text = ta.value;
  let ok = false;
  try {
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      await navigator.share({ title: '바즐모 2종소형 기능시험 연습장', text });
      ok = true;
    }
  } catch (e) { /* canceled */ }
  if (!ok) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) { /* ignore */ }
  }
  if (!ok) {
    ta.focus();
    ta.select();
    try { document.execCommand('copy'); ok = true; } catch (e) { /* ignore */ }
  }
  if (ok) {
    $('btn-share').textContent = '복사했어요!';
    $('btn-share').classList.add('copied');
  }
});

// ---------- 닉네임 · 명예의 전당 등록 ----------
function setResLbState(text, cls) {
  const el = $('res-lb-state');
  if (!el) return;
  el.textContent = text;
  el.className = cls || '';
}

function regMsg(entry, rank, already) {
  const tabName = entry.course === 'full' ? '전체 시험' : COURSES[entry.course].name;
  const hardTag = entry.difficulty === 'hard' ? ' [하드]' : '';
  let where;
  if (rank > 0 && rank <= LB_MAX) where = `명예의 전당 ${tabName}${hardTag} ${rank}위!`;
  else if (rank > LB_MAX) where = `전체 ${rank}위 (상위 100위 밖)`;
  else where = '등록 완료';
  return already ? `이미 등록된 기록이에요 · ${where}` : `등록 완료 · ${where}`;
}

function registerResult(nickRaw) {
  if (!lastResult || lastResult.dq) return false;
  const nick = lb.setNick(nickRaw);
  if ($('res-nick')) $('res-nick').value = nick;
  if ($('start-nick')) $('start-nick').value = nick;
  if (!nick) { setResLbState('닉네임을 입력해 주세요 (한글/영문/숫자, 최대 12자)', 'warn'); return false; }
  const r = lb.submit({
    nick,
    course: lastResult.mode,
    difficulty: normDiff(lastResult.difficulty),
    score: lastResult.score,
    time: lastResult.time,
    steer: steerMode,
    cam: game.camMode,
  });
  if (!r.ok) {
    if (r.duplicate && r.entry) {
      lastEntryId = r.entry.id;
      setResLbState(regMsg(r.entry, lb.rankOf(r.entry, r.entry.course), true), 'ok');
    } else {
      setResLbState(r.reason, 'warn');
    }
    return false;
  }
  lastEntryId = r.entry.id;
  setResLbState(regMsg(r.entry, r.rank, false), 'ok');
  if (screen === 'board') renderBoard();
  return true;
}

if ($('btn-lb-reg')) {
  $('btn-lb-reg').addEventListener('click', () => {
    audio.uiClick();
    registerResult($('res-nick').value);
  });
}
if ($('res-nick')) {
  $('res-nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('res-nick').blur(); registerResult($('res-nick').value); } });
  $('res-nick').addEventListener('change', () => {
    const n = lb.setNick($('res-nick').value);
    $('res-nick').value = n;
    if ($('start-nick')) $('start-nick').value = n;
  });
}
if ($('start-nick')) {
  $('start-nick').addEventListener('change', () => {
    const n = lb.setNick($('start-nick').value);
    $('start-nick').value = n;
    if ($('res-nick')) $('res-nick').value = n;
  });
  $('start-nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('start-nick').blur(); } });
}

// ---------- 명예의 전당 (순위표 모달) ----------
const COURSE_TAB_NAME = {
  full: '전체 시험', guljeol: '① 굴절코스', gokseon: '② 곡선코스', jopbeun: '③ 좁은길코스', slalom: '④ 연속진로전환코스',
};

function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

// v5.0: 다음 주간 리셋(월요일 00:00 KST)까지 남은 시간
function fmtRemain(ms) {
  if (ms <= 0) return '곧 리셋';
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}일 ${hours}시간`;
  if (hours > 0) return `${hours}시간 ${mins}분`;
  return `${mins}분`;
}

function openBoard(returnTo, tab, diff) {
  boardReturn = returnTo === 'result' ? 'result' : 'start';
  if (tab && COURSE_TAB_NAME[tab]) boardTab = tab;
  // v5.0: 메인에서 고른 난이도(또는 방금 완주한 판의 난이도)로 자동 선택, 기간 탭은 '이번 주'가 기본
  boardDiff = normDiff(diff || difficulty);
  boardView = 'week';
  renderBoard();
  setScreen('board');
  lb.initRemote(true);   // v4.7: 순위표를 열면 규칙 확인을 즉시 다시 시도하고, 연결돼 있으면 바로 새로고침
}
function closeBoard() {
  audio.uiClick();
  setScreen(boardReturn === 'result' ? 'result' : 'start');
  if (screen === 'start') renderBest();
}

document.querySelectorAll('#lb-tabs .lb-tab').forEach((b) => {
  b.addEventListener('click', () => { audio.uiClick(); boardTab = b.dataset.course; renderBoard(); });
});
// v5.0: 기간 탭 (📅 이번 주 TOP 100 / 🏆 명예의 전당 (1년))
document.querySelectorAll('#lb-views .lb-view').forEach((b) => {
  b.addEventListener('click', () => { audio.uiClick(); boardView = b.dataset.lbView === 'hof' ? 'hof' : 'week'; renderBoard(); });
});
// v5.0: 난이도 탭 (🟢 노멀 / 🔥 하드(실전))
document.querySelectorAll('#lb-modes .lb-mode').forEach((b) => {
  b.addEventListener('click', () => { audio.uiClick(); boardDiff = normDiff(b.dataset.lbDiff); renderBoard(); });
});
if ($('btn-board-close')) $('btn-board-close').addEventListener('click', closeBoard);
if ($('btn-board-x')) $('btn-board-x').addEventListener('click', closeBoard);
if ($('btn-start-board')) $('btn-start-board').addEventListener('click', () => { audio.unlock(); audio.uiClick(); openBoard('start', 'full', difficulty); });
if ($('btn-res-board')) $('btn-res-board').addEventListener('click', () => { audio.uiClick(); openBoard('result', lastResult ? lastResult.mode : 'full', lastResult ? lastResult.difficulty : difficulty); });

function renderBoard() {
  // v5.0: 기간(이번 주/1년 명예의 전당) · 난이도(노멀/하드) · 코스 탭 — 선택한 조합의 기록만으로 따로 랭킹
  document.querySelectorAll('#lb-views .lb-view').forEach((b) => {
    const on = (b.dataset.lbView === 'hof' ? 'hof' : 'week') === boardView;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.querySelectorAll('#lb-tabs .lb-tab').forEach((b) => b.classList.toggle('active', b.dataset.course === boardTab));
  document.querySelectorAll('#lb-modes .lb-mode').forEach((b) => {
    const on = normDiff(b.dataset.lbDiff) === boardDiff;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const isHard = boardDiff === 'hard';
  const diffLabel = isHard ? '하드(실전)' : '노멀';
  const isHof = boardView === 'hof';
  const now = Date.now();
  const ws = kstWeekStart(now);
  const listEl = $('lb-list');
  const mineNick = lb.getNick();
  const periodEl = $('lb-period');
  const myEl = $('lb-myrank');
  listEl.textContent = '';
  listEl.classList.toggle('hof', isHof);
  myEl.textContent = '';
  const colDate = $('lb-col-date');
  if (colDate) colDate.textContent = isHof ? '주차' : '날짜';

  // 기간 안내 한 줄
  if (periodEl) {
    periodEl.textContent = isHof
      ? `🏆 최근 365일(52주) · 매주 월요일 00:00 KST에 주간 1~10위 헌액 · 동일 닉네임은 주간 최고 1개 · 이번 주(${kstWeekLabel(ws)})는 진행 중`
      : `📅 이번 주 (${kstWeekRange(ws)}) · 다음 리셋까지 ${fmtRemain(kstWeekEnd(now) - now)} · 월요일 00:00 KST 자동 리셋`;
  }

  if (!isHof) {
    // ---------- 📅 이번 주 TOP 100 (KST 월요일 00:00 ~ 일요일 23:59:59) ----------
    const list = lb.topThisWeek(boardTab, boardDiff, LB_MAX, now);
    if (!list.length) {
      const em = document.createElement('div');
      em.className = 'lb-empty';
      em.textContent = isHard
        ? '아직 이번 주 이 코스 하드(실전) 기록이 없어요 — 🔥 하드(실전)에 도전해 첫 이름을 올려 보세요!'
        : '아직 이번 주 이 코스 노멀 기록이 없어요 — 시험을 마치고 첫 이름을 올려 보세요!';
      listEl.appendChild(em);
    } else {
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const row = document.createElement('div');
        row.className = 'lb-row' + (i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '');
        if (mineNick && e.nick === mineNick) row.classList.add('mine');
        if (lastEntryId && e.id === lastEntryId) row.classList.add('latest');
        row.setAttribute('role', 'listitem');
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
        for (const [cls, txt] of [['c-rank', medal], ['c-score', e.score + '점'], ['c-time', fmtTime(e.time)], ['c-date', kstMonthDay(e.ts)]]) {
          const sp = document.createElement('span');
          sp.className = cls;
          sp.textContent = txt;
          row.appendChild(sp);
        }
        // v5.0: 모드별로 분리된 순위라 행 배지 생략 — 닉네임 영역을 넓게 사용(상단 모드 탭이 현재 모드를 표시)
        const nickSp = document.createElement('span');
        nickSp.className = 'c-nick';
        nickSp.textContent = e.nick;
        row.insertBefore(nickSp, row.querySelector('.c-score'));
        listEl.appendChild(row);
      }
    }
    // 내 최고 기록 배너 — 이번 주 + 선택한 모드 + 선택한 코스 기준
    if (mineNick) {
      const all = lb.allThisWeek(boardTab, boardDiff, now);
      const myIdx = all.findIndex((e) => e.nick === mineNick);
      myEl.classList.remove('hidden');
      if (myIdx >= 0) {
        const best = all[myIdx];
        const b1 = document.createElement('b');
        b1.textContent = `${mineNick}`;
        const rankTxt = myIdx + 1 <= LB_MAX ? `${myIdx + 1}위` : `${myIdx + 1}위 (상위 100위 밖)`;
        const b2 = document.createElement('b');
        b2.textContent = rankTxt;
        myEl.appendChild(document.createTextNode(`내 최고 기록(${diffLabel}): `));
        myEl.appendChild(b1);
        myEl.appendChild(document.createTextNode(` · ${best.score}점 · ${fmtTime(best.time)} — `));
        myEl.appendChild(document.createTextNode(`${COURSE_TAB_NAME[boardTab]} `));
        myEl.appendChild(b2);
      } else {
        myEl.appendChild(document.createTextNode(`닉네임 '`));
        const b = document.createElement('b');
        b.textContent = mineNick;
        myEl.appendChild(b);
        myEl.appendChild(document.createTextNode(`'의 이번 주 ${COURSE_TAB_NAME[boardTab]} ${diffLabel} 기록이 아직 없어요${isHard ? ' — 🔥 도전해 보세요!' : ' — 도전해 보세요!'}`));
      }
    } else {
      myEl.classList.add('hidden');
    }
  } else {
    // ---------- 🏆 명예의 전당 (1년) — 최근 365일(52주) 주차별 상위 1~10위 ----------
    const weeks = lb.hallOfFame(boardTab, boardDiff, now);
    if (!weeks.length) {
      const em = document.createElement('div');
      em.className = 'lb-empty';
      em.textContent = `아직 최근 1년 ${diffLabel} 헌액 기록이 없어요 — 매주 월요일 00:00에 주간 1~10위가 자동 헌액돼요!`;
      listEl.appendChild(em);
    } else {
      for (let wi = 0; wi < weeks.length; wi++) {
        const wk = weeks[wi];
        for (let i = 0; i < wk.entries.length; i++) {
          const e = wk.entries[i];
          const row = document.createElement('div');
          row.className = 'lb-row hof-row' + (i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '');
          if (wi > 0 && i === 0) row.classList.add('wk-first');
          if (mineNick && e.nick === mineNick) row.classList.add('mine');
          row.setAttribute('role', 'listitem');
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
          for (const [cls, txt] of [['c-rank', medal], ['c-score', e.score + '점'], ['c-time', fmtTime(e.time)]]) {
            const sp = document.createElement('span');
            sp.className = cls;
            sp.textContent = txt;
            row.appendChild(sp);
          }
          // 주차 배지 (날짜 열) — 이번 주는 '진행 중' 표시
          const wkSp = document.createElement('span');
          wkSp.className = 'c-date hof-week' + (wk.current ? ' live' : '');
          wkSp.appendChild(document.createTextNode(wk.label));
          if (wk.current) { const lv = document.createElement('i'); lv.textContent = '진행 중'; wkSp.appendChild(lv); }
          row.appendChild(wkSp);
          const nickSp = document.createElement('span');
          nickSp.className = 'c-nick';
          nickSp.textContent = e.nick;
          row.insertBefore(nickSp, row.querySelector('.c-score'));
          listEl.appendChild(row);
        }
      }
    }
    // 내 최고 헌액 배너 — 선택한 모드 + 코스 기준
    if (mineNick) {
      let found = null;
      for (const wk of weeks) {
        const idx = wk.entries.findIndex((e) => e.nick === mineNick);
        if (idx >= 0) { found = { wk, idx, entry: wk.entries[idx] }; break; }
      }
      myEl.classList.remove('hidden');
      if (found) {
        const b1 = document.createElement('b');
        b1.textContent = `${mineNick}`;
        const b2 = document.createElement('b');
        b2.textContent = `${found.wk.label} ${found.idx + 1}위`;
        myEl.appendChild(document.createTextNode(`내 최고 헌액(${diffLabel}): `));
        myEl.appendChild(b1);
        myEl.appendChild(document.createTextNode(` · ${found.entry.score}점 · ${fmtTime(found.entry.time)} — `));
        myEl.appendChild(document.createTextNode(`${COURSE_TAB_NAME[boardTab]} `));
        myEl.appendChild(b2);
      } else {
        myEl.appendChild(document.createTextNode(`닉네임 '`));
        const b = document.createElement('b');
        b.textContent = mineNick;
        myEl.appendChild(b);
        myEl.appendChild(document.createTextNode(`'의 ${COURSE_TAB_NAME[boardTab]} ${diffLabel} 명예의 전당 기록이 아직 없어요 — 이번 주 1~10위에 들면 헌액돼요!`));
      }
    } else {
      myEl.classList.add('hidden');
    }
  }
  const note = $('lb-note');
  if (lb.remoteState === 'ok') note.textContent = isHof
    ? `🌐 온라인 순위표 연결됨 (실시간 자동 새로고침) — 최근 365일(52주) 주차별 ${diffLabel} 상위 1~10위를 최신 주차부터 보여 줘요.`
    : `🌐 온라인 순위표 연결됨 (실시간 자동 새로고침) — 이번 주 ${diffLabel} 기록만 따로 순위를 매겨요. (점수 높은 순 → 같은 점수면 빠른 시간 순)`;
  else if (lb.remoteState === 'checking') note.textContent = '온라인 순위표 확인 중… (지금은 이 기기 기록을 보여 주고 있어요)';
  else note.textContent = '지금은 이 기기에 저장된 순위예요 · 온라인 공유 순위표는 서버 규칙이 열리면 자동으로 켜져요. (정렬: 점수 높은 순 → 같은 점수면 빠른 시간 순)';
}
lb.subscribe(() => { if (screen === 'board') renderBoard(); });

// ---------- v19: 사용법 모달 ----------
function openGuide(returnTo, goto) {
  guideReturn = returnTo === 'pause' ? 'pause' : 'start';
  setScreen('guide');
  updateInstallUI();
  const body = document.querySelector('#screen-guide .guide-body');
  if (body) {
    body.scrollTop = 0;
    if (goto === 'install') {           // v3.2: '📱 앱 설치' 버튼으로 열면 설치 안내 카드로 바로 스크롤
      const el = document.getElementById('guide-install');
      if (el) requestAnimationFrame(() => { body.scrollTop = Math.max(0, el.offsetTop - body.offsetTop - 6); });
    }
  }
}
function closeGuide() {
  audio.uiClick();
  setScreen(guideReturn === 'pause' ? 'pause' : 'start');
  if (screen === 'start') renderBest();
}
if ($('btn-start-guide')) $('btn-start-guide').addEventListener('click', () => { audio.unlock(); audio.uiClick(); openGuide('start'); });
if ($('btn-pause-guide')) $('btn-pause-guide').addEventListener('click', () => { audio.uiClick(); openGuide('pause'); });
if ($('btn-start-install')) $('btn-start-install').addEventListener('click', () => { audio.unlock(); audio.uiClick(); openGuide('start', 'install'); });
if ($('btn-pause-install')) $('btn-pause-install').addEventListener('click', () => { audio.uiClick(); openGuide('pause', 'install'); });

// ---------- v3.2: 스마트폰 홈 화면에 앱으로 설치하기 ----------
//   · 안드로이드 크롬: beforeinstallprompt 를 잡아 두었다가 '앱 설치하기' 원클릭 버튼으로 띄운다(지원 기기만 버튼 표시).
//   · 아이폰 사파리: 공유(□↑) → 홈 화면에 추가 → 추가 안내를 보여 준다.
//   · 이미 앱(standalone/fullscreen)으로 실행 중이면 "이미 앱으로 설치되어 실행 중이에요" 배너만 보여 준다.
let installPrompt = null;
function isStandaloneApp() {
  try {
    if (window.navigator.standalone === true) return true;               // iOS Safari 홈 화면 앱
    const mq = window.matchMedia;
    if (!mq) return false;
    return !!(mq('(display-mode: standalone)').matches || mq('(display-mode: fullscreen)').matches || mq('(display-mode: minimal-ui)').matches);
  } catch (e) { return false; }
}
function updateInstallUI() {
  const card = document.getElementById('guide-install');
  if (!card) return;
  const standalone = isStandaloneApp();
  card.classList.toggle('installed', standalone);
  card.classList.toggle('can-install', !!installPrompt && !standalone);
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  card.querySelectorAll('.inst-row[data-os]').forEach((row) => {
    row.classList.toggle('mine', (row.dataset.os === 'ios' && isIOS) || (row.dataset.os === 'android' && isAndroid));
  });
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; updateInstallUI(); });
window.addEventListener('appinstalled', () => { installPrompt = null; updateInstallUI(); });
if ($('btn-install-app')) {
  $('btn-install-app').addEventListener('click', async () => {
    if (!installPrompt) return;
    audio.unlock(); audio.uiClick();
    try { installPrompt.prompt(); await installPrompt.userChoice; } catch (e) { /* ignore */ }
    installPrompt = null;
    updateInstallUI();
  });
}
try {
  const mq = window.matchMedia && window.matchMedia('(display-mode: standalone)');
  if (mq && mq.addEventListener) mq.addEventListener('change', updateInstallUI);
} catch (e) { /* ignore */ }
if ($('btn-guide-x')) $('btn-guide-x').addEventListener('click', closeGuide);
if ($('btn-guide-close')) $('btn-guide-close').addEventListener('click', closeGuide);
if ($('screen-guide')) $('screen-guide').addEventListener('click', (e) => { if (e.target === $('screen-guide')) closeGuide(); });

// ---------- 일시정지 ----------
function openPause() {
  game.pause();
  setScreen('pause');
}
$('btn-pause').addEventListener('click', () => { if (screen === 'play') { audio.uiClick(); openPause(); } });
$('btn-resume').addEventListener('click', () => { audio.uiClick(); game.resume(); setScreen('play'); });
$('btn-restart').addEventListener('click', () => { audio.uiClick(); beginRun(mode); });
$('btn-pause-home').addEventListener('click', () => { audio.uiClick(); goHome(); });
// v4.2: 주행 중 우측 상단 원탭 홈 메뉴 버튼
if ($('btn-home')) {
  $('btn-home').addEventListener('click', () => {
    if (screen !== 'play' && screen !== 'pause') return;
    audio.uiClick();
    goHome();
  });
}

// ---------- v4.2: 메인 메뉴 나가기(종료) ----------
let exitModalTimer = 0;
function openExitModal() {
  clearTimeout(exitModalTimer);
  setScreen('exit');
}
function closeExitModal() {
  clearTimeout(exitModalTimer);
  setScreen('start');
  renderBest();
}
function tryExitApp() {
  audio.uiClick();
  // 1) 전체화면이면 먼저 해제
  exitGameFullscreen();
  updateFullscreenLabel();
  // 2) 브라우저 창 닫기 시도 (스크립트로 연 창이 아니면 브라우저가 막는다)
  try { window.close(); } catch (e) { /* ignore */ }
  // 3) 정책상 창이 안 닫히면 종료 안내 모달
  clearTimeout(exitModalTimer);
  exitModalTimer = setTimeout(() => { if (screen === 'start') openExitModal(); }, 350);
}
if ($('btn-exit')) $('btn-exit').addEventListener('click', tryExitApp);
if ($('btn-exit-again')) $('btn-exit-again').addEventListener('click', () => { audio.uiClick(); closeExitModal(); });
if ($('btn-exit-back')) {
  $('btn-exit-back').addEventListener('click', () => {
    audio.uiClick();
    if (window.history.length > 1) window.history.back();
    else closeExitModal();
  });
}
if ($('screen-exit')) $('screen-exit').addEventListener('click', (e) => { if (e.target === $('screen-exit')) closeExitModal(); });

// ---------- v4.8: 공유 · QR 모달 (로컬 QR 이미지 img/share-qr.png 번들 — 외부 API 없음) ----------
// QR에는 ?v= 없는 고정 주소가 들어 있어 항상 최신 버전으로 열린다.
const SHARE_URL = 'https://jyj0108844-arch.github.io/lotto-analyzer/bzm-2jong-sim/';
let shareFeedbackTimer = 0;
function setShareFeedback(text, warn) {
  const el = $('share-feedback');
  if (!el) return;
  clearTimeout(shareFeedbackTimer);
  el.textContent = text || '';
  el.classList.toggle('warn', !!warn);
  if (text) shareFeedbackTimer = setTimeout(() => { el.textContent = ''; el.classList.remove('warn'); }, 3200);
}
function openShare() {
  audio.unlock();
  setScreen('share');
  setShareFeedback('');
  const apiBtn = $('btn-share-api');
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (apiBtn) apiBtn.classList.toggle('hidden', !(mobile && typeof navigator.share === 'function'));
}
function closeShare() {
  audio.uiClick();
  setScreen('start');
  renderBest();
}
async function copyShareLink() {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(SHARE_URL);
      ok = true;
    }
  } catch (e) { /* ignore */ }
  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = SHARE_URL;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { ta.setSelectionRange(0, SHARE_URL.length); } catch (e) { /* ignore */ }
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
  }
  const btn = $('btn-share-copy');
  if (ok) {
    setShareFeedback('✅ 링크를 복사했어요! 친구에게 붙여넣기만 하면 돼요.');
    if (btn) {
      btn.textContent = '✅ 복사됨!';
      setTimeout(() => { btn.textContent = '📋 링크 복사'; }, 2000);
    }
  } else {
    const u = $('share-url');
    if (u) {
      try {
        const r = document.createRange();
        r.selectNodeContents(u);
        const s = window.getSelection();
        s.removeAllRanges(); s.addRange(r);
      } catch (e) { /* ignore */ }
    }
    setShareFeedback('주소가 선택되었어요 — 길게 눌러 복사해 주세요.', true);
  }
}
async function shareLinkApi() {
  try {
    await navigator.share({
      title: '바즐모 2종소형 기능시험 연습장',
      text: '실제 시험장 그대로! 2종소형 기능시험을 3D로 연습해 보세요 🏍️',
      url: SHARE_URL,
    });
    setShareFeedback('공유 창을 열었어요.');
  } catch (e) { /* canceled */ }
}
if ($('btn-share-qr')) $('btn-share-qr').addEventListener('click', () => { audio.uiClick(); openShare(); });
if ($('btn-share-x')) $('btn-share-x').addEventListener('click', closeShare);
if ($('btn-share-close')) $('btn-share-close').addEventListener('click', closeShare);
if ($('btn-share-copy')) $('btn-share-copy').addEventListener('click', copyShareLink);
if ($('btn-share-api')) $('btn-share-api').addEventListener('click', shareLinkApi);
if ($('screen-share')) $('screen-share').addEventListener('click', (e) => { if (e.target === $('screen-share')) closeShare(); });

// ---------- HUD 버튼 ----------
const CAM_NAME = { chase: '3인칭', fpv: '1인칭', top: '탑뷰' };
const CAM_NEXT = { chase: '1인칭', fpv: '탑뷰', top: '3인칭' };
function updateCamLabel() {
  const b = $('btn-cam');
  if (!b) return;
  const cur = game.camMode;
  b.classList.toggle('active', cur !== 'chase');
  b.querySelector('.hb-label').textContent = CAM_NEXT[cur];
  b.title = `시점 전환 (C) · 지금 ${CAM_NAME[cur]} → 누르면 ${CAM_NEXT[cur]}`;
  b.setAttribute('aria-label', `시점 전환 (현재 ${CAM_NAME[cur]}, 누르면 ${CAM_NEXT[cur]})`);
}
function updateGuideLabel() {
  const b = $('btn-guide');
  if (!b) return;
  const hard = game.difficulty === 'hard';
  b.classList.toggle('active', !hard && game.guideVisible);
  b.classList.toggle('locked', hard);
  b.querySelector('.hb-label').textContent = hard ? '주행선 OFF' : (game.guideVisible ? '주행선 ON' : '주행선 OFF');
  b.title = hard ? '하드(실전) — 주행선 사용 불가' : '추천 주행선 (G)';
}
$('btn-cam').addEventListener('click', () => { audio.uiClick(); game.toggleCam(); game.snapCamera = true; updateCamLabel(); });
$('btn-guide').addEventListener('click', () => {
  if (game.difficulty === 'hard') { audio.uiClick(); updateGuideLabel(); return; }
  audio.uiClick(); game.toggleGuide(); updateGuideLabel();
});

// ---------- v3.1: 전체화면 토글 ----------
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function requestGameFullscreen() {
  try {
    if (isFullscreen()) return;
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fn) {
      const p = fn.call(el);
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* ignore */ }
}
function exitGameFullscreen() {
  try {
    const fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (fn) {
      const p = fn.call(document);
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* ignore */ }
}
function toggleFullscreen() { if (isFullscreen()) exitGameFullscreen(); else requestGameFullscreen(); }
function updateFullscreenLabel() {
  const b = $('btn-fs');
  if (!b) return;
  const on = isFullscreen();
  const lbl = b.querySelector('.hb-label');
  if (lbl) lbl.textContent = on ? '전체화면 종료' : '전체화면';
  b.classList.toggle('active', on);
  b.title = on ? '전체화면 종료 (F)' : '전체화면 (F)';
}
document.addEventListener('fullscreenchange', updateFullscreenLabel);
document.addEventListener('webkitfullscreenchange', updateFullscreenLabel);
if ($('btn-fs')) $('btn-fs').addEventListener('click', () => { audio.uiClick(); toggleFullscreen(); });

// ---------- 홀딩 입력 (터치/마우스) ----------
const inputMap = {
  'btn-left': 'left',
  'btn-right': 'right',
  'btn-go': 'go',
  'btn-clutch': 'clutch',
};
for (const [id, key] of Object.entries(inputMap)) {
  const el = $(id);
  if (!el) continue;
  const press = (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    el.classList.add('down');
    game.input[key] = true;
    audio.unlock();
  };
  const release = (e) => {
    if (e) e.preventDefault();
    el.classList.remove('down');
    game.input[key] = false;
  };
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- v2: 슬라이드 핸들바 (누른 채 좌우로 밀면 비례 조향, 멀티터치 OK) ----------
const steerSlider = $('steer-slider');
let sliderPointerId = null;

function sliderValueFromEvent(e) {
  const track = $('ss-track');
  if (!track) return 0;
  const r = track.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  // v5.1: 반폭 = 노브 끝까지의 시각 이동폭(SLIDER_SPAN×트랙폭) — 어느 화면 폭에서도 노브 끝 = ±1.0
  //   (v2~v5.0은 half = 트랙폭/2 - 16px이어서 넓은 화면(트랙 236px)에서는 노브를 끝까지 밀어도 입력이 0.9255밖에 안 됐다 → 최대 50.3° vs 버튼 54.4°)
  const half = Math.max(20, r.width * SLIDER_SPAN);
  // 왼쪽으로 밀면 + (왼쪽 조향), 오른쪽으로 밀면 - (오른쪽 조향)
  return clamp((cx - e.clientX) / half, -1, 1);
}
if (steerSlider) {
  const slideStart = (e) => {
    if (screen !== 'play' || steerMode !== 'slide') return;
    e.preventDefault();
    sliderPointerId = e.pointerId;
    try { steerSlider.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    steerSlider.classList.add('down');
    game.input.slide = sliderValueFromEvent(e);
    audio.unlock();
  };
  const slideMove = (e) => {
    if (sliderPointerId === null || e.pointerId !== sliderPointerId) return;
    e.preventDefault();
    game.input.slide = sliderValueFromEvent(e);
  };
  const slideEnd = (e) => {
    if (e && e.pointerId !== undefined && sliderPointerId !== null && e.pointerId !== sliderPointerId) return;
    sliderPointerId = null;
    steerSlider.classList.remove('down');
    game.input.slide = 0;
  };
  steerSlider.addEventListener('pointerdown', slideStart);
  steerSlider.addEventListener('pointermove', slideMove);
  steerSlider.addEventListener('pointerup', slideEnd);
  steerSlider.addEventListener('pointercancel', slideEnd);
  steerSlider.addEventListener('lostpointercapture', slideEnd);
  steerSlider.addEventListener('contextmenu', (e) => e.preventDefault());
}

window.addEventListener('blur', () => {
  for (const k of Object.keys(game.input)) game.input[k] = false;
  sliderPointerId = null;
  document.querySelectorAll('.pad.down, #steer-slider.down').forEach((el) => el.classList.remove('down'));
});

// ---------- 키보드 (PC) ----------
const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'go', w: 'go', W: 'go', ' ': 'go',
  ArrowDown: 'clutch', s: 'clutch', S: 'clutch', Shift: 'clutch',
};
const KEYBTN = { left: 'btn-left', right: 'btn-right', go: 'btn-go', clutch: 'btn-clutch' };
window.addEventListener('keydown', (e) => {
  // 입력칸에 타이핑 중이면 게임 키를 가로채지 않는다
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  if (e.repeat) {
    if (KEYMAP[e.key]) e.preventDefault();
    return;
  }
  const k = KEYMAP[e.key];
  if (k) {
    if (screen === 'play') {
      e.preventDefault();
      game.input[k] = true;
      const b = $(KEYBTN[k]);
      if (b) b.classList.add('down');
    } else if (screen === 'start' && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      audio.unlock();
      beginRun('full');
    }
    return;
  }
  if (e.key === 'c' || e.key === 'C') {
    if (screen === 'play') { game.toggleCam(); game.snapCamera = true; updateCamLabel(); }
  } else if (e.key === 'g' || e.key === 'G') {
    if (screen === 'play') { game.toggleGuide(); updateGuideLabel(); }
  } else if (e.key === 'f' || e.key === 'F') {
    toggleFullscreen();
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMute();
  } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (screen === 'play') openPause();
    else if (screen === 'pause') { game.resume(); setScreen('play'); }
    else if (screen === 'board') closeBoard();
    else if (screen === 'guide' && e.key === 'Escape') closeGuide();
    else if (screen === 'share' && e.key === 'Escape') closeShare();
    else if (screen === 'exit' && e.key === 'Escape') closeExitModal();
  } else if (e.key === 'Enter' && screen === 'start') {
    audio.unlock();
    beginRun('full');
  }
});
window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.key];
  if (k) {
    game.input[k] = false;
    const b = $(KEYBTN[k]);
    if (b) b.classList.remove('down');
  }
});

document.addEventListener('contextmenu', (e) => {
  if (e.target && e.target.closest && e.target.closest('#controls')) e.preventDefault();
});

// ---------- v4: 날씨·커스터마이즈·품질·고스트 버튼 ----------
document.querySelectorAll('[data-weather]').forEach((b) => {
  b.addEventListener('click', () => { audio.unlock(); audio.uiClick(); applyWeather(b.dataset.weather, true); });
});
document.querySelectorAll('[data-bike]').forEach((b) => {
  b.addEventListener('click', () => { audio.unlock(); audio.uiClick(); applyBikeStyle(b.dataset.bike, true); });
});
document.querySelectorAll('[data-helmet]').forEach((b) => {
  b.addEventListener('click', () => { audio.unlock(); audio.uiClick(); applyHelmet(b.dataset.helmet, true); });
});
document.querySelectorAll('[data-quality]').forEach((b) => {
  b.addEventListener('click', () => { audio.unlock(); audio.uiClick(); applyQuality(b.dataset.quality, true); });
});
if ($('btn-ghost')) {
  $('btn-ghost').addEventListener('click', () => { audio.unlock(); audio.uiClick(); toggleGhost(); });
}

// ---------- 초기화 ----------
renderBest();
renderMute();
applySteerMode(steerMode, false);
const savedNick = lb.getNick();
if ($('start-nick')) $('start-nick').value = savedNick;
setScreen('start');
updateCamLabel();
updateGuideLabel();
updateFullscreenLabel();
updateInstallUI();
applyWeather(currentWeather, false);
applyBikeStyle(bikeStyle, false);
applyHelmet(helmetColor, false);
applyQuality(qualityMode, false);
applyDifficulty(difficulty, false);
game.setGhostEnabled(ghostOn);
updateGhostUI();
renderMissions();
lb.initRemote();

// ---------- v3.1: PWA 서비스워커 (network-first — ?v=35 업데이트가 바로 보이게) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    } catch (e) { /* ignore */ }
  });
}

// ---------- QA/디버그 훅 (검수용 — 게임 내부 상태 읽기/고속 시뮬레이션) ----------
window.__bzm2jong = {
  game,
  lb,
  guide: GUIDE_POINTS,
  guideRear: GUIDE_REAR_POINTS,
  guljeolSignedDist,
  courses: COURSES,
  setSteerMode(m) { applySteerMode(m, true); return steerMode; },
  openGuide,
  closeGuide,
  // v4.8 QA 훅 — 공유 · QR
  openShare,
  closeShare,
  SHARE_URL,
  // v4 QA 훅
  setWeather(id) { return applyWeather(id, true); },
  setBike(id) { applyBikeStyle(id, true); return bikeStyle; },
  setHelmet(id) { return applyHelmet(id, true); },
  setQuality(q) { return applyQuality(q, true); },
  // v4.3 QA 훅 — 난이도
  setDifficulty(d) { return applyDifficulty(d, true); },
  get difficulty() { return difficulty; },
  setGhostOn(on) { ghostOn = !!on; persistPref(GHOST_ON_KEY, ghostOn); game.setGhostEnabled(ghostOn); updateGhostUI(); return ghostOn; },
  toggleGhost,
  get ghosts() { return ghosts; },
  get missions() { return loadMissionState(); },
  renderMissions,
  drawRunMap,
  state() {
    const g = game;
    return {
      phase: g.phase, mode: g.mode, screen,
      x: +g.bike.x.toFixed(2), d: +g.bike.d.toFixed(2), phi: +g.bike.phi.toFixed(3),
      v: +g.bike.v.toFixed(2), tilt: +g.bike.tilt.toFixed(2), steer: +g.bike.steer.toFixed(2),
      steerInput: +(g.steerInput || 0).toFixed(4),
      steerDeg: +(g.bike.steer * 180 / Math.PI).toFixed(2),
      steerRotYDeg: +(g.bikeObj.steerGroup.rotation.y * 180 / Math.PI).toFixed(2),
      score: g.run ? g.run.score : null, t: g.run ? +g.run.t.toFixed(2) : null,
      penalties: g.run ? g.run.penalties.map((p) => p.reason) : [],
      cam: g.camMode, guide: g.guideVisible, course: g.currentCourseId,
      steerMode, slide: +(g.input.slide || 0),
      weather: g.weather, bikeStyle: g.bikeStyle, helmet: g.helmetColor, quality: g.quality, resolvedQuality: g.resolvedQuality,
      ghostActive: !!g.ghostActiveNow, ghostObjVisible: !!(g.ghostObj && g.ghostObj.visible), pins: g.pinGroup ? g.pinGroup.children.length : 0,
      traceLen: g.run && g.run.trace ? g.run.trace.t.length : 0,
      fullscreen: isFullscreen(),
      exitOpen: screen === 'exit',
      difficulty,
      gameDifficulty: g.difficulty,
      wind: g.run ? +((g.run.wind || 0).toFixed(4)) : 0,
      guideVisible: g.guideVisible,
      guideMeshVisible: !!(g.world && g.world.ground && g.world.ground.guide && g.world.ground.guide.visible),
      penaltyCd: g.penaltyCd !== undefined ? +Number(g.penaltyCd).toFixed(2) : null,
      stopT: g.bike && g.bike.stopT !== undefined ? +Number(g.bike.stopT).toFixed(2) : null,
      errors: window.__errors.slice(),
    };
  },
  // 고정 스텝(1/120s)으로 빠르게 전진 — 자동 테스트용
  sim(seconds, inputs) {
    const g = game;
    if (g.phase === 'armed') { g.phase = 'run'; g.armT = 0; }
    if (inputs) Object.assign(g.input, inputs);
    const n = Math.round(seconds * 120);
    for (let i = 0; i < n && g.phase === 'run'; i++) g.step(1 / 120);
    g.placeBikeVisual(0.016);
    return this.state();
  },
  tap(keys) { Object.assign(game.input, keys); },
};
