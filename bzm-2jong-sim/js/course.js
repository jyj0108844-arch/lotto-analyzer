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

// v4.1: 한 번의 실수가 이중 감점으로 번지지 않게 — 감점 하나가 나온 뒤 2.5초 동안은 다른 감점을 겹쳐 주지 않는다.
//   (굴절 모퉁이에서 뒷바퀴가 선을 물고 멈춰 서는 순간 검지선 접촉 → 발 착지가 연달아 -10, -10 으로 터지던 문제)
export const PENALTY_GRACE = 2.5;

// v4.3: 하드(실전) 모드 — 엄격 판정. 감점 유예를 1.2초로 단축한다(연달아 터지는 실수를 그대로 반영).
export const PENALTY_GRACE_HARD = 1.2;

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
// ④ 연속진로전환코스 (공식: 폭 3.0 / 콘 5개 4.5m 간격 / 길이 27.0 / 양쪽 황색 실선 10cm)
//   v4.6: 전융제 님이 보내 주신 실제 시험장(금산자동차운전전문학원) 사진 그대로 —
//     ① 5개 지점 각각 "콘 3개 가로 묶음": 좌 검정 · 중앙 주황 · 우 검정 (콘마다 흰 반사띠 2줄)
//        + 세 콘을 바닥에서 가로로 잇는 노란 연결바
//     ② 묶음 전체 폭 1.02m(콘 중심 간격 0.34m ×2 + 받침 반폭 0.17m ×2)
//     ③ 좌-우-좌-우-좌 지그재그 오프셋: 묶음 중심이 코스 중심에서 ±0.50m
//        → 1·3·5번째 왼쪽 치우침(왼쪽 벽 여유 0.44m, 오른쪽 통과 틈 1.44m)
//           2·4번째 오른쪽 치우침(왼쪽 통과 틈 1.44m, 오른쪽 벽 여유 0.44m)
//        → 코스 한가운데로 곧게 뚫으면 안쪽 검정 콘(중심에서 0.16m)에 반드시 닿는다(반경 0.24m)
// =====================================================================================
const SL_ENTRY_D = 56.5;
const SL_EXIT_D = SL_ENTRY_D + 27.0;             // 83.5
const SL_HALF = 1.5;                             // 폭 3.0m의 절반
const SL_CONE_D = [60.5, 65.0, 69.5, 74.0, 78.5];
export const SL_CONE_LOCAL = [-0.34, 0, 0.34];   // 묶음 중심 기준 좌(검정)·중앙(주황)·우(검정) 콘 중심
const SL_CONE_BASE = 0.34;                       // 콘 사각 받침 한 변
const SL_CONE_HALF = SL_CONE_BASE / 2;           // 0.17
export const SL_GROUP_OFFSET = 0.50;             // 묶음 중심 좌우 지그재그 오프셋(1·3·5 왼쪽 −0.50, 2·4 오른쪽 +0.50)
export const SL_GROUP_HALF = 0.34 + SL_CONE_HALF;   // 묶음 반폭 0.51m (전체 폭 1.02m)
export const SL_CONE_R = 0.24;                   // 콘 한 개의 접촉 반경(받침 반폭 0.17 + 여유 0.07)
export const SL_GUIDE_AMP = 0.75;                // 주행선 진폭 — 묶음 반대쪽 틈(폭 1.44m)의 한가운데(0.01~1.45)

