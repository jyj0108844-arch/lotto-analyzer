// 바즐모 2종소형 기능시험 연습장 — 코스 형상/판정 데이터 (v3.2 — 공식 규격·검지선 정밀 정합)
// 코스 좌표계: x = 좌우(+x는 화면 오른쪽), d = 진행 거리(월드 z = -d).
//
// 공식 규격(도로교통법 시행규칙 별표 23·24, 2026. 2. 24. 개정):
//   ① 굴절코스: 폭 1.0m · 모퉁이 사이 길이 10.0m · 출입구 쪽 길이 3.0m · 모퉁이 반경 1.0m · 10cm 황색 실선
//   ② 곡선코스: 폭 1.0m · 진입구 반경 6.0m · 외측원주 길이 3/8(135°) · 출구 반경 6.0m · 10cm 황색 실선
//   ③ 좁은길코스: 폭 0.40m · 높이 0.05m · 길이 15.0m · 경사부 0.4m (콘크리트 구조물)
//   ④ 연속진로전환코스: 폭 3.0m · 교통콘 5개(4.5m 간격) · 입구~출구 27.0m · 양쪽 끝 10cm 황색 실선
//
// v3.2 핵심: 노란 검지선(그리기 좌표)과 판정 경계가 **같은 상수**에서 나온다(1:1 일치).
//   - 굴절 안쪽 모퉁이는 반경 1.0m 원호(필렛)로 둥글게 처리 — 예전엔 90° 각진 모퉁이라 1m 폭에서 사실상 불가능했다.
//   - 판정은 차체가 아니라 **앞·뒷바퀴 접지면(타이어 폭)** 기준: 앞 120/80-16(반폭 6cm), 뒤 150/80-15(반폭 7.5cm).

export const WHEELBASE = 1.43;          // 아퀼라 300S(GV300S) 실측 축거 1.43m (모델 앞축 0.71m + 뒤축 0.72m)
export const PASS_SCORE = 90;

// 타이어 반폭(접지면 기준 — 차체·핸들바·미러·그림자는 판정하지 않는다)
export const TIRE_FRONT_HALF = 0.06;    // 120/80-16 → 단면 120mm
export const TIRE_REAR_HALF = 0.075;    // 150/80-15 → 단면 150mm

// 검지선 접촉 감점 쿨다운: 한 번 스친 상태가 이어져도 프레임마다 -10점이 쏟아지지 않게
//   (1.5~2.0초 쿨다운 + "선에서 벗어났다가 다시 닿을 때만" 재감점)
export const LINE_TOUCH_COOLDOWN = 1.8;

export const YARD = {
  x0: -25.5, x1: 13.5,
  d0: -12, d1: 86,
  // 실격 경계(안쪽 여유)
  limitX0: -24.2, limitX1: 12.2,
  limitD0: -8.5, limitD1: 85.2,
};

const D2R = Math.PI / 180;

