// 바즐모 2종소형 연습장 v2 — 닉네임 + 명예의 전당(TOP 100)
// - 이 기기 순위: localStorage에 항상 즉시 저장/복원.
// - 온라인 공유(Firebase Realtime DB REST): 기존 프로젝트의 '별도 노드'(bzm_2jong_leaderboard)만
//   읽기/쓰기를 시도한다. 규칙에서 막히면 조용히 로컬 모드로 유지한다.
//   ※ richman_company_v1 등 다른 노드/경로는 절대 읽거나 쓰지 않는다.
//
// v4.7 (?v=30) 수정:
//   ① 400 원인 제거 — RTDB REST 는 `limitToLast` 같은 쿼리 파라미터에 `orderBy` 가 없으면
//      HTTP 400 "orderBy must be defined when other query parameters are defined" 을 돌려준다.
//      (v4.6까지 `?auth=...&limitToLast=500` 을 그대로 보내 400 이 났고, 그 400 때문에
//       '규칙이 막힌 것'과 구분이 안 됐다.) → 쿼리 없이 entries 전체를 받아 클라이언트에서
//       점수순 정렬/컷(TOP 100)한다. 인덱스(orderBy)도 필요 없어 규칙이 단순하다.
//   ② 실시간 반영 — 연결되면 8초마다 자동으로 다시 읽고(탭이 보일 때만), 순위표를 열 때마다
//      즉시 새로고침, 내 기록을 올리면 곧바로 다시 읽는다. 다른 사람 기록이 보는 중에 갱신된다.
//   ③ 토큰 만료 대응 — 익명 idToken(1시간)이 만료되면 자동 재발급 후 1회 재시도.
//   ④ 연결 상태 진단 — 마지막 HTTP 상태/본문을 remoteError 로 남기고 콘솔에 한 번만 알린다.
//   ⑤ 이 기기에만 쌓여 있던 기록(미동기화)을 온라인 연결이 열리면 자동으로 올린다.
//
// v5.0 (?v=33): 노멀·하드(실전) 순위 완전 분리 + 주간 리셋(월요일 00:00 KST) + 1년 명예의 전당
//   - top()/topAll()/rankOf() 가 난이도(diff)를 받아 해당 난이도 기록만으로 1위부터 따로 랭킹을 매긴다.
//   - topThisWeek()/allThisWeek(): KST 월요일 00:00 ~ 일요일 23:59:59 에 속한 기록만.
//   - hallOfFame(): 최근 365일(52주, 이번 주 포함) 주차별 · 코스별 · 모드별 닉네임 최고 기록 상위 1~10위.
//   기존 Firebase 데이터·규칙은 그대로 두고 프론트엔드 집계만으로 분리한다(기록의 difficulty 필드, 없으면 normal — 하위호환 유지).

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
const REMOTE_REFRESH_MS = 8000;          // 온라인 순위표 자동 새로고침 주기
const BLOCKED_TTL = 30 * 60 * 1000;      // 규칙 거부(401/403)는 30분간 재시도 생략(순위표를 열면 즉시 1회 재확인)
const SYNC_MAX = 200;                    // 연결 시 올릴 이 기기 미동기화 기록 상한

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

// ---------- v5.0: KST 주차 계산 (매주 월요일 00:00 KST 리셋) ----------
export const WEEK_MS = 7 * 24 * 3600 * 1000;
export const HOF_WEEKS = 52;              // 최근 365일 = 52주(이번 주 포함)
const KST_OFFSET_MS = 9 * 3600 * 1000;

// ts(ms)가 속한 KST 주의 월요일 00:00 KST를 ms로 돌려준다.
export function kstWeekStart(ts = Date.now()) {
  const k = ts + KST_OFFSET_MS;
  const d = new Date(k);
  const daysSinceMon = (d.getUTCDay() + 6) % 7;   // 월=0 … 일=6
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMon) - KST_OFFSET_MS;
}
export function kstWeekEnd(ts = Date.now()) { return kstWeekStart(ts) + WEEK_MS; }

// 주차 배지 — 예) 2026-12-28(월) → '12월 4주'
export function kstWeekLabel(weekStart) {
  const d = new Date(weekStart + KST_OFFSET_MS);
  return `${d.getUTCMonth() + 1}월 ${Math.ceil(d.getUTCDate() / 7)}주`;
}

