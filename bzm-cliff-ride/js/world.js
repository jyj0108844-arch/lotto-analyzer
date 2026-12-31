import * as THREE from 'three';
import { L, roadX, roadDX, roadY, roadDY, roadHW, GAPS, hasRoad, nearGap, vnoise, mulberry32 } from './track.js?v=4';

// 모든 셰이더가 공유하는 유니폼(테마 전환·시간)
export const U = {
  uSun: { value: new THREE.Vector3(-0.38, 0.46, -0.80).normalize() },
  uSunCol: { value: new THREE.Vector3(1.0, 0.76, 0.46) },
  uFog: { value: new THREE.Color(0.90, 0.80, 0.70) },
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
const SKYREFL = `
vec3 skyRefl(vec3 r){
  float h = clamp(r.y, 0.0, 1.0);
  vec3 zen = vec3(0.16, 0.36, 0.76);
  vec3 day = mix(uFog, zen, pow(h, 0.5));
  float sd = max(dot(r, uSun), 0.0);
  day += vec3(1.0, 0.6, 0.25) * pow(sd, 5.0) * 0.55 + vec3(1.0, 0.86, 0.62) * pow(sd, 48.0) * 0.9;
  vec3 night = mix(vec3(0.12, 0.05, 0.18), vec3(0.01, 0.01, 0.04), pow(h, 0.45));
  night += vec3(0.5, 0.3, 0.8) * pow(max(dot(r, normalize(vec3(0.4, 0.5, -0.75))), 0.0), 20.0) * 0.5;
  return mix(day, night, uNight);
}`;

/* ───────── 도시 블록 머티리얼 (InstancedMesh 전용, 창문·반사는 셰이더) ───────── */
const CITY_VS = `
attribute vec3 aCol; attribute float aWin;
varying vec3 vCol; varying vec3 vWN; varying vec3 vLoc; varying vec3 vLN; varying vec3 vSc; varying vec3 vWorld; varying float vWin; varying float vDist; varying float vWy;
void main(){
  mat4 im = instanceMatrix;
  vec3 sc = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
  vec4 wp = modelMatrix * im * vec4(position, 1.0);
  vWN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vLoc = position * sc; vLN = normal; vSc = sc; vCol = aCol; vWin = aWin; vWy = wp.y; vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp; vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const CITY_FS = `
${UDECL}
${NOISE}
${SKYREFL}
varying vec3 vCol; varying vec3 vWN; varying vec3 vLoc; varying vec3 vLN; varying vec3 vSc; varying vec3 vWorld; varying float vWin; varying float vDist; varying float vWy;
void main(){
  vec3 n = normalize(vWN);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = max(dot(n, uSun), 0.0);
  float up = n.y * 0.5 + 0.5;
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens);
  fg = max(fg, smoothstep(-70.0, -270.0, vWy) * 0.30);
  fg = clamp(fg, 0.0, 1.0);
  // 가로등 헤드
  if (vWin < -0.5 && vWin > -1.5) {
    vec3 lc = mix(vec3(1.0, 0.86, 0.62) * 0.9, vec3(1.0, 0.78, 0.42) * 2.6, uNight);
    gl_FragColor = vec4(mix(lc, uFog, fg), 1.0); return;
  }
  // 금속 가드레일: 하늘/햇살 반사
  if (vWin < -1.5) {
    vec3 R = reflect(-V, n);
    float fr = 0.30 + 0.70 * pow(1.0 - abs(dot(n, V)), 3.0);
    vec3 base = vec3(0.62, 0.60, 0.56);
    vec3 lit = base * (vec3(0.38, 0.42, 0.5) + uSunCol * ndl * 0.8);
    vec3 col = mix(lit, skyRefl(R) * 1.1, fr * 0.6);
    col += uSunCol * pow(max(dot(R, uSun), 0.0), 24.0) * 0.9 * (1.0 - uNight);
    col = mix(col, col * vec3(0.08, 0.1, 0.2) * 3.0, uNight);
    gl_FragColor = vec4(mix(col, uFog, fg), 1.0); return;
  }
  float lum = dot(vCol, vec3(0.3, 0.55, 0.15));
  vec3 amb = mix(vec3(0.54, 0.58, 0.70), vec3(0.92, 0.80, 0.66), up);
  vec3 dayC = vCol * (amb + uSunCol * ndl * 1.50);
  vec3 navy = mix(vec3(0.020, 0.032, 0.085), vec3(0.085, 0.115, 0.235), clamp(lum * 1.35, 0.0, 1.0));
  vec3 nightC = navy * (0.65 + 0.7 * up) + vec3(0.30, 0.16, 0.45) * ndl * 0.05;
  vec3 col = mix(dayC, nightC, uNight);
  if (abs(vWin) < 0.5) {            // 아치·석재·구조물: 석회암 웨더링
    vec2 suv = abs(vLN.y) > 0.5 ? vec2(vLoc.x, vLoc.z) : (abs(vLN.x) > 0.5 ? vec2(vLoc.z, vLoc.y) : vec2(vLoc.x, vLoc.y));
    vec2 sg = suv / vec2(3.4, 1.7); float row = floor(sg.y); sg.x += mod(row, 2.0) * 0.5;
    vec2 sid = floor(sg); vec2 sf = fract(sg);
    float sl = max(step(sf.x, 0.05), step(sf.y, 0.09));
    float weather = 0.78 + 0.30 * vn(vec2(vLoc.x * 0.22 + vCol.r * 9.0, vLoc.y * 0.07 + vLoc.z * 0.1));
    float streak = 0.86 + 0.14 * vn(vec2(vLoc.x * 1.7 + vCol.g * 31.0, vLoc.y * 0.04));
    col *= (1.0 - sl * 0.30) * (0.88 + 0.24 * hash(sid + vCol.xy * 9.0)) * weather * streak;
    col *= mix(1.0, 0.82, smoothstep(0.55, -0.4, n.y) * 0.8);
  }
  col *= 1.0 - smoothstep(-40.0, -240.0, vWy) * 0.5;
  if (vWin > 0.5 && abs(vLN.y) < 0.5) {
    bool facex = abs(vLN.x) > 0.5;
    vec2 uv = facex ? vec2(vLoc.z, vLoc.y) : vec2(vLoc.x, vLoc.y);
    float faceW = facex ? vSc.z : vSc.x;
    vec2 cell = vec2(2.7, 3.6);
    vec2 p = uv / cell + vec2(vWin * 7.31, vWin * 3.17);
    vec2 id = floor(p); vec2 f = fract(p);
    float inWin = step(0.27, f.x) * step(f.x, 0.73) * step(0.20, f.y) * step(f.y, 0.82);
    float inFrame = step(0.21, f.x) * step(f.x, 0.79) * step(0.14, f.y) * step(f.y, 0.88) - inWin;
    float slab = step(f.y, 0.07);
    float pil = step(mod(id.x, 4.0), 0.5) * step(f.x, 0.16);
    float r = hash(id + vec2(vWin));
    // 건물별 · 층별 조명 편차 (야경)
    float bh1 = hash(vec2(vWin, 11.3)), bh2 = hash(vec2(vWin, 27.9)), bh3 = hash(vec2(vWin, 5.1));
    float ratio = mix(0.20, 0.60, bh1);
    ratio *= mix(1.0, 0.07, step(0.84, bh2));          // 불 꺼진 어두운 타워
    float bandH = 2.0 + floor(bh3 * 4.0);
    float bandR = hash(vec2(floor(id.y / bandH), vWin * 1.7));
    float band = bandR > 0.78 ? 2.4 : (bandR < 0.30 ? 0.25 : 1.0);   // 일부 층만 밝은 밴드
    float lit = mix(step(0.86, r), step(1.0 - clamp(ratio * band, 0.0, 0.95), r), uNight);
    vec3 R = reflect(-V, n);
    vec3 sr = skyRefl(R);
    vec3 glass = mix(vec3(0.20, 0.27, 0.36), sr * 0.95, 0.55) * (0.50 + 0.55 * f.y);
    glass += uSunCol * pow(max(dot(R, uSun), 0.0), 8.0) * 0.55;
    float sw = smoothstep(0.0, 0.10, 0.5 - abs(fract((uv.x + uv.y * 0.55) / 19.0 + vWin) - 0.5));
    glass += sw * 0.10 * (1.0 - uNight);
    vec3 glassN = vec3(0.016, 0.022, 0.058) + sr * 0.10 * (0.6 + 0.8 * hash(id + 3.1));
    float tone = hash(id.yx + vWin * 1.7);
    vec3 amber = vec3(1.0, 0.72, 0.36) * (0.9 + 0.5 * tone);
    vec3 cool = vec3(0.82, 0.92, 1.0);
    vec3 neonC = tone > 0.5 ? vec3(0.2, 0.95, 1.0) : vec3(1.0, 0.25, 0.85);
    float wb = 0.45 + 1.0 * hash(id * 1.31 + vWin);
    vec3 pinkW = vec3(1.0, 0.62, 0.55);
    vec3 litN = tone > 0.80 ? cool * (1.05 * wb) : (tone < 0.05 ? neonC * 1.0 : (tone < 0.12 ? pinkW * wb : amber * (1.25 * wb)));
    vec3 litD = amber * 0.95;
    vec3 wc = mix(mix(glass, litD, lit), mix(glassN, litN, lit), uNight);
    float winA = inWin;
    vec3 frameC = col * 0.55;
    col = mix(col, frameC, inFrame * 0.9);
    col = mix(col, col * 0.62, max(slab, pil * 0.55));
    col = mix(col, wc, winA * 0.94);
    // 야경 네온 액센트: 일부 건물에 시안/마젠타 수직 간판
    float nh = hash(vec2(vWin, 3.7));
    float edge = abs(uv.x) - (faceW * 0.5 - 0.7);
    float segy = step(fract(uv.y / 14.0 + nh * 5.0), 0.78);
    float strip = step(0.0, edge) * step(edge, 0.34) * step(0.935, nh) * segy;
    vec3 nc = nh > 0.975 ? vec3(0.1, 0.9, 1.0) : (nh > 0.955 ? vec3(1.0, 0.22, 0.75) : vec3(1.0, 0.62, 0.18));
    col += nc * strip * (1.5 + 0.3 * sin(uTime * 3.0 + vWin)) * uNight;
    // 하층부 도시 불빛 번짐
    col += vec3(1.0, 0.55, 0.22) * 0.05 * uNight * smoothstep(40.0, -80.0, vWy);
  }
  if (vWin > 0.5 && vLN.y > 0.5 && uNight > 0.01) {      // 옥상 경비등 (붉은 점멸)
    float bh = hash(vec2(vWin, 41.7));
    vec2 rp = vec2(vLoc.x / max(vSc.x, 1.0), vLoc.z / max(vSc.z, 1.0));
    float d = length(vec2(vLoc.x - 0.30 * vSc.x, vLoc.z - 0.30 * vSc.z));
    float blink = 0.55 + 0.45 * sin(uTime * 2.2 + bh * 40.0);
    col += vec3(1.0, 0.12, 0.08) * smoothstep(1.2, 0.2, d) * step(0.55, bh) * blink * 3.0 * uNight;
  }
  gl_FragColor = vec4(mix(col, uFog, fg), 1.0);
}`;

/* ───────── 도로: 젖은 아스팔트 + 하늘/햇살 반사 ───────── */
const gapExpr = GAPS.map((g) => `(m > ${(g[0] - 10).toFixed(1)} && m < ${(g[0] + g[1] + 10).toFixed(1)})`).join(' || ');
const ROAD_VS = `
attribute float aHW; attribute float aK;
varying vec2 vUv; varying float vK; varying float vHW; varying float vDist; varying float vWy; varying vec3 vWorld;
void main(){
  vUv = uv; vK = aK; vHW = aHW;
  vec4 wp = modelMatrix * vec4(position, 1.0); vWy = wp.y; vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp; vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ROAD_FS = `
${UDECL}
${NOISE}
${SKYREFL}
varying vec2 vUv; varying float vK; varying float vHW; varying float vDist; varying float vWy; varying vec3 vWorld;
float lampOk(float m){ return (${gapExpr}) ? 0.0 : 1.0; }
float lampPool(float s, float lat){
  float k0 = floor((s - 18.0) / 36.0 + 0.5); float tot = 0.0;
  for (int i = -1; i <= 1; i++) {
    float k = k0 + float(i); float sk = 18.0 + 36.0 * k;
    float side = mod(k, 2.0) < 0.5 ? -1.0 : 1.0;
    float dx = (s - sk) / 8.5, dl = (lat - side * (vHW - 2.2)) / 6.5;
    tot += exp(-(dx * dx + dl * dl)) * lampOk(sk);
  }
  return tot;
}
float lampStreak(float s, float lat){
  float k0 = floor((s - 18.0) / 36.0 + 0.5); float tot = 0.0;
  for (int i = -1; i <= 1; i++) {
    float k = k0 + float(i); float sk = 18.0 + 36.0 * k;
    float side = mod(k, 2.0) < 0.5 ? -1.0 : 1.0;
    float dx = (s - sk + 6.0) / 17.0, dl = (lat - side * (vHW - 4.2)) / 1.5;
    tot += exp(-(dx * dx + dl * dl)) * lampOk(sk);
  }
  return tot;
}
void main(){
  float lat = vUv.x; float s = vUv.y;
  vec3 col;
  if (vK < 0.5) {
    vec3 V = normalize(cameraPosition - vWorld);
    float a = abs(lat);
    float grain = hash(floor(vec2(lat * 16.0, s * 16.0)));
    float broad = fbm(vec2(lat * 0.35, s * 0.09));
    vec3 asph = mix(vec3(0.115, 0.113, 0.12), vec3(0.235, 0.22, 0.215), broad) * (0.84 + 0.32 * grain);
    float track = exp(-pow((a - vHW * 0.30) / (vHW * 0.13), 2.0));
    float crk = abs(vn(vec2(lat * 0.9 + s * 0.15, s * 0.5)) - 0.5);
    float crack = 1.0 - smoothstep(0.0, 0.02, crk);
    asph *= 1.0 - crack * 0.6;
    vec2 pc = vec2(floor(lat / 3.2 + 0.5), floor(s / 11.0));
    float patchM = step(0.87, hash(pc));
    asph = mix(asph, asph * vec3(0.62, 0.6, 0.6), patchM * 0.8);
    float pud = smoothstep(0.56, 0.68, fbm(vec2(lat * 0.5, s * 0.13) + 3.0)) * (0.35 + track * 0.8);
    float dash = step(fract(s / 12.0), 0.30) * step(a, 0.085);
    float edgeB = step(vHW - 0.95, a) * step(a, vHW - 0.55);
    float curb = step(vHW - 0.45, a);
    float wear = smoothstep(0.22, 0.7, vn(vec2(lat * 3.0, s * 1.3)));
    vec3 base = asph;
    base = mix(base, vec3(0.96, 0.74, 0.34) * (0.5 + 0.5 * wear), dash * 0.95);
    base = mix(base, vec3(0.92, 0.89, 0.80) * (0.45 + 0.55 * wear), edgeB * 0.92);
    base = mix(base, vec3(0.30, 0.27, 0.25) * (0.8 + 0.4 * grain), curb);
    float ndl = max(uSun.y, 0.0);
    vec3 dayD = base * (vec3(0.42, 0.45, 0.54) + uSunCol * ndl * 0.8);
    vec3 nightD = base * vec3(0.085, 0.09, 0.15);
    float pool = lampPool(s, lat);
    nightD += vec3(1.0, 0.72, 0.40) * pool * 0.70 * (0.45 + base.r * 1.1);
    dayD += vec3(1.0, 0.8, 0.5) * pool * 0.04;
    vec3 diff = mix(dayD, nightD, uNight);
    vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
    float rough = mix(0.88, 0.22, clamp(max(pud, track * 0.55), 0.0, 1.0));
    float paint = clamp(dash + edgeB + curb, 0.0, 1.0);
    float fres = pow(1.0 - max(V.y, 0.0), 4.0) * 0.9 + 0.035;
    float refl = fres * (1.0 - rough * 0.78) * (1.0 - paint * 0.75);
    vec3 sr = skyRefl(R);
    col = mix(diff, sr, clamp(refl, 0.0, 0.92));
    float spec = pow(max(dot(R, uSun), 0.0), mix(30.0, 420.0, 1.0 - rough)) * (1.0 - rough) * 2.4 * (1.0 - uNight);
    col += uSunCol * spec * (1.0 - paint * 0.7);
    col += vec3(1.0, 0.72, 0.40) * pool * refl * 1.5 * uNight;
    // 젖은 아스팔트의 길게 늘어진 가로등 반사 스트립
    float wet = clamp(0.30 + pud * 1.1 + track * 0.55, 0.0, 1.0);
    col += vec3(1.0, 0.76, 0.46) * lampStreak(s, lat) * wet * (0.35 + 0.65 * fres) * 1.0 * uNight * (1.0 - paint * 0.5);
    // 중앙 점선: 따뜻한 앰버/화이트 (가로등 빛 아래서 더 밝음)
    col += vec3(1.0, 0.80, 0.50) * dash * (0.30 + pool * 0.7) * (0.6 + 0.4 * wear) * uNight;
    // 엣지 라인: 얇고 은은한 시안 액센트
    col += vec3(0.30, 0.75, 0.95) * edgeB * (0.20 + pool * 0.3) * uNight * 0.7;
  } else {
    float sh = 1.0 - (vK - 1.0) * 0.5;
    vec3 stone = mix(vec3(0.50, 0.44, 0.38), vec3(0.62, 0.54, 0.45), hash(floor(vec2(vUv.y / 3.0, 1.0))));
    stone *= 0.85 + 0.25 * vn(vec2(vUv.y * 0.5, vK * 3.0));
    vec3 dayC = stone * sh * vec3(0.62, 0.64, 0.70);
    vec3 nightC = stone * sh * vec3(0.06, 0.07, 0.13);
    col = mix(dayC, nightC, uNight);
  }
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens);
  gl_FragColor = vec4(mix(col, uFog, clamp(fg, 0.0, 1.0)), 1.0);
}`;


const CONE_VS = `
varying vec3 vN; varying vec3 vV; varying float vH; varying float vDist;
void main(){
  vH = clamp(-position.y / 8.0, 0.0, 1.0);
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vV = cameraPosition - wp.xyz;
  vec4 mv = viewMatrix * wp; vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const CONE_FS = `
${UDECL}
varying vec3 vN; varying vec3 vV; varying float vH; varying float vDist;
void main(){
  float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.7);
  float a = f * (1.0 - vH * 0.6) * smoothstep(0.0, 0.10, vH) * uNight * 0.30;
  a *= smoothstep(6.0, 30.0, vDist) * (1.0 - smoothstep(260.0, 520.0, vDist));
  vec3 c = vec3(1.0, 0.76, 0.42);
  gl_FragColor = vec4(c * a, a);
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
  vec2 cuv = d.xz / (abs(d.y) + 0.38) * 1.5 + vec2(uTime * 0.004, 0.0);
  float cn = fbm(cuv * 1.7);
  float cm = smoothstep(0.50, 0.78, cn) * smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.5, 0.9, h));
  vec3 cloudC = mix(vec3(0.92, 0.80, 0.74), vec3(1.0, 0.70, 0.40), pow(sd, 2.0)) * (0.80 + 0.45 * sd);
  sky = mix(sky, cloudC, cm * 0.5);
  float az = atan(d.z, d.x);
  float mtM[3];
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float rg = 0.014 + 0.052 * vn(vec2(az * (1.6 + fk * 1.2) + fk * 11.0, fk * 3.0)) + 0.012 * vn(vec2(az * 9.0 + fk * 4.0, fk));
    mtM[k] = step(h, rg - fk * 0.006) * step(-0.2, h);
  }
  sky = mix(sky, mix(vec3(0.58, 0.64, 0.80), uFog, 0.66), mtM[0]);
  sky = mix(sky, mix(vec3(0.50, 0.57, 0.74), uFog, 0.52), mtM[1]);
  sky = mix(sky, mix(vec3(0.42, 0.49, 0.66), uFog, 0.40), mtM[2]);
  sky = mix(sky, uFog, smoothstep(0.02, -0.12, h));
  vec3 md = normalize(vec3(0.4, 0.5, -0.75));
  vec3 nz = mix(vec3(0.15, 0.06, 0.24), vec3(0.008, 0.008, 0.045), pow(clamp(h, 0.0, 1.0), 0.40));
  nz += vec3(0.42, 0.14, 0.46) * exp(-abs(h) * 7.0) * 0.8;
  float hz = fbm(vec2(atan(d.z, d.x) * 2.6 + uTime * 0.004, h * 5.0));
  nz += vec3(0.30, 0.11, 0.38) * smoothstep(0.35, 0.8, hz) * smoothstep(0.55, 0.02, h) * 0.55;   // 짙은 보랏빛 안개층
  float cn2 = fbm(d.xz / (abs(d.y) + 0.35) * 1.3 + vec2(uTime * 0.003, 5.0));
  nz += vec3(0.16, 0.08, 0.26) * smoothstep(0.52, 0.78, cn2) * smoothstep(0.03, 0.25, h) * (1.0 - smoothstep(0.55, 0.95, h)) * 0.8;
  vec2 an = vec2(atan(d.z, d.x), asin(clamp(d.y, -1., 1.)));
  vec2 id = floor(an * vec2(120.0, 80.0));
  float r = hash(id);
  float star = step(0.9935, r) * smoothstep(0.0, 0.25, h) * (0.5 + 0.5 * sin(uTime * 2.0 + r * 80.0));
  nz += vec3(0.9, 0.85, 1.0) * star * 1.3;
  vec2 id2 = floor(an * vec2(46.0, 30.0)); float r2 = hash(id2 + 7.7);
  vec2 fc = fract(an * vec2(46.0, 30.0)) - 0.5;
  nz += vec3(1.0, 0.92, 0.85) * step(0.985, r2) * smoothstep(0.30, 0.0, length(fc)) * smoothstep(0.05, 0.35, h) * (0.7 + 0.3 * sin(uTime * 1.3 + r2 * 60.0)) * 1.5;
  float mdp = dot(d, md);
  float crat = 0.82 + 0.18 * vn(an * 90.0);
  nz += vec3(0.92, 0.94, 1.0) * smoothstep(0.9972, 0.9977, mdp) * 2.0 * crat + vec3(0.40, 0.45, 0.85) * pow(max(mdp, 0.0), 40.0) * 0.6 + vec3(0.5, 0.2, 0.7) * pow(max(mdp, 0.0), 8.0) * 0.16;
  nz = mix(nz, mix(vec3(0.07, 0.035, 0.14), uFog, 0.6), mtM[0] * 0.85);
  nz = mix(nz, mix(vec3(0.045, 0.025, 0.10), uFog, 0.42), mtM[1] * 0.85);
  nz = mix(nz, mix(vec3(0.03, 0.018, 0.075), uFog, 0.28), mtM[2] * 0.85);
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
  vec3 dayC = mix(vec3(0.70, 0.72, 0.84), vec3(1.0, 0.92, 0.82), lit);
  vec3 nightC = mix(vec3(0.05, 0.03, 0.10), vec3(0.28, 0.12, 0.34), lit);
  vec3 col = mix(dayC, nightC, uNight);
  float fg = 1.0 - exp(-vDist * vDist * uDens * uDens * 0.7);
  col = mix(col, uFog, clamp(fg, 0.0, 1.0));
  gl_FragColor = vec4(col, a * (1.0 - fg * 0.15));
}`;
const VALLEY_FS = `
${UDECL}
${NOISE}
${SKYREFL}
varying vec3 vW; varying float vDist;
void main(){
  vec2 q = vec2(vW.x, uOff.y - vW.z);
  vec3 V = normalize(cameraPosition - vW);
  float land = fbm(q * 0.0024 + 11.0);
  float coast = land - 0.60;
  vec2 w1 = q * 0.050 + vec2(uTime * 0.35, uTime * 0.20);
  vec2 w2 = q * 0.140 - vec2(uTime * 0.25, -uTime * 0.30);
  float hC = vn(w1) + 0.5 * vn(w2);
  vec2 g = vec2(vn(w1 + vec2(0.6, 0.0)) + 0.5 * vn(w2 + vec2(0.6, 0.0)) - hC, vn(w1 + vec2(0.0, 0.6)) + 0.5 * vn(w2 + vec2(0.0, 0.6)) - hC);
  vec3 n = normalize(vec3(-g.x * 0.9, 1.0, -g.y * 0.9));
  vec3 R = reflect(-V, n);
  float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0) * 0.85 + 0.07;
  vec3 deep = mix(vec3(0.03, 0.15, 0.25), vec3(0.07, 0.32, 0.40), vn(q * 0.01));
  float shallow = smoothstep(0.46, 0.60, land);
  vec3 wat = mix(deep, vec3(0.16, 0.58, 0.58), shallow);
  vec3 sr = skyRefl(R);
  vec3 waterD = mix(wat, sr, clamp(fres, 0.0, 1.0));
  float sd = max(dot(R, uSun), 0.0);
  waterD += uSunCol * (pow(sd, 260.0) * 3.2 + pow(sd, 22.0) * 0.22) * (1.0 - uNight);
  float foam = smoothstep(0.016, 0.0, abs(coast + 0.004 + 0.012 * sin(uTime * 0.8 + q.x * 0.05))) * (0.55 + 0.45 * vn(q * 0.09 + uTime * 0.4));
  waterD = mix(waterD, vec3(0.96), foam * 0.85);
  vec3 rock = mix(vec3(0.30, 0.27, 0.24), vec3(0.54, 0.47, 0.38), vn(q * 0.02));
  vec3 grass = mix(vec3(0.14, 0.31, 0.16), vec3(0.30, 0.46, 0.22), vn(q * 0.012 + 3.0));
  vec3 landD = mix(rock, grass, smoothstep(0.02, 0.12, coast)) * (0.65 + uSun.y * 0.6);
  landD = mix(landD, vec3(0.82, 0.74, 0.56), smoothstep(0.014, 0.0, coast) * step(0.0, coast));
  vec3 dayC = mix(waterD, landD, smoothstep(0.0, 0.008, coast));
  vec3 md = normalize(vec3(0.4, 0.5, -0.75));
  vec3 nWat = mix(vec3(0.012, 0.022, 0.065), vec3(0.035, 0.02, 0.09), vn(q * 0.01));
  nWat += vec3(0.65, 0.70, 1.0) * pow(max(dot(R, md), 0.0), 140.0) * 1.8 + sr * 0.45 * fres;
  vec3 nLand = mix(vec3(0.012, 0.016, 0.035), vec3(0.04, 0.025, 0.07), vn(q * 0.02));
  nLand += vec3(1.0, 0.62, 0.28) * step(0.992, hash(floor(q * 0.12))) * 0.55;
  vec3 nightC = mix(nWat, nLand, smoothstep(0.0, 0.008, coast));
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
  float across = pow(max(1.0 - x, 0.0), 2.6);
  float along = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
  float fl = 0.78 + 0.22 * vn(vec2(vUv.x * 4.0 + uSeed, vUv.y * 3.0 - uTime * 0.18));
  float near = smoothstep(18.0, 110.0, vDist);
  float far = 1.0 - smoothstep(480.0, 880.0, vDist);
  float a = across * along * fl * near * far * mix(0.20, 0.045, uNight);
  vec3 c = mix(vec3(1.0, 0.80, 0.50), vec3(0.55, 0.60, 1.0), uNight);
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

