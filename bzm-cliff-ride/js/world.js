import * as THREE from 'three';
import { L, roadX, roadDX, roadY, roadDY, roadHW, GAPS, hasRoad, vnoise, mulberry32 } from './track.js?v=1';

// 모든 셰이더가 공유하는 유니폼(테마 전환·시간)
export const U = {
  uSun: { value: new THREE.Vector3(-0.38, 0.46, -0.80).normalize() },
  uSunCol: { value: new THREE.Vector3(1.0, 0.78, 0.5) },
  uFog: { value: new THREE.Color(0.80, 0.79, 0.80) },
  uDens: { value: 0.0020 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  uOff: { value: new THREE.Vector2() },
};
const sharedU = () => ({ uSun: U.uSun, uSunCol: U.uSunCol, uFog: U.uFog, uDens: U.uDens, uNight: U.uNight, uTime: U.uTime, uOff: U.uOff });

const UDECL = `uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uFog; uniform float uDens; uniform float uNight; uniform float uTime; uniform vec2 uOff;`;
const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

/* ───────── 도시 블록 머티리얼 (InstancedMesh 전용, 창문은 셰이더로 그림) ───────── */
const CITY_VS = `
attribute vec3 aCol; attribute float aWin;
varying vec3 vCol; varying vec3 vWN; varying vec3 vLoc; varying vec3 vLN; varying float vWin; varying float vDist; varying float vWy;
void main(){
  mat4 im = instanceMatrix;
  vec3 sc = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
  vec4 wp = modelMatrix * im * vec4(position, 1.0);
  vWN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vLoc = position * sc; vLN = normal; vCol = aCol; vWin = aWin; vWy = wp.y;
  vec4 mv = viewMatrix * wp; vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const CITY_FS = `
${UDECL}
${NOISE}
varying vec3 vCol; varying vec3 vWN; varying vec3 vLoc; varying vec3 vLN; varying float vWin; varying float vDist; varying float vWy;
void main(){
  vec3 n = normalize(vWN);
  float ndl = max(dot(n, uSun), 0.0);
  float up = n.y * 0.5 + 0.5;
  vec3 amb = mix(vec3(0.46,0.50,0.62), vec3(0.80,0.72,0.62), up);
  vec3 dayC = vCol * (amb + uSunCol * ndl * 1.35);
  vec3 nightC = vCol * (vec3(0.11,0.10,0.18) + vec3(0.9,0.5,0.8) * ndl * 0.05);
  vec3 col = mix(dayC, nightC, uNight);
  if (vWin < 0.5) {
    vec2 suv = abs(vLN.y) > 0.5 ? vec2(vLoc.x, vLoc.z) : (abs(vLN.x) > 0.5 ? vec2(vLoc.z, vLoc.y) : vec2(vLoc.x, vLoc.y));
    vec2 sg = suv / vec2(3.4, 1.7); float row = floor(sg.y); sg.x += mod(row, 2.0) * 0.5;
    vec2 sid = floor(sg); vec2 sf = fract(sg);
    float sl = max(step(sf.x, 0.05), step(sf.y, 0.09));
    col *= (1.0 - sl * 0.30) * (0.88 + 0.24 * hash(sid + vCol.xy * 9.0));
  }
  col *= 1.0 - smoothstep(-40.0, -240.0, vWy) * 0.5;
  if (vWin > 0.5 && abs(vLN.y) < 0.5) {
    vec2 uv = abs(vLN.x) > 0.5 ? vec2(vLoc.z, vLoc.y) : vec2(vLoc.x, vLoc.y);
    vec2 p = uv / vec2(3.2, 3.8) + vec2(vWin * 7.31, vWin * 3.17);
    vec2 id = floor(p); vec2 f = fract(p);
    float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78);
    float r = hash(id + vec2(vWin));
    float lit = mix(step(0.80, r), step(0.38, r), uNight);
    vec3 hue = 0.55 + 0.45 * cos(6.2831 * (hash(id.yx + vWin) + vec3(0.0, 0.33, 0.67)));
    vec3 litCol = mix(vec3(1.0, 0.74, 0.40), hue * 1.35 + 0.15, uNight);
    vec3 glass = mix(vec3(0.12,0.17,0.26) * (0.55 + ndl * 1.1), vec3(0.025,0.025,0.05), uNight);
    vec3 wc = mix(glass, litCol, lit);
    wc += (1.0 - lit) * uSunCol * pow(ndl, 4.0) * 0.45 * (1.0 - uNight);
    col = mix(col, wc, win * 0.93);
  }
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens);
  fg = max(fg, smoothstep(-70.0, -270.0, vWy) * 0.30);
  gl_FragColor = vec4(mix(col, uFog, clamp(fg, 0.0, 1.0)), 1.0);
}`;

/* ───────── 도로 ───────── */
const ROAD_VS = `
attribute float aHW; attribute float aK;
varying vec2 vUv; varying float vK; varying float vHW; varying float vDist; varying float vWy;
void main(){
  vUv = uv; vK = aK; vHW = aHW;
  vec4 wp = modelMatrix * vec4(position, 1.0); vWy = wp.y;
  vec4 mv = viewMatrix * wp; vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ROAD_FS = `
${UDECL}
${NOISE}
varying vec2 vUv; varying float vK; varying float vHW; varying float vDist; varying float vWy;
void main(){
  float lat = vUv.x; float s = vUv.y;
  vec3 col; float ndl; float emis = 0.0;
  if (vK < 0.5) {
    vec2 g = vec2(lat / 1.7, s / 2.4); vec2 id = floor(g); vec2 f = fract(g);
    float b = hash(id + floor(s / 48.0));
    vec3 stone = mix(vec3(0.50,0.45,0.40), vec3(0.64,0.56,0.46), b);
    stone *= 0.9 + 0.2 * vn(vec2(lat * 1.3, s * 0.7));
    stone *= 1.0 - clamp(step(f.x, 0.04) + step(f.y, 0.05), 0.0, 1.0) * 0.22;
    float a = abs(lat);
    float dash = step(fract(s / 9.0), 0.5) * step(a, 0.14);
    float edgeB = step(vHW - 0.95, a) * step(a, vHW - 0.55);
    float curb = step(vHW - 0.45, a);
    stone = mix(stone, vec3(0.97, 0.80, 0.42), dash);
    stone = mix(stone, vec3(0.94, 0.90, 0.82), edgeB * 0.9);
    stone = mix(stone, vec3(0.34, 0.30, 0.28), curb);
    emis = dash * 0.9 + edgeB;
    ndl = max(uSun.y, 0.0);
    col = stone;
    vec3 dayC = col * (vec3(0.50,0.52,0.58) + uSunCol * ndl * 0.85);
    vec3 nightC = col * vec3(0.10,0.10,0.16) + mix(vec3(0.1,0.9,1.0), vec3(1.0,0.3,0.8), dash) * emis * 1.1;
    col = mix(dayC, nightC, uNight);
  } else {
    float sh = 1.0 - (vK - 1.0) * 0.5;
    vec3 stone = mix(vec3(0.46,0.40,0.35), vec3(0.58,0.50,0.42), hash(floor(vec2(vUv.y / 3.0, 1.0))));
    vec3 dayC = stone * sh * vec3(0.62, 0.64, 0.70);
    vec3 nightC = stone * sh * vec3(0.08, 0.08, 0.14);
    col = mix(dayC, nightC, uNight);
  }
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens);
  gl_FragColor = vec4(mix(col, uFog, clamp(fg, 0.0, 1.0)), 1.0);
}`;

/* ───────── 하늘 / 구름 바다 / 계곡 / 빛줄기 ───────── */
const SKY_VS = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = `
${UDECL}
${NOISE}
varying vec3 vD;
void main(){
  vec3 d = normalize(vD); float h = d.y;
  vec3 zen = vec3(0.16, 0.36, 0.76);
  vec3 sky = mix(uFog, zen, pow(clamp(h, 0.0, 1.0), 0.5));
  float sd = max(dot(d, uSun), 0.0);
  sky += vec3(1.0, 0.55, 0.22) * pow(sd, 5.0) * 0.55 + vec3(1.0, 0.86, 0.62) * pow(sd, 48.0) * 0.9 + vec3(1.0) * smoothstep(0.9993, 0.9998, sd) * 3.0;
  sky = mix(sky, uFog, smoothstep(0.02, -0.12, h) );
  vec3 nz = mix(vec3(0.075, 0.03, 0.12), vec3(0.0, 0.0, 0.012), pow(clamp(h, 0.0, 1.0), 0.45));
  vec2 an = vec2(atan(d.z, d.x), asin(clamp(d.y, -1., 1.)));
  vec2 id = floor(an * vec2(120.0, 80.0));
  float r = hash(id);
  float star = step(0.9935, r) * smoothstep(0.0, 0.25, h) * (0.5 + 0.5 * sin(uTime * 2.0 + r * 80.0));
  nz += vec3(0.9, 0.85, 1.0) * star * 0.9;
  nz += vec3(0.7, 0.2, 0.6) * pow(sd, 10.0) * 0.18;
  nz = mix(nz, uFog, smoothstep(0.02, -0.12, h));
  gl_FragColor = vec4(mix(sky, nz, uNight), 1.0);
}`;

const CLOUD_VS = `varying vec3 vW; varying float vDist; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp; vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`;
const CLOUD_FS = `
${UDECL}
${NOISE}
uniform float uLayer; uniform float uScale; uniform float uCover;
varying vec3 vW; varying float vDist;
void main(){
  vec2 q = vec2(vW.x, uOff.y - vW.z) * uScale + vec2(uTime * 0.012 * uLayer, uLayer * 31.7);
  float n = fbm(q);
  float a = smoothstep(uCover, uCover + 0.26, n);
  float lit = clamp((n - fbm(q + vec2(0.35, 0.2) * 0.4)) * 6.0 + 0.55, 0.0, 1.0);
  vec3 dayC = mix(vec3(0.70, 0.74, 0.86), vec3(1.0, 0.95, 0.88), lit);
  vec3 nightC = mix(vec3(0.05, 0.03, 0.10), vec3(0.28, 0.12, 0.34), lit);
  vec3 col = mix(dayC, nightC, uNight);
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens * 0.7);
  col = mix(col, uFog, clamp(fg, 0.0, 1.0));
  gl_FragColor = vec4(col, a * (1.0 - fg * 0.15));
}`;
const VALLEY_FS = `
${UDECL}
${NOISE}
varying vec3 vW; varying float vDist;
void main(){
  vec2 q = vec2(vW.x, uOff.y - vW.z);
  float n = fbm(q * 0.004);
  float m = vn(q * 0.02);
  vec3 g1 = vec3(0.14, 0.34, 0.20), g2 = vec3(0.36, 0.52, 0.30), g3 = vec3(0.55, 0.50, 0.34);
  vec3 dayC = mix(mix(g1, g2, n), g3, smoothstep(0.55, 0.8, m) * 0.5) * (0.65 + uSun.y * 0.6);
  vec3 nightC = mix(vec3(0.01, 0.03, 0.04), vec3(0.04, 0.02, 0.07), n);
  vec3 col = mix(dayC, nightC, uNight);
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens * 0.7);
  gl_FragColor = vec4(mix(col, uFog, clamp(fg, 0.0, 1.0)), 1.0);
}`;
const BEAM_VS = `varying vec2 vUv; varying float vDist; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`;
const BEAM_FS = `
${UDECL}
${NOISE}
uniform float uSeed;
varying vec2 vUv; varying float vDist;
void main(){
  float x = abs(vUv.x - 0.5) * 2.0;
  float across = pow(1.0 - x, 1.6);
  float along = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  float fl = 0.72 + 0.28 * vn(vec2(vUv.x * 5.0 + uSeed, vUv.y * 4.0 - uTime * 0.25));
  float near = smoothstep(14.0, 70.0, vDist);
  float far = 1.0 - smoothstep(520.0, 900.0, vDist);
  float a = across * along * fl * near * far * mix(0.34, 0.07, uNight);
  vec3 c = mix(vec3(1.0, 0.84, 0.55), vec3(0.8, 0.4, 1.0), uNight);
  gl_FragColor = vec4(c * a, a);
}`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({ uniforms: sharedU(), vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 14), mat);
  m.renderOrder = -1000; m.frustumCulled = false;
  return m;
}