// =====================================================================================
// ① 굴절코스 (공식: 폭 1.0 / 출입구 쪽 길이 3.0 / 모퉁이 사이 10.0 / 모퉁이 반경 1.0)
//   입구 레인(x∈[-0.5, 0.5], +d 방향) → 왼쪽 90° → 가운데 레인(d∈[dBot, dTop], -x 방향)
//   → 오른쪽 90° → 출구 레인(x∈[GX-0.5, GX+0.5], +d 방향)
//   · 왼쪽 90°는 "바깥 모퉁이"북동 (0.5, dTop), 안쪽 모퉁이(-0.5, dBot)에 반경 1m 원호(필렛).
//   · 오른쪽 90°는 "안쪽 모퉁이"(-9.5, dTop)에 반경 1m 원호, 바깥 모퉁이 남서 (-10.5, dBot).
//   · 두 모퉁이는 가운데 레인 중심점 (-5.0, 6.5)에 대해 180° 점대칭.
// =====================================================================================
const G_HALF = 0.5;                                   // 폭 1.0m의 절반
export const G_ENTRY_D = 4.0;                         // 출입구 첫 검지선 d (출발선 2.3 뒤)
const G_ENTRY_LEN = 3.0;                              // 출입구 쪽 길이 (출입구 → 바깥 모퉁이 1)
const G_DTOP = G_ENTRY_D + G_ENTRY_LEN;               // 7.0 — 가운데 레인 위(북) 경계 = 바깥 모퉁이 1의 d
const G_MID_D = G_DTOP - G_HALF;                      // 6.5 — 가운데 레인 중심 d
const G_DBOT = G_MID_D - G_HALF;                      // 6.0 — 가운데 레인 아래(남) 경계
const G_BETWEEN = 10.0;                               // 모퉁이 사이 길이 (입구 중심선 ↔ 출구 중심선)
const GX = -G_BETWEEN;                                // -10.0 — 출구 레인 중심 x
const G_FIL_R = 1.0;                                  // 모퉁이 반경(안쪽 모퉁이 원호)
const G_IC1 = { x: -G_HALF, d: G_DBOT };              // 1번 안쪽 모퉁이(공칭) (-0.5, 6.0)
const G_IC2 = { x: GX + G_HALF, d: G_DTOP };          // 2번 안쪽 모퉁이(공칭) (-9.5, 7.0)
const G_O1 = { x: G_HALF, d: G_DTOP };                // 1번 바깥 모퉁이 (0.5, 7.0)
const G_O2 = { x: GX - G_HALF, d: G_DBOT };           // 2번 바깥 모퉁이 (-10.5, 6.0)
const G_F1 = { x: G_IC1.x - G_FIL_R, d: G_IC1.d - G_FIL_R };   // 필렛1 중심 (-1.5, 5.0)
const G_F2 = { x: G_IC2.x + G_FIL_R, d: G_IC2.d + G_FIL_R };   // 필렛2 중심 (-8.5, 8.0)
const G_EXIT_D = 19.5;                                // 출구 레인 끝(완주선)

// ---------- 굴절 경계(검지선) 정의 — 그리기와 판정이 이 목록 하나를 같이 쓴다 ----------
//  · 선분: [x1, d1, x2, d2]   · 원호: { cx, cd, r, a0, a1 } (각도는 라디안, a0→a1 반시계)
export const GULJEOL_BOUNDARY = {
  segs: [
    [G_HALF, G_ENTRY_D, G_HALF, G_DTOP],                 // 출입구 오른쪽 벽: (0.5,4.0) → (0.5,7.0) [바깥 모퉁이1]
    [G_HALF, G_DTOP, G_F2.x, G_DTOP],                    // 북쪽 벽: (0.5,7.0) → (-8.5,7.0) [2번 필렛 접점]
    [GX + G_HALF, G_F2.d, GX + G_HALF, G_EXIT_D],        // 출구 오른쪽 벽: (-9.5,8.0) → (-9.5,19.5)
    [-G_HALF, G_ENTRY_D, -G_HALF, G_F1.d],               // 출입구 왼쪽 벽: (-0.5,4.0) → (-0.5,5.0) [1번 필렛 접점]
    [G_F1.x, G_DBOT, G_O2.x, G_DBOT],                    // 남쪽 벽: (-1.5,6.0) → (-10.5,6.0) [바깥 모퉁이2]
    [GX - G_HALF, G_DBOT, GX - G_HALF, G_EXIT_D],        // 출구 왼쪽 벽: (-10.5,6.0) → (-10.5,19.5)
  ],
  arcs: [
    { cx: G_F1.x, cd: G_F1.d, r: G_FIL_R, a0: 0, a1: Math.PI / 2 },            // 1번 필렛: (-0.5,5.0) → (-1.5,6.0)
    { cx: G_F2.x, cd: G_F2.d, r: G_FIL_R, a0: -Math.PI, a1: -Math.PI / 2 },    // 2번 필렛: (-9.5,8.0) → (-8.5,7.0)
  ],
};