/* ───────── 인스턴스 배치(도시·아치·난간·가로등) ───────── */
// 황금시간 통일 팔레트: 테라코타·샌드스톤·딥 브라운·앤티크 골드 (+ 유리 타워 약간)
const PAL = [
  [0.70, 0.40, 0.28], [0.70, 0.40, 0.28], [0.80, 0.67, 0.48], [0.80, 0.67, 0.48], [0.40, 0.29, 0.23],
  [0.76, 0.60, 0.30], [0.86, 0.77, 0.62], [0.60, 0.40, 0.36], [0.68, 0.52, 0.32], [0.40, 0.29, 0.23], [0.34, 0.42, 0.50],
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
  { s: 460, R: 58, drop: 31, depth: 14, thick: 8, giant: false },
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
  const CORN = [0.30, 0.22, 0.18];

  // 옥탑 구조물(물탱크·굴뚝·안테나·환기구)
  const rooftop = (x, y, z, w) => {
    const r = rnd();
    if (r < 0.30) {                                   // 물탱크(다리 + 몸통)
      const tw = Math.min(2.6, w * 0.5);
      add(x - tw * .35, y + 0.9, z, 0.25, 1.8, 0.25, 0, 0, 0, CORN, 0); add(x + tw * .35, y + 0.9, z, 0.25, 1.8, 0.25, 0, 0, 0, CORN, 0);
      add(x, y + 1.8 + tw * .55, z, tw, tw * 1.1, tw, 0, 0, 0, [0.52, 0.38, 0.28], 0);
    } else if (r < 0.55) {                            // 굴뚝
      add(x, y + 3.5, z, 0.9, 7, 0.9, 0, 0, 0, [0.46, 0.30, 0.24], 0); add(x, y + 7.1, z, 1.2, 0.3, 1.2, 0, 0, 0, CORN, 0);
    } else if (r < 0.80) {                            // 안테나
      const h = 10 + rnd() * 18;
      add(x, y + h / 2, z, 0.22, h, 0.22, 0, 0, 0, [0.28, 0.26, 0.26], 0); add(x, y + h * 0.7, z, 2.0, 0.16, 0.16, 0, 0, 0, [0.28, 0.26, 0.26], 0);
    } else {                                          // 계단탑/환기구
      add(x, y + 1.3, z, Math.min(w * 0.5, 3.4), 2.6, Math.min(w * 0.5, 3.4), 0, 0, 0, tint(pick(), 0.85), 0);
    }
  };

  // 1) 절벽 도시
  const zones = [
    { csz: 8, d0: 17, n: 11, ns: 90, near: true },
    { csz: 16, d0: 105, n: 13, ns: 45 },
    { csz: 24, d0: 300, n: 6, ns: 30, far: true },   // 원경 스카이라인 레이어
  ];
  for (const z of zones) {
    for (let side = -1; side <= 1; side += 2) {
      for (let is = 0; is < z.ns; is++) {
        const s = (is + 0.5) * z.csz;
        const open = vnoise(s / 90 + side * 3 + 3, 0.5, 8);
        for (let id = 0; id < z.n; id++) {
          const dx = z.d0 + id * z.csz;
          if (carved(s, dx)) continue;
          if (!z.far && open > 0.30 && dx < 40 + (open - 0.3) * 700) continue;
          if (rnd() < (z.far ? 0.12 : 0.05)) continue;
          const nA = vnoise(s / 36 + side * 5, dx / 45, 20);
          let f = z.far ? 70 + (dx - 300) * 0.35 + (nA - 0.5) * 120 + 60 * vnoise(s / 60, dx / 80, 12)
            : 6 + (dx - 17) * (z.csz > 8 ? 0.7 : 0.38) + (nA - 0.5) * (z.csz > 8 ? 90 : 34) + 40 * vnoise(s / 90, dx / 120, 8);
          f = Math.max(4, Math.floor(f / 6) * 6);
          const x0 = roadX(s) + side * dx + (rnd() - 0.5) * 1.2;
          let yt = roadY(s) + f;
          const w = z.csz * (0.97 + rnd() * 0.05);
          const base = pick();
          const win = 1 + rnd() * 90;
          add(x0, (yt - 260) / 2, -s, w, yt + 260, w * (0.95 + rnd() * 0.1), 0, 0, 0, base, win);
          if (z.near && rnd() < 0.3) add(x0, yt - 9, -s, w * 1.07, 0.55, w * 1.07, 0, 0, 0, tint(CORN, 1.1), 0);   // 발코니 밴드
          if (!z.far) add(x0, yt + 0.3, -s, w * 1.08, 0.6, w * 1.08, 0, 0, 0, CORN, 0);     // 코니스
          let tw = w; const nt = z.far ? 0 : Math.floor(rnd() * 3) + (dx < 60 ? 1 : 0);
          let tx = x0, tz = -s;
          for (let t = 0; t < nt; t++) {
            tw *= 0.70 + rnd() * 0.2;
            const h = (z.csz > 8 ? 6 : 3) + rnd() * (z.csz > 8 ? 22 : 12);
            const c = tint(rnd() < 0.7 ? base : pick(), 0.9 + rnd() * 0.2);
            tx = x0 + (rnd() - 0.5) * (w - tw); tz = -s + (rnd() - 0.5) * (w - tw);
            add(tx, yt + h / 2, tz, tw, h, tw, 0, 0, 0, c, 1 + rnd() * 90);
            yt += h;
          }
          if (!z.far && rnd() < (z.near ? 0.4 : 0.18)) rooftop(tx, yt, tz, tw);
          if (rnd() < 0.05) { const h = 12 + rnd() * 26; add(x0, yt + h / 2, -s, 1.8, h, 1.8, 0, 0, 0, tint(base, 1.1), 0); }
        }
      }
    }
  }

  // 2) 거대 아치 메가스트럭처 (석회암 + 위에 올라탄 도시)
  const stone = [0.78, 0.71, 0.58];
  for (const a of ARCHES) {
    const cx = roadX(a.s), cy = roadY(a.s) - a.drop, cz = -a.s;
    const N = a.giant ? 44 : 26;
    const chord = (Math.PI * a.R / N) * 1.1;
    for (let i = 0; i < N; i++) {
      const ang = (i + 0.5) / N * Math.PI;
      const jit = 0.92 + 0.12 * rnd();
      add(cx + Math.cos(ang) * a.R, cy + Math.sin(ang) * a.R, cz, chord, a.thick, a.depth, 0, 0, ang + Math.PI / 2, tint(stone, jit), 0);
    }
    for (let sd = -1; sd <= 1; sd += 2) {
      const px = cx + sd * a.R;
      add(px, (cy - 260) / 2, cz, a.thick * 1.05, cy + 260, a.depth * 1.05, 0, 0, 0, tint(stone, 0.88), 0);
    }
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
        add(bx + (rnd() - 0.5) * 3, by + h / 2 - 3, cz + dz, wdt, h + 6, Math.min(wdt, a.depth * 0.9), 0, 0, 0, pick(), 1 + rnd() * 90);
        add(bx, by + h + 3.2, cz + dz, wdt * 1.08, 0.5, Math.min(wdt, a.depth * 0.9) * 1.08, 0, 0, 0, CORN, 0);
        if (rnd() < 0.22) add(bx, by + h + 8, cz + dz, 1.6, 12 + rnd() * 20, 1.6, 0, 0, 0, tint(stone, 1.1), 0);
      }
    }
  }

  // 3) 금속 가드레일(win -2) + 교각 + 가로등(기둥 + 발광 헤드 win -1)
  const rail = [0.80, 0.78, 0.74];
  for (let s = 0; s < L; s += 4) {
    if (!hasRoad(s) || !hasRoad(s + 4)) continue;
    const sm = s + 2, hw = roadHW(sm);
    const ry = -Math.atan(roadDX(sm)), rx = Math.atan(roadDY(sm));
    for (let sd = -1; sd <= 1; sd += 2) {
      add(roadX(sm) + sd * (hw - 0.25), roadY(sm) + 1.0, -sm, 0.16, 0.26, 4.15, rx, ry, 0, rail, -2);
      add(roadX(sm) + sd * (hw - 0.25), roadY(sm) + 0.62, -sm, 0.10, 0.12, 4.15, rx, ry, 0, rail, -2);
      add(roadX(s) + sd * (hw - 0.25), roadY(s) + 0.55, -s, 0.28, 1.1, 0.28, 0, 0, 0, rail, -2);
    }
  }
  for (let s = 18; s < L; s += 36) {
    if (!hasRoad(s - 8) || !hasRoad(s + 8)) continue;
    const hw = roadHW(s), y = roadY(s) - 2.4;
    add(roadX(s), (y - 260) / 2, -s, 4.6, y + 260, 3.6, 0, 0, 0, [0.58, 0.5, 0.42], 0);
    add(roadX(s), y - 0.6, -s, hw * 2 - 1.2, 1.4, 5.4, 0, 0, 0, [0.66, 0.58, 0.48], 0);
  }
  for (let k = 0, s = 18; s < L; s += 36, k++) {
    if (nearGap(s, 10, 10)) continue;
    const side = k % 2 === 0 ? -1 : 1, hw = roadHW(s), x = roadX(s) + side * (hw + 0.35), y = roadY(s);
    const H = 8.2;
    add(x, y + H / 2, -s, 0.26, H, 0.26, 0, 0, 0, [0.20, 0.20, 0.22], 0);
    add(x - side * 1.35, y + H - 0.05, -s, 2.7, 0.14, 0.14, 0, 0, 0, [0.20, 0.20, 0.22], 0);
    add(x - side * 2.7, y + H - 0.18, -s, 0.9, 0.14, 0.42, 0, 0, 0, [1, 0.85, 0.6], -1);
  }
  return chunks;
}

