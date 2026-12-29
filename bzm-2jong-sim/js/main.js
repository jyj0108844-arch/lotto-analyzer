// 바즐모 2종소형 기능시험 연습장 v2 — UI · 입력 · 기록 · 공유 · 명예의 전당
import { SoundEngine } from './audio.js?v=22';
import { Game } from './game.js?v=22';
import { COURSES, ORDER, PASS_SCORE, GUIDE_POINTS } from './course.js?v=22';
import { Leaderboard, LB_MAX, sanitizeNick } from './leaderboard.js?v=22';

const $ = (id) => document.getElementById(id);
const REC_KEY = 'bzm-2jong-records-v1';
const MUTE_KEY = 'bzm-2jong-muted-v1';
const STEER_KEY = 'bzm-2jong-steer-mode-v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

// ---------- 명예의 전당 (닉네임 + 순위표 TOP 100) ----------
const lb = new Leaderboard();

let screen = 'start';
let mode = 'full';
let records = loadJSON(REC_KEY, {});
let toastTimer = 0;
let flashTimer = 0;
let lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1, deg: null };
let boardTab = 'full';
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

// ---------- 플레이 ----------
function beginRun(m) {
  mode = m;
  requestGameFullscreen(); // v3.1: 모바일 브라우저 주소창까지 숨기기(지원 시)
  lastFrame = { score: -1, speed: -1, time: '', course: '@', tilt: -1, cd: -1, deg: null };
  $('hud-score-val').textContent = '100';
  $('hud-score-val').classList.remove('low');
  hideToast();
  hidePA();
  setScreen('play');
  game.startRun(m);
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
    updateSteerDisplay(f.steer || 0, f.steerMax || 0.95, deg);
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
  const span = 40; // 트랙 좌우 이동 폭(%)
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

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeHtml = esc;

// ---------- 결과 ----------
const TIPS = {
  '검지선 접촉': '굴절·곡선은 모퉁이에 닿기 전에 미리 속도를 줄이고, 바깥쪽으로 크게 돌아 안쪽 검지선을 살리세요.',
  '발 땅에 닿음': '속도가 2.0km/h 아래로 떨어지면 균형을 잃어요. CLUTCH(반클러치)를 누른 채 4km/h 안팎으로 천천히 가세요.',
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

  // v3: 종료선 통과 → 합격/불합격 안내방송
  hidePA();
  showPA('종료선 통과 · 정차하세요', { say: '종료선 통과. 정차하세요.', dur: 1900 });
  const finishMsg = result.dq
    ? '실격입니다. 안전하게 정차 후 하차하세요.'
    : (result.pass ? '축하합니다. 합격입니다!' : '불합격입니다. 안전하게 정차 후 하차하세요.');
  paNextTimer = setTimeout(() => showPA(finishMsg, { say: finishMsg, dur: 2800 }), 1950);
  if (game && game.react) game.react(result.dq ? 'fail' : (result.pass ? 'pass' : 'fail'));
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
  hidePA();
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

// ---------- 닉네임 · 명예의 전당 등록 ----------
function setResLbState(text, cls) {
  const el = $('res-lb-state');
  if (!el) return;
  el.textContent = text;
  el.className = cls || '';
}

function regMsg(entry, rank, already) {
  const tabName = entry.course === 'full' ? '전체 시험' : COURSES[entry.course].name;
  let where;
  if (rank > 0 && rank <= LB_MAX) where = `명예의 전당 ${tabName} ${rank}위!`;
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

function openBoard(returnTo, tab) {
  boardReturn = returnTo === 'result' ? 'result' : 'start';
  if (tab && COURSE_TAB_NAME[tab]) boardTab = tab;
  renderBoard();
  setScreen('board');
  lb.initRemote();
}
function closeBoard() {
  audio.uiClick();
  setScreen(boardReturn === 'result' ? 'result' : 'start');
  if (screen === 'start') renderBest();
}

document.querySelectorAll('#lb-tabs .lb-tab').forEach((b) => {
  b.addEventListener('click', () => { audio.uiClick(); boardTab = b.dataset.course; renderBoard(); });
});
if ($('btn-board-close')) $('btn-board-close').addEventListener('click', closeBoard);
if ($('btn-board-x')) $('btn-board-x').addEventListener('click', closeBoard);
if ($('btn-start-board')) $('btn-start-board').addEventListener('click', () => { audio.unlock(); audio.uiClick(); openBoard('start', 'full'); });
if ($('btn-res-board')) $('btn-res-board').addEventListener('click', () => { audio.uiClick(); openBoard('result', lastResult ? lastResult.mode : 'full'); });

function renderBoard() {
  document.querySelectorAll('#lb-tabs .lb-tab').forEach((b) => b.classList.toggle('active', b.dataset.course === boardTab));
  const listEl = $('lb-list');
  const mineNick = lb.getNick();
  const list = lb.top(boardTab, LB_MAX);
  listEl.textContent = '';
  if (!list.length) {
    const em = document.createElement('div');
    em.className = 'lb-empty';
    em.textContent = '아직 등록된 기록이 없어요 — 시험을 마치고 첫 이름을 올려 보세요!';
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
      const cells = [['c-rank', medal], ['c-nick', e.nick], ['c-score', e.score + '점'], ['c-time', fmtTime(e.time)], ['c-date', fmtDate(e.ts)]];
      for (const [cls, txt] of cells) {
        const sp = document.createElement('span');
        sp.className = cls;
        sp.textContent = txt;
        row.appendChild(sp);
      }
      listEl.appendChild(row);
    }
  }
  // 내 순위 배지 — TOP 100 안이면 그 순위, 밖이어도 전체 순위를 보여 준다
  const myEl = $('lb-myrank');
  myEl.textContent = '';
  if (mineNick) {
    const all = lb.topAll(boardTab);
    const myIdx = all.findIndex((e) => e.nick === mineNick);
    myEl.classList.remove('hidden');
    if (myIdx >= 0) {
      const best = all[myIdx];
      const b1 = document.createElement('b');
      b1.textContent = `${mineNick}`;
      const rankTxt = myIdx + 1 <= LB_MAX ? `${myIdx + 1}위` : `${myIdx + 1}위 (상위 100위 밖)`;
      const b2 = document.createElement('b');
      b2.textContent = rankTxt;
      myEl.appendChild(document.createTextNode('내 최고 기록: '));
      myEl.appendChild(b1);
      myEl.appendChild(document.createTextNode(` · ${best.score}점 · ${fmtTime(best.time)} — `));
      myEl.appendChild(document.createTextNode(`${COURSE_TAB_NAME[boardTab]} `));
      myEl.appendChild(b2);
    } else {
      myEl.appendChild(document.createTextNode(`닉네임 '`));
      const b = document.createElement('b');
      b.textContent = mineNick;
      myEl.appendChild(b);
      myEl.appendChild(document.createTextNode(`'의 ${COURSE_TAB_NAME[boardTab]} 기록은 아직 없어요`));
    }
  } else {
    myEl.classList.add('hidden');
  }
  const note = $('lb-note');
  if (lb.remoteState === 'ok') note.textContent = '🌐 온라인 순위표 연결됨 — 모든 도전자의 기록이 함께 표시돼요. (점수 높은 순 → 같은 점수면 빠른 시간 순)';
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
  b.classList.toggle('active', game.guideVisible);
  b.querySelector('.hb-label').textContent = game.guideVisible ? '주행선 ON' : '주행선 OFF';
}
$('btn-cam').addEventListener('click', () => { audio.uiClick(); game.toggleCam(); game.snapCamera = true; updateCamLabel(); });
$('btn-guide').addEventListener('click', () => { audio.uiClick(); game.toggleGuide(); updateGuideLabel(); });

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
  const half = Math.max(30, r.width / 2 - 16);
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
applySteerMode(steerMode, false);
const savedNick = lb.getNick();
if ($('start-nick')) $('start-nick').value = savedNick;
setScreen('start');
updateCamLabel();
updateGuideLabel();
updateFullscreenLabel();
updateInstallUI();
lb.initRemote();

// ---------- v3.1: PWA 서비스워커 (network-first — ?v=22 업데이트가 바로 보이게) ----------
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
  courses: COURSES,
  setSteerMode(m) { applySteerMode(m, true); return steerMode; },
  openGuide,
  closeGuide,
  state() {
    const g = game;
    return {
      phase: g.phase, mode: g.mode, screen,
      x: +g.bike.x.toFixed(2), d: +g.bike.d.toFixed(2), phi: +g.bike.phi.toFixed(3),
      v: +g.bike.v.toFixed(2), tilt: +g.bike.tilt.toFixed(2), steer: +g.bike.steer.toFixed(2),
      score: g.run ? g.run.score : null, t: g.run ? +g.run.t.toFixed(2) : null,
      penalties: g.run ? g.run.penalties.map((p) => p.reason) : [],
      cam: g.camMode, guide: g.guideVisible, course: g.currentCourseId,
      steerMode, slide: +(g.input.slide || 0),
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
