// 3D 월드(낮 기능시험장 v3) + 아퀼라 300S 스타일 시험용 모터사이클/응시자 + 시험감독관/대기석
import * as THREE from 'three';
import { COURSES, ORDER, YARD, GUIDE_POINTS, courseBoundaryLines } from './course.js?v=22';
import {
  makeAsphaltTextures, makeGrassTexture, makeConcreteTexture, makeBuildingTexture, makeBuildingSideTexture,
  makeLabelTexture, makeChainLinkTexture, makeVestBackTexture, makeVestFrontTexture, makeTankDecalTexture,
  makeMirrorTexture, makePlateTexture, makeCloudTexture, makeBannerTexture, makeAdBannerTexture,
  buildingWindowRects, KFONT,
} from './textures.js?v=22';

// ---------- v2: 시험장 광고 현수막 10종 (우리 채널 홍보 + 제휴 예시) ----------
const AD_BANNERS = [
  { key: 'bajeulmo', bg: '#ff7a1a', bg2: '#ff5a00', accent: '#15171b', titleColor: '#ffffff', subText: '@bajeulmo · 글로벌 바이크 매거진', subColor: '#fff3e0', tag: '글로벌 바이크 매거진', tagBg: '#15171b', tagText: '#ffb400', title: '바즐모' },
  { key: 'dawn', bg: '#12203f', bg2: '#0b1428', accent: '#f0b54a', titleColor: '#f7e3b0', subText: '소등연기 · 서한 — 감성 락발라드 / R&B', subColor: '#c9b07a', tag: '새벽 레코드', tagBg: '#f0b54a', tagText: '#0b1428', title: '새벽 레코드' },
  { key: 'runpop', bg: '#f2fbff', bg2: '#d4f1ff', accent: '#06b6d4', titleColor: '#083b52', subText: '매거진 플리 — 달리는 순간의 플레이리스트', subColor: '#0e7490', tag: '매거진 플리', tagBg: '#06b6d4', tagText: '#ffffff', title: '러닝팝' },
  { key: 'pokemon', bg: '#e6312b', bg2: '#b71c1c', accent: '#ffffff', titleColor: '#ffffff', subText: '포켓몬 카드 공략 · 데일리 뉴스', subColor: '#ffe1de', tag: '리치맨 포켓몬', tagBg: '#ffffff', tagText: '#c62828', title: '리치맨 포켓몬' },
  { key: 'aibrief', bg: '#12306b', bg2: '#0a1d42', accent: '#ffc81a', titleColor: '#ffffff', subText: 'AI 뉴스 & 미스터리 도감', subColor: '#ffe28a', tag: '오늘의 AI 브리핑', tagBg: '#ffc81a', tagText: '#0a1d42', title: '오늘의 AI 브리핑' },
  { key: 'travel', bg: '#e8fbf5', bg2: '#c4f2e3', accent: '#0e9f7a', titleColor: '#065f46', subText: '초보 해외여행 가이드', subColor: '#0f766e', tag: '같이가자 여행', tagBg: '#0e9f7a', tagText: '#ffffff', title: '같이가자 여행' },
  { key: 'ad', bg: '#ffd21f', bg2: '#ffb800', accent: '#15171b', titleColor: '#15171b', subText: '바즐모 파트너 입점 환영 — 배너 · 협찬 문의', subColor: '#3a2a00', tag: '광고 · 협찬 문의', tagBg: '#15171b', tagText: '#ffd21f', title: '광고 · 협찬 문의' },
  { key: 'bikeshop', bg: '#23272e', bg2: '#14171c', accent: '#9df000', titleColor: '#ffffff', subText: '신차 · 중고 · 헬멧 · 장비 · 튜닝샵 입점 환영', subColor: '#c6e88a', tag: '신차 · 중고 협찬 모집', tagBg: '#9df000', tagText: '#14171c', title: '바이크 업체 모집' },
  { key: 'riderfood', bg: '#fff1e0', bg2: '#ffdfc0', accent: '#e85d04', titleColor: '#7a2e00', subText: '전국 투어 성지 · 바이크 주차 완비', subColor: '#9a4a12', tag: '라이더 맛집 · 카페 협찬 모집', tagBg: '#e85d04', tagText: '#ffffff', title: '라이더 맛집 · 카페' },
  { key: 'school', bg: '#1c2b4a', bg2: '#0e1830', accent: '#9fd0ff', titleColor: '#ffffff', subText: '바즐모 파트너 배너 — 문의 환영', subColor: '#bcd7f5', tag: '파트너 광고 문의', tagBg: '#9fd0ff', tagText: '#0e1830', title: '2종소형 면허학원 · 정비샵' },
];

const D2Z = (d) => -d; // 코스 진행거리 d → 월드 z

function setShadow(obj, cast = true, receive = false) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

// 두 점 사이 원통
function rod(parent, ax, ay, az, bx, by, bz, r, mat, seg = 10, r2 = null) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 == null ? r : r2, r, len, seg), mat);
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
  parent.add(m);
  return m;
}

function segmentBox(x1, d1, x2, d2, thick, height, mat, yCenter) {
  const ax = x1, az = D2Z(d1), bx = x2, bz = D2Z(d2);
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  const geo = new THREE.BoxGeometry(len + thick * 0.85, height, thick);
  const m = new THREE.Mesh(geo, mat);
  m.position.set((ax + bx) / 2, yCenter, (az + bz) / 2);
  m.rotation.y = Math.atan2(-dz, dx);
  m.receiveShadow = true;
  return m;
}

// ---------- v3: 하늘 (대기 헤이즈 + 태양 광휘 + fbm 적운 구름) ----------
function buildSky(scene) {
  const geo = new THREE.SphereGeometry(430, 48, 24);
  const sunDir = new THREE.Vector3(15, 30, 17).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2a6fc9) },
      mid: { value: new THREE.Color(0x88c2f0) },
      bottom: { value: new THREE.Color(0xeaf4ff) },
      sunDir: { value: sunDir },
      sunColor: { value: new THREE.Color(0xfff1cf) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
        return v;
      }
      void main(){
        vec3 d = normalize(vP);
        float h = d.y;
        vec3 c = mix(bottom, mid, smoothstep(0.0, 0.16, h));
        c = mix(c, top, smoothstep(0.16, 0.72, h));
        c = mix(c, vec3(1.0, 0.96, 0.88), smoothstep(0.10, 0.0, abs(h)) * 0.22);
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 200.0) * 1.6 + pow(s, 14.0) * 0.26 + pow(s, 3.0) * 0.05);
        if (h > 0.015) {
          vec2 uv = d.xz / (h + 0.24) * 1.3;
          float n = fbm(uv * 1.1);
          float n2 = fbm(uv * 2.6 + 3.3);
          float cloud = smoothstep(0.50, 0.78, n * 0.72 + n2 * 0.28);
          cloud *= smoothstep(0.015, 0.14, h) * (1.0 - smoothstep(0.70, 0.98, h) * 0.5);
          float shade = smoothstep(0.40, 0.85, n2);
          vec3 cc = mix(vec3(0.98, 0.99, 1.0), vec3(0.78, 0.84, 0.94), shade * 0.55);
          cc += sunColor * pow(s, 6.0) * 0.22;
          c = mix(c, cc, cloud * 0.86);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}

// ---------- 바닥/마킹 ----------
function buildGround(scene) {
  const group = new THREE.Group();

  // 풀밭(배경 전체)
  const grassTex = makeGrassTexture(4);
  grassTex.repeat.set(64, 64);
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 560),
    new THREE.MeshStandardMaterial({ map: grassTex, color: 0x9fb87a, roughness: 1 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(-6, -0.03, -40);
  grass.receiveShadow = true;
  group.add(grass);

  // 아스팔트 시험장 (v3: 1024² PBR — bump + roughness + 반사)
  const yardW = YARD.x1 - YARD.x0;
  const yardL = YARD.d1 - YARD.d0;
  const { map: asphaltMap, rough: asphaltRough, bump: asphaltBump } = makeAsphaltTextures(8);
  const repX = yardW / 6.5, repY = yardL / 6.5;
  for (const t of [asphaltMap, asphaltRough, asphaltBump]) t.repeat.set(repX, repY);
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(yardW, yardL),
    new THREE.MeshStandardMaterial({
      map: asphaltMap, roughnessMap: asphaltRough, bumpMap: asphaltBump, bumpScale: 1.4,
      roughness: 1.0, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.55,
    })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set((YARD.x0 + YARD.x1) / 2, 0, D2Z((YARD.d0 + YARD.d1) / 2));
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // 경계 커브(콘크리트 연석)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xc7c4bb, roughness: 0.9, envMapIntensity: 0.4 });
  const curbH = 0.12, curbW = 0.35;
  const addCurb = (cx, cz, len, alongX) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : curbW, curbH, alongX ? curbW : len), curbMat);
    m.position.set(cx, curbH / 2 - 0.01, cz);
    m.receiveShadow = true;
    group.add(m);
  };
  addCurb((YARD.x0 + YARD.x1) / 2, D2Z(YARD.d0) + curbW / 2, yardW + curbW, true);
  addCurb(YARD.x0 - curbW / 2, D2Z((YARD.d0 + YARD.d1) / 2), yardL, false);
  addCurb(YARD.x1 + curbW / 2, D2Z((YARD.d0 + YARD.d1) / 2), yardL, false);

  // 배수 그레이팅 (양쪽 가장자리)
  const grateMat = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.55, metalness: 0.55 });
  for (const gx of [YARD.x0 + 0.62, YARD.x1 - 0.62]) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, yardL - 1.2), grateMat);
    grate.position.set(gx, 0.012, D2Z((YARD.d0 + YARD.d1) / 2));
    grate.receiveShadow = true;
    group.add(grate);
  }

  // 노란 검지선 (도장면 — 살짝 거친 페인트) — 공식 10cm 황색 실선, 판정 경계와 같은 좌표
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffc41f, roughness: 0.62, metalness: 0.0 });
  const lineGroup = new THREE.Group();
  for (const id of ORDER) {
    const c = COURSES[id];
    for (const [x1, d1, x2, d2] of courseBoundaryLines(c)) {
      lineGroup.add(segmentBox(x1, d1, x2, d2, 0.10, 0.012, yellowMat, 0.008));
    }
  }
  group.add(lineGroup);

  // 흰색 표선
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.6 });
  group.add(segmentBox(-2.0, 2.3, 2.0, 2.3, 0.28, 0.012, whiteMat, 0.008));
  // v3.2: 연속진로전환 양쪽 끝(입구 56.5 · 출구 83.5, 폭 3m)은 courseBoundaryLines의 노란 실선으로 통일
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ea, roughness: 0.65 });
  const dashSeg = (x1, d1, x2, d2, on = 0.7, off = 0.7) => {
    const len = Math.hypot(x2 - x1, d2 - d1);
    const n = Math.floor(len / (on + off));
    for (let i = 0; i <= n; i++) {
      const t0 = (i * (on + off)) / len, t1 = (i * (on + off) + on) / len;
      if (t1 > 1) break;
      group.add(segmentBox(x1 + (x2 - x1) * t0, d1 + (d2 - d1) * t0, x1 + (x2 - x1) * t1, d1 + (d2 - d1) * t1, 0.11, 0.011, dashMat, 0.007));
    }
  };
  dashSeg(0, 0.4, 0, 2.0);

  // 좁은길 판(폭 40cm, 높이 5cm, 길이 15m, 경사부 0.4m) — 판 위치는 course.js 한 곳에서만 정한다
  const jp = COURSES.jopbeun.plank;
  const concreteTex = makeConcreteTexture(4);
  concreteTex.repeat.set(1, 12);
  const plankMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xf0ede6, roughness: 0.9 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, jp.d1 - jp.d0), plankMat);
  plank.position.set(jp.x, 0.025, D2Z((jp.d0 + jp.d1) / 2));
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);
  // 경사부 0.4m (입구 쪽 완만한 램프: 지면 0 → 5cm)
  const rampLen = jp.ramp || 0.4;
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.014, Math.hypot(rampLen, jp.h) + 0.01), plankMat);
  ramp.position.set(jp.x, 0.025, D2Z(jp.d0 - rampLen / 2));
  ramp.rotation.x = Math.atan2(jp.h, rampLen);
  ramp.receiveShadow = true;
  group.add(ramp);
  for (const sx of [-0.165, 0.165]) {
    group.add(segmentBox(jp.x + sx, jp.d0 + 0.06, jp.x + sx, jp.d1 - 0.06, 0.04, 0.008, yellowMat, 0.054));
  }
  group.add(segmentBox(jp.x - jp.halfW, jp.d0, jp.x + jp.halfW, jp.d0, 0.06, 0.008, whiteMat, 0.054));
  group.add(segmentBox(jp.x - jp.halfW, jp.d1, jp.x + jp.halfW, jp.d1, 0.06, 0.008, whiteMat, 0.054));

  // 추천 주행선(가이드라인)
  const guide = buildGuideMesh(GUIDE_POINTS);
  group.add(guide);

  // 코스 이름 라벨(아스팔트 페인트)
  const labelGroup = new THREE.Group();
  const addLabel = (tex, x, d, w, h, rot = 0) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.94, roughness: 0.7 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot;
    m.position.set(x, 0.015, D2Z(d));
    labelGroup.add(m);
  };
  const gx = COURSES.guljeol.geo.exitX;      // 굴절 출구 레인 중심 x (-10.0)
  const jx = COURSES.jopbeun.plank.x;        // 좁은길·연속진로전환 중심 x (-17.408)
  addLabel(makeLabelTexture('출    발', { color: '#ffffff', size: 76, font: 900 }), 4.4, 2.3, 3.4, 1.0);
  addLabel(makeLabelTexture('① 굴절코스', { color: '#ffffff', sub: '폭 1.0m · 모퉁이 반경 1m', size: 62 }), 6.2, 4.6, 4.9, 1.4);
  addLabel(makeLabelTexture('② 곡선코스', { color: '#ffffff', sub: '반지름 6m S자 · 폭 1.0m', size: 62 }), -4.2, 26.5, 6.0, 1.6);
  addLabel(makeLabelTexture('③ 좁은길코스', { color: '#ffffff', sub: '폭 40cm · 높이 5cm · 길이 15m', size: 58 }), jx + 6.4, 45.0, 6.4, 1.7);
  addLabel(makeLabelTexture('④ 연속진로전환', { color: '#ffffff', sub: '폭 3m · 콘 5개 · 4.5m 간격', size: 58 }), jx + 6.4, 68.0, 6.4, 1.7);
  addLabel(makeLabelTexture('결 승', { color: '#ffffff', size: 72, font: 900 }), jx + 4.0, COURSES.slalom.exitD, 3.0, 0.95);
  group.add(labelGroup);

  // 연습용 주황 콘(코스 옆 장식)
  const decoCones = [
    [-1.6, 2.3], [1.6, 2.3], [gx - 1.6, 19.0], [jx - 0.6, 37.8], [jx + 0.6, 37.8],
    [jx + 2.8, 56.2], [jx - 2.8, 56.2], [jx - 2.3, COURSES.slalom.exitD + 0.5], [jx + 2.3, COURSES.slalom.exitD + 0.5],
  ];
  for (const [x, d] of decoCones) {
    const c = makeSmallCone(0.26);
    c.position.set(x, 0, D2Z(d));
    group.add(c);
  }

  scene.add(group);
  return { guide, labelGroup };
}