// 주간 범위 문구 — 예) '12/28~1/3'
export function kstWeekRange(weekStart) {
  const a = new Date(weekStart + KST_OFFSET_MS);
  const b = new Date(weekStart + WEEK_MS - 1 + KST_OFFSET_MS);
  return `${a.getUTCMonth() + 1}/${a.getUTCDate()}~${b.getUTCMonth() + 1}/${b.getUTCDate()}`;
}

// 기록 날짜 — KST 기준 'M/D'
export function kstMonthDay(ts) {
  const d = new Date(ts + KST_OFFSET_MS);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

function betterRecord(a, b) {   // a가 b보다 나은 기록인가(점수↑ → 시간↓ → 먼저 세운 기록)
  if (a.score !== b.score) return a.score > b.score;
  if (a.time !== b.time) return a.time < b.time;
  return (a.ts || 0) < (b.ts || 0);
}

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

function httpError(status, body) {
  const err = new Error('HTTP ' + status + (body ? ' ' + body : ''));
  err.status = status;
  err.body = body || '';
  return err;
}

export class Leaderboard {
  constructor() {
    this.entries = [];
    this.remoteEntries = [];
    this.remoteState = 'off'; // off | checking | ok | blocked
    this.remoteError = null;  // { status, body, where }
    this.token = null;
    this.tokenExp = 0;
    this.lastSubmitAt = 0;
    this._listeners = [];
    this._pollTimer = null;
    this._visBound = false;
    this._syncing = false;
    this._busy = null;
    this._load();
    this._restoreSession();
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

  _restoreSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(NICK_SESSION_KEY) || 'null');
      if (s && s.token && s.exp > Date.now() + 60000) { this.token = s.token; this.tokenExp = s.exp; }
    } catch (e) { /* ignore */ }
  }

  _sessionCache(extra) {
    try {
      sessionStorage.setItem(NICK_SESSION_KEY, JSON.stringify({
        token: this.token || null, exp: this.tokenExp || 0, ...(extra || {}),
      }));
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

  // v5.0: diff 를 주면 그 난이도(normal|hard) 기록만으로 필터링해 따로 랭킹을 매긴다.
  // diff 를 생략하면(기존 호출) 예전처럼 전체 난이도를 합쳐 반환한다.
  top(course, limit = LB_MAX, diff = null) {
    const d = diff ? normDiff(diff) : null;
    return sortEntries(this.all().filter((e) => e.course === course && (!d || normDiff(e.difficulty) === d))).slice(0, limit);
  }

  topAll(course, diff = null) {
    const d = diff ? normDiff(diff) : null;
    return sortEntries(this.all().filter((e) => e.course === course && (!d || normDiff(e.difficulty) === d)));
  }

  rankOf(entry, course, diff) {
    if (!entry) return -1;
    const d = diff ? normDiff(diff) : normDiff(entry.difficulty);
    const list = this.topAll(course || entry.course, d);
    const i = list.findIndex((e) => e.id === entry.id || (sig(e) === sig(entry)));
    return i >= 0 ? i + 1 : -1;
  }

  // ---------- v5.0: 주간 리셋(KST 월요일 00:00) + 1년 명예의 전당 ----------

  // 이번 주(weekStart <= ts < weekEnd, KST) 기록만 — 모드·코스 필터, 점수↑ → 시간↓
  allThisWeek(course, diff, now = Date.now()) {
    const ws = kstWeekStart(now), we = ws + WEEK_MS;
    const d = normDiff(diff);
    return sortEntries(this.all().filter((e) => e.course === course && normDiff(e.difficulty) === d && e.ts >= ws && e.ts < we));
  }

  topThisWeek(course, diff, limit = LB_MAX, now = Date.now()) {
    return this.allThisWeek(course, diff, now).slice(0, limit);
  }

  // 최근 365일(52주, 이번 주 포함) — 주차×코스×모드별 '닉네임별 주간 최고 기록 1개' 상위 1~10위.
  // 최신 주차가 먼저, 같은 주차 안에서는 1위→10위. 이번 주는 진행 중(current=true).
  hallOfFame(course, diff, now = Date.now(), weeks = HOF_WEEKS, perWeek = 10) {
    const d = normDiff(diff);
    const curWs = kstWeekStart(now);
    const minWs = curWs - (weeks - 1) * WEEK_MS;
    const byWeek = new Map();
    for (const e of this.all()) {
      if (e.course !== course || normDiff(e.difficulty) !== d) continue;
      const ws = kstWeekStart(e.ts);
      if (ws < minWs || ws > curWs) continue;
      let m = byWeek.get(ws);
      if (!m) { m = new Map(); byWeek.set(ws, m); }
      const prev = m.get(e.nick);
      if (!prev || betterRecord(e, prev)) m.set(e.nick, e);
    }
    return [...byWeek.keys()].sort((a, b) => b - a).map((ws) => ({
      weekStart: ws,
      weekEnd: ws + WEEK_MS,
      current: ws === curWs,
      label: kstWeekLabel(ws),
      range: kstWeekRange(ws),
      entries: sortEntries([...byWeek.get(ws).values()]).slice(0, perWeek),
    }));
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
    if (this.remoteState === 'ok') this._pushEntry(entry);   // 실패해도 로컬 기록은 남고, 다음 연결 때 _syncPending 이 올린다
    return { ok: true, entry, rank: this.rankOf(entry, course) };
  }

  // ---------- 온라인 공유 (별도 노드 bzm_2jong_leaderboard 만 시도) ----------

  // 익명 로그인(idToken 발급). API 키는 HTTP 리퍼러가 github.io 로 제한돼 있어
  // 이 사이트(https://jyj0108844-arch.github.io/...)에서 부르면 그대로 통과한다.
  async _signIn() {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
    });
    const text = await r.text();
    if (!r.ok) throw httpError(r.status, text);
    let j;
    try { j = JSON.parse(text); } catch (e) { throw httpError(r.status, 'bad json'); }
    if (!j || !j.idToken) throw httpError(r.status, 'no idToken');
    this.token = j.idToken;
    const ttl = (Number(j.expiresIn) || 3600) * 1000;
    this.tokenExp = Date.now() + ttl - 60000;
    this._sessionCache();
    return this.token;
  }

  async _ensureToken(force = false) {
    if (!force && this.token && this.tokenExp > Date.now() + 5000) return this.token;
    return this._signIn();
  }

  // entries 전체 읽기 — 쿼리 파라미터 없음(limitToLast+orderBy 미사용 → 400 원인 제거).
  // 토큰 없이 먼저 시도(공개 읽기 규칙이면 로그인 없이도 됨) → 401/403 이면 익명 로그인 후 1회 재시도.
  async _getEntries() {
    const url = (tok) => `${FIREBASE.databaseURL}/${FIREBASE.dbRoot}/entries.json` + (tok ? `?auth=${encodeURIComponent(tok)}` : '');
    let tok = (this.token && this.tokenExp > Date.now() + 5000) ? this.token : null;
    let r = await fetch(url(tok), { cache: 'no-store' });
    if ((r.status === 401 || r.status === 403)) {
      await r.text().catch(() => '');
      tok = await this._ensureToken(true);
      r = await fetch(url(tok), { cache: 'no-store' });
    }
    const text = await r.text();
    if (!r.ok) throw httpError(r.status, text);
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { throw httpError(r.status, 'bad json'); }
  }

  _applyRemote(data) {
    const arr = [];
    if (data && typeof data === 'object') {
      for (const [k, v] of Object.entries(data)) {
        if (!v || typeof v !== 'object') continue;
        const e = {
          id: 'fb:' + k, nick: v.nick, course: v.course, difficulty: normDiff(v.difficulty),
          score: Number(v.score), time: Number(v.time), ts: Number(v.ts),
          steer: v.steer === 'slide' ? 'slide' : 'button',
        };
        if (validEntry(e)) arr.push(e);
      }
    }
    this.remoteEntries = arr;
  }

  _noteError(where, err) {
    const status = (err && err.status) || 0;
    const body = (err && err.body) ? String(err.body).replace(/\s+/g, ' ').slice(0, 180) : String((err && err.message) || err || '');
    const prev = this.remoteError;
    this.remoteError = { status, body, where, at: Date.now() };
    if (!prev || prev.status !== status || prev.where !== where) {
      console.warn(`[BZM 순위표] 온라인 순위표 ${where} 실패 — HTTP ${status || '네트워크'} ${body}`.trim());
    }
  }

  // 앱 시작 시 1회 호출. 규칙 거부는 세션에 30분 기억하지만, force=true(순위표 열기)면 즉시 재확인.
  async initRemote(force = false) {
    if (this.remoteState === 'checking') return this.remoteState;
    if (this.remoteState === 'ok') { await this.refreshRemote(); return this.remoteState; }
    if (!force) {
      let cached = null;
      try { cached = JSON.parse(sessionStorage.getItem(NICK_SESSION_KEY) || 'null'); } catch (e) { /* ignore */ }
      if (cached && cached.blocked && Date.now() - cached.blocked < BLOCKED_TTL) { this.remoteState = 'blocked'; return this.remoteState; }
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.remoteState = 'blocked'; return this.remoteState; }
    this.remoteState = 'checking';
    this._emit();
    await this._connect();
    return this.remoteState;
  }

  async _connect() {
    if (this._busy) return this._busy;
    this._busy = (async () => {
      try {
        const data = await this._getEntries();
        this._applyRemote(data);
        this.remoteState = 'ok';
        this.remoteError = null;
        this._sessionCache();
        this._startPolling();
        this._emit();
        this._syncPending();           // 이 기기에만 있던 기록 올리기(비동기)
      } catch (e) {
        this._noteError('읽기', e);
        this.remoteState = 'blocked';
        if (e && (e.status === 401 || e.status === 403)) this._sessionCache({ blocked: Date.now() });
        this._emit();
      } finally {
        this._busy = null;
      }
    })();
    return this._busy;
  }

  // 연결된 뒤 주기적 새로고침(실시간 반영)
  async refreshRemote() {
    if (this.remoteState !== 'ok' || this._busy) return this.remoteState;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return this.remoteState;
    this._busy = (async () => {
      try {
        const data = await this._getEntries();
        this._applyRemote(data);
        this.remoteError = null;
        this._emit();
      } catch (e) {
        // 일시적 네트워크 오류는 상태를 유지하고 다음 주기에 다시 시도한다.
        this._noteError('새로고침', e);
        if (e && (e.status === 401 || e.status === 403)) {
          // 토큰을 새로 받아 1회만 재시도
          try {
            await this._ensureToken(true);
            const data = await this._getEntries();
            this._applyRemote(data);
            this.remoteError = null;
            this._emit();
          } catch (e2) {
            this._noteError('새로고침', e2);
            if (e2 && (e2.status === 401 || e2.status === 403)) {
              this.remoteState = 'blocked';
              this._sessionCache({ blocked: Date.now() });
              this._emit();
            }
          }
        }
      } finally {
        this._busy = null;
      }
    })();
    return this._busy;
  }

  _startPolling() {
    if (this._pollTimer) return;
    this._pollTimer = setInterval(() => {
      if (this.remoteState !== 'ok') return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      this.refreshRemote();
    }, REMOTE_REFRESH_MS);
    if (!this._visBound && typeof document !== 'undefined') {
      this._visBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.remoteState === 'ok') this.refreshRemote();
      });
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => { if (this.remoteState === 'ok') this.refreshRemote(); });
      }
    }
  }

  _pushBody(entry) {
    return { nick: entry.nick, course: entry.course, difficulty: normDiff(entry.difficulty), score: entry.score, time: entry.time, ts: entry.ts, steer: entry.steer };
  }

  async _pushEntry(entry) {
    try {
      let tok = await this._ensureToken(false);
      const post = (t) => fetch(`${FIREBASE.databaseURL}/${FIREBASE.dbRoot}/entries.json?auth=${encodeURIComponent(t)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this._pushBody(entry)),
      });
      let r = await post(tok);
      if (r.status === 401 || r.status === 403) {
        await r.text().catch(() => '');
        tok = await this._ensureToken(true);
        r = await post(tok);
      }
      const text = await r.text();
      if (!r.ok) throw httpError(r.status, text);
      let j = null; try { j = JSON.parse(text); } catch (e) { /* ignore */ }
      entry.synced = true;
      this._save();
      if (j && j.name) this.remoteEntries.push({ ...entry, id: 'fb:' + j.name });
      this._emit();
      return true;
    } catch (e) {
      this._noteError('등록', e);
      return false;
    }
  }

  // 이 기기에만 저장돼 있던(미동기화) 기록을 온라인에 올린다. 실패하면 조용히 멈춘다.
  async _syncPending() {
    if (this._syncing || this.remoteState !== 'ok') return;
    const pending = this.entries.filter((e) => !e.synced).slice(-SYNC_MAX);
    if (!pending.length) return;
    this._syncing = true;
    try {
      for (const e of pending) {
        if (this.remoteState !== 'ok') break;
        const ok = await this._pushEntry(e);
        if (!ok) break;
      }
      if (this.remoteState === 'ok') { const data = await this._getEntries(); this._applyRemote(data); this._emit(); }
    } catch (e) { /* ignore */ } finally { this._syncing = false; }
  }
}
