// 바즐모 2종소형 기능시험 연습장 — 코스 형상/판정 데이터
// 코스 좌표계: x = 좌우(+x는 화면 오른쪽), d = 진행 거리(월드 z = -d).
// 공식 규격(도로교통법 시행규칙 별표 23·24):
//   ① 굴절코스: 폭 1.0m, 직각 모퉁이 두 번
//   ② 곡선코스: 반지름 6.0m S자, 폭 1.0m
//   ③ 좁은길코스: 폭 0.40m, 높이 0.05m, 길이 15.0m
//   ④ 연속진로전환코스: 콘 5개, 4.5m 간격

export const WHEELBASE = 1.4;
export const PASS_SCORE = 90;

export const YARD = {
  x0: -25.5, x1: 13.5,
  d0: -12, d1: 86,
  // 실격 경계(안쪽 여유)
  limitX0: -24.2, limitX1: 12.2,
  limitD0: -8.5, limitD1: 85.2,
};

const D2R = Math.PI / 180;
const R_CURVE = 6.0;
const HALF_CURVE = 0.5;

// ---------- 곡선코스 S자 형상 ----------
const S_A = Math.PI / 3; // 60도
const S_C1 = { x: -13, d: 23 };            // 첫 번째 호(왼쪽 회전) 중심
const S_C2 = { x: -7, d: 23 + 6 * Math.sin(S_A) + 6 * Math.sin(S_A) }; // 두 번째 호 중심 = 33.392...
const S_JOIN = { x: -10, d: 23 + 6 * Math.sin(S_A) }; // 두 호가 만나는 점
const S_END = { x: -13, d: S_C2.d };       // 곡선 탈출점

function insideArcStrip(x, d, cx, cd, r, a0, a1) {
  const dx = x - cx;
  const dd = d - cd;
  const dist = Math.hypot(dx, dd);
  if (Math.abs(dist - r) > HALF_CURVE) return false;
  let a = Math.atan2(dd, dx);
  if (a < 0) a += Math.PI * 2;
  let lo = a0, hi = a1;
  if (hi < lo) hi += Math.PI * 2;
  if (a < lo) a += Math.PI * 2;
  return a >= lo - 0.012 && a <= hi + 0.012;
}

// ---------- 코스 정의 ----------
export const COURSES = {
  guljeol: {
    id: 'guljeol',
    order: 1,
    icon: '①',
    name: '굴절코스',
    short: '굴절',
    spec: '폭 1.0m · 직각 두 번',
    hint: '오른쪽 바깥으로 크게 붙어 반클러치로 천천히, 모퉁이에서 핸들을 끝까지 꺾으세요.',
    zone: { d0: 2.8, d1: 19.5 },
    start: { x: 0, d: 2.0, phi: 0 },
    finishD: 19.5,
    rects: [
      { x0: -0.5, x1: 0.5, d0: 2.2, d1: 11.5 },
      { x0: -7.5, x1: 0.5, d0: 10.5, d1: 11.5 },
      { x0: -7.5, x1: -6.5, d0: 10.5, d1: 21.0 },
    ],
    // 노란 검지선(경계) — [x1,d1,x2,d2]
    lines: [
      [-0.5, 2.6, -0.5, 10.5],
      [0.5, 2.6, 0.5, 11.5],
      [-7.5, 10.5, -0.5, 10.5],
      [-6.5, 11.5, 0.5, 11.5],
      [-7.5, 10.5, -7.5, 19.5],
      [-6.5, 10.5, -6.5, 19.5],
    ],
    contains(x, d, tol = 0) {
      for (const r of this.rects) {
        if (x >= r.x0 - tol && x <= r.x1 + tol && d >= r.d0 - tol && d <= r.d1 + tol) return true;
      }
      return false;
    },
  },

  gokseon: {
    id: 'gokseon',
    order: 2,
    icon: '②',
    name: '곡선코스',
    short: '곡선',
    spec: '반지름 6m S자 · 폭 1.0m',
    hint: '반경 6m는 여유가 있어요. 진입 전에 속도를 줄이고 핸들을 부드럽게 유지하세요.',
    zone: { d0: 22, d1: 36.5 },
    start: { x: -7, d: 21.0, phi: 0 },
    finishD: 36.5,
    contains(x, d, tol = 0) {
      const t = tol;
      // 진입 직선
      if (x >= -7.5 - t && x <= -6.5 + t && d >= 22 - t && d <= 23 + t) return true;
      // 첫 호 (왼쪽): 중심(-13,23), 각도 0~60°
      const dist1 = Math.hypot(x - S_C1.x, d - S_C1.d);
      if (Math.abs(dist1 - R_CURVE) <= HALF_CURVE + t) {
        let a = Math.atan2(d - S_C1.d, x - S_C1.x);
        if (a < 0) a += Math.PI * 2;
        if (a <= S_A + 0.015) return true;
      }
      // 두 번째 호 (오른쪽): 중심(-7, 33.392), 각도 180~240°
      const dist2 = Math.hypot(x - S_C2.x, d - S_C2.d);
      if (Math.abs(dist2 - R_CURVE) <= HALF_CURVE + t) {
        let a = Math.atan2(d - S_C2.d, x - S_C2.x);
        if (a < 0) a += Math.PI * 2;
        if (a >= Math.PI - 0.015 && a <= Math.PI + S_A + 0.015) return true;
      }
      // 탈출 직선 (완주선 이후까지 여유 있게)
      if (x >= -13.5 - t && x <= -12.5 + t && d >= S_END.d - t && d <= 38.5 + t) return true;
      return false;
    },
  },

  jopbeun: {
    id: 'jopbeun',
    order: 3,
    icon: '③',
    name: '좁은길코스',
    short: '좁은길',
    spec: '폭 40cm · 높이 5cm · 길이 15m',
    hint: '앞타이어가 아니라 1.4m 앞을 보며 작게 조향하고, 반클러치로 등속으로 건너가세요.',
    zone: { d0: 40, d1: 55 },
    start: { x: -13, d: 38.6, phi: 0 },
    finishD: 55,
    plank: { x: -13, halfW: 0.2, d0: 40, d1: 55, h: 0.05 },
    contains(x, d, tol = 0) {
      // 판의 옆면 이탈만 판정(앞·뒷바퀴가 끝단을 벗어나는 것은 정상)
      return Math.abs(x + 13) <= 0.2 + tol && d >= 40 - tol && d <= 60;
    },
  },

  slalom: {
    id: 'slalom',
    order: 4,
    icon: '④',
    name: '연속진로전환코스',
    short: '연속진로전환',
    spec: '콘 5개 · 4.5m 간격',
    hint: '4.5m 간격을 일정한 리듬으로, 콘 하나를 지나면 바로 다음 콘 바깥을 겨냥하세요.',
    zone: { d0: 57.5, d1: 82 },
    start: { x: -13, d: 56.2, phi: 0 },
    finishD: 81,
    cones: [
      { x: -13, d: 59 },
      { x: -13, d: 63.5 },
      { x: -13, d: 68 },
      { x: -13, d: 72.5 },
      { x: -13, d: 77 },
    ],
    contains: null,
  },
};