export function createClouds() {
  const g = new THREE.Group();
  const plane = new THREE.PlaneGeometry(5200, 5200, 1, 1); plane.rotateX(-Math.PI / 2);
  const mk = (y, layer, scale, cover, order) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...sharedU(), uLayer: { value: layer }, uScale: { value: scale }, uCover: { value: cover } }, vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(plane, mat); m.position.y = y; m.renderOrder = order; m.frustumCulled = false; g.add(m); return m;
  };
  const valley = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: sharedU(), vertexShader: CLOUD_VS, fragmentShader: VALLEY_FS }));
  valley.position.y = -330; valley.frustumCulled = false; valley.renderOrder = -10; g.add(valley);
  mk(-175, 2.0, 0.0030, 0.30, -9);
  mk(-105, 1.0, 0.0022, 0.34, -8);
  return g;
}

/* ───────── 인스턴스 배치(도시·아치·난간) ───────── */
const PAL = [
  [0.86, 0.74, 0.58], [0.80, 0.50, 0.36], [0.90, 0.70, 0.38], [0.93, 0.86, 0.72], [0.78, 0.58, 0.55],
  [0.45, 0.62, 0.64], [0.52, 0.58, 0.76], [0.70, 0.66, 0.58], [0.84, 0.64, 0.48], [0.62, 0.46, 0.40],
  [0.92, 0.34, 0.52], [0.30, 0.72, 0.92], [0.96, 0.62, 0.20], [0.55, 0.42, 0.92],
];
const CH = 8, CHL = 90;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