function buildGuideMesh(points) {
  const pos = [];
  const width = 0.13;
  const dashOn = 0.34, dashOff = 0.30, period = dashOn + dashOff;
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const ax = a.x, az = D2Z(a.d), bx = b.x, bz = D2Z(b.d);
    const len = Math.hypot(bx - ax, bz - az);
    if (len > 1e-5) {
      segs.push({ ax, az, bx, bz, len, s0: total, ux: (bx - ax) / len, uz: (bz - az) / len });
      total += len;
    }
  }
  const count = Math.floor(total / period) + 1;
  for (let k = 0; k < count; k++) {
    const s = k * period;
    const dEnd = Math.min(total, s + dashOn);
    for (const seg of segs) {
      if (seg.s0 >= dEnd) break;
      const a0 = Math.max(s, seg.s0);
      const a1 = Math.min(dEnd, seg.s0 + seg.len);
      if (a1 <= a0) continue;
      const px = -seg.uz * width * 0.5, pz = seg.ux * width * 0.5;
      const t0 = a0 - seg.s0, t1 = a1 - seg.s0;
      const x0 = seg.ax + seg.ux * t0, z0 = seg.az + seg.uz * t0;
      const x1 = seg.ax + seg.ux * t1, z1 = seg.az + seg.uz * t1;
      pos.push(
        x0 + px, 0.022, z0 + pz, x0 - px, 0.022, z0 - pz, x1 + px, 0.022, z1 + pz,
        x1 + px, 0.022, z1 + pz, x0 - px, 0.022, z0 - pz, x1 - px, 0.022, z1 - pz
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(pos);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: 0x12d6ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}

// ---------- 콘 ----------
function makeSmallCone(h = 0.55) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(h * 0.7, 0.045, h * 0.7), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85 }));
  base.position.y = 0.022;
  g.add(base);
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(h * 0.30, h, 20),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.5, metalness: 0.02 })
  );
  body.position.y = 0.045 + h / 2;
  g.add(body);
  const bandR1 = h * 0.30 * (1 - 0.36), bandR2 = h * 0.30 * (1 - 0.60);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(bandR2 + 0.006, bandR1 + 0.006, h * 0.2, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf6f7f8, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide })
  );
  band.position.y = 0.045 + h * 0.48;
  g.add(band);
  setShadow(g, true, false);
  return g;
}

// ---------- v3: 시험감독관/대기 응시자 인물 ----------
let _pm = null;
function personMats() {
  if (_pm) return _pm;
  _pm = {
    skin: new THREE.MeshStandardMaterial({ color: 0xd9a987, roughness: 0.75 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.9 }),
    navy: new THREE.MeshStandardMaterial({ color: 0x1b2a4d, roughness: 0.8 }),
    navyDark: new THREE.MeshStandardMaterial({ color: 0x14203c, roughness: 0.72 }),
    hiVis: new THREE.MeshStandardMaterial({ color: 0xd8f21c, emissive: 0x4a5800, emissiveIntensity: 0.5, roughness: 0.62 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff7a00, emissive: 0x4a1e00, emissiveIntensity: 0.22, roughness: 0.68 }),
    reflective: new THREE.MeshStandardMaterial({ color: 0xe2e9f0, roughness: 0.32, metalness: 0.45 }),
    shirt: new THREE.MeshStandardMaterial({ color: 0x3b4a5e, roughness: 0.85 }),
    shirt2: new THREE.MeshStandardMaterial({ color: 0x5a6b7d, roughness: 0.85 }),
    shirt3: new THREE.MeshStandardMaterial({ color: 0x2f5a4f, roughness: 0.85 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.85 }),
    pants2: new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.85 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.7 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf5f6f2, roughness: 0.7 }),
    board: new THREE.MeshStandardMaterial({ color: 0x2c4a72, roughness: 0.6 }),
    radio: new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.5, metalness: 0.4 }),
  };
  return _pm;
}

// opts: { seated, examiner, bib, cap, shirt, pants, armPose }
function createPerson(opt = {}) {
  const P = personMats();
  const g = new THREE.Group();
  const hipY = opt.seated ? 0.50 : 0.90;
  const pantsMat = opt.pants || P.pants;
  const shirtMat = opt.shirt || P.shirt;

  // 다리
  for (const s of [-1, 1]) {
    if (opt.seated) {
      rod(g, s * 0.10, hipY, 0.02, s * 0.11, hipY, 0.42, 0.075, pantsMat, 8);
      rod(g, s * 0.11, hipY, 0.42, s * 0.11, 0.09, 0.46, 0.06, pantsMat, 8);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.25), P.shoe);
      shoe.position.set(s * 0.11, 0.05, 0.52);
      g.add(shoe);
    } else {
      rod(g, s * 0.10, hipY, 0, s * 0.11, 0.50, 0.01, 0.075, pantsMat, 8);
      rod(g, s * 0.11, 0.50, 0.01, s * 0.11, 0.09, 0.0, 0.06, pantsMat, 8);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.26), P.shoe);
      shoe.position.set(s * 0.11, 0.05, 0.05);
      g.add(shoe);
    }
  }
  // 골반
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.23), pantsMat);
  hips.position.set(0, hipY + 0.03, opt.seated ? 0.02 : 0);
  g.add(hips);

  // 상체
  const torso = new THREE.Group();
  torso.position.set(0, hipY + 0.10, opt.seated ? 0.02 : 0);
  g.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.24, 6, 12), shirtMat);
  body.position.set(0, 0.27, 0);
  body.scale.set(1.05, 1, 0.82);
  torso.add(body);

  // 조끼 (감독관 = 형광 노랑, 응시자 = 주황)
  const vestMat = opt.examiner ? P.hiVis : P.orange;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.44, 0.285), vestMat);
  vest.position.set(0, 0.28, 0);
  torso.add(vest);
  // 반사띠 (앞/뒤)
  for (const zz of [0.146, -0.146]) {
    for (const yy of [0.17, 0.38]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.405, 0.04, 0.012), P.reflective);
      st.position.set(0, yy, zz);
      torso.add(st);
    }
  }
  if (opt.bib) {
    // 응시자 번호표 패치 (앞뒤)
    for (const zz of [0.15, -0.15]) {
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.012), P.paper);
      patch.position.set(0, 0.28, zz);
      torso.add(patch);
    }
  }
  if (opt.examiner) {
    // 감독관 가슴 배지
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.012), P.board);
    bd.position.set(0.10, 0.36, 0.15);
    torso.add(bd);
  }

  // 목 + 머리
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.09, 10), P.skin);
  neck.position.set(0, 0.56, 0);
  torso.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.585, 0);
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), P.skin);
  skull.position.set(0, 0.11, 0);
  skull.scale.set(0.95, 1.05, 0.98);
  head.add(skull);
  // 눈 (간단히)
  for (const ex of [-0.04, 0.04]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), P.radio);
    eye.position.set(ex, 0.125, 0.104);
    head.add(eye);
  }
  if (opt.cap) {
    const capMat = opt.examiner ? P.navyDark : P.navy;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.128, 0.075, 18), capMat);
    crown.position.set(0, 0.205, 0);
    head.add(crown);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.123, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    top.position.set(0, 0.24, 0);
    head.add(top);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.018, 0.13), capMat);
    visor.position.set(0, 0.182, 0.13);
    head.add(visor);
    if (opt.examiner) {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.012), P.reflective);
      badge.position.set(0, 0.21, 0.122);
      head.add(badge);
    }
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.119, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), P.hair);
    hair.position.set(0, 0.13, -0.012);
    head.add(hair);
  }

  // 팔 (어깨 피벗 그룹 — 제스처 회전용)
  const armPose = opt.armPose || 'down';
  const makeArm = (side, pose) => {
    const sh = new THREE.Vector3(side * 0.215, 0.46, 0);
    const arm = new THREE.Group();
    arm.position.copy(sh);
    torso.add(arm);
    let elbow, hand;
    if (pose === 'clipboard') { elbow = new THREE.Vector3(side * 0.05, -0.17, 0.15); hand = new THREE.Vector3(-side * 0.07, -0.24, 0.28); }
    else if (pose === 'radio') { elbow = new THREE.Vector3(side * 0.05, -0.19, 0.14); hand = new THREE.Vector3(-side * 0.05, 0.02, 0.22); }
    else if (pose === 'rest') { elbow = new THREE.Vector3(side * 0.04, -0.22, 0.06); hand = new THREE.Vector3(-side * 0.03, -0.34, 0.22); }
    else if (pose === 'hold') { elbow = new THREE.Vector3(side * 0.04, -0.24, 0.08); hand = new THREE.Vector3(-side * 0.02, -0.34, 0.24); }
    else { elbow = new THREE.Vector3(side * 0.05, -0.26, 0.02); hand = new THREE.Vector3(side * 0.03, -0.52, 0.06); }
    rod(arm, 0, 0, 0, elbow.x, elbow.y, elbow.z, 0.052, shirtMat, 8);
    rod(arm, elbow.x, elbow.y, elbow.z, hand.x, hand.y, hand.z, 0.044, shirtMat, 8);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), P.skin);
    hm.position.copy(hand);
    arm.add(hm);
    return { arm, hand };
  };
  let armL, armR;
  if (opt.examiner) {
    armL = makeArm(1, 'clipboard');
    armR = makeArm(-1, 'radio');
    // 클립보드
    const cb = new THREE.Group();
    cb.position.set(0.05, 0.22, 0.30);
    cb.rotation.x = -0.55;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.31, 0.015), P.board);
    cb.add(board);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.25, 0.008), P.paper);
    paper.position.set(0, -0.005, 0.012);
    cb.add(paper);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.02), P.radio);
    clip.position.set(0, 0.155, 0.01);
    cb.add(clip);
    torso.add(cb);
    // 무전기
    const rd = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.10, 0.035), P.radio);
    rd.position.set(-0.10, 0.46, 0.245);
    torso.add(rd);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), P.radio);
    ant.position.set(-0.125, 0.56, 0.24);
    torso.add(ant);
  } else if (opt.seated) {
    armL = makeArm(1, 'rest');
    armR = makeArm(-1, 'rest');
  } else {
    armL = makeArm(1, 'hold');
    armR = makeArm(-1, 'down');
  }

  setShadow(g, true, false);
  return { group: g, torso, head, armL: armL.arm, armR: armR.arm };
}