// 도로 안쪽(경계선 포함)인가 — t=0 기준
function guljeolInside0(x, d) {
  // 출입구 레인 (x∈[-0.5,0.5], d ≤ dTop): d > 5.0 부터 왼쪽 경계는 필렛 원호
  if (x >= -G_HALF && x <= G_HALF && d <= G_DTOP) {
    if (d <= G_F1.d) return true;
    if (Math.hypot(x - G_F1.x, d - G_F1.d) >= G_FIL_R) return true;
  }
  // 가운데 레인
  if (x >= G_O2.x && x <= G_HALF && d >= G_DBOT && d <= G_DTOP) return true;
  // 출구 레인 (x∈[-10.5,-9.5], d ≥ dBot): d < 8.0 구간의 오른쪽 경계는 2번 필렛 원호
  if (x >= GX - G_HALF && x <= GX + G_HALF && d >= G_DBOT) {
    if (d >= G_F2.d) return true;
    if (Math.hypot(x - G_F2.x, d - G_F2.d) >= G_FIL_R) return true;
  }
  // 1번 모퉁이 필렛 굽은 구간
  if (x <= -G_HALF && x >= G_F1.x && d >= G_F1.d && d <= G_DBOT
      && Math.hypot(x - G_F1.x, d - G_F1.d) >= G_FIL_R) return true;
  // 2번 모퉁이 필렛 굽은 구간
  if (x >= GX + G_HALF && x <= G_F2.x && d >= G_DTOP && d <= G_F2.d
      && Math.hypot(x - G_F2.x, d - G_F2.d) >= G_FIL_R) return true;
  return false;
}

function _segDist(px, pd, ax, ad, bx, bd) {
  const vx = bx - ax, vd = bd - ad;
  const l2 = vx * vx + vd * vd;
  let tt = l2 > 0 ? ((px - ax) * vx + (pd - ad) * vd) / l2 : 0;
  tt = Math.max(0, Math.min(1, tt));
  return Math.hypot(px - (ax + vx * tt), pd - (ad + vd * tt));
}
function _arcDist(px, pd, arc) {
  const dx = px - arc.cx, dd = pd - arc.cd;
  let a = Math.atan2(dd, dx);
  // a를 [a0, a0+2π) 로 정규화
  let lo = arc.a0, hi = arc.a1;
  while (a < lo) a += Math.PI * 2;
  while (a > lo + Math.PI * 2) a -= Math.PI * 2;
  if (a >= lo && a <= hi) return Math.abs(Math.hypot(dx, dd) - arc.r);
  const e0x = arc.cx + arc.r * Math.cos(lo), e0d = arc.cd + arc.r * Math.sin(lo);
  const e1x = arc.cx + arc.r * Math.cos(hi), e1d = arc.cd + arc.r * Math.sin(hi);
  return Math.min(Math.hypot(px - e0x, pd - e0d), Math.hypot(px - e1x, pd - e1d));
}
// 경계선까지의 부호 있는 거리(도로 안쪽 +, 바깥 −)
export function guljeolSignedDist(x, d) {
  let dist = 1e9;
  for (const s of GULJEOL_BOUNDARY.segs) dist = Math.min(dist, _segDist(x, d, s[0], s[1], s[2], s[3]));
  for (const arc of GULJEOL_BOUNDARY.arcs) dist = Math.min(dist, _arcDist(x, d, arc));
  return guljeolInside0(x, d) ? dist : -dist;
}

// 굴절코스 판정 — 바퀴 "접지면"의 가장자리가 검지선에 닿는 순간까지 허용(t = 타이어 반폭).
//   차체·핸들바·사이드미러·그림자는 판정하지 않는다.
//   (경계선까지 실제 거리로 계산하므로 모퉁이 필렛에서도 조각별 오차·노치가 없다)
function guljeolContains(x, d, t = 0) {
  if (!guljeolInside0(x, d)) return false;
  return t <= 0 || guljeolSignedDist(x, d) >= t;
}

// 굴절 노란 검지선(그리기) — GULJEOL_BOUNDARY 그대로 (10cm 황색 실선)
function guljeolLines() {
  const L = [];
  for (const s of GULJEOL_BOUNDARY.segs) L.push([s[0], s[1], s[2], s[3]]);
  for (const arc of GULJEOL_BOUNDARY.arcs) {
    let prev = null;
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const a = arc.a0 + (arc.a1 - arc.a0) * (i / n);
      const p = [arc.cx + arc.r * Math.cos(a), arc.cd + arc.r * Math.sin(a)];
      if (prev) L.push([prev[0], prev[1], p[0], p[1]]);
      prev = p;
    }
  }
  return L;
}