class Batch {
  constructor() { this.m = []; this.c = []; this.w = []; this.n = 0; }
  add(cx, cy, cz, sx, sy, sz, rx, ry, rz, col, win) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(cx, cy, cz); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s); for (let i = 0; i < 16; i++) this.m.push(_m.elements[i]);
    this.c.push(col[0], col[1], col[2]); this.w.push(win); this.n++;
  }
}

const ARCHES = [
  { s: 185, R: 56, drop: 30, depth: 14, thick: 8, giant: false },
  { s: 320, R: 60, drop: 32, depth: 14, thick: 9, giant: false },
  { s: 500 - 40, R: 58, drop: 31, depth: 14, thick: 8, giant: false },
  { s: 590, R: 62, drop: 33, depth: 14, thick: 9, giant: false },
  { s: 695, R: 56, drop: 30, depth: 12, thick: 8, giant: false },
  { s: 60, R: 150, drop: 118, depth: 26, thick: 16, giant: true },
  { s: 410, R: 150, drop: 118, depth: 26, thick: 16, giant: true },
];
function carved(s, dx) {
  for (const a of ARCHES) if (Math.abs(s - a.s) < a.depth / 2 + 8 && dx < a.R + a.thick + (a.giant ? 24 : 14)) return true;
  return false;
}