// 감독관/대기석/관리부스/PA 스피커 + 정박된 아퀼라
function buildExamProps(group) {
  const examiners = [];
  const props = new THREE.Group();
  group.add(props);

  // ---------- 감독관 1: 출발선 옆 ----------
  const ex1 = createPerson({ examiner: true, cap: true });
  ex1.group.position.set(2.05, 0, -2.65);
  ex1.group.rotation.y = Math.atan2(0 - 2.05, 0 - (-2.65)); // 출발선 응시자 쪽
  props.add(ex1.group);
  examiners.push({ ...ex1, phase: 0.3, headYaw: 0, gest: 0, baseX: 2.05, baseZ: -2.65 });

  // ---------- 감독관 2: 굴절/곡선 경계 감시 (곡선코스 진입 레인은 x=-10) ----------
  const ex2 = createPerson({ examiner: true, cap: true, shirt: personMats().shirt2 });
  ex2.group.position.set(-7.2, 0, -22.5);
  ex2.group.rotation.y = Math.atan2(-10.5 - (-7.2), -26 - (-22.5)); // 코스 쪽
  props.add(ex2.group);
  examiners.push({ ...ex2, phase: 1.7, headYaw: 0, gest: 0, baseX: -7.2, baseZ: -22.5 });

  // ---------- 시험관리 부스 (출발선 오른쪽) ----------
  const booth = new THREE.Group();
  const boothW = 1.5, boothH = 2.35, boothD = 1.3;
  const white = new THREE.MeshStandardMaterial({ color: 0xe9edf1, roughness: 0.6, metalness: 0.1 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x1d4280, roughness: 0.55, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.4 });
  const gl = new THREE.MeshPhysicalMaterial({ color: 0x1c3a5c, roughness: 0.06, metalness: 0.55, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05 });
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(boothW, boothH, boothD), white);
  bBody.position.y = boothH / 2;
  booth.add(bBody);
  // 창문 (출발선 쪽 = -x 면)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(boothD * 0.72, 1.0), gl);
  win.position.set(-boothW / 2 - 0.01, 1.45, 0);
  win.rotation.y = -Math.PI / 2;
  booth.add(win);
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.12, boothD * 0.78), dark);
  winFrame.position.set(-boothW / 2 + 0.01, 1.45, 0);
  booth.add(winFrame);
  // 지붕
  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(boothW + 0.35, 0.14, boothD + 0.35), navy);
  bRoof.position.y = boothH + 0.07;
  booth.add(bRoof);
  // 간판
  const signTex = makeLabelTexture('시험관리', { bg: '#1d4280', color: '#ffffff', size: 64, w: 384, h: 112 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.36), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));
  sign.position.set(-boothW / 2 - 0.02, boothH - 0.22, 0);
  sign.rotation.y = -Math.PI / 2;
  booth.add(sign);
  // v3.1: 카메라 스위프(굴절 진입·회전)와 겹치지 않게 오른쪽 뒤편으로 이동
  booth.position.set(9.0, 0, -3.0);
  setShadow(booth, true, false);
  props.add(booth);

  // ---------- PA 스피커 폴 ----------
  const pa = new THREE.Group();
  const paPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 3.7, 10), dark);
  paPole.position.y = 1.85;
  pa.add(paPole);
  const paHornMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.4, metalness: 0.6 });
  for (const [hy, ry] of [[3.35, 0.5], [3.05, 0.15]]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.22, 0.4, 16, 1, true), paHornMat);
    horn.material.side = THREE.DoubleSide;
    horn.rotation.x = Math.PI / 2 + 0.12;
    horn.rotation.y = 0;
    horn.position.set(-0.12, hy, -0.1);
    const holder = new THREE.Group();
    holder.rotation.y = ry;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), dark);
    inner.position.set(-0.12, hy, 0.09);
    holder.add(horn, inner);
    pa.add(holder);
  }
  const paBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.16), dark);
  paBox.position.y = 0.55;
  pa.add(paBox);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3a10, emissiveIntensity: 0.9, roughness: 0.3 }));
  beacon.position.y = 3.78;
  pa.add(beacon);
  pa.position.set(2.15, 0, -3.7);
  setShadow(pa, true, false);
  props.add(pa);

  // ---------- 응시자 대기석 (v3.1: 천막·기둥·현수막 제거 — 벤치와 대기 응시자만 오픈 에어로 유지) ----------
  const wait = new THREE.Group();
  const wx = 3.7, wz = -7.6; // 대기석 중심 (출발선 바로 옆 — 시작·주행 화면 모두에 보이게)
  // 벤치 (뒤쪽)
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x265a9e, roughness: 0.6, metalness: 0.15 });
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.09, 0.48), benchMat);
  benchSeat.position.set(0, 0.46, -1.35);
  wait.add(benchSeat);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.08), benchMat);
  benchBack.position.set(0, 0.72, -1.6);
  wait.add(benchBack);
  for (const bx of [-1.35, 0, 1.35]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.44), dark);
    leg.position.set(bx, 0.225, -1.35);
    wait.add(leg);
  }
  // 대기 응시자 2명 (앉음) + 1명 (섬)
  const w1 = createPerson({ seated: true, bib: true, shirt: personMats().shirt2 });
  w1.group.position.set(-0.75, 0, -1.32);
  wait.add(w1.group);
  const w2 = createPerson({ seated: true, bib: true, shirt: personMats().shirt3 });
  w2.group.position.set(0.65, 0, -1.32);
  wait.add(w2.group);
  const w3 = createPerson({ bib: true, shirt: personMats().shirt, cap: false });
  w3.group.position.set(-1.35, 0, 0.55);
  w3.group.rotation.y = 0.5;
  wait.add(w3.group);
  const w4 = createPerson({ bib: true, shirt: personMats().shirt3, cap: false });
  w4.group.position.set(1.45, 0, 0.45);
  w4.group.rotation.y = -0.4;
  wait.add(w4.group);
  wait.position.set(wx, 0, wz);
  setShadow(wait, true, false);
  props.add(wait);

  // ---------- 대기 중인 아퀼라 300S 시험 바이크 2대 ----------
  const parkSpots = [
    { x: 8.5, z: -8.6, ry: 0.32 },
    { x: 9.9, z: -10.4, ry: 0.22 },
  ];
  for (const sp of parkSpots) {
    const pb = createBike({ parked: true });
    pb.yaw.position.set(sp.x, 0, sp.z);
    pb.yaw.rotation.y = sp.ry;
    pb.lean.rotation.z = 0.09;
    if (pb.rider) pb.rider.visible = false;
    props.add(pb.yaw);
  }

  return {
    examiners,
    update(dt, info) {
      for (const ex of examiners) {
        const t = info.t + ex.phase;
        // 고개 끄덕(호흡) + 응시자 추적
        const dx = info.bx - ex.baseX;
        const dz = (-info.bd) - ex.baseZ;
        const dist = Math.hypot(dx, dz);
        let target = Math.atan2(dx, dz) - ex.group.rotation.y;
        target = Math.atan2(Math.sin(target), Math.cos(target));
        target = Math.max(-0.8, Math.min(0.8, target));
        const attn = Math.max(0, 1 - dist / 42);
        const idle = Math.sin(t * 0.42) * 0.25 * (1 - attn);
        ex.headYaw += ((target * (0.25 + 0.75 * attn) + idle) - ex.headYaw) * Math.min(1, dt * 3);
        ex.head.rotation.y = ex.headYaw;
        ex.head.rotation.x = Math.sin(t * 1.7) * 0.02;
        // 감독관 제스처 (감점 표시 / 합격 고개 끄덕임)
        if (ex.gest > 0) {
          ex.gest = Math.max(0, ex.gest - dt * 1.4);
          const k = Math.sin(Math.min(1, 1 - ex.gest) * Math.PI);
          ex.armR.rotation.x = -0.65 * k;
          ex.head.rotation.x += 0.26 * k;
        } else if (ex.armR.rotation.x !== 0) {
          ex.armR.rotation.x += (0 - ex.armR.rotation.x) * Math.min(1, dt * 6);
        }
        ex.torso.scale.y = 1 + Math.sin(t * 1.9) * 0.012;
      }
      // PA 경광등 점멸
      beacon.material.emissiveIntensity = 0.6 + Math.sin(info.t * 4) * 0.35;
    },
    react(kind) {
      if (kind === 'penalty') {
        examiners[1].gest = 1;
        examiners[0].gest = Math.max(examiners[0].gest, 0.5);
      } else if (kind === 'pass' || kind === 'fail' || kind === 'finish') {
        examiners[0].gest = 1;
        if (kind !== 'fail') examiners[1].gest = 1;
      }
    },
    beacon,
  };
}