// ---------- 코스 정의 ----------
export const COURSES = {
  guljeol: {
    id: 'guljeol',
    order: 1,
    icon: '①',
    name: '굴절코스',
    short: '굴절',
    spec: '폭 1.0m · 모퉁이 반경 1m · 10m',
    hint: '하늘색 점선은 내 앞바퀴가 지나갈 길이에요. 점선 위에 앞바퀴를 올려놓고 반클러치로 천천히 따라가면 뒷바퀴까지 검지선을 안 밟아요!',
    zone: { d0: 2.8, d1: G_EXIT_D },
    // v4.1: 판정 기준점이 뒷바퀴가 되면서 시각 바이크가 0.72m 앞으로 이동 → 시작 위치를 그만큼 뒤로(1.3) — 출발선(2.3) 앞
    start: { x: 0, d: 1.3, phi: 0 },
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
      // v4.4: 판정 경계 = 판의 물리적 옆면(±0.20m). tol(타이어 반폭)은 '빼야' 한다 —
      //   바퀴 접지면 가장자리가 판 밖으로 나가면 이탈. (v3.2~v4.3은 tol을 더해 40cm 판의 유효 폭이 52~55cm로 과하게 넓었다)
      return Math.abs(x - JOP_X) <= JOP_HALF - tol && d >= JOP_D0 - tol && d <= 60;
    },
  },

  slalom: {
    id: 'slalom',
    order: 4,
    icon: '④',
    name: '연속진로전환코스',
    short: '연속진로전환',
    spec: '폭 3.0m · 콘 5개소(3개 묶음) · 4.5m 간격',
    hint: '4.5m 간격을 일정한 리듬으로, 3개 묶음 콘의 반대쪽 빈 틈을 번갈아 겨냥하세요. 콘은 좌-우-좌-우-좌로 치우쳐 있어요.',
    zone: { d0: SL_ENTRY_D, d1: SL_EXIT_D },
    start: { x: JOP_X, d: 55.2, phi: 0 },
    finishD: SL_EXIT_D,
    width: SL_HALF * 2,
    entryD: SL_ENTRY_D,
    exitD: SL_EXIT_D,
    // v4.6: 5개소 각각 콘 3개 가로 묶음(검-주-검) + 좌-우-좌-우-좌 지그재그 오프셋
    cones: SL_CONE_D.map((d, i) => {
      const side = i % 2 === 0 ? -1 : 1;            // 1·3·5번째 왼쪽, 2·4번째 오른쪽
      const cx = JOP_X + side * SL_GROUP_OFFSET;
      return {
        x: cx, d, side,
        parts: SL_CONE_LOCAL.map((dx) => ({ x: cx + dx, d, r: SL_CONE_R })),
      };
    }),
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
// v4.1: 주행선은 "내 앞바퀴가 지나갈 길"이다.
//   · 먼저 뒷바퀴(b, 바이시클 모델 기준점)의 안전 궤적을 설계하고,
//     그 진행방향(접선)으로 WHEELBASE(1.43m)만큼 앞선 점 = 앞바퀴 접지 중심을 이어서 점선을 그린다.
//   · 1인칭에서 앞바퀴를 점선 위에 올려놓고 따라가면 → 뒷바퀴가 설계된 궤적을 그대로 지난다.
//   · 굴절 뒷바퀴 궤적(수치 최적화): 1번 모퉁이 반경 1.868m · 2번 모퉁이 반경 1.809m 원호.
//     저속 풀락 최소 후륜 반경 1.02m보다 훨씬 커서 모바일 터치 조향으로도 여유 있게 따라갈 수 있다.
//   · 전 구간 최소 여유(타이어 반폭 제외): 뒤 0.181m · 앞 0.180m
//     (1번 모퉁이 뒤 0.182 / 앞 0.183, 2번 모퉁이 뒤 0.182 / 앞 0.181).
//     v3.2는 뒷바퀴 궤적만 0.118m 여유였고, 그 궤적을 앞바퀴로 따라가면 앞바퀴가 도로 밖으로 0.17m 벗어났다.
export const GUIDE_TURN_R = 1.868;
// 뒷바퀴 궤적 파라미터 — 입구 x, 1번 원호 중심 d, 1번 원호 반경, 2번 원호 시작 x, 2번 입구 d, 2번 원호 반경
const GG = { xe: 0.236, ce: 4.404, r1: 1.868, x2: -7.953, d2: 6.262, r2: 1.809 };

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

// 폴리라인을 일정 간격(step)으로 다시 샘플링
function resamplePolyline(pts, step) {
  const out = [{ x: pts[0].x, d: pts[0].d }];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.d - a.d);
    if (segLen < 1e-9) continue;
    let pos = 0;
    for (;;) {
      const need = step - acc;
      if (pos + need <= segLen + 1e-9) {
        pos += need;
        const t = pos / segLen;
        out.push({ x: a.x + (b.x - a.x) * t, d: a.d + (b.d - a.d) * t });
        acc = 0;
      } else {
        acc += segLen - pos;
        break;
      }
    }
  }
  const last = pts[pts.length - 1];
  const o = out[out.length - 1];
  if (Math.hypot(last.x - o.x, last.d - o.d) > 1e-6) out.push({ x: last.x, d: last.d });
  return out;
}

// 뒷바퀴 궤적 → 앞바퀴 접지 중심 궤적 (진행방향 접선으로 WHEELBASE만큼 앞선 점)
function frontPathFromRear(rearPts, step = 0.30) {
  const dense = resamplePolyline(rearPts, 0.05);
  const front = dense.map((p, i) => {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
    const dx = b.x - a.x, dd = b.d - a.d;
    const L = Math.hypot(dx, dd) || 1;
    return { x: p.x + WHEELBASE * dx / L, d: p.d + WHEELBASE * dd / L };
  });
  return resamplePolyline(front, step);
}

