// 바즐모 2종소형 기능시험 연습장 — UI · 입력 · 기록 · 공유
import { SoundEngine } from './audio.js?v=13';
import { Game } from './game.js?v=13';
import { COURSES, ORDER, PASS_SCORE, GUIDE_POINTS } from './course.js?v=13';

const $ = (id) => document.getElementById(id);
const REC_KEY = 'bzm-2jong-records-v1';
const MUTE_KEY = 'bzm-2jong-muted-v1';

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
  game = new Game(canvas, audio, { onStart, onPenalty, onFinish, onFrame, onAutoPause });
} catch (e) {
  showFatal(e && e.message ? e.message : String(e));
  throw e;
}

let screen = 'start';
let mode = 'full';
let records = loadJSON(REC_KEY, {});
let toastTimer = 0;
let flashTimer = 0;
let lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1 };

function setScreen(s) {
  screen = s;
  document.body.dataset.screen = s;
}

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

// ---------- 플레이 ----------
function beginRun(m) {
  mode = m;
  lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1 };
  $('hud-score-val').textContent = '100';
  $('hud-score-val').classList.remove('low');
  hideToast();
  setScreen('play');
  game.startRun(m);
  updateCamLabel();
  updateGuideLabel();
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
    } else {
      badge.querySelector('.badge-icon').textContent = '·';
      badge.querySelector('.badge-name').textContent = '연결 구간';
    }
  }
  const tiltPct = Math.round(Math.min(1, f.tilt) * 100);
  if (tiltPct !== lastFrame.tilt) {
    lastFrame.tilt = tiltPct;
    const fill = $('balance-fill');
    fill.style.width = tiltPct + '%';
    fill.classList.toggle('danger', tiltPct > 55);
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

function onAutoPause() {
  if (screen === 'play') openPause();
}

// ---------- 감점 토스트 ----------
function onPenalty(p) {
  const el = $('toast');
  el.innerHTML = `<b>-10점</b> <span>${escapeHtml(p.reason)}</span>`;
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
}

function hideToast() {
  $('toast').classList.remove('show');
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeHtml = esc;

// ---------- 결과 ----------
const TIPS = {
  '검지선 접촉': '굴절·곡선은 모퉁이에 닿기 전에 미리 속도를 줄이고, 바깥쪽으로 크게 돌아 안쪽 검지선을 살리세요.',
  '발 땅에 닿음': '속도가 2.5km/h 아래로 떨어지면 균형을 잃어요. CLUTCH(반클러치)를 누른 채 4km/h 안팎으로 천천히 가세요.',
  '콘 접촉': '연속진로전환은 콘과 콘 사이(4.5m)를 일정한 리듬으로, 콘을 지나면 바로 다음 콘 바깥을 겨냥하세요.',
  '좁은길 이탈': '좁은길(폭 40cm)은 앞바퀴가 아니라 1.4m 앞을 보며 작게 조향하고, CLUTCH로 일정한 속도를 유지하세요.',
  '실격': '출발 신호 후 20초 안에 출발하고, 절대 시험장 경계 밖으로 나가지 마세요.',
  'PERFECT': '완벽해요! 실제 시험에서도 이대로 — 천천히, 크게, 반클러치로 — 가면 합격입니다.',
};

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// ---------- 결과 ----------
function onFinish(result) {
  // 기록 저장 (같은 점수면 더 빠른 시간을 남김 · 실격은 기록으로 치지 않음)
  const prev = records[result.mode] || { score: -1, time: 0, pass: false, plays: 0 };
  const isNewBest = !result.dq && result.score > (prev.score ?? -1);
  const rec = { score: prev.score ?? -1, time: prev.time || 0, pass: !!prev.pass, plays: (prev.plays || 0) + 1 };
  if (!result.dq) {
    if (result.score > rec.score) { rec.score = result.score; rec.time = result.time; }
    else if (result.score === rec.score && result.time < (rec.time || 1e9)) { rec.time = result.time; }
    if (result.pass) rec.pass = true;
  }
  records[result.mode] = rec;
  saveJSON(REC_KEY, records);

  // 결과 화면 구성
  const cname = (id) => (id && COURSES[id] ? COURSES[id].name : '시험장');
  const modeLabel = result.mode === 'full' ? '전체 시험 (4코스 연속)' : `${COURSES[result.mode].name} 집중 연습`;

  $('res-mode').textContent = modeLabel;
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
  $('res-sub').textContent = result.dq
    ? `사유: ${result.dq}`
    : (result.pass ? '90점 이상 — 합격입니다!' : `합격 기준 90점 · ${90 - result.score}점 부족`);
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
  $('res-tip').textContent = result.dq ? TIPS['실격'] : (keys.length ? TIPS[keys[0]] || TIPS['검지선 접촉'] : TIPS['PERFECT']);

  // 공유 문구
  const share = buildShare(result, keys.map((k) => `${k} ${group[k].count}회`));
  $('share-text').value = share;
  $('btn-share').textContent = '공유 문구 복사';
  $('btn-share').classList.remove('copied');
  const nb = $('res-newbest');
  nb.classList.toggle('hidden', !(isNewBest && result.pass));

  setScreen('result');
  renderBest();
}

function buildShare(result, penaltyDesc) {
  const url = 'https://jyj0108844-arch.github.io/lotto-analyzer/bzm-2jong-sim/';
  const title = result.mode === 'full' ? '바즐모 2종소형 기능시험' : `바즐모 2종소형 ${COURSES[result.mode].name}`;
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
  game.goHome();
  renderBest();
  setScreen('start');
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

// ---------- 일시정지 ----------
function openPause() {
  game.pause();
  setScreen('pause');
}
$('btn-pause').addEventListener('click', () => { if (screen === 'play') { audio.uiClick(); openPause(); } });
$('btn-resume').addEventListener('click', () => { audio.uiClick(); game.resume(); setScreen('play'); });
$('btn-restart').addEventListener('click', () => { audio.uiClick(); beginRun(mode); });
$('btn-pause-home').addEventListener('click', () => { audio.uiClick(); goHome(); });

// ---------- HUD 버튼 ----------
function updateCamLabel() {
  const b = $('btn-cam');
  if (!b) return;
  b.classList.toggle('active', game.camMode === 'top');
  b.querySelector('.hb-label').textContent = game.camMode === 'chase' ? '탑뷰' : '3인칭';
}
function updateGuideLabel() {
  const b = $('btn-guide');
  if (!b) return;
  b.classList.toggle('active', game.guideVisible);
  b.querySelector('.hb-label').textContent = game.guideVisible ? '주행선 ON' : '주행선 OFF';
}
$('btn-cam').addEventListener('click', () => { audio.uiClick(); game.toggleCam(); game.snapCamera = true; updateCamLabel(); });
$('btn-guide').addEventListener('click', () => { audio.uiClick(); game.toggleGuide(); updateGuideLabel(); });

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
window.addEventListener('blur', () => {
  for (const k of Object.keys(game.input)) game.input[k] = false;
  document.querySelectorAll('.pad.down').forEach((el) => el.classList.remove('down'));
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
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMute();
  } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (screen === 'play') openPause();
    else if (screen === 'pause') { game.resume(); setScreen('play'); }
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

// ---------- 초기화 ----------
renderBest();
renderMute();
setScreen('start');
updateCamLabel();
updateGuideLabel();

// ---------- QA/디버그 훅 (검수용 — 게임 내부 상태 읽기/고속 시뮬레이션) ----------
window.__bzm2jong = {
  game,
  guide: GUIDE_POINTS,
  courses: COURSES,
  state() {
    const g = game;
    return {
      phase: g.phase, mode: g.mode, screen,
      x: +g.bike.x.toFixed(2), d: +g.bike.d.toFixed(2), phi: +g.bike.phi.toFixed(3),
      v: +g.bike.v.toFixed(2), tilt: +g.bike.tilt.toFixed(2), steer: +g.bike.steer.toFixed(2),
      score: g.run ? g.run.score : null, t: g.run ? +g.run.t.toFixed(2) : null,
      penalties: g.run ? g.run.penalties.map((p) => p.reason) : [],
      cam: g.camMode, guide: g.guideVisible, course: g.currentCourseId,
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
