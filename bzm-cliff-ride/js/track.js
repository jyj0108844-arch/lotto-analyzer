// 720m 심리스 루프 코스 — 모든 함수가 L(720m) 주기라 끝과 처음이 정확히 이어진다.
export const L = 720;
export const TAU = Math.PI * 2;
// [시작 s, 길이] — 끊긴 구간(점프로 넘어야 함)
export const GAPS = [[120, 14], [255, 16], [385, 18], [505, 15], [640, 17]];

export const wrap = (s) => ((s % L) + L) % L;

export function roadX(s) {
  const t = TAU * s / L;
  return 26 * Math.sin(t + 0.4) + 6 * Math.sin(3 * t + 1.7) + 2 * Math.sin(5 * t);
}
export function roadDX(s) {
  const t = TAU * s / L, k = TAU / L;
  return k * (26 * Math.cos(t + 0.4) + 18 * Math.cos(3 * t + 1.7) + 10 * Math.cos(5 * t));
}
function roadYraw(s) {
  const t = TAU * s / L;
  return 11 * Math.sin(2 * t + 0.9) + 4 * Math.sin(4 * t + 2.1);
}
// 갭 주변은 도로를 평탄하게(점프로 건너편 도로 높이에 닿을 수 있도록)
function plateau(m, g) {
  const a = g[0] - 6, b = g[0] + g[1] + 6, r = 22;
  if (m <= a - r || m >= b + r) return 0;
  if (m >= a && m <= b) return 1;
  const x = 1 - (m < a ? (a - m) / r : (m - b) / r);
  return x * x * (3 - 2 * x);
}
export function roadY(s) {
  const m = wrap(s);
  let y = roadYraw(m);
  for (const g of GAPS) {
    const w = plateau(m, g);
    if (w > 0) y += w * (roadYraw(g[0] + g[1] / 2) - y);
  }
  return y;
}
export function roadDY(s) { return (roadY(s + 0.25) - roadY(s - 0.25)) / 0.5; }
// 도로 반폭: 약 5.0 ~ 9.0m (좁아졌다 넓어짐)
export function roadHW(s) {
  const t = TAU * s / L;
  return 7 + 1.4 * Math.sin(3 * t + 0.3) + 0.6 * Math.sin(7 * t + 1);
}
export function hasRoad(s) {
  const m = wrap(s);
  for (const g of GAPS) if (m >= g[0] && m < g[0] + g[1]) return false;
  return true;
}
// s 가 어떤 갭의 [시작-before, 끝+after] 안에 있는가
export function nearGap(s, before, after) {
  const m = wrap(s);
  for (const g of GAPS) if (m >= g[0] - before && m <= g[0] + g[1] + after) return true;
  return false;
}
// 다음 갭 시작까지 거리(m) 와 갭 길이
export function nextGap(s) {
  const m = wrap(s);
  let best = null;
  for (const g of GAPS) {
    let d = g[0] - m;
    if (d < -g[1]) d += L;
    if (d > -g[1] && (best === null || d < best.d)) best = { d, len: g[1] };
  }
  return best;
}

export function hash2(i, j) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
// x 방향이 정수 주기 per 로 감기는 값 노이즈 (심리스)
export function vnoise(x, y, per) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const m = (a) => ((a % per) + per) % per;
  const a = hash2(m(xi), yi), b = hash2(m(xi + 1), yi);
  const c = hash2(m(xi), yi + 1), d = hash2(m(xi + 1), yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}