function buildBatches() {
  const rnd = mulberry32(1234);
  const chunks = Array.from({ length: CH }, () => new Batch());
  const add = (cx, cy, cz, sx, sy, sz, rx, ry, rz, col, win) => {
    const ci = Math.min(CH - 1, Math.max(0, Math.floor(-cz / CHL)));
    chunks[ci].add(cx, cy, cz, sx, sy, sz, rx, ry, rz, col, win);
  };
  const pick = () => PAL[Math.floor(rnd() * PAL.length)];
  const tint = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

  // 1) 절벽 도시 — 양옆으로 산처럼 쌓이는 고밀도 블록 (한 번에 그리는 InstancedMesh)
  const zones = [
    { csz: 8, d0: 17, n: 11, ns: 90 },
    { csz: 16, d0: 105, n: 13, ns: 45 },
  ];
  for (const z of zones) {
    for (let side = -1; side <= 1; side += 2) {
      for (let is = 0; is < z.ns; is++) {
        const s = (is + 0.5) * z.csz;
        const open = vnoise(s / 90 + side * 3 + 3, 0.5, 8);
        for (let id = 0; id < z.n; id++) {
          const dx = z.d0 + id * z.csz;
          if (carved(s, dx)) continue;
          if (open > 0.30 && dx < 40 + (open - 0.3) * 700) continue;
          if (rnd() < 0.05) continue;
          const nA = vnoise(s / 36 + side * 5, dx / 45, 20);
          let f = 6 + (dx - 17) * (z.csz > 8 ? 0.7 : 0.38) + (nA - 0.5) * (z.csz > 8 ? 90 : 34) + 40 * vnoise(s / 90, dx / 120, 8);
          f = Math.max(4, Math.floor(f / 6) * 6);
          const x0 = roadX(s) + side * dx + (rnd() - 0.5) * 1.2;
          let yt = roadY(s) + f;
          const w = z.csz * (0.97 + rnd() * 0.05);
          const base = pick();
          const win = 1 + rnd() * 90;
          add(x0, (yt - 260) / 2, -s, w, yt + 260, w * (0.95 + rnd() * 0.1), 0, 0, 0, base, win);
          let tw = w; const nt = Math.floor(rnd() * 3) + (dx < 60 ? 1 : 0);
          for (let t = 0; t < nt; t++) {
            tw *= 0.72 + rnd() * 0.2;
            const h = (z.csz > 8 ? 6 : 3) + rnd() * (z.csz > 8 ? 22 : 12);
            const c = tint(rnd() < 0.7 ? base : pick(), 0.9 + rnd() * 0.2);
            add(x0 + (rnd() - 0.5) * (w - tw), yt + h / 2, -s + (rnd() - 0.5) * (w - tw), tw, h, tw, 0, 0, 0, c, 1 + rnd() * 90);
            yt += h;
          }
          if (rnd() < 0.06) { const h = 12 + rnd() * 26; add(x0, yt + h / 2, -s, 1.8, h, 1.8, 0, 0, 0, tint(base, 1.1), 0); }
        }
      }
    }
  }

  // 2) 거대 아치 메가스트럭처 + 아치 위에 올라탄 도시
  const stone = [0.70, 0.60, 0.48];
  for (const a of ARCHES) {
    const cx = roadX(a.s), cy = roadY(a.s) - a.drop, cz = -a.s;
    const N = a.giant ? 44 : 26;
    const chord = (Math.PI * a.R / N) * 1.1;
    for (let i = 0; i < N; i++) {
      const ang = (i + 0.5) / N * Math.PI;
      const jit = 0.94 + 0.1 * rnd();
      add(cx + Math.cos(ang) * a.R, cy + Math.sin(ang) * a.R, cz, chord, a.thick, a.depth, 0, 0, ang + Math.PI / 2, tint(stone, jit), 0);
    }
    // 다리 기둥(아래로 계곡까지)
    for (let sd = -1; sd <= 1; sd += 2) {
      const px = cx + sd * a.R;
      add(px, (cy - 260) / 2, cz, a.thick * 1.05, cy + 260, a.depth * 1.05, 0, 0, 0, tint(stone, 0.9), 0);
    }
    // 아치 위 도시
    const steps = a.giant ? 52 : 24;
    for (let i = 0; i < steps; i++) {
      const ang = (i + 0.5) / steps * Math.PI;
      const rr = a.R + a.thick * 0.5;
      const bx = cx + Math.cos(ang) * rr, by = cy + Math.sin(ang) * rr;
      const rows = a.giant ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const wdt = (a.giant ? 9 : 5) + rnd() * (a.giant ? 9 : 5);
        const h = (a.giant ? 10 : 5) + rnd() * (a.giant ? 36 : 14) * (0.4 + 0.6 * Math.sin(ang));
        const dz = (rnd() - 0.5) * Math.max(0, a.depth - wdt);
        add(bx + (rnd() - 0.5) * 3, by + h / 2 - 3 + (r ? 0 : 0), cz + dz, wdt, h + 6, Math.min(wdt, a.depth * 0.9), 0, 0, 0, pick(), 1 + rnd() * 90);
        if (rnd() < 0.22) add(bx, by + h + 8, cz + dz, 1.6, 12 + rnd() * 20, 1.6, 0, 0, 0, tint(stone, 1.15), 0);
      }
    }
  }

  // 3) 난간(레일) + 교각
  const rail = [0.92, 0.84, 0.66];
  for (let s = 0; s < L; s += 4) {
    if (!hasRoad(s) || !hasRoad(s + 4)) continue;
    const sm = s + 2, hw = roadHW(sm);
    const ry = -Math.atan(roadDX(sm)), rx = Math.atan(roadDY(sm));
    for (let sd = -1; sd <= 1; sd += 2) {
      add(roadX(sm) + sd * (hw - 0.25), roadY(sm) + 1.0, -sm, 0.16, 0.26, 4.15, rx, ry, 0, rail, 0);
      add(roadX(s) + sd * (hw - 0.25), roadY(s) + 0.55, -s, 0.28, 1.1, 0.28, 0, 0, 0, tint(rail, 0.8), 0);
    }
  }
  for (let s = 18; s < L; s += 36) {
    if (!hasRoad(s - 8) || !hasRoad(s + 8)) continue;
    const hw = roadHW(s), y = roadY(s) - 2.4;
    add(roadX(s), (y - 260) / 2, -s, 4.6, y + 260, 3.6, 0, 0, 0, [0.58, 0.5, 0.42], 0);
    add(roadX(s), y - 0.6, -s, hw * 2 - 1.2, 1.4, 5.4, 0, 0, 0, [0.66, 0.58, 0.48], 0);
  }
  return chunks;
}