// =====================================================================================
// ② 곡선코스 (공식: 폭 1.0 / 진입구 반경 6.0 / 외측원주 3/8 / 출구 반경 6.0)
//   반대 방향 두 호(각 67.5° → 합계 135° = 3/8) — 바깥쪽 원호 길이가 전체 원주의 3/8
// =====================================================================================
const R_CURVE = 6.0;
const HALF_CURVE = 0.5;
const GOK_ENTRY_X = -10.0;                       // 굴절 출구 레인과 같은 중심선
const S_A = Math.PI * 3 / 8;                     // 67.5°
const S_C1 = { x: GOK_ENTRY_X - R_CURVE, d: 23 };                                       // (-16, 23)
const S_JOIN = { x: S_C1.x + R_CURVE * Math.cos(S_A), d: S_C1.d + R_CURVE * Math.sin(S_A) };
const S_C2 = { x: S_JOIN.x + R_CURVE * Math.cos(S_A), d: S_JOIN.d + R_CURVE * Math.sin(S_A) }; // (-11.408, 34.087)
const S_END = { x: S_C2.x - R_CURVE, d: S_C2.d };     // (-17.408, 34.087) 곡선 탈출점
const GOK_EXIT_X = S_END.x;
const JOP_X = S_END.x;                           // 좁은길 판·연속진로전환 중심 x (-17.408)

function gokseonContains(x, d, t = 0) {
  // 진입 직선
  if (x >= GOK_ENTRY_X - HALF_CURVE - t && x <= GOK_ENTRY_X + HALF_CURVE + t && d >= 22 - t && d <= 23 + t) return true;
  // 첫 호 (왼쪽): 중심 S_C1, 각도 0 ~ 67.5°
  const dist1 = Math.hypot(x - S_C1.x, d - S_C1.d);
  if (Math.abs(dist1 - R_CURVE) <= HALF_CURVE + t) {
    let a = Math.atan2(d - S_C1.d, x - S_C1.x);
    if (a < 0) a += Math.PI * 2;
    if (a <= S_A + 0.015) return true;
  }
  // 두 번째 호 (오른쪽): 중심 S_C2, 각도 180° ~ 180°+67.5°
  const dist2 = Math.hypot(x - S_C2.x, d - S_C2.d);
  if (Math.abs(dist2 - R_CURVE) <= HALF_CURVE + t) {
    let a = Math.atan2(d - S_C2.d, x - S_C2.x);
    if (a < 0) a += Math.PI * 2;
    if (a >= Math.PI - 0.015 && a <= Math.PI + S_A + 0.015) return true;
  }
  // 탈출 직선 (완주선 이후까지 여유 있게)
  if (x >= GOK_EXIT_X - HALF_CURVE - t && x <= GOK_EXIT_X + HALF_CURVE + t && d >= S_END.d - t && d <= 38.5 + t) return true;
  return false;
}

// =====================================================================================
// ③ 좁은길코스 (공식: 폭 0.4 / 높이 0.05 / 길이 15.0 / 경사부 0.4)
// =====================================================================================
const JOP_D0 = 40.0, JOP_D1 = 55.0, JOP_HALF = 0.2;

// =====================================================================================
// ④ 연속진로전환코스 (공식: 폭 3.0 / 콘 5개 4.5m 간격 / 길이 27.0 / 양쪽 끝 황색 실선 10cm)
// =====================================================================================
const SL_ENTRY_D = 56.5;
const SL_EXIT_D = SL_ENTRY_D + 27.0;             // 83.5
const SL_HALF = 1.5;                             // 폭 3.0m의 절반
const SL_CONE_D = [60.5, 65.0, 69.5, 74.0, 78.5];

