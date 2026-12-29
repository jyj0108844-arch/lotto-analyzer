// 바즐모 2종소형 연습장 v2 — 닉네임 + 명예의 전당(TOP 100)
// - 이 기기 순위: localStorage에 항상 즉시 저장/복원.
// - 온라인 공유(Firebase Realtime DB REST): 기존 프로젝트의 '별도 노드'(bzm_2jong_leaderboard)만
//   익명 인증으로 읽기/쓰기를 시도한다. 규칙에서 막히면 조용히 로컬 모드로 유지한다.
//   ※ richman_company_v1 등 다른 노드/경로는 절대 읽거나 쓰지 않는다.

export const LB_MAX = 100;
export const LB_STORAGE_KEY = 'bzm-2jong-leaderboard-v1';
export const LB_NICK_KEY = 'bzm-2jong-nickname-v1';
const NICK_SESSION_KEY = 'bzm-2jong-lb-net-v1';

// 공개 웹 설정(클라이언트 공개용) — 프로젝트: richman-company-board
// 쓸 노드: bzm_2jong_leaderboard/entries (규칙이 허용할 때만)
const FIREBASE = {
  apiKey: 'AIzaSyCgRtbhNcS8QNs1ecJ1NoRkOAPpStvd0jo',
  databaseURL: 'https://richman-company-board-default-rtdb.asia-southeast1.firebasedatabase.app',
  dbRoot: 'bzm_2jong_leaderboard',
};

export const COURSE_IDS = ['full', 'guljeol', 'gokseon', 'jopbeun', 'slalom'];
export const DIFF_IDS = ['normal', 'hard'];
const MIN_TIME = { full: 5, guljeol: 2.5, gokseon: 2.5, jopbeun: 2.5, slalom: 2.5 };
const COOLDOWN_MS = 2500;
const MAX_LOCAL = 400;

export function sanitizeNick(raw) {
  let s = '';
  try { s = String(raw == null ? '' : raw).normalize('NFKC'); } catch (e) { s = String(raw || ''); }
  s = s.replace(/[^가-힣a-zA-Z0-9 _-]/g, '');
  s = s.replace(/\s+/g, ' ').trim().slice(0, 12);
  return s;
}

export function sortEntries(list) {
  return list.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.time !== b.time) return a.time - b.time;
    return (a.ts || 0) - (b.ts || 0);
  });
}

// v4.3: 난이도 — 예전 기록(필드 없음)은 모두 'normal'로 읽는다(하위호환).
export function normDiff(d) { return d === 'hard' ? 'hard' : 'normal'; }

function validEntry(e) {
  if (!e || typeof e !== 'object') return false;
  if (typeof e.nick !== 'string' || sanitizeNick(e.nick).length < 1) return false;
  if (!COURSE_IDS.includes(e.course)) return false;
  if (!Number.isFinite(e.score) || e.score < 0 || e.score > 100) return false;
  if (!Number.isFinite(e.time) || e.time < MIN_TIME[e.course] || e.time > 3600) return false;
  if (!Number.isFinite(e.ts)) return false;
  e.difficulty = normDiff(e.difficulty);
  return true;
}

function sig(e) {
  return `${e.nick}|${e.course}|${normDiff(e.difficulty)}|${e.score}|${Number(e.time).toFixed(1)}|${Math.round((e.ts || 0) / 1000)}`;
}

export class Leaderboard {
  constructor() {
    this.entries = [];
    this.remoteEntries = [];
    this.remoteState = 'off'; // off | checking | ok | blocked
    this.token = null;
    this.lastSubmitAt = 0;
    this._listeners = [];
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(LB_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      this.entries = Array.isArray(arr) ? arr.filter(validEntry).map((e) => ({ ...e, difficulty: normDiff(e.difficulty) })) : [];
    } catch (e) { this.entries = []; }
  }

  _save() {
    try {
      this.entries = sortEntries(this.entries).slice(0, MAX_LOCAL);
      localStorage.setItem(LB_STORAGE_KEY, JSON.stringify(this.entries));
    } catch (e) { /* ignore */ }
  }

  subscribe(fn) { this._listeners.push(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch (e) { /* ignore */ } } }

  getNick() {
    try { return sanitizeNick(localStorage.getItem(LB_NICK_KEY) || ''); } catch (e) { return ''; }
  }

  setNick(raw) {
    const nick = sanitizeNick(raw);
    try { localStorage.setItem(LB_NICK_KEY, nick); } catch (e) { /* ignore */ }
    return nick;
  }

  // 이 기기 + (연결되면) 온라인 기록 합치기
  all() {
    const out = [];
    const seen = new Set();
    for (const e of this.entries) { seen.add(sig(e)); out.push(e); }
    for (const e of this.remoteEntries) {
      const s = sig(e);
      if (!seen.has(s)) { seen.add(s); out.push(e); }
    }
    return out;
  }

  top(course, limit = LB_MAX) {
    return sortEntries(this.all().filter((e) => e.course === course)).slice(0, limit);
  }

  topAll(course) {
    return sortEntries(this.all().filter((e) => e.course === course));
  }

  rankOf(entry, course) {
    if (!entry) return -1;
    const list = this.topAll(course || entry.course);
    const i = list.findIndex((e) => e.id === entry.id || (sig(e) === sig(entry)));
    return i >= 0 ? i + 1 : -1;
  }