// ---------- 건물/전광판/울타리/나무 + 원경 ----------
function buildBackground(scene, scoreboard) {
  const group = new THREE.Group();

  const bw = 34, bh = 9.5, bd = 10;
  const frontTex = makeBuildingTexture();
  const sideTex = makeBuildingSideTexture();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2dfd7, roughness: 0.85, envMapIntensity: 0.4 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa7abb1, roughness: 0.9, metalness: 0.1 });
  const bMats = [
    new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.85, envMapIntensity: 0.4 }),
    new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.85, envMapIntensity: 0.4 }),
    roofMat,
    wallMat,
    new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.8, envMapIntensity: 0.45 }),
    wallMat,
  ];
  const building = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMats);
  building.position.set(-6, bh / 2, -88 - bd / 2);
  building.castShadow = true;
  building.receiveShadow = true;
  group.add(building);

  // 콘크리트 기단 (건물 앞)
  const plinthTex = makeConcreteTexture(4);
  plinthTex.repeat.set(8, 1);
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.7, 0.55, bd + 0.7),
    new THREE.MeshStandardMaterial({ map: plinthTex, color: 0xbdb9b0, roughness: 0.9 })
  );
  plinth.position.set(-6, 0.275, -88 - bd / 2);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  // 실제 반사 유리 창문 (외벽 텍스처 위에 겹침)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x274f7c, roughness: 0.05, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.9,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.35, metalness: 0.55, envMapIntensity: 0.8 });
  const rects = buildingWindowRects();
  const planeGeoCache = new Map();
  const getPlane = (w, h) => {
    const k = `${w.toFixed(2)}x${h.toFixed(2)}`;
    if (!planeGeoCache.has(k)) planeGeoCache.set(k, new THREE.PlaneGeometry(w, h));
    return planeGeoCache.get(k);
  };
  for (const r of rects) {
    const pane = new THREE.Mesh(getPlane(r.w - 0.12, r.h - 0.12), glassMat);
    pane.position.set(-6 + r.x, r.y, -87.94);
    group.add(pane);
    // 세로 창틀 칸막이
    const vbar = new THREE.Mesh(new THREE.BoxGeometry(0.05, r.h - 0.08, 0.05), frameMat);
    vbar.position.set(-6 + r.x, r.y, -87.9);
    group.add(vbar);
    if (r.row === 'ground') {
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.1, 0.05, 0.05), frameMat);
      hbar.position.set(-6 + r.x, r.y + r.h * 0.22, -87.9);
      group.add(hbar);
    }
  }

  // 중앙 출입구 유리문 + 손잡이
  const doorGlassL = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 2.55), glassMat);
  doorGlassL.position.set(-6 - 0.74, 1.46, -87.9);
  group.add(doorGlassL);
  const doorGlassR = doorGlassL.clone();
  doorGlassR.position.x = -6 + 0.74;
  group.add(doorGlassR);
  const doorFrameM = new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.45, metalness: 0.5 });
  for (const fx of [-6 - 1.5, -6, -6 + 1.5]) {
    const fm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.7, 0.12), doorFrameM);
    fm.position.set(fx, 1.55, -87.88);
    group.add(fm);
  }
  const doorTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 0.12), doorFrameM);
  doorTop.position.set(-6, 2.92, -87.88);
  group.add(doorTop);
  for (const hx of [-6 - 0.13, -6 + 0.13]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0xdde2e8, roughness: 0.15, metalness: 0.95 }));
    handle.position.set(hx, 1.32, -87.8);
    group.add(handle);
  }

  // 차양(출입구 캐노피) + 지지 기둥 + 계단
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1d4e92, roughness: 0.5, metalness: 0.25 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.24, 2.9), canopyMat);
  canopy.position.set(-6, 4.35, -86.85);
  canopy.castShadow = true;
  group.add(canopy);
  const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.34, 0.16), new THREE.MeshStandardMaterial({ color: 0xf0f2f5, roughness: 0.5 }));
  canopyEdge.position.set(-6, 4.33, -85.42);
  group.add(canopyEdge);
  for (const px of [-6 - 3.85, -6 + 3.85]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 10), new THREE.MeshStandardMaterial({ color: 0xcfd5dc, roughness: 0.22, metalness: 0.9 }));
    post.position.set(px, 2.1, -85.55);
    post.castShadow = true;
    group.add(post);
  }
  const steps = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 1.5), new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.9 }));
  steps.position.set(-6, 0.09, -86.9);
  steps.receiveShadow = true;
  group.add(steps);
  const steps2 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 1.0), new THREE.MeshStandardMaterial({ color: 0xa9a69e, roughness: 0.9 }));
  steps2.position.set(-6, 0.2, -87.4);
  steps2.receiveShadow = true;
  group.add(steps2);

  // 옥상 난간 + 물탱크 + 에어컨 실외기들 + 안테나
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xd4d1c9, roughness: 0.9 });
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.4, 0.42, bd + 0.4), parapetMat);
  parapet.position.set(-6, bh + 0.21, -88 - bd / 2);
  parapet.castShadow = true;
  group.add(parapet);
  const tankMatR = new THREE.MeshStandardMaterial({ color: 0xc0c6cc, roughness: 0.35, metalness: 0.7, envMapIntensity: 1.0 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.1, 20), tankMatR);
  tank.position.set(-18.5, bh + 1.55, -95);
  tank.castShadow = true;
  group.add(tank);
  const tankTop = new THREE.Mesh(new THREE.ConeGeometry(1.58, 0.5, 20), tankMatR);
  tankTop.position.set(-18.5, bh + 2.85, -95);
  group.add(tankTop);
  for (const [lx, lz] of [[-19.5, -94.2], [-17.5, -94.2], [-19.5, -95.8], [-17.5, -95.8]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), tankMatR);
    leg.position.set(lx, bh + 0.55, lz);
    group.add(leg);
  }
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd3d7db, roughness: 0.55, metalness: 0.25 });
  const acDark = new THREE.MeshStandardMaterial({ color: 0x30363e, roughness: 0.6, metalness: 0.3 });
  const acFanMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.4, metalness: 0.5 });
  for (const ax of [-11.5, -4.5, 1.5]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 1.6), acMat);
    ac.position.set(ax, bh + 0.42 + 0.58, -94.5);
    ac.castShadow = true;
    group.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 18), acDark);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(ax, bh + 1.0, -93.68);
    group.add(fan);
    const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 8, 22), acFanMat);
    fanRing.position.set(ax, bh + 1.0, -93.65);
    group.add(fanRing);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 3.0, 8), acDark);
  antenna.position.set(6.5, bh + 1.8, -93);
  group.add(antenna);

  // 입구 볼라드 (크롬 + 노란 반사띠)
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xd6dbe1, roughness: 0.2, metalness: 0.9, envMapIntensity: 1.2 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.5 });
  for (const bx of [-10.6, -9.4, -2.6, -1.4]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.78, 12), bollardMat);
    b.position.set(bx, 0.39, -86.3);
    b.castShadow = true;
    group.add(b);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 12), bandMat);
    band.position.set(bx, 0.62, -86.3);
    group.add(band);
  }

  // 가로등 (야드 오른쪽 가장자리 + 건물 앞)
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.0 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff3d0, emissiveIntensity: 0.5, roughness: 0.4 });
  const addLamp = (x, z, dir = -1) => {
    const l = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 10), lampPoleMat);
    pole.position.y = 2.7;
    pole.castShadow = true;
    l.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.07), lampPoleMat);
    arm.position.set(dir * 0.5, 5.32, 0);
    l.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.26), lampPoleMat);
    head.position.set(dir * 1.0, 5.26, 0);
    l.add(head);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.2), lampHeadMat);
    lens.position.set(dir * 1.0, 5.19, 0);
    l.add(lens);
    l.position.set(x, 0, z);
    group.add(l);
  };
  addLamp(12.6, -12, -1);
  addLamp(12.6, -34, -1);
  addLamp(12.6, -56, -1);
  addLamp(12.6, -78, -1);
  addLamp(-24.2, -14, 1);
  addLamp(-24.2, -58, 1);
  addLamp(-13, -85.5, 0);
  addLamp(1, -85.5, 0);

  // 여분 주황 콘 더미 (건물 앞 오른쪽)
  for (let i = 0; i < 4; i++) {
    const c = makeSmallCone(0.52);
    c.position.set(3.4, i * 0.2, -85.6);
    c.scale.setScalar(1 - i * 0.06);
    group.add(c);
  }
  for (const [cx, cz, rz] of [[4.3, -85.3, 1.45], [2.6, -85.0, -1.4]]) {
    const c = makeSmallCone(0.52);
    c.position.set(cx, 0.16, cz);
    c.rotation.z = rz;
    group.add(c);
  }

  // 옥상 전광판(점수)
  const sbGroup = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.5, metalness: 0.4 }));
  frame.position.y = 1.95;
  frame.castShadow = true;
  sbGroup.add(frame);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(10.9, 3.4),
    new THREE.MeshBasicMaterial({ map: scoreboard.texture, toneMapped: false })
  );
  screen.position.set(0, 1.95, 0.27);
  sbGroup.add(screen);
  for (const px of [-4.6, 4.6]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.5, roughness: 0.5 }));
    pole.position.set(px, -0.5, 0);
    sbGroup.add(pole);
  }
  sbGroup.position.set(-6, bh + 0.45, -89.2);
  group.add(sbGroup);

  // 철조망 울타리 (v3: 굵은 포스트 + 캡 + 상단 레일)
  const fenceTex = makeChainLinkTexture(4);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x66717c, roughness: 0.38, metalness: 0.75, envMapIntensity: 1.0 });
  const fenceH = 2.15;
  const addFenceRun = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, fenceH + 0.15, 10), postMat);
      post.position.set(x1 + dx * t, (fenceH + 0.15) / 2, z1 + dz * t);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), postMat);
      cap.position.set(x1 + dx * t, fenceH + 0.16, z1 + dz * t);
      group.add(cap);
    }
    const tex = fenceTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(len / 2.0, fenceH / 2.0);
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.45, color: 0xe4ebf1, envMapIntensity: 0.7 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), mat);
    mesh.position.set((x1 + x2) / 2, fenceH / 2, (z1 + z2) / 2);
    mesh.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    group.add(mesh);
    for (const yy of [fenceH - 0.04, fenceH * 0.52]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, len, 8), postMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      pipe.position.set((x1 + x2) / 2, yy, (z1 + z2) / 2);
      group.add(pipe);
    }
  };
  addFenceRun(YARD.x0 - 0.3, D2Z(YARD.d0), YARD.x0 - 0.3, D2Z(YARD.d1) + 4);
  addFenceRun(YARD.x1 + 0.3, D2Z(YARD.d0), YARD.x1 + 0.3, D2Z(YARD.d1) + 4);
  addFenceRun(YARD.x0 - 0.3, D2Z(YARD.d0), YARD.x1 + 0.3, D2Z(YARD.d0));
  addFenceRun(YARD.x0 - 0.3, -87.4, -23.2, -87.4);
  addFenceRun(11.2, -87.4, YARD.x1 + 0.3, -87.4);

  // 현수막(바즐모)
  const bannerTex = makeBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.8, side: THREE.DoubleSide });
  const banner1 = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.68), bannerMat);
  banner1.position.set(YARD.x1 - 0.1, 1.35, -6);
  banner1.rotation.y = -Math.PI / 2;
  group.add(banner1);
  const banner2 = banner1.clone();
  banner2.position.set(YARD.x0 + 0.1, 1.35, -10);
  banner2.rotation.y = Math.PI / 2;
  group.add(banner2);

  // v2: 펜스·건물 광고 현수막 10종
  const adTex = AD_BANNERS.map((spec) => makeAdBannerTexture(spec));
  const adMat = adTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.35 }));
  const addFenceBanner = (specIdx, side, d, w = 5.6, h = 1.34, y = 1.24) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adMat[specIdx]);
    if (side === 'right') {
      m.position.set(YARD.x1 - 0.34, y, D2Z(d));
      m.rotation.y = -Math.PI / 2;
    } else {
      m.position.set(YARD.x0 + 0.34, y, D2Z(d));
      m.rotation.y = Math.PI / 2;
    }
    group.add(m);
    for (const dy of [h / 2, -h / 2]) {
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, w), new THREE.MeshStandardMaterial({ color: 0x3b424b, roughness: 0.7 }));
      rope.position.set(m.position.x, y + dy, D2Z(d));
      group.add(rope);
    }
  };
  addFenceBanner(0, 'right', 16);
  addFenceBanner(2, 'right', 23.5);
  addFenceBanner(4, 'right', 38);
  addFenceBanner(7, 'right', 45.5);
  addFenceBanner(5, 'right', 53);
  addFenceBanner(1, 'right', 66.5);
  addFenceBanner(8, 'right', 74);
  addFenceBanner(3, 'left', 17.5);
  addFenceBanner(6, 'left', 27);
  addFenceBanner(9, 'left', 35);
  addFenceBanner(1, 'left', 43);
  addFenceBanner(2, 'left', 59);
  addFenceBanner(5, 'left', 67);
  addFenceBanner(4, 'left', 75);
  const addWallBanner = (specIdx, x, y, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adMat[specIdx]);
    m.position.set(x, y, -87.9);
    group.add(m);
  };
  addWallBanner(0, -16.0, 4.02, 9.2, 1.08);
  addWallBanner(5, -6.2, 4.02, 9.2, 1.08);
  addWallBanner(4, 3.6, 4.02, 9.2, 1.08);
  const addBillboard = (specIdx, x, d, w = 7.2, h = 1.8, y = 3.5) => {
    const gAd = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adMat[specIdx]);
    board.position.y = y;
    gAd.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.12), new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.7, metalness: 0.3 }));
    back.position.set(0, y, -0.08);
    gAd.add(back);
    for (const px of [-w * 0.34, w * 0.34]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, y, 10), new THREE.MeshStandardMaterial({ color: 0x4a525c, roughness: 0.5, metalness: 0.5 }));
      pole.position.set(px, y / 2, -0.1);
      gAd.add(pole);
    }
    gAd.position.set(x, 0, D2Z(d));
    gAd.rotation.y = x > 0 ? -Math.PI / 2 + 0.28 : Math.PI / 2 - 0.28;
    group.add(gAd);
  };
  addBillboard(3, YARD.x1 + 5.2, 30);
  addBillboard(6, YARD.x1 + 5.2, 64);
  addBillboard(1, YARD.x0 - 5.4, 48);
  addBillboard(2, YARD.x0 - 5.4, 12);
  addBillboard(7, YARD.x0 - 5.4, 71);
  addBillboard(8, YARD.x1 + 5.2, 84);

  // ---------- v3: 여러 겹 잎 뭉치 나무 (5~7겹 × 3가지 초록 + 나무결 줄기) ----------
  const rnd = (() => { let s = 20261228; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 64; barkCanvas.height = 128;
  {
    const bctx = barkCanvas.getContext('2d');
    bctx.fillStyle = '#4b3827'; bctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 64, y = rnd() * 128, h = 4 + rnd() * 16;
      bctx.fillStyle = rnd() < 0.5 ? 'rgba(30,22,14,0.5)' : 'rgba(110,88,62,0.35)';
      bctx.fillRect(x, y, 1.5 + rnd() * 2, h);
    }
  }
  const barkTex = new THREE.CanvasTexture(barkCanvas);
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.colorSpace = THREE.SRGBColorSpace;
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x9a7c5c, roughness: 0.95 });
  const leafCols = [0x3b7a37, 0x4a8c40, 0x5c9e4b, 0x6aa955, 0x2f6a30];
  const leafMats = leafCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, envMapIntensity: 0.35 }));
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 1, 9);
  const addTree = (x, z, s = 1) => {
    const t = new THREE.Group();
    const h = (2.7 + rnd() * 1.7) * s;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.set(s * 1.1, h, s * 1.1);
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    t.add(trunk);
    // 뿌리 근처 줄기 갈라짐
    for (let b = 0; b < 2; b++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.09 * s, 1.0 * s, 6), trunkMat);
      br.position.set((rnd() - 0.5) * 0.5 * s, h * 0.8, (rnd() - 0.5) * 0.4 * s);
      br.rotation.z = (rnd() - 0.5) * 0.9;
      br.rotation.x = (rnd() - 0.5) * 0.7;
      t.add(br);
    }
    const puffs = 5 + Math.floor(rnd() * 3);
    const crownR = (1.35 + rnd() * 0.7) * s;
    const baseMat = Math.floor(rnd() * leafMats.length);
    for (let i = 0; i < puffs; i++) {
      const ang = (i / puffs) * Math.PI * 2 + rnd() * 0.8;
      const ring = i === 0 ? 0 : (0.35 + rnd() * 0.55) * crownR;
      const rr = (i === 0 ? 1.05 : 0.62 + rnd() * 0.42) * crownR * (i === 0 ? 1.0 : 0.85);
      const leaf = new THREE.Mesh(puffGeo, leafMats[(baseMat + i % 3) % leafMats.length]);
      leaf.scale.set(rr, rr * (0.78 + rnd() * 0.28), rr);
      leaf.position.set(Math.cos(ang) * ring, h + (i === 0 ? 0.95 : 0.35 + rnd() * 0.85) * s, Math.sin(ang) * ring);
      leaf.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      leaf.castShadow = true;
      t.add(leaf);
    }
    t.position.set(x, 0, z);
    group.add(t);
  };
  for (let z = 10; z > -86; z -= 6.4) {
    addTree(YARD.x0 - 3.4 - rnd() * 2.4, z + (rnd() - 0.5) * 2.2, 0.9 + rnd() * 0.55);
    addTree(YARD.x1 + 3.6 + rnd() * 2.6, z + (rnd() - 0.5) * 2.2, 0.9 + rnd() * 0.55);
  }
  for (let x = YARD.x0 - 4; x <= YARD.x1 + 4; x += 5.6) {
    addTree(x + (rnd() - 0.5) * 2, -103 - rnd() * 5, 1.15 + rnd() * 0.6);
  }
  addTree(-26.5, -91, 1.5);
  addTree(14.5, -91, 1.5);
  addTree(-27.5, 4, 1.2);
  addTree(15.5, 6, 1.2);

  // ---------- v3: 원경 — 완만한 언덕 + 도시 스카이라인 (빈 허공 방지) ----------
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x6f8f78, roughness: 1.0 });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x7c9b8a, roughness: 1.0 });
  const hillGeo = new THREE.SphereGeometry(1, 20, 12);
  const hills = [
    [-160, -250, 150, 34, 0], [-40, -285, 190, 40, 1], [90, -262, 160, 36, 0], [210, -290, 180, 44, 1],
    [-260, -120, 130, 30, 1], [240, -130, 130, 32, 0], [0, -330, 260, 46, 1],
  ];
  for (const [hx, hz, hw, hh, mi] of hills) {
    const hm = new THREE.Mesh(hillGeo, mi ? hillMat2 : hillMat);
    hm.scale.set(hw, hh, hw * 0.55);
    hm.position.set(hx, -hh * 0.42, hz);
    group.add(hm);
  }
  const skyMat1 = new THREE.MeshStandardMaterial({ color: 0x9db3c8, roughness: 0.9 });
  const skyMat2 = new THREE.MeshStandardMaterial({ color: 0xb3c5d6, roughness: 0.9 });
  const skyline = [];
  for (let i = 0; i < 26; i++) {
    const sx = -240 + i * 19 + (rnd() - 0.5) * 10;
    const sz = -190 - rnd() * 70;
    const sw = 8 + rnd() * 12, sh = 8 + rnd() * 26, sd = 8 + rnd() * 10;
    const blk = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), rnd() < 0.5 ? skyMat1 : skyMat2);
    blk.position.set(sx, sh / 2, sz);
    group.add(blk);
    skyline.push(blk);
  }
  // 야드 뒤편 먼 쪽 건물 몇 채 (왼쪽·오른쪽 빈 공간 채우기)
  for (const [bx, bz, bw2, bh2, bd2, c] of [
    [-52, -70, 16, 13, 14, 0xc9ccd0], [-70, -40, 20, 10, 16, 0xb9c2ca], [40, -70, 18, 12, 14, 0xc2c9cf],
    [52, -28, 14, 9, 16, 0xb5bec7], [-46, 20, 14, 8, 14, 0xbec5cc], [42, 18, 16, 10, 16, 0xc6ccd2],
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw2, bh2, bd2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    b.position.set(bx, bh2 / 2, bz);
    group.add(b);
  }

  // ---------- 시험감독관 · 관리부스 · 대기석 · PA · 정박 바이크 ----------
  const props = buildExamProps(group);

  scene.add(group);
  return { props };
}