// 뒷바퀴(b) 기준 설계 궤적
function buildRearGuide() {
  const pts = [];
  const P = (x, d) => pts.push({ x, d });

  // ---------- ① 굴절 (뒷바퀴 궤적) ----------
  // 입구: (0, 0.4) → 완만히 오른쪽(x=0.236)으로
  for (let i = 0; i <= 20; i++) {
    const u = i / 20, s = u * u * (3 - 2 * u);
    P(GG.xe * s, 0.4 + (2.5 - 0.4) * u);
  }
  for (let d = 2.75; d < GG.ce - 1e-6; d += 0.25) P(GG.xe, d);
  // 1번 모퉁이(왼쪽 90°): 중심 (xe-r1, ce), 반경 r1, 0→90°
  arcPts(GG.xe - GG.r1, GG.ce, GG.r1, 0, Math.PI / 2, +1, 24).forEach((p) => P(p.x, p.d));
  // 가운데 레인: 1번 출구 d(ce+r1) → 2번 입구 d2 로 완만한 S
  const xa = GG.xe - GG.r1, d1 = GG.ce + GG.r1;
  const Lm = xa - GG.x2;
  for (let i = 1; i <= 30; i++) {
    const u = i / 30, s = u * u * (3 - 2 * u);
    P(xa - Lm * u, d1 + (GG.d2 - d1) * s);
  }
  // 2번 모퉁이(오른쪽 90°): 중심 (x2, d2+r2), 반경 r2, -90°→-180°
  arcPts(GG.x2, GG.d2 + GG.r2, GG.r2, -Math.PI / 2, -Math.PI, +1, 24).forEach((p) => P(p.x, p.d));
  // 출구 레인 직선 → 곡선코스 진입(중심 -10.0)으로 완만히
  const xex = GG.x2 - GG.r2, dex = GG.d2 + GG.r2;
  for (let d = dex + 0.25; d <= 19.5 + 1e-6; d += 0.25) P(xex, d);
  for (let i = 1; i <= 12; i++) {
    const u = i / 12, s = u * u * (3 - 2 * u);
    P(xex + (GOK_ENTRY_X - xex) * s, 19.5 + (22.0 - 19.5) * u);
  }

  // ---------- ② 곡선: 중심선(반경 6m) S자 (두 호 각 67.5°, 합 135° = 외측원주 3/8) ----------
  P(GOK_ENTRY_X, 23.0);
  arcPts(S_C1.x, S_C1.d, R_CURVE, 0, S_A, +1, 24).forEach((p) => P(p.x, p.d));
  arcPts(S_C2.x, S_C2.d, R_CURVE, S_A, 0, -1, 24).forEach((p) => P(p.x, p.d));
  P(S_END.x, 36.5);
  P(JOP_X, 39.6);

  // ---------- ③ 좁은길: 정중앙 직선 ----------
  P(JOP_X, 55.0);
  P(JOP_X, 56.75);
  P(JOP_X, 57.0);

  // ---------- ④ 연속진로전환: 3콘 묶음(60.5·65·69.5·74·78.5)의 반대쪽 빈 틈을 리듬 있게 좌우로 ----------
  //   v4.6: 묶음이 왼쪽에 있으면 오른쪽 틈(+0.75), 오른쪽에 있으면 왼쪽 틈(−0.75) — 틈(0.01~1.45)의 한가운데
  //   진입(57.0→60.5)·진출(78.5→82.25)은 반주기 코사인으로 완만하게 붙여, 중앙 직선 → 첫 틈 → … → 마지막 틈 → 중앙 직선으로
  //   기울기가 꺾임 없이(양끝 기울기 0) 자연스럽게 이어진다.
  const slA = SL_GUIDE_AMP;
  const slK = Math.PI / 4.5;
  for (let d = 57.0; d < SL_CONE_D[0] - 1e-9; d += 0.25) {
    P(JOP_X + slA * 0.5 * (1 - Math.cos((Math.PI * (d - 57.0)) / (SL_CONE_D[0] - 57.0))), d);
  }
  for (let d = SL_CONE_D[0]; d <= SL_CONE_D[4] + 1e-9; d += 0.25) {
    P(JOP_X + slA * Math.cos(slK * (d - SL_CONE_D[0])), d);
  }
  for (let i = 1; i <= 15; i++) {
    const d = SL_CONE_D[4] + 0.25 * i;                 // 78.5 → 82.25
    P(JOP_X + slA * 0.5 * (1 + Math.cos((Math.PI * (d - SL_CONE_D[4])) / 3.75)), d);
  }
  P(JOP_X, 84.2);
  return pts;
}

// 가이드 = 앞바퀴 접지 중심이 지나갈 길 (0.30m 간격)
function buildGuide() { return frontPathFromRear(buildRearGuide(), 0.30); }

export const GUIDE_POINTS = buildGuide();
export const GUIDE_REAR_POINTS = buildRearGuide();   // QA 검증용(설계 기준 뒷바퀴 궤적)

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
    // v4.6: 사진 그대로 — 3.0m 코스 양옆을 따라 27m 내내 이어지는 10cm 황색 실선 + 입구·출구 가로선
    lines.push([JOP_X - SL_HALF, course.entryD, JOP_X - SL_HALF, course.exitD]);
    lines.push([JOP_X + SL_HALF, course.entryD, JOP_X + SL_HALF, course.exitD]);
    lines.push([JOP_X - SL_HALF, course.entryD, JOP_X + SL_HALF, course.entryD]);
    lines.push([JOP_X - SL_HALF, course.exitD, JOP_X + SL_HALF, course.exitD]);
  }
  return lines;
}