/* ───────── 한 타일(720m)의 템플릿: 지오메트리 1회 생성 후 타일 3개가 공유 ───────── */
function buildRoadGeometry() {
  const pos = [], uvs = [], hws = [], ks = [], idx = [];
  const T = 2.4;
  const seg = (i) => hasRoad(i + 0.5);
  const vi = {};
  for (let i = 0; i <= L; i++) {
    const s = i, cx = roadX(s), y = roadY(s), hw = roadHW(s);
    const base = pos.length / 3;
    const push = (x, yy, k, lat) => { pos.push(x, yy, -s); uvs.push(lat, s); hws.push(hw); ks.push(k); };
    push(cx - hw, y, 0, -hw);         // 0 topL
    push(cx + hw, y, 0, hw);          // 1 topR
    push(cx - hw, y, 1, -hw);         // 2 sUL
    push(cx - hw, y - T, 2, -hw);     // 3 sLL
    push(cx + hw, y, 1, hw);          // 4 sUR
    push(cx + hw, y - T, 2, hw);      // 5 sLR
    vi[i] = base;
  }
  const quad = (a, b, c, d) => { idx.push(a, b, c, b, d, c); };
  for (let i = 0; i < L; i++) {
    if (!seg(i)) continue;
    const a = vi[i], b = vi[i + 1];
    quad(a + 0, a + 1, b + 0, b + 1);
    quad(a + 2, a + 3, b + 2, b + 3);
    quad(a + 4, a + 5, b + 4, b + 5);
    quad(a + 3, a + 5, b + 3, b + 5);
  }
  for (let i = 0; i <= L; i++) {
    const prev = i > 0 ? seg(i - 1) : seg(L - 1), cur = i < L ? seg(i) : seg(0);
    if (prev !== cur) { const a = vi[i]; quad(a + 2, a + 4, a + 3, a + 5); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('aHW', new THREE.Float32BufferAttribute(hws, 1));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(ks, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function basisMatrix(dir, kind) {
  const up = new THREE.Vector3(0, 1, 0);
  const w1 = new THREE.Vector3().crossVectors(dir, up).normalize();
  const w2 = new THREE.Vector3().crossVectors(dir, w1).normalize();
  const wAxis = kind === 0 ? w1 : w2;
  const nrm = new THREE.Vector3().crossVectors(wAxis, dir).normalize();
  return new THREE.Matrix4().makeBasis(wAxis, dir, nrm);
}

export function buildTemplate() {
  const batches = buildBatches();
  let totalInstances = 0;
  const cityMat = new THREE.ShaderMaterial({ uniforms: sharedU(), vertexShader: CITY_VS, fragmentShader: CITY_FS });
  const chunkDefs = [];
  batches.forEach((b, ci) => {
    if (!b.n) return;
    totalInstances += b.n;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mats = new THREE.InstancedBufferAttribute(new Float32Array(b.m), 16);
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(b.c), 3));
    geo.setAttribute('aWin', new THREE.InstancedBufferAttribute(new Float32Array(b.w), 1));
    chunkDefs.push({ geo, mats, n: b.n, slc: (ci + 0.5) * CHL });
  });
  const roadGeo = buildRoadGeometry();
  const roadMat = new THREE.ShaderMaterial({ uniforms: sharedU(), vertexShader: ROAD_VS, fragmentShader: ROAD_FS, side: THREE.DoubleSide });
  // 빛줄기 정의 (아치 사이로 쏟아지는 황금빛)
  const rnd = mulberry32(99);
  const dirLight = U.uSun.value.clone().negate().normalize();
  const beamPlane = new THREE.PlaneGeometry(1, 1, 1, 1);
  const beamDefs = [];
  const spots = ARCHES.map((a) => ({ s: a.s, x: roadX(a.s), y: roadY(a.s) + 20 }));
  for (let i = 0; i < 6; i++) { const s = 30 + i * 120 + rnd() * 40; spots.push({ s, x: roadX(s) + (rnd() - 0.5) * 60, y: roadY(s) + 50 }); }
  spots.forEach((sp, i) => {
    for (let k = 0; k < 2; k++) {
      beamDefs.push({ s: sp.s + (rnd() - 0.5) * 18, x: sp.x + (rnd() - 0.5) * 36 + (k ? 8 : -8), y: sp.y + 40 + rnd() * 40, w: 14 + rnd() * 20, len: 240 + rnd() * 80, kind: k, seed: rnd() * 50 });
    }
  });
  return { chunkDefs, cityMat, roadGeo, roadMat, beamPlane, beamDefs, dirLight, totalInstances };
}

export function createTile(T) {
  const group = new THREE.Group();
  const road = new THREE.Mesh(T.roadGeo, T.roadMat); road.frustumCulled = false; group.add(road);
  const chunks = [];
  for (const d of T.chunkDefs) {
    const im = new THREE.InstancedMesh(d.geo, T.cityMat, d.n);
    im.instanceMatrix = d.mats; im.instanceMatrix.needsUpdate = true;
    group.add(im);
    chunks.push({ mesh: im, slc: d.slc });
  }
  const beams = [];
  for (const b of T.beamDefs) {
    const m = new THREE.Mesh(T.beamPlane, new THREE.ShaderMaterial({ uniforms: { ...sharedU(), uSeed: { value: b.seed } }, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const bm = basisMatrix(T.dirLight, b.kind);
    m.matrixAutoUpdate = false;
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, -b.s), new THREE.Quaternion().setFromRotationMatrix(bm), new THREE.Vector3(b.w, b.len, 1));
    m.matrix.copy(mat); m.matrixWorldNeedsUpdate = true; m.frustumCulled = false; m.renderOrder = 5;
    m.userData.s = b.s;
    group.add(m); beams.push(m);
  }
  group.matrixAutoUpdate = true;
  return { group, chunks, beams, k: -999 };
}