export const ORDER = ['guljeol', 'gokseon', 'jopbeun', 'slalom'];

// 코스별 활성 구간 판정
export function courseAt(d) {
  for (const id of ORDER) {
    const c = COURSES[id];
    if (d >= c.zone.d0 && d <= c.zone.d1) return id;
  }
  return null;
}

// ---------- 추천 주행선(가이드라인) ----------
// 실제 바이시클 모델(축거 1.4m, 최소 회전반경 약 1.25~1.5m)로 통과 가능하도록 계산한 뒷바퀴 궤적.
function arcPts(cx, cd, r, a0, a1, sign, steps) {
  // sign=+1: P = C + r(cos a, sin a)  (왼쪽 회전)
  // sign=-1: P = C - r(cos a, sin a)  (오른쪽 회전)
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    pts.push({ x: cx + sign * r * Math.cos(a), d: cd + sign * r * Math.sin(a) });
  }
  return pts;
}

function buildGuide() {
  const pts = [];
  const P = (x, d) => pts.push({ x, d });

  // 굴절: 오른쪽(x=0.45)으로 붙어 직진 → 왼쪽 90° (r=1.4) → 직각 통로 → 오른쪽 90° (r=1.5) → 탈출
  // 계산 근거: 앞바퀴 쓸기 한계 d≤11.35(1차)·x≥-7.35(2차), 안쪽 모퉁이 여유 0.18m
  const gTurn1C = { x: 0.45 - 1.4, d: 9.37 };        // (-0.95, 9.37)
  const gTurn2C = { x: -5.3, d: 10.77 + 1.5 };       // (-5.3, 12.27)
  P(0.45, 2.5);
  P(0.45, gTurn1C.d);
  arcPts(gTurn1C.x, gTurn1C.d, 1.4, 0, Math.PI / 2, +1, 14).forEach((p) => P(p.x, p.d));
  P(-5.3, 10.77);
  arcPts(gTurn2C.x, gTurn2C.d, 1.5, Math.PI / 2, 0, -1, 14).forEach((p) => P(p.x, p.d));
  P(-6.85, 19.8);
  P(-7.0, 23.0);

  // 곡선: 중심선을 따라 S자
  arcPts(S_C1.x, S_C1.d, R_CURVE, 0, S_A, +1, 18).forEach((p) => P(p.x, p.d));
  arcPts(S_C2.x, S_C2.d, R_CURVE, S_A, 0, -1, 18).forEach((p) => P(p.x, p.d));
  P(-13, 36.5);
  P(-13, 40.0);
  // 좁은길: 정중앙 직선
  P(-13, 55.0);
  P(-13, 56.75);
  // 연속진로전환: 콘 사이를 리듬 있게 좌우로
  for (let d = 57.0; d <= 79.3; d += 0.25) {
    const x = -13 + 1.15 * Math.cos((Math.PI * (d - 59)) / 4.5);
    P(x, d);
  }
  P(-13, 81.5);
  return pts;
}

export const GUIDE_POINTS = buildGuide();

// 곡선/좁은길 경계 노란선(그리기용) — 좌표쌍 배열 [x1,d1,x2,d2]
export function courseBoundaryLines(course) {
  if (course.lines) return course.lines;
  const lines = [];
  if (course.id === 'gokseon') {
    const pushArc = (cx, cd, r, a0, a1, sign, n) => {
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * (i / n);
        const p = [cx + sign * r * Math.cos(a), cd + sign * r * Math.sin(a)];
        if (prev) lines.push([prev[0], prev[1], p[0], p[1]]);
        prev = p;
      }
    };
    lines.push([-7.5, 22, -7.5, 23], [-6.5, 22, -6.5, 23]);
    pushArc(S_C1.x, S_C1.d, 5.5, 0, S_A, +1, 26);
    pushArc(S_C1.x, S_C1.d, 6.5, 0, S_A, +1, 26);
    pushArc(S_C2.x, S_C2.d, 5.5, S_A, 0, -1, 26);
    pushArc(S_C2.x, S_C2.d, 6.5, S_A, 0, -1, 26);
    lines.push([-13.5, S_END.d, -13.5, 36.5], [-12.5, S_END.d, -12.5, 36.5]);
  }
  return lines;
}