// ---------- v3: 아퀼라 300S(GV300S) 스타일 계기판 (라운드 포드, 512²) ----------
function makeSpeedo() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let last = '';
  const draw = (kmh) => {
    const k = Math.max(0, Math.min(99, Math.round(Number(kmh) || 0)));
    const gear = k <= 0 ? 'N' : '1';
    const key = k + '|' + gear;
    if (key === last) return;
    last = key;
    const cx = 256, cy = 256;
    const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 252);
    bg.addColorStop(0, '#1b2129');
    bg.addColorStop(0.75, '#0c1016');
    bg.addColorStop(1, '#04060a');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx, cy, 252, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d4856'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 242, 0, Math.PI * 2); ctx.stroke();

    // RPM 아크 (135°~405°, 레드라인 10,000)
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.arc(cx, cy, 200, a0, a1); ctx.stroke();
    // 레드라인 구간
    ctx.strokeStyle = '#5a1f1c'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.arc(cx, cy, 200, a0 + (a1 - a0) * (9 / 11), a1); ctx.stroke();
    // 눈금 0..11
    ctx.lineCap = 'butt';
    for (let i = 0; i <= 11; i++) {
      const a = a0 + (a1 - a0) * (i / 11);
      const r1 = 182, r2 = i % 2 === 0 ? 158 : 168;
      ctx.strokeStyle = i >= 9 ? '#ff5340' : '#d5dde7';
      ctx.lineWidth = i % 2 === 0 ? 5 : 3;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
      if (i % 2 === 0) {
        ctx.fillStyle = i >= 9 ? '#ff6a55' : '#9fb0c4';
        ctx.font = `700 20px ${KFONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(i), cx + Math.cos(a) * 134, cy + Math.sin(a) * 134);
      }
    }
    // 현재 RPM 아크
    const rpm = Math.min(11, 1.2 + k * 0.62);
    const aAct = a0 + (a1 - a0) * (rpm / 11);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rpm > 9 ? '#ff5340' : '#ff9a2c';
    ctx.lineWidth = 15;
    ctx.beginPath(); ctx.arc(cx, cy, 200, a0, aAct); ctx.stroke();
    ctx.lineCap = 'butt';

    // 속도 (가운데)
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 130px ${KFONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(k), cx, cy + 6);
    ctx.fillStyle = '#9fb6d1';
    ctx.font = `800 30px ${KFONT}`;
    ctx.fillText('km/h', cx, cy + 90);

    // 기어 (N / 1)
    ctx.fillStyle = '#0f2a52';
    ctx.strokeStyle = '#4d7ab0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(cx - 34, cy + 122, 68, 48, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = gear === 'N' ? '#5cf08a' : '#ffd54a';
    ctx.font = `900 36px ${KFONT}`;
    ctx.fillText(gear, cx, cy + 147);

    // 방향지시등 화살표 (좌/우 녹색)
    ctx.fillStyle = '#3ddc74';
    ctx.beginPath();
    ctx.moveTo(cx - 150, cy - 120); ctx.lineTo(cx - 128, cy - 138); ctx.lineTo(cx - 128, cy - 128);
    ctx.lineTo(cx - 108, cy - 128); ctx.lineTo(cx - 108, cy - 112); ctx.lineTo(cx - 128, cy - 112); ctx.lineTo(cx - 128, cy - 102); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 150, cy - 120); ctx.lineTo(cx + 128, cy - 138); ctx.lineTo(cx + 128, cy - 128);
    ctx.lineTo(cx + 108, cy - 128); ctx.lineTo(cx + 108, cy - 112); ctx.lineTo(cx + 128, cy - 112); ctx.lineTo(cx + 128, cy - 102); ctx.closePath(); ctx.fill();

    // 시계 + 주행거리
    ctx.fillStyle = '#93a8bf';
    ctx.font = `700 22px ${KFONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('12:48', cx, cy - 128);
    ctx.font = `700 18px ${KFONT}`;
    ctx.fillText('ODO 01234 km', cx, cy + 200);

    // 연료 게이지 (오른쪽) / 수온 게이지 (왼쪽)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb6d1'; ctx.font = `800 20px ${KFONT}`;
    ctx.fillText('F', cx + 112, cy + 190);
    ctx.fillStyle = '#26313f'; ctx.fillRect(cx + 130, cy + 180, 62, 13);
    ctx.fillStyle = '#ffb02e'; ctx.fillRect(cx + 130, cy + 180, 48, 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fb6d1';
    ctx.fillText('T', cx - 112, cy + 190);
    ctx.fillStyle = '#26313f'; ctx.fillRect(cx - 192, cy + 180, 62, 13);
    ctx.fillStyle = '#4da3ff'; ctx.fillRect(cx - 192, cy + 180, 32, 13);

    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, set: draw };
}

// ---------- v3: 아퀼라 300S(GV300S) 스타일 시험용 모터사이클 + 응시자 ----------
export function createBike(opts = {}) {
  const parked = !!opts.parked;
  const yaw = new THREE.Group();
  const lean = new THREE.Group();
  yaw.add(lean);

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const M = {
    tire: std({ color: 0x0f1012, roughness: 0.95 }),
    rim: std({ color: 0x131519, roughness: 0.34, metalness: 0.82, envMapIntensity: 1.0 }),
    alloy: std({ color: 0x9aa2ad, roughness: 0.28, metalness: 0.9 }),
    chrome: std({ color: 0xe9ecf1, roughness: 0.06, metalness: 1.0, envMapIntensity: 1.8 }),
    brushed: std({ color: 0xa6adb7, roughness: 0.36, metalness: 0.88 }),
    darkSilver: std({ color: 0x4e5661, roughness: 0.42, metalness: 0.82 }),
    darkMetal: std({ color: 0x22252b, roughness: 0.44, metalness: 0.68 }),
    black: std({ color: 0x101114, roughness: 0.52, metalness: 0.25 }),
    matte: std({ color: 0x16181c, roughness: 0.9, metalness: 0.05 }),
    tank: phys({ color: 0x121419, roughness: 0.32, metalness: 0.5, clearcoat: 0.85, clearcoatRoughness: 0.1, envMapIntensity: 1.3 }),
    fender: phys({ color: 0x101216, roughness: 0.46, metalness: 0.35, clearcoat: 0.45, clearcoatRoughness: 0.25, envMapIntensity: 1.05 }),
    gloss: phys({ color: 0x0b0c0f, roughness: 0.12, metalness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.4 }),
    leather: std({ color: 0x1b1917, roughness: 0.66 }),
    rubber: std({ color: 0x0d0e10, roughness: 0.92 }),
    jacket: std({ color: 0x2a3546, roughness: 0.8 }),
    pants: std({ color: 0x202631, roughness: 0.85 }),
    boot: std({ color: 0x121418, roughness: 0.66 }),
    helmet: phys({ color: 0xf2f4f7, roughness: 0.2, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.3 }),
    visor: phys({ color: 0x07090c, roughness: 0.04, metalness: 0.65, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
    skin: std({ color: 0xd8a886, roughness: 0.8 }),
    light: std({ color: 0xfff7e4, emissive: 0xfff0c4, emissiveIntensity: 0.95, roughness: 0.25 }),
    halo: new THREE.MeshBasicMaterial({ color: 0xeef8ff, toneMapped: false }),
    amber: std({ color: 0xff9a1f, emissive: 0xff7a00, emissiveIntensity: 0.75, roughness: 0.35 }),
    tail: std({ color: 0xd8232a, emissive: 0xc11a20, emissiveIntensity: 0.7, roughness: 0.3 }),
    vest: std({ color: 0xff7a00, emissive: 0x4a1e00, emissiveIntensity: 0.2, roughness: 0.65 }),
    spring: std({ color: 0x15171b, roughness: 0.62, metalness: 0.25, envMapIntensity: 0.25 }),
  };

  const WHEEL_R = 0.305;

  // ---------- 바퀴 (검정 멀티스포크 알로이 + 브레이크 디스크/캘리퍼 + 뚱뚱한 보버 타이어) ----------
  const makeWheel = (isFront) => {
    const w = new THREE.Group();
    const ringR = isFront ? 0.225 : 0.228;
    const tubeR = isFront ? 0.078 : 0.085; // 앞 120/80-16, 뒤 150/80-15
    const tire = new THREE.Mesh(new THREE.TorusGeometry(ringR, tubeR, 16, 36), M.tire);
    tire.rotation.y = Math.PI / 2;
    w.add(tire);
    // 타이어 옆면(사이드월) 링
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.TorusGeometry(ringR + tubeR * 0.42, 0.008, 6, 32), std({ color: 0x1c1e22, roughness: 0.8 }));
      sw.rotation.y = Math.PI / 2;
      sw.position.x = sx * tubeR * 0.72;
      w.add(sw);
    }
    const rimR = ringR - tubeR * 0.62;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.03, 10, 30), M.rim);
    rim.rotation.y = Math.PI / 2;
    w.add(rim);
    const rimInner = new THREE.Mesh(new THREE.TorusGeometry(rimR - 0.045, 0.018, 8, 26), M.rim);
    rimInner.rotation.y = Math.PI / 2;
    w.add(rimInner);
    // 멀티스포크 (10개 — 검정 알로이)
    const nSp = isFront ? 10 : 12;
    for (let i = 0; i < nSp; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(isFront ? 0.04 : 0.06, rimR * 1.9, 0.032), M.rim);
      sp.rotation.x = (i / nSp) * Math.PI;
      w.add(sp);
    }
    // 허브
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, isFront ? 0.13 : 0.16, 14), M.darkMetal);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    // 브레이크 디스크 (앞 270mm·뒤 250mm — 4P/2P 실루엣)
    const discR = isFront ? 0.128 : 0.118;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, 0.012, 26), M.brushed);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = 0.058;
    w.add(disc);
    // 디스크 구멍 표현 (작은 다크 링)
    const discIn = new THREE.Mesh(new THREE.CylinderGeometry(discR * 0.42, discR * 0.42, 0.015, 18), M.darkMetal);
    discIn.rotation.z = Math.PI / 2;
    discIn.position.x = 0.058;
    w.add(discIn);
    // 캘리퍼
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.085, 0.14), isFront ? M.darkSilver : M.black);
    cal.position.set(0.066, 0.06, -0.075);
    cal.rotation.x = 0.7;
    w.add(cal);
    return w;
  };

  // ======================================================================
  //                 앞부분 (조향 그룹 — 헤드튜브 피벗)
  // ======================================================================
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.88, 0.50);
  lean.add(steerGroup);
  const FA = { y: WHEEL_R - 0.88, z: 0.71 - 0.50 }; // 앞바퀴 축 (로컬) y=-0.575, z=0.21

  const frontWheel = makeWheel(true);
  frontWheel.position.set(0, FA.y, FA.z);
  steerGroup.add(frontWheel);

  // 35mm 업라이트 포크 + 검정 고무 포크 부츠(개이터)
  const forkTop = { y: 0.17, z: 0.0 };
  const forkBootEnd = { y: -0.12, z: 0.075 };
  for (const sx of [-0.085, 0.085]) {
    // 상부(부츠 안쪽) 포크 — v3.1: 35mm 포크에 맞게 슬림화(1인칭 시야 통로)
    rod(steerGroup, sx, forkTop.y, forkTop.z, sx, forkBootEnd.y, forkBootEnd.z, 0.018, M.black, 10);
    // 포크 부츠 — 주름 고무 링 6겹
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const yy = forkTop.y + (forkBootEnd.y - forkTop.y) * t * 0.95;
      const zz = forkTop.z + (forkBootEnd.z - forkTop.z) * t * 0.95;
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.036, 12), M.rubber);
      boot.position.set(sx, yy, zz);
      boot.rotation.x = Math.atan2(forkBootEnd.z - forkTop.z, -(forkBootEnd.y - forkTop.y));
      steerGroup.add(boot);
    }
    // 하부 크롬 슬라이더 → 앞축
    rod(steerGroup, sx, forkBootEnd.y, forkBootEnd.z, sx, FA.y, FA.z, 0.021, M.chrome, 12);
    // 포크 캡
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 10), M.brushed);
    cap.position.set(sx, forkTop.y + 0.015, forkTop.z);
    steerGroup.add(cap);
  }
  // v3.1: 트리플 클램프 폭을 줄여 1인칭 시야 통로 확보
  for (const [cy, cz] of [[0.165, 0.0], [0.105, 0.022]]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.03, 0.075), M.darkMetal);
    clamp.position.set(0, cy, cz);
    steerGroup.add(clamp);
  }
  const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 12), M.chrome);
  stemNut.position.set(0, 0.19, 0.0);
  steerGroup.add(stemNut);

  // 앞 보버 펜더 (v3.1: 타이어 폭에 맞게 넓히고 앞쪽으로 감싸 1인칭에서 윗면·앞코가 또렷이 보이게)
  const fenderMatFront = phys({ color: 0x8f98a6, roughness: 0.16, metalness: 0.92, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.7 });
  const ffender = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.046, 12, 32, 2.55), fenderMatFront);
  ffender.rotation.y = Math.PI / 2;
  ffender.rotation.z = 0.42;
  ffender.scale.x = 1.7;
  ffender.position.set(0, FA.y, FA.z);
  ffender.castShadow = true;
  steerGroup.add(ffender);
  // 펜더 스테이
  for (const sx of [-0.07, 0.07]) {
    rod(steerGroup, sx, FA.y + 0.05, FA.z - 0.10, sx, FA.y + 0.27, FA.z - 0.10, 0.008, M.darkMetal, 6);
  }

  // ---------- 라운드 클래식 헤드라이트 (블랙 버킷 + 크롬 베젤 + 할로 LED) ----------
  // v3.1: 1인칭에서 헤드라이트 아래로 앞 펜더·타이어 윗면이 보이도록 살짝 올리고 뒤로 붙임
  const hl = new THREE.Group();
  hl.position.set(0, 0.115, 0.165);
  // v3.1: 1인칭에서 헤드라이트 아래로 앞 펜더·타이어 윗면이 보이도록 클래식 17cm 램프로 줄이고 살짝 올림
  const hlBucket = new THREE.Mesh(new THREE.SphereGeometry(0.086, 22, 16), M.gloss);
  hlBucket.scale.set(1, 1, 1.18);
  hlBucket.position.z = -0.02;
  hl.add(hlBucket);
  const hlBezel = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 12, 36), M.chrome);
  hlBezel.position.z = 0.082;
  hl.add(hlBezel);
  const hlLens = new THREE.Mesh(new THREE.CircleGeometry(0.074, 36), M.light);
  hlLens.position.z = 0.08;
  hl.add(hlLens);
  const hlHalo = new THREE.Mesh(new THREE.RingGeometry(0.056, 0.07, 36), M.halo);
  hlHalo.position.z = 0.083;
  hl.add(hlHalo);
  const hlCore = new THREE.Mesh(new THREE.CircleGeometry(0.042, 28), M.light);
  hlCore.position.z = 0.084;
  hl.add(hlCore);
  // 헤드라이트 브래킷
  for (const sx of [-0.1, 0.1]) {
    rod(steerGroup, sx * 0.65, 0.05, 0.06, sx * 0.6, 0.03, 0.13, 0.012, M.darkMetal, 6);
  }
  steerGroup.add(hl);
  // 라운드 클래식 방향지시등 (앰버 볼 — 헤드라이트 양옆 아래)
  for (const sx of [-1, 1]) {
    rod(steerGroup, sx * 0.12, 0.01, 0.05, sx * 0.175, -0.045, 0.15, 0.008, M.chrome, 6);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), M.amber);
    bulb.position.set(sx * 0.18, -0.05, 0.165);
    steerGroup.add(bulb);
  }

  // ---------- 플랫 알루미늄 테이퍼드 핸들바 + 클래식 그립 + 레버 + 미러 + 라운드 포드 계기판 ----------
  const mirrors = [];
  const BAR = { y: 0.245, z: -0.035 };
  // 라이저
  for (const sx of [-0.055, 0.055]) {
    rod(steerGroup, sx, 0.185, 0.0, sx, BAR.y - 0.005, BAR.z, 0.019, M.darkMetal, 10);
  }
  const barClamp = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.034, 0.055), M.darkMetal);
  barClamp.position.set(0, BAR.y + 0.005, BAR.z);
  steerGroup.add(barClamp);
  // 테이퍼드 바 (가운데 굵고 끝으로 갈수록 가늘게)
  rod(steerGroup, -0.12, BAR.y, BAR.z, 0.12, BAR.y, BAR.z, 0.017, M.black, 10);
  for (const sx of [-1, 1]) {
    rod(steerGroup, sx * 0.12, BAR.y, BAR.z, sx * 0.21, BAR.y + 0.006, BAR.z - 0.012, 0.0145, M.black, 10);
    rod(steerGroup, sx * 0.21, BAR.y + 0.006, BAR.z - 0.012, sx * 0.27, BAR.y + 0.002, BAR.z - 0.004, 0.0135, M.black, 10);
    // 클래식 배럴 그립 (굵은 고무 + 링 홈)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.029, 0.135, 14), M.rubber);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.3375, BAR.y + 0.002, BAR.z - 0.004);
    steerGroup.add(grip);
    for (const gx of [0.30, 0.3375, 0.375]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.004, 6, 16), M.rubber);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * gx, BAR.y + 0.002, BAR.z - 0.004);
      steerGroup.add(ring);
    }
    // 바엔드 웨이트
    const endW = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12), M.chrome);
    endW.rotation.z = Math.PI / 2;
    endW.position.set(sx * 0.42, BAR.y + 0.002, BAR.z - 0.004);
    steerGroup.add(endW);
    // 스위치 하우징
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, 0.06), M.black);
    sw.position.set(sx * 0.245, BAR.y, BAR.z - 0.005);
    steerGroup.add(sw);
    // 브레이크/클러치 레버 (크롬)
    rod(steerGroup, sx * 0.25, BAR.y, BAR.z + 0.03, sx * 0.395, BAR.y - 0.004, BAR.z + 0.075, 0.008, M.chrome, 8);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), M.chrome);
    ball.position.set(sx * 0.398, BAR.y - 0.004, BAR.z + 0.078);
    steerGroup.add(ball);
    // 원형 크롬 스토크 미러 (반사 유리 포함)
    rod(steerGroup, sx * 0.275, BAR.y + 0.02, BAR.z, sx * 0.34, BAR.y + 0.18, BAR.z - 0.02, 0.008, M.chrome, 8);
    const mirHead = new THREE.Group();
    mirHead.position.set(sx * 0.345, BAR.y + 0.20, BAR.z - 0.025);
    mirHead.rotation.y = Math.PI - sx * 0.16;
    mirHead.rotation.x = 0.1;
    const mirBack = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), M.gloss);
    mirBack.scale.set(1.06, 0.92, 1);
    mirBack.position.z = -0.006;
    mirBack.rotation.y = Math.PI;
    mirHead.add(mirBack);
    const mirRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.007, 10, 28), M.chrome);
    mirRim.scale.set(1.06, 0.92, 1);
    mirHead.add(mirRim);
    // v3.1: 실시간 후방 미러 — Game이 WebGLRenderTarget 텍스처를 map으로 갈아끼운다(초기값은 정적 폴백).
    const mirMat = new THREE.MeshBasicMaterial({ map: makeMirrorTexture(), toneMapped: false });
    const mirGlass = new THREE.Mesh(new THREE.CircleGeometry(0.063, 24), mirMat);
    mirGlass.scale.set(1.06, 0.92, 1);
    mirHead.add(mirGlass);
    const mirStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 6), M.darkMetal);
    mirStem.position.set(0, -0.07, -0.004);
    mirHead.add(mirStem);
    steerGroup.add(mirHead);
    mirrors.push({ side: sx, head: mirHead, glass: mirGlass, mat: mirMat });
  }

  // 라운드 클래식 계기 포드 (아날로그 RPM + LCD 속도/기어/연료/수온) — v3.1: 8.5cm 소형 포드·살짝 올림(1인칭 시야)
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(0, 0.315, -0.075);
  gaugeGroup.rotation.x = 0.92;
  const podBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 28), M.gloss);
  podBody.rotation.x = Math.PI / 2;
  gaugeGroup.add(podBody);
  const podBack = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 12), M.gloss);
  podBack.scale.set(1, 1, 0.45);
  podBack.position.z = 0.035;
  gaugeGroup.add(podBack);
  const podBezel = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.01, 12, 36), M.chrome);
  podBezel.position.z = -0.047;
  gaugeGroup.add(podBezel);
  const speedo = parked ? null : makeSpeedo();
  const dialMat = new THREE.MeshBasicMaterial({
    map: speedo ? speedo.texture : new THREE.CanvasTexture(document.createElement('canvas')),
    toneMapped: false,
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.076, 36), dialMat);
  dial.position.z = -0.048;
  dial.rotation.y = Math.PI;
  gaugeGroup.add(dial);
  // 포드 브래킷
  rod(steerGroup, 0, 0.21, -0.03, 0, 0.28, -0.075, 0.014, M.darkMetal, 8);
  steerGroup.add(gaugeGroup);
  const gauge = { set: (kmh) => { if (speedo) speedo.set(kmh); } };

  // ======================================================================
  //                       차체 — 아퀼라 300S 보버 크루저
  // ======================================================================
  // 티어드롭 연료탱크 (Lathe — 매트 블랙, 앞이 넓고 뒤로 흐르는 물방울)
  const tankPts = [];
  const nProf = 22;
  const tankHL = 0.30;
  for (let i = 0; i <= nProf; i++) {
    const t = i / nProf;
    const r = i === 0 || i === nProf ? 0.0001 : Math.pow(Math.sin(Math.PI * t), 0.6) * (0.108 + 0.034 * t);
    tankPts.push(new THREE.Vector2(r, (t - 0.5) * tankHL * 2));
  }
  const tankGeo = new THREE.LatheGeometry(tankPts, 28);
  tankGeo.rotateX(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, M.tank);
  tank.scale.set(1.16, 0.76, 1);
  tank.position.set(0, 0.875, 0.11);
  tank.castShadow = true;
  lean.add(tank);
  // 탱크 무릎 그립 패드 (양쪽)
  for (const sx of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), M.matte);
    pad.scale.set(0.28, 1.35, 1.5);
    pad.position.set(sx * 0.146, 0.865, 0.17);
    lean.add(pad);
    // 실버 핀스트라이프 + AQUILA 300 데칼
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.235, 0.059),
      new THREE.MeshStandardMaterial({ map: makeTankDecalTexture(), transparent: true, alphaTest: 0.08, roughness: 0.45, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    decal.position.set(sx * 0.153, 0.905, 0.16);
    decal.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    lean.add(decal);
  }
  // 연료 캡 (크롬)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.018, 16), M.chrome);
  cap.position.set(0, 0.995, 0.27);
  lean.add(cap);

  // 다이아몬드 퀼팅 2중 시트 (낮은 710mm 보버 시트)
  const seatMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.30, 6, 16), M.leather);
  seatMain.rotation.x = Math.PI / 2;
  seatMain.scale.set(1.18, 0.56, 1);
  seatMain.position.set(0, 0.745, -0.42);
  seatMain.castShadow = true;
  lean.add(seatMain);
  const seatRear = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.10, 6, 14), M.leather);
  seatRear.rotation.x = Math.PI / 2;
  seatRear.scale.set(1.2, 0.55, 1);
  seatRear.position.set(0, 0.79, -0.72);
  lean.add(seatRear);
  // 시트 스티치 라인 (은색 얇은 링)
  for (let i = 0; i < 4; i++) {
    const st = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.004, 4, 20, Math.PI), std({ color: 0x4a4038, roughness: 0.7 }));
    st.rotation.set(0, Math.PI / 2, Math.PI / 2);
    st.scale.set(1.1, 0.5, 1);
    st.position.set(0, 0.83, -0.26 - i * 0.14);
    lean.add(st);
  }
  // 사이드 커버 (매트 블랙)
  for (const sx of [-1, 1]) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.34), M.matte);
    sc.position.set(sx * 0.12, 0.68, -0.42);
    lean.add(sc);
  }

  // ---------- V-트윈 296cc 엔진 (60° V + 다크 실버 냉각 핀) ----------
  const crank = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.25, 0.42), M.darkMetal);
  crank.position.set(0, 0.42, 0.0);
  lean.add(crank);
  for (const sx of [-1, 1]) {
    const cc = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.055, 20), M.brushed);
    cc.rotation.z = Math.PI / 2;
    cc.position.set(sx * 0.155, 0.42, 0.02);
    lean.add(cc);
    const cc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.065, 14), M.darkMetal);
    cc2.rotation.z = Math.PI / 2;
    cc2.position.set(sx * 0.17, 0.42, 0.02);
    lean.add(cc2);
  }
  const makeCylinder = (tilt, zoff) => {
    const cg = new THREE.Group();
    cg.position.set(0, 0.52, zoff);
    cg.rotation.x = tilt;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.25, 14), M.darkMetal);
    core.position.y = 0.125;
    cg.add(core);
    // 냉각 핀 7장 (다크 실버)
    for (let i = 0; i < 7; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.1, 0.013, 16), M.darkSilver);
      fin.position.y = 0.04 + i * 0.034;
      cg.add(fin);
    }
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.045, 14), M.brushed);
    head.position.y = 0.275;
    cg.add(head);
    const capHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.028, 14), M.darkSilver);
    capHead.position.y = 0.305;
    cg.add(capHead);
    lean.add(cg);
    return cg;
  };
  makeCylinder(0.42, 0.105);    // 앞 실린더 (+전방 24°)
  makeCylinder(-0.42, -0.06);   // 뒤 실린더 (-후방 24°) → 60° V

  // 프레임 튜브 (매트 블랙) — v3.1: 1인칭 시선(핸들 아래→앞 펜더)을 가리지 않도록 헤드튜브·백본·다운튜브 앞단을 살짝 낮춤
  rod(lean, 0, 0.955, 0.50, 0, 1.01, 0.455, 0.028, M.darkMetal, 10);  // 헤드튜브
  rod(lean, 0, 0.86, 0.46, 0, 0.40, 0.22, 0.028, M.black, 10);        // 다운튜브
  rod(lean, 0, 0.86, 0.44, 0, 0.80, -0.26, 0.026, M.black, 10);       // 백본
  for (const sx of [-0.085, 0.085]) {
    rod(lean, sx, 0.80, -0.24, sx, 0.735, -0.88, 0.022, M.black, 8);  // 시트 레일
    rod(lean, sx * 1.2, 0.42, -0.20, sx * 1.1, 0.31, -0.72, 0.03, M.black, 10); // 스윙암
  }
  rod(lean, -0.105, 0.42, -0.20, 0.105, 0.42, -0.20, 0.026, M.darkMetal, 8); // 스윙암 피벗

  // ---------- 우측 트윈 스태거드 샷건 머플러 + 방열 커버 (bike right = -x) ----------
  for (const sx of [-0.07, 0.07]) {
    void sx;
  }
  const exUp = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.70, 16), M.gloss);
  exUp.rotation.x = Math.PI / 2 + 0.07;
  exUp.position.set(-0.215, 0.45, -0.60);
  lean.add(exUp);
  const exUpTip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.09, 16), M.chrome);
  exUpTip.rotation.x = Math.PI / 2 + 0.07;
  exUpTip.position.set(-0.215, 0.468, -0.975);
  lean.add(exUpTip);
  const exUpShield = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.058, 0.34, 16), M.matte);
  exUpShield.rotation.x = Math.PI / 2 + 0.07;
  exUpShield.position.set(-0.215, 0.437, -0.42);
  lean.add(exUpShield);
  const exLo = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.60, 16), M.gloss);
  exLo.rotation.x = Math.PI / 2 + 0.06;
  exLo.position.set(-0.225, 0.365, -0.52);
  lean.add(exLo);
  const exLoTip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.085, 16), M.chrome);
  exLoTip.rotation.x = Math.PI / 2 + 0.06;
  exLoTip.position.set(-0.225, 0.383, -0.84);
  lean.add(exLoTip);
  const exLoShield = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.053, 0.26, 16), M.matte);
  exLoShield.rotation.x = Math.PI / 2 + 0.06;
  exLoShield.position.set(-0.225, 0.35, -0.38);
  lean.add(exLoShield);
  // 배기 파이프 (실린더 → 머플러)
  rod(lean, -0.07, 0.70, 0.20, -0.15, 0.47, 0.10, 0.025, M.chrome, 10);
  rod(lean, -0.15, 0.47, 0.10, -0.205, 0.45, -0.20, 0.025, M.chrome, 10);
  rod(lean, -0.07, 0.66, -0.10, -0.16, 0.42, -0.12, 0.024, M.chrome, 10);
  rod(lean, -0.16, 0.42, -0.12, -0.215, 0.37, -0.20, 0.024, M.chrome, 10);
  // 히트 실드 슬롯 장식 (어두운 작은 사각)
  for (let i = 0; i < 4; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.02, 0.03), M.black);
    slot.position.set(-0.272, 0.44, -0.34 - i * 0.045);
    lean.add(slot);
  }

  // ---------- 리어 서스펜션: 블랙 아웃 듀얼 코일오버 쇽 ----------
  const springCurveCls = class extends THREE.Curve {
    constructor(len, turns, r) { super(); this.len = len; this.turns = turns; this.r = r; }
    getPoint(t, target = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * this.turns;
      return target.set(Math.cos(a) * this.r, (t - 0.5) * this.len, Math.sin(a) * this.r);
    }
  };
  for (const sx of [-0.145, 0.145]) {
    const ax = sx, ay = 0.36, az = -0.70;
    const bx = sx, by = 0.77, bz = -0.50;
    rod(lean, ax, ay, az, bx, by, bz, 0.022, M.chrome, 10); // 댐퍼 로드
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const curve = new springCurveCls(len * 0.78, 6.5, 0.033);
    const spring = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.006, 6, false), M.spring);
    spring.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    spring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    lean.add(spring);
    // 상·하 마운트
    for (const [mx, my, mz] of [[ax, ay, az], [bx, by, bz]]) {
      const mt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), M.darkMetal);
      mt.position.set(mx, my, mz);
      lean.add(mt);
    }
  }

  // ---------- 리어 휠 + 리어 브레이크 디스크 ----------
  const rearWheel = makeWheel(false);
  rearWheel.position.set(0, WHEEL_R, -0.72);
  lean.add(rearWheel);

  // 리어 짧은 보버 펜더 + LED 테일램프 + 라운드 방향지시등 + 번호판
  const rfender = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.042, 10, 24, 1.5), M.fender);
  rfender.rotation.y = Math.PI / 2;
  rfender.rotation.z = -0.22;
  rfender.position.set(0, WHEEL_R, -0.72);
  rfender.castShadow = true;
  lean.add(rfender);
  // 테일램프 (슬림 LED — 원형 하우징)
  const tailHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 18), M.gloss);
  tailHousing.rotation.x = Math.PI / 2;
  tailHousing.position.set(0, 0.63, -1.095);
  lean.add(tailHousing);
  const tailLens = new THREE.Mesh(new THREE.CircleGeometry(0.046, 20), M.tail);
  tailLens.position.set(0, 0.63, -1.123);
  tailLens.rotation.y = Math.PI;
  lean.add(tailLens);
  for (const sx of [-1, 1]) {
    rod(lean, sx * 0.06, 0.62, -1.07, sx * 0.17, 0.61, -1.09, 0.007, M.chrome, 6);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), M.amber);
    b.position.set(sx * 0.19, 0.61, -1.095);
    lean.add(b);
  }
  const plateMat = new THREE.MeshStandardMaterial({ map: makePlateTexture(), roughness: 0.45, metalness: 0.1 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.014), plateMat);
  plate.position.set(0, 0.50, -1.155);
  plate.rotation.x = -0.22;
  lean.add(plate);
  // 번호판 스테이
  rod(lean, 0, 0.56, -1.10, 0, 0.52, -1.15, 0.01, M.darkMetal, 6);

  // ---------- 미드 마운트 풋페그 (몸 아래·중앙 — 극단적 전방 아님) ----------
  for (const sx of [-1, 1]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), M.rubber);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(sx * 0.255, 0.365, 0.055);
    lean.add(peg);
    const pegMount = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.09), M.darkMetal);
    pegMount.position.set(sx * 0.19, 0.36, 0.05);
    lean.add(pegMount);
  }
  // 브레이크 페달(오른쪽) / 변속 페달(왼쪽)
  rod(lean, -0.22, 0.35, 0.07, -0.26, 0.30, 0.20, 0.012, M.brushed, 8);
  rod(lean, 0.22, 0.35, 0.07, 0.26, 0.31, 0.19, 0.012, M.brushed, 8);

  // ---------- 응시자 (크루저 자세: 편안하고 곧게 앉음, 무릎 굽힘, 미드 풋페그) ----------
  const rider = new THREE.Group();
  lean.add(rider);

  // 골반
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.16, 0.25), M.pants);
  hips.position.set(0, 0.82, -0.34);
  rider.add(hips);

  // 상체 그룹 (곧게 선 크루저 자세)
  const upper = new THREE.Group();
  upper.position.set(0, 0.84, -0.34);
  upper.rotation.x = 0.06;
  rider.add(upper);

  const vestBackTex = makeVestBackTexture();
  const vestFrontTex = makeVestFrontTexture();
  const vestMats = [
    M.vest, M.vest, M.vest, M.vest,
    new THREE.MeshStandardMaterial({ map: vestFrontTex, roughness: 0.62 }),
    new THREE.MeshStandardMaterial({ map: vestBackTex, roughness: 0.62 }),
  ];
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.285), vestMats);
  vest.position.set(0, 0.29, 0.0);
  upper.add(vest);
  // 어깨/깃 (재킷)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.20, 6, 12), M.jacket);
  torso.position.set(0, 0.46, 0.0);
  upper.add(torso);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 12), M.jacket);
  collar.position.set(0, 0.60, 0.0);
  upper.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), M.skin);
  neck.position.set(0, 0.63, 0.0);
  upper.add(neck);

  // 헬멧 (흰 광택 + 짙은 반사 바이저)
  const helmet = new THREE.Group();
  helmet.position.set(0, 1.53, -0.33);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.165, 26, 18), M.helmet);
  hd.scale.set(1, 1.02, 1.1);
  helmet.add(hd);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.168, 22, 14), M.visor);
  visor.scale.set(0.84, 0.42, 0.72);
  visor.position.set(0, 0.015, 0.085);
  helmet.add(visor);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.31), M.black);
  stripe.position.set(0, 0.16, -0.02);
  helmet.add(stripe);
  rider.add(helmet);

  // 팔 (어깨 → 팔꿈치 → 그립) — 1인칭에서는 숨김
  const arms = new THREE.Group();
  rider.add(arms);
  for (const sx of [-1, 1]) {
    rod(arms, sx * 0.22, 1.30, -0.34, sx * 0.31, 1.17, 0.04, 0.055, M.jacket, 10);
    rod(arms, sx * 0.31, 1.17, 0.04, sx * 0.335, 1.13, 0.44, 0.048, M.jacket, 10);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), M.boot);
    hand.position.set(sx * 0.337, 1.125, 0.455);
    arms.add(hand);
  }
  rod(arms, -0.22, 1.30, -0.34, 0.22, 1.30, -0.34, 0.07, M.jacket, 10);

  // 다리 (골반 피벗 — 발 내딛기 애니메이션 유지, 크루저 미드 풋페그 자세)
  const makeLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.155, 0.82, -0.34);
    rod(g, 0, 0, 0, side * 0.085, -0.12, 0.40, 0.078, M.pants, 10);                  // 허벅지
    rod(g, side * 0.085, -0.12, 0.40, side * 0.08, -0.42, 0.40, 0.062, M.pants, 10); // 정강이
    const bt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.27), M.boot);
    bt.position.set(side * 0.08, -0.475, 0.44);
    g.add(bt);
    rider.add(g);
    return g;
  };
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  setShadow(lean, true, false);
  dial.castShadow = false;
  dial.receiveShadow = false;

  return { yaw, lean, steerGroup, frontWheel, rearWheel, legL, legR, upper, helmet, arms, rider, gauge, WHEEL_R, mirrors };
}