  // 실제로 유효한 완주 기록인지(실격·이상값 차단) + 중복/쿨다운 방지
  validate({ nick, course, score, time, difficulty }) {
    const cleanNick = sanitizeNick(nick);
    if (!cleanNick) return { ok: false, reason: '닉네임을 입력해 주세요' };
    if (!COURSE_IDS.includes(course)) return { ok: false, reason: '코스 정보 없음' };
    if (!Number.isFinite(score) || score < 0 || score > 100) return { ok: false, reason: '점수 범위 오류' };
    if (!Number.isFinite(time) || time < MIN_TIME[course]) return { ok: false, reason: '시간 정보 오류' };
    const now = Date.now();
    if (now - this.lastSubmitAt < COOLDOWN_MS) return { ok: false, reason: '잠시 후 다시 시도해 주세요' };
    const dup = this.entries.find((e) => e.nick === cleanNick && e.course === course && normDiff(e.difficulty) === normDiff(difficulty) && e.score === score && Math.abs(e.time - time) < 0.11 && now - e.ts < 60000);
    if (dup) return { ok: false, reason: '이미 등록된 기록이에요', duplicate: true, entry: dup };
    return { ok: true, nick: cleanNick };
  }

  submit({ nick, course, score, time, steer, cam, difficulty }) {
    const v = this.validate({ nick, course, score, time, difficulty });
    if (!v.ok) return { ok: false, reason: v.reason, duplicate: !!v.duplicate, entry: v.entry || null };
    const entry = {
      id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nick: v.nick,
      course,
      difficulty: normDiff(difficulty),
      score: Math.round(score),
      time: Math.round(time * 10) / 10,
      ts: Date.now(),
      steer: steer === 'slide' ? 'slide' : 'button',
      cam: cam === 'fpv' ? 'fpv' : (cam === 'top' ? 'top' : 'chase'),
    };
    this.entries.push(entry);
    this.lastSubmitAt = Date.now();
    this._save();
    this._emit();
    if (this.remoteState === 'ok') this._pushRemote(entry);
    return { ok: true, entry, rank: this.rankOf(entry, course) };
  }

  // ---------- 온라인 공유 (별도 노드 bzm_2jong_leaderboard 만 시도) ----------
  async initRemote() {
    if (this.remoteState === 'checking' || this.remoteState === 'ok') return this.remoteState;
    // 최근 30분 안에 규칙에 막혔으면 이번 세션에서는 조용히 건너뛴다
    try {
      const raw = sessionStorage.getItem(NICK_SESSION_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.blocked && Date.now() - s.blocked < 30 * 60 * 1000) { this.remoteState = 'blocked'; return this.remoteState; }
        if (s && s.token && s.exp > Date.now() + 60 * 1000) this.token = s.token;
      }
    } catch (e) { /* ignore */ }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.remoteState = 'blocked'; return this.remoteState; }
    this.remoteState = 'checking';
    this._emit();
    try {
      if (!this.token) {
        const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE.apiKey}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
        });
        if (!r.ok) throw new Error('auth ' + r.status);
        const j = await r.json();
        this.token = j.idToken;
        try { sessionStorage.setItem(NICK_SESSION_KEY, JSON.stringify({ token: this.token, exp: Date.now() + ((Number(j.expiresIn) || 3600) * 1000) - 120000 })); } catch (e) { /* ignore */ }
      }
      const rr = await fetch(`${FIREBASE.databaseURL}/${FIREBASE.dbRoot}/entries.json?auth=${encodeURIComponent(this.token)}&limitToLast=500`);
      if (!rr.ok) throw new Error('read ' + rr.status);
      const data = await rr.json();
      const arr = [];
      if (data && typeof data === 'object') {
        for (const [k, v] of Object.entries(data)) {
          if (!v || typeof v !== 'object') continue;
          const e = { id: 'fb:' + k, nick: v.nick, course: v.course, difficulty: normDiff(v.difficulty), score: Number(v.score), time: Number(v.time), ts: Number(v.ts), steer: v.steer === 'slide' ? 'slide' : 'button' };
          if (validEntry(e)) arr.push(e);
        }
      }
      this.remoteEntries = arr;
      this.remoteState = 'ok';
    } catch (e) {
      this.remoteState = 'blocked';
      try { sessionStorage.setItem(NICK_SESSION_KEY, JSON.stringify({ blocked: Date.now(), token: this.token || null, exp: this.token ? Date.now() + 300000 : 0 })); } catch (err) { /* ignore */ }
    }
    this._emit();
    return this.remoteState;
  }

  async _pushRemote(entry) {
    try {
      const body = { nick: entry.nick, course: entry.course, difficulty: normDiff(entry.difficulty), score: entry.score, time: entry.time, ts: entry.ts, steer: entry.steer };
      const r = await fetch(`${FIREBASE.databaseURL}/${FIREBASE.dbRoot}/entries.json?auth=${encodeURIComponent(this.token)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error('write ' + r.status);
      const j = await r.json();
      if (j && j.name) {
        this.remoteEntries.push({ ...entry, id: 'fb:' + j.name });
        this._emit();
      }
    } catch (e) { /* 로컬 기록은 이미 저장됐으므로 조용히 무시 */ }
  }
}