/* ───────── 한 타일(720m)의 템플릿 ───────── */
function buildRoadGeometry() {
  const pos = [], uvs = [], hws = [], ks = [], idx = [];
  const T = 2.4;
  const seg = (i) => hasRoad(i + 0.5);
  const vi = {};
  for (let i = 0; i <= L; i++) {
    const s = i, cx = roadX(s), y = roadY(s), hw = roadHW(s);
    const base = pos.length / 3;
    const push = (x, yy, k, lat) => { pos.push(x, yy, -s); uvs.push(lat, s); hws.push(hw); ks.push(k); };
    push(cx - hw, y, 0, -hw);
    push(cx + hw, y, 0, hw);
    push(cx - hw, y, 1, -hw);
    push(cx - hw, y - T, 2, -hw);
    push(cx + hw, y, 1, hw);
    push(cx + hw, y - T, 2, hw);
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
  const rnd = mulberry32(99);
  const dirLight = U.uSun.value.clone().negate().normalize();
  const beamPlane = new THREE.PlaneGeometry(1, 1, 1, 1);
  const beamDefs = [];
  const spots = ARCHES.map((a) => ({ s: a.s, x: roadX(a.s), y: roadY(a.s) + 20 }));
  for (let i = 0; i < 6; i++) { const s = 30 + i * 120 + rnd() * 40; spots.push({ s, x: roadX(s) + (rnd() - 0.5) * 60, y: roadY(s) + 50 }); }
  spots.forEach((sp) => {
    for (let k = 0; k < 2; k++) {
      beamDefs.push({ s: sp.s + (rnd() - 0.5) * 18, x: sp.x + (rnd() - 0.5) * 36 + (k ? 8 : -8), y: sp.y + 40 + rnd() * 40, w: 18 + rnd() * 24, len: 240 + rnd() * 80, kind: k, seed: rnd() * 50 });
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
  // 야경 가로등 볼류메트릭 콘
  const lampPos = [];
  for (let k = 0, sL = 18; sL < L; sL += 36, k++) {
    if (nearGap(sL, 10, 10)) continue;
    const side = k % 2 === 0 ? -1 : 1, hw = roadHW(sL), x = roadX(sL) + side * (hw + 0.35), y = roadY(sL);
    lampPos.push([x - side * 2.7, y + 8.0, -sL]);
  }
  const coneGeo = new THREE.ConeGeometry(3.4, 8.0, 14, 1, true); coneGeo.translate(0, -4.0, 0);
  const cones = new THREE.InstancedMesh(coneGeo, new THREE.ShaderMaterial({ uniforms: sharedU(), vertexShader: CONE_VS, fragmentShader: CONE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), lampPos.length);
  const _cm = new THREE.Matrix4();
  lampPos.forEach((p, i) => { _cm.makeTranslation(p[0], p[1], p[2]); cones.setMatrixAt(i, _cm); });
  cones.instanceMatrix.needsUpdate = true; cones.frustumCulled = false; cones.renderOrder = 6; group.add(cones);
  group.matrixAutoUpdate = true;
  return { group, chunks, beams, cones, k: -999 };
}