// ---------- 월드 전체 ----------
export function buildWorld(scene, scoreboard) {
  const sky = buildSky(scene);
  const ground = buildGround(scene);
  const bg = buildBackground(scene, scoreboard);

  // 연속진로전환 콘 5개
  const slalomCones = COURSES.slalom.cones.map((c, i) => {
    const m = makeSmallCone(0.62);
    m.position.set(c.x, 0, D2Z(c.d));
    m.userData = { index: i, knocked: false, fallT: 0, dir: 0 };
    scene.add(m);
    return m;
  });

  // 조명 (v3: PMREM 환경광 + 태양 그림자)
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8f927c, 0.55);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.06);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 95;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 2.4;
  scene.add(sun);
  scene.add(sun.target);
  const SUN_OFFSET = new THREE.Vector3(15, 30, 17);

  // ---------- 바이크 밑 접지 그림자 (부드러운 블롭) ----------
  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = blobCanvas.height = 128;
  {
    const bctx = blobCanvas.getContext('2d');
    bctx.clearRect(0, 0, 128, 128);
    const g = bctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, 128, 128);
  }
  const blobTex = new THREE.CanvasTexture(blobCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 2.35),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.016;
  contactShadow.renderOrder = 1;
  scene.add(contactShadow);

  return {
    sky, ground, slalomCones, sun, SUN_OFFSET, hemi, contactShadow,
    examiners: bg.props.examiners,
    update(dt, info) { bg.props.update(dt, info); },
    react(kind) { bg.props.react(kind); },
  };
}