// ---------- 코스 정의 ----------
export const COURSES = {
  guljeol: {
    id: 'guljeol',
    order: 1,
    icon: '①',
    name: '굴절코스',
    short: '굴절',
    spec: '폭 1.0m · 모퉁이 반경 1m · 10m',
    hint: '오른쪽 바깥 검지선에 바짝 붙어 반클러치로 천천히, 모퉁이에 닿기 전에 미리 핸들을 끝까지 꺾으세요. 모퉁이는 반경 1m로 둥글어요.',
    zone: { d0: 2.8, d1: G_EXIT_D },
    start: { x: 0, d: 2.0, phi: 0 },
    finishD: G_EXIT_D,
    geo: { half: G_HALF, dEntry: G_ENTRY_D, dBot: G_DBOT, dTop: G_DTOP, exitX: GX, filR: G_FIL_R, F1: G_F1, F2: G_F2, O1: G_O1, O2: G_O2, mid: { x: -G_BETWEEN / 2, d: G_MID_D } },
    contains: guljeolContains,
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
    start: { x: GOK_ENTRY_X, d: 21.0, phi: 0 },
    finishD: 36.5,
    geo: { entryX: GOK_ENTRY_X, exitX: GOK_EXIT_X, r: R_CURVE, half: HALF_CURVE, a: S_A, C1: S_C1, C2: S_C2, end: S_END },
    contains: gokseonContains,
  },

  jopbeun: {
    id: 'jopbeun',
    order: 3,
    icon: '③',
    name: '좁은길코스',
    short: '좁은길',
    spec: '폭 40cm · 높이 5cm · 길이 15m',
    hint: '앞타이어가 아니라 1.4m 앞을 보며 작게 조향하고, 반클러치로 등속으로 건너가세요.',
    zone: { d0: JOP_D0, d1: JOP_D1 },
    start: { x: JOP_X, d: 38.6, phi: 0 },
    finishD: JOP_D1,
    plank: { x: JOP_X, halfW: JOP_HALF, d0: JOP_D0, d1: JOP_D1, h: 0.05, ramp: 0.4 },
    contains(x, d, tol = 0) {
      // 판의 옆면 이탈만 판정(앞·뒷바퀴가 끝단을 벗어나는 것은 정상)
      return Math.abs(x - JOP_X) <= JOP_HALF + tol && d >= JOP_D0 - tol && d <= 60;
    },
  },

  slalom: {
    id: 'slalom',
    order: 4,
    icon: '④',
    name: '연속진로전환코스',
    short: '연속진로전환',
    spec: '폭 3.0m · 콘 5개 · 4.5m 간격',
    hint: '4.5m 간격을 일정한 리듬으로, 콘 하나를 지나면 바로 다음 콘 바깥을 겨냥하세요.',
    zone: { d0: SL_ENTRY_D, d1: SL_EXIT_D },
    start: { x: JOP_X, d: 55.2, phi: 0 },
    finishD: SL_EXIT_D,
    width: SL_HALF * 2,
    entryD: SL_ENTRY_D,
    exitD: SL_EXIT_D,
    cones: SL_CONE_D.map((d) => ({ x: JOP_X, d })),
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
// v3.2: 뒷바퀴 궤적 — 굴절 90° 모퉁이 두 곳 모두 반경 GUIDE_TURN_R(1.5m) 원호 하나로 통과.
//   · 1번 모퉁이(왼쪽): 입구 오른쪽 벽 쪽(x=0.29)에 붙어 d=4.75 에서 원호 시작 → 가운데 레인 d=6.25 로.
//   · 2번 모퉁이(오른쪽): 가운데 레인 d=6.25 를 따라 x=-8.22 에서 원호 시작 → 출구 x=-9.72 로.
//   · 검증(수치): 이 궤적에서 앞·뒷바퀴 접지면이 검지선에서 최소 0.118m 여유(타이어 반폭 제외).
//     저속 풀락(반클러치) 최소 회전반경 ≈ 1.19m → 1.5m 원호를 여유 있게 따라갈 수 있다.
export const GUIDE_TURN_R = 1.5;
const G1 = { xs: 0.29, de1: 6.25 };                 // 1번 모퉁이: 원호 시작 x, 가운데 레인 d(=원호 끝 d)
const G2 = { xs: -8.22, xe: -9.72 };                // 2번 모퉁이: 원호 시작 x(=xs-GUIDE_TURN_R), 출구 x

function arcPts(cx, cd, r, a0, a1, sign, steps) {
  // sign=+1: P = C + r(cos a, sin a)
  // sign=-1: P = C - r(cos a, sin a)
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

  // ---------- ① 굴절 ----------
  const gR = GUIDE_TURN_R;
  const c1x = G1.xs - gR;                    // -1.21
  const c1d = G1.de1 - gR;                   // 4.75 (원호 시작 d)
  P(0.0, 2.2);
  P(G1.xs, 3.4);
  P(G1.xs, c1d);
  arcPts(c1x, c1d, gR, 0, Math.PI / 2, +1, 18).forEach((p) => P(p.x, p.d));   // → (-1.21, 6.25) 서쪽 방향
  P(G2.xs, G1.de1);                          // 가운데 레인 직선 d=6.25 → (-8.22, 6.25)
  arcPts(G2.xs, G1.de1 + gR, gR, Math.PI / 2, 0, -1, 18).forEach((p) => P(p.x, p.d));  // → (-9.72, 7.75) 북쪽 방향
  // 출구 레인 → 곡선코스 진입(중심 -10.0) — d 7.75 → 23.0 동안 −9.72 → −10.0 로 완만히 이동
  for (const dd of [12, 16, 19, 21.2, 22.9]) {
    const t = (dd - (G1.de1 + gR)) / (23 - (G1.de1 + gR));
    P(G2.xe + (GOK_ENTRY_X - G2.xe) * t, dd);
  }

  // ---------- ② 곡선: 중심선(반경 6m) S자 (두 호 각 67.5°, 합 135° = 외측원주 3/8) ----------
  P(GOK_ENTRY_X, 23.0);
  arcPts(S_C1.x, S_C1.d, R_CURVE, 0, S_A, +1, 20).forEach((p) => P(p.x, p.d));
  arcPts(S_C2.x, S_C2.d, R_CURVE, S_A, 0, -1, 20).forEach((p) => P(p.x, p.d));
  P(S_END.x, 36.5);
  P(JOP_X, 39.6);

  // ---------- ③ 좁은길: 정중앙 직선 ----------
  P(JOP_X, 55.0);
  P(JOP_X, 56.75);

  // ---------- ④ 연속진로전환: 콘(60.5·65·69.5·74·78.5) 사이를 리듬 있게 좌우로 ----------
  const slA = 1.15;
  for (let d = 58.25; d <= 80.75 + 1e-9; d += 0.25) {
    P(JOP_X + slA * Math.cos((Math.PI * (d - SL_CONE_D[0])) / 4.5), d);
  }
  P(JOP_X, 84.2);
  return pts;
}

export const GUIDE_POINTS = buildGuide();

// 곡선/좁은길·연속진로전환 경계 노란선(그리기용) — 좌표쌍 배열 [x1,d1,x2,d2]
export function courseBoundaryLines(course) {
  if (course.id === 'guljeol') return guljeolLines();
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
    lines.push([GOK_ENTRY_X - HALF_CURVE, 22, GOK_ENTRY_X - HALF_CURVE, 23], [GOK_ENTRY_X + HALF_CURVE, 22, GOK_ENTRY_X + HALF_CURVE, 23]);
    pushArc(S_C1.x, S_C1.d, R_CURVE - HALF_CURVE, 0, S_A, +1, 26);
    pushArc(S_C1.x, S_C1.d, R_CURVE + HALF_CURVE, 0, S_A, +1, 26);
    pushArc(S_C2.x, S_C2.d, R_CURVE - HALF_CURVE, S_A, 0, -1, 26);
    pushArc(S_C2.x, S_C2.d, R_CURVE + HALF_CURVE, S_A, 0, -1, 26);
    lines.push([S_END.x - HALF_CURVE, S_END.d, S_END.x - HALF_CURVE, 36.5], [S_END.x + HALF_CURVE, S_END.d, S_END.x + HALF_CURVE, 36.5]);
  }
  if (course.id === 'slalom') {
    // 공식: 양쪽 끝(입구·출구)은 10cm 너비의 황색 실선(폭 3.0m)
    lines.push([JOP_X - SL_HALF, course.entryD, JOP_X + SL_HALF, course.entryD]);
    lines.push([JOP_X - SL_HALF, course.exitD, JOP_X + SL_HALF, course.exitD]);
  }
  return lines;
}
