// 3D 월드(기능시험장 v4 — 날씨 4종·환경맵·비·가로등) + 아퀼라 300S/네이키드/클래식 모터사이클 + 응시자 + 시험감독관/대기석
import * as THREE from 'three';
import { COURSES, ORDER, YARD, GUIDE_POINTS, courseBoundaryLines, SL_CONE_LOCAL, SL_GROUP_HALF } from './course.js?v=35';
import {
  makeAsphaltTextures, makeGrassTexture, makeConcreteTexture, makeBuildingTexture, makeBuildingSideTexture,
  makeLabelTexture, makeChainLinkTexture, makeVestBackTexture, makeVestFrontTexture, makeTankDecalTexture,
  makeMirrorTexture, makePlateTexture, makeCloudTexture, makeBannerTexture, makeAdBannerTexture,
  makeYellowPaintTextures, makeGrateTexture, makeApartmentTextures, makeLampGlowTexture, makePuddleAlphaTexture,
  makePinSpriteTexture, makeBeigeTileTexture, makeTireSidewallTexture, buildingWindowRects, KFONT,
} from './textures.js?v=35';
import { getWeatherPreset } from './weather.js?v=35';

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

// ---------- v4: 하늘 (시간대·날씨별 색/구름/별/태양) ----------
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
      cloudTh: { value: 0.50 },
      cloudMix: { value: 0.86 },
      cloudLight: { value: new THREE.Vector3(0.98, 0.99, 1.0) },
      cloudShade: { value: new THREE.Vector3(0.78, 0.84, 0.94) },
      stars: { value: 0.0 },
      sunSize: { value: 1.0 },
      horizonGlow: { value: 0.22 },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor;
      uniform float cloudTh; uniform float cloudMix; uniform vec3 cloudLight; uniform vec3 cloudShade;
      uniform float stars; uniform float sunSize; uniform float horizonGlow;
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
        c = mix(c, vec3(1.0, 0.96, 0.88), smoothstep(0.10, 0.0, abs(h)) * horizonGlow);
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 200.0) * 1.6 * sunSize + pow(s, 14.0) * 0.26 * sunSize + pow(s, 3.0) * 0.05 * sunSize);
        // 별 (야간)
        if (stars > 0.001 && h > 0.02) {
          vec2 sp = d.xz / (h + 0.25) * 90.0;
          vec2 cell = floor(sp);
          float hs = hash(cell);
          float star = step(0.985, hs) * (0.6 + 0.4 * sin(hs * 90.0));
          float hr = hash(cell + 3.7);
          c += vec3(0.85, 0.92, 1.0) * star * stars * smoothstep(0.02, 0.18, h) * (0.5 + 0.5 * hr);
          // 달 (은은한 원반)
          float ms = max(dot(d, normalize(sunDir)), 0.0);
          c += vec3(0.75, 0.85, 1.0) * pow(ms, 900.0) * 0.9 * stars;
        }
        if (h > 0.015) {
          vec2 uv = d.xz / (h + 0.24) * 1.3;
          float n = fbm(uv * 1.1);
          float n2 = fbm(uv * 2.6 + 3.3);
          float cloud = smoothstep(cloudTh, cloudTh + 0.28, n * 0.72 + n2 * 0.28);
          cloud *= smoothstep(0.015, 0.14, h) * (1.0 - smoothstep(0.70, 0.98, h) * 0.5);
          float shade = smoothstep(0.40, 0.85, n2);
          vec3 cc = mix(cloudLight, cloudShade, shade * 0.55);
          cc += sunColor * pow(s, 6.0) * 0.22;
          c = mix(c, cc, cloud * cloudMix);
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
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, color: 0x9fb87a, roughness: 1 });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(-6, -0.03, -40);
  grass.receiveShadow = true;
  group.add(grass);

  // 아스팔트 시험장 (v4: 1024² PBR — bump + roughness + 반사, 날씨에 따라 젖은 노면으로 변경)
  const yardW = YARD.x1 - YARD.x0;
  const yardL = YARD.d1 - YARD.d0;
  const { map: asphaltMap, rough: asphaltRough, bump: asphaltBump } = makeAsphaltTextures(8);
  const repX = yardW / 6.5, repY = yardL / 6.5;
  for (const t of [asphaltMap, asphaltRough, asphaltBump]) t.repeat.set(repX, repY);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltMap, roughnessMap: asphaltRough, bumpMap: asphaltBump, bumpScale: 1.4,
    roughness: 1.0, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.55,
  });
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardL), asphaltMat);
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set((YARD.x0 + YARD.x1) / 2, 0, D2Z((YARD.d0 + YARD.d1) / 2));
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // 경계 커브(연석) — v4: 인천운전면허시험장 감성의 노란 윗면 + 검정 밑판
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xf0be1a, roughness: 0.78, envMapIntensity: 0.4 });
  const curbBlackMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85 });
  const curbH = 0.11, curbW = 0.35;
  const addCurb = (cx, cz, len, alongX) => {
    const mk = (w, h, y, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : w, h, alongX ? w : len), mat);
      m.position.set(cx, y, cz);
      m.receiveShadow = true;
      group.add(m);
    };
    mk(curbW + 0.03, 0.045, 0.02, curbBlackMat);   // 검정 밑판
    mk(curbW, curbH, 0.045 + curbH / 2, curbMat);   // 노란 연석
  };
  addCurb((YARD.x0 + YARD.x1) / 2, D2Z(YARD.d0) + curbW / 2, yardW + curbW, true);
  addCurb(YARD.x0 - curbW / 2, D2Z((YARD.d0 + YARD.d1) / 2), yardL, false);
  addCurb(YARD.x1 + curbW / 2, D2Z((YARD.d0 + YARD.d1) / 2), yardL, false);

  // 배수 그레이팅 (v4: 철창살 텍스처 — 양쪽 가장자리 + 코스 옆 배수구)
  const grateTex = makeGrateTexture(8);
  grateTex.repeat.set(1, yardL / 0.42);
  const grateMat = new THREE.MeshStandardMaterial({ map: grateTex, color: 0xb8c0c8, roughness: 0.5, metalness: 0.65, envMapIntensity: 0.9 });
  for (const gx of [YARD.x0 + 0.62, YARD.x1 - 0.62]) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, yardL - 1.2), grateMat);
    grate.position.set(gx, 0.012, D2Z((YARD.d0 + YARD.d1) / 2));
    grate.receiveShadow = true;
    group.add(grate);
  }
  // 짧은 배수 그레이팅 커버 (출발선 앞·각 코스 옆 — 디테일)
  const coverTex = makeGrateTexture(8);
  coverTex.repeat.set(1.4, 1);
  const coverMat = new THREE.MeshStandardMaterial({ map: coverTex, color: 0xaab2ba, roughness: 0.45, metalness: 0.7, envMapIntensity: 1.0 });
  for (const [cx, cd, rot] of [[4.8, 1.2, 0], [4.8, 8.5, 0], [-12.8, 20.8, 0], [-12.9, 37.5, 0], [-13.4, 47.2, 0], [-13.4, 63.5, 0], [2.2, 21.5, 0], [2.2, 52.0, 0]]) {
    const cov = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.012, 0.34), coverMat);
    cov.position.set(cx, 0.007, D2Z(cd));
    cov.rotation.y = rot;
    cov.receiveShadow = true;
    group.add(cov);
  }

  // 노란 검지선 (v4: 한 드로우콜로 병합 + 도장 페인트 질감) — 공식 10cm 황색 실선, 판정 경계와 같은 좌표
  const paint = makeYellowPaintTextures(8);
  const yellowMat = new THREE.MeshStandardMaterial({
    map: paint.map, roughnessMap: paint.rough, roughness: 1.0, metalness: 0.0,
    color: 0xffffff, envMapIntensity: 0.5, side: THREE.DoubleSide,
  });
  const lineMesh = buildBoundaryPaintMesh(yellowMat);
  group.add(lineMesh);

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

  // v4: 웅덩이 (비 오는 날만 보임 — 젖은 노면 반사감)
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x1e2833, roughness: 0.04, metalness: 0.15, envMapIntensity: 2.6,
    transparent: true, opacity: 0.62, alphaMap: makePuddleAlphaTexture(), depthWrite: false,
  });
  const puddles = new THREE.Group();
  const puddleSpots = [
    [2.6, 1.4, 2.8, 1.7, 0.2], [-3.2, 6.9, 2.4, 1.5, -0.4], [-6.8, 11.5, 2.2, 1.4, 0.5],
    [-15.6, 24.5, 2.6, 1.8, 0.1], [-16.8, 42.5, 2.2, 1.5, -0.3], [-14.2, 58.0, 2.4, 1.5, 0.4],
    [-16.6, 72.0, 2.6, 1.7, 0.25], [1.2, 33.0, 2.4, 1.5, 0.0], [-19.5, 51.0, 2.0, 1.4, 0.6],
  ];
  for (const [px, pd, w, l, rot] of puddleSpots) {
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(w, l), puddleMat);
    pm.rotation.x = -Math.PI / 2;
    pm.rotation.z = rot;
    pm.position.set(px, 0.0045, D2Z(pd));
    pm.renderOrder = 1;
    puddles.add(pm);
  }
  puddles.visible = false;
  group.add(puddles);

  scene.add(group);
  return { guide, labelGroup, grassMat, asphaltMat, yellowMat, puddles, puddleMat };
}

// v4: 노란 검지선을 하나의 메시로 병합 (드로우콜 절감 + UV 단위=미터로 페인트 텍스처 타일링)
function buildBoundaryPaintMesh(material) {
  const pos = [], uv = [], idx = [];
  let v = 0;
  const W = 0.10;      // 공식 10cm 황색 실선
  const Y = 0.0125;
  for (const id of ORDER) {
    const c = COURSES[id];
    for (const [x1, d1, x2, d2] of courseBoundaryLines(c)) {
      const ax = x1, az = D2Z(d1), bx = x2, bz = D2Z(d2);
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-5) continue;
      const ux = dx / len, uz = dz / len;
      const px = -uz * W * 0.5, pz = ux * W * 0.5;   // 왼쪽 법선
      pos.push(
        ax + px, Y, az + pz,   // A: 시작 + 왼쪽
        ax - px, Y, az - pz,   // B: 시작 - 왼쪽
        bx + px, Y, bz + pz,   // C: 끝 + 왼쪽
        bx - px, Y, bz - pz    // D: 끝 - 왼쪽
      );
      uv.push(0, 0, 0, W, len, 0, len, W);
      idx.push(v, v + 2, v + 1, v + 2, v + 3, v + 1);
      v += 4;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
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

// ---------- v4.6: 연속진로전환 "콘 3개 가로 묶음" (실제 시험장 사진 그대로) ----------
//  - 좌: 검정 콘 · 중앙: 주황 콘 · 우: 검정 콘 — 콘마다 흰 반사띠 2줄
//  - 세 콘을 바닥에서 가로로 잇는 노란 연결바(높이 0.06m) → 실제 장애물 게이트처럼 보인다.
//  - 묶음 전체 폭 1.02m = 코스의 SL_CONE_LOCAL(-0.34·0·+0.34) + 받침 반폭 0.17m 와 1:1
//  - 충돌 판정(콘 하나당 반지름 0.24m)·쿨다운·코스 규격(5개소·4.5m 간격)은 game.js/course.js 기존 그대로.
const SL_CONE_H = 0.66;    // 콘 높이(받침 포함)
const SL_CONE_BASE = 0.34; // 사각 고무 받침 한 변
let _slMats = null;
function slalomMats() {
  if (_slMats) return _slMats;
  _slMats = {
    black: new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.58, metalness: 0.03 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.5, metalness: 0.02 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.88 }),
    bar: new THREE.MeshStandardMaterial({ color: 0xe7b616, roughness: 0.58, metalness: 0.02 }),
  };
  return _slMats;
}
function makeTrafficCone(bodyMat, topR) {
  const g = new THREE.Group();
  const M = slalomMats();
  const base = new THREE.Mesh(new THREE.BoxGeometry(SL_CONE_BASE, 0.04, SL_CONE_BASE), M.rubber);
  base.position.y = 0.02;
  g.add(base);
  const h = SL_CONE_H - 0.04;
  const rB = 0.148;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(topR, rB, h, 24), bodyMat);
  body.position.y = 0.04 + h / 2;
  g.add(body);
  // 흰 반사띠 2줄 (아래 띠 · 위 띠) — 콘 표면을 따라 원뿔대꼴로 감는다
  for (const [a, b] of [[0.34, 0.48], [0.64, 0.78]]) {
    const y1 = a * h, y2 = b * h;
    const rb = rB + (topR - rB) * (y1 / h) + 0.007;
    const rt = rB + (topR - rB) * (y2 / h) + 0.007;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, y2 - y1, 24, 1, true), M.white);
    band.position.y = 0.04 + (y1 + y2) / 2;
    g.add(band);
  }
  return g;
}
function makeSlalomConeGroup() {
  const g = new THREE.Group();
  const M = slalomMats();
  // 세 콘을 가로로 잇는 노란 연결바 (묶음 전체 폭 1.02m, 높이 0.06m — 콘 받침 사이로 노랗게 보인다)
  const bar = new THREE.Mesh(new THREE.BoxGeometry(SL_GROUP_HALF * 2, 0.06, 0.11), M.bar);
  bar.position.y = 0.03;
  g.add(bar);
  // 좌 검정 — 중앙 주황 — 우 검정
  const left = makeTrafficCone(M.black, 0.038);
  left.position.x = SL_CONE_LOCAL[0];
  const mid = makeTrafficCone(M.orange, 0.020);
  mid.position.x = SL_CONE_LOCAL[1];
  const right = makeTrafficCone(M.black, 0.038);
  right.position.x = SL_CONE_LOCAL[2];
  g.add(left, mid, right);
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
    hiVis: new THREE.MeshStandardMaterial({ color: 0xff7418, emissive: 0x6a2a00, emissiveIntensity: 0.5, roughness: 0.62 }),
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
  for (const [pi, sp] of parkSpots.entries()) {
    const pb = createBike({ parked: true, style: pi === 0 ? 'cruiser' : 'classic', helmetColor: pi === 0 ? 'white' : 'gold' });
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

  // 가로등 (v4: 야간/노을 점등 — 렌즈 발광 + 글로우 스프라이트 + 실제 포인트 라이트)
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.0 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff3d0, emissiveIntensity: 0.5, roughness: 0.4 });
  const lampGlowMat = new THREE.SpriteMaterial({ map: makeLampGlowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const lampGlows = [];
  const lampLightSpots = [];
  const addLamp = (x, z, dir = -1) => {
    const l = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 10), lampPoleMat);
    pole.position.y = 2.7;
    pole.castShadow = true;
    l.add(pole);
    // 기둥 받침 + 볼트 디테일
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.22, 12), lampPoleMat);
    base.position.y = 0.11;
    l.add(base);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.07), lampPoleMat);
    arm.position.set(dir * 0.5, 5.32, 0);
    l.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.26), lampPoleMat);
    head.position.set(dir * 1.0, 5.26, 0);
    l.add(head);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.2), lampHeadMat);
    lens.position.set(dir * 1.0, 5.19, 0);
    l.add(lens);
    // 꼬리 등 유리 커버
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: 0xcfd8e2, roughness: 0.2, metalness: 0.6, envMapIntensity: 1.2, transparent: true, opacity: 0.55 }));
    cover.position.set(dir * 1.0, 5.24, 0);
    l.add(cover);
    // 글로우 스프라이트
    const glow = new THREE.Sprite(lampGlowMat);
    glow.scale.set(4.2, 4.2, 1);
    glow.position.set(dir * 1.0, 5.08, 0);
    l.add(glow);
    lampGlows.push(glow);
    l.position.set(x, 0, z);
    group.add(l);
    lampLightSpots.push({ x: x + dir * 1.0, z: z + 0.0 });
    return l;
  };
  addLamp(12.6, -12, -1);
  addLamp(12.6, -34, -1);
  addLamp(12.6, -56, -1);
  addLamp(12.6, -78, -1);
  addLamp(-24.2, -14, 1);
  addLamp(-24.2, -58, 1);
  addLamp(-13, -85.5, 0);
  addLamp(1, -85.5, 0);
  // v4: 코스 안쪽 가로등 3개 추가 (야간에 코스가 밝게 보이도록 — 시험장 조명)
  addLamp(-4.2, -30, -1);
  addLamp(-20.5, -40, 1);
  addLamp(-14.0, -70, 1);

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
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.35, color: 0x4fae83, envMapIntensity: 0.7 });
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

  // ---------- v4(전융제 님 지시): 인천운전면허시험장 감성 배경 디테일 ----------
  //   ① 둥근 처마 베이지 타일 통제실 부스 (시작선 왼쪽 앞)
  {
    const tileTex = makeBeigeTileTexture(8);
    tileTex.repeat.set(6, 2);
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.62, envMapIntensity: 0.5 });
    const tileBase = tileTex.clone(); tileBase.needsUpdate = true; tileBase.repeat.set(8, 0.6);
    const baseMat = new THREE.MeshStandardMaterial({ map: tileBase, roughness: 0.66, envMapIntensity: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.8 });
    const boothB = new THREE.Group();
    const bx0 = -14.4, bz0 = -1.6;
    // 타일 기단
    const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.0, 0.5, 28), baseMat);
    plinth1.position.y = 0.25; boothB.add(plinth1);
    // 원형 몸체
    const body1 = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 2.5, 28), tileMat);
    body1.position.y = 0.5 + 1.25; boothB.add(body1);
    // 둥근 처마(넓은 원반 지붕)
    const eave = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.85, 0.26, 32), trimMat);
    eave.position.y = 3.12; eave.castShadow = true; boothB.add(eave);
    const eaveTop = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.7, 0.18, 32), new THREE.MeshStandardMaterial({ color: 0xc9c0a8, roughness: 0.85 }));
    eaveTop.position.y = 3.34; boothB.add(eaveTop);
    // 창문 (초록빛 유리 띠 — 코스 쪽 한 바퀴)
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1d5f52, roughness: 0.06, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.7 });
    const glassBand = new THREE.Mesh(new THREE.CylinderGeometry(2.27, 2.27, 1.04, 28, 1, true, -0.2, Math.PI * 1.5), glassMat);
    glassBand.position.y = 2.0; boothB.add(glassBand);
    // 창틀 수직 바
    for (let i = 0; i < 6; i++) {
      const a = -0.2 + (i / 5) * Math.PI * 1.5;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.1, 0.07), trimMat);
      bar.position.set(Math.sin(a) * 2.3, 2.0, Math.cos(a) * 2.3);
      bar.rotation.y = a; boothB.add(bar);
    }
    // 문 (코스 쪽)
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.0, 0.08), new THREE.MeshStandardMaterial({ color: 0x6b665a, roughness: 0.6, metalness: 0.2 }));
    door.position.set(2.22, 1.5, 0.2); door.rotation.y = Math.PI / 2 + 0.24; boothB.add(door);
    // 작은 간판
    const signT = makeLabelTexture('통제실', { bg: '#3a4a5c', color: '#ffffff', size: 64, w: 320, h: 96 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.34), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.6 }));
    sign.position.set(2.05, 3.0, 0.45); sign.rotation.y = Math.PI / 2 + 0.3; boothB.add(sign);
    boothB.position.set(bx0, 0, bz0);
    setShadow(boothB, true, false);
    group.add(boothB);
  }

  //   ② 소나무 몇 그루 (펜스 바깥 — 짙은 초록 3단 수관)
  {
    const pineTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 });
    const pineLeaf1 = new THREE.MeshStandardMaterial({ color: 0x2b5c3c, roughness: 0.9, envMapIntensity: 0.3 });
    const pineLeaf2 = new THREE.MeshStandardMaterial({ color: 0x346a46, roughness: 0.9, envMapIntensity: 0.3 });
    const addPine = (x, z, s = 1) => {
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 3.2 * s, 8), pineTrunk);
      trunk.position.y = 1.6 * s; t.add(trunk);
      for (let i = 0; i < 3; i++) {
        const r = (1.55 - i * 0.36) * s;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.5 * s, 9), i % 2 ? pineLeaf2 : pineLeaf1);
        cone.position.y = (3.0 + i * 0.95) * s;
        cone.castShadow = true;
        t.add(cone);
      }
      t.position.set(x, 0, z);
      group.add(t);
    };
    addPine(-28.5, -6, 1.1); addPine(-30.5, -17, 1.35); addPine(-29.2, -30, 1.0);
    addPine(16.5, -14, 1.2); addPine(17.8, -27, 1.0); addPine(-27.5, -52, 1.25);
    addPine(16.2, -47, 1.05); addPine(-12, -92, 1.3);
  }

  //   ③ 먼 배경 랜드마크: 빨간 H형 사장교 주탑 + 회색 대형 창고/타워 (저폴리·경량)
  {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xcf4424, roughness: 0.78, envMapIntensity: 0.35 });
    const bridge = new THREE.Group();
    const px = 52, pz = -318;
    for (const sx of [-7, 7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 74, 2.4), redMat);
      leg.position.set(px + sx, 37, pz); bridge.add(leg);
    }
    for (const yy of [22, 44, 64]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(16.4, 1.8, 2.0), redMat);
      beam.position.set(px, yy, pz); bridge.add(beam);
    }
    // 사장 케이블 (얇은 선 — 경량)
    const cablePts = [];
    for (const sx of [-1, 1]) {
      for (const topY of [68, 60, 52]) {
        for (const reach of [18, 34, 50]) {
          cablePts.push(px + sx * 7.6, topY, pz, px + sx * (7.6 + reach * 0.55), 10, pz + (reach < 40 ? -1 : 1));
        }
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
    const cables = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xe6ebf0, transparent: true, opacity: 0.55 }));
    bridge.add(cables);
    // 교면(낮게 깔린 회색 띠 — 멀리서는 거의 안 보임)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(150, 1.6, 5), new THREE.MeshStandardMaterial({ color: 0xb4bcc4, roughness: 0.9 }));
    deck.position.set(px, 10, pz); bridge.add(deck);
    group.add(bridge);

    // 회색 대형 창고 + 타워
    const whMat = new THREE.MeshStandardMaterial({ color: 0xaab3bc, roughness: 0.9, envMapIntensity: 0.25 });
    const warehouse = new THREE.Mesh(new THREE.BoxGeometry(76, 17, 26), whMat);
    warehouse.position.set(34, 8.5, -272); group.add(warehouse);
    const whStripe = new THREE.Mesh(new THREE.BoxGeometry(76.2, 1.1, 26.2), new THREE.MeshStandardMaterial({ color: 0x8794a0, roughness: 0.85 }));
    whStripe.position.set(34, 14.5, -272); group.add(whStripe);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(13, 62, 13), new THREE.MeshStandardMaterial({ color: 0x9fa9b3, roughness: 0.9, envMapIntensity: 0.25 }));
    tower.position.set(2, 31, -284); group.add(tower);
    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 9), new THREE.MeshStandardMaterial({ color: 0x8894a0, roughness: 0.9 }));
    towerCap.position.set(2, 63.5, -284); group.add(towerCap);
  }

  // ---------- v4: 먼 아파트 단지 (밤에는 창문 불빛) ----------
  const apartmentMats = [];
  const aptSpecs = [
    [-150, -300, 26, 44, 1], [-112, -322, 24, 52, 2], [-78, -298, 26, 40, 3],
    [120, -314, 26, 52, 5], [158, -298, 24, 44, 6], [192, -262, 24, 38, 7],
    [-186, -252, 24, 36, 8], [206, -194, 24, 36, 9], [-206, -170, 24, 32, 10], [210, -104, 24, 38, 11],
  ];
  for (const [ax, az, aw, ah, seed] of aptSpecs) {
    const { map, emissive } = makeApartmentTextures(seed, '#a9b6c5');
    const mat = new THREE.MeshStandardMaterial({
      map, emissiveMap: emissive, emissive: new THREE.Color(0xffc379), emissiveIntensity: 0,
      roughness: 0.92, envMapIntensity: 0.22, color: 0xd0dae6,
    });
    apartmentMats.push(mat);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(aw, ah, 13), mat);
    tower.position.set(ax, ah / 2, az);
    tower.rotation.y = (seed % 2 ? 1 : -1) * 0.12;
    group.add(tower);
    // 옥탑 구조물
    const roof = new THREE.Mesh(new THREE.BoxGeometry(aw * 0.35, 2.4, 7), new THREE.MeshStandardMaterial({ color: 0x9da4ad, roughness: 0.9 }));
    roof.position.set(ax, ah + 1.2, az);
    group.add(roof);
    // 동 번호 표시? (멀리서는 안 보임 — 생략)
  }

  // ---------- v4: 먼 산 실루엣 (하늘과 맞닿은 완만한 둥근 능선 — 각진 봉우리 X) ----------
  const mountMat1 = new THREE.MeshStandardMaterial({ color: 0x7f9cb5, roughness: 1.0 });
  const mountMat2 = new THREE.MeshStandardMaterial({ color: 0x90a8bd, roughness: 1.0 });
  const mountGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const [mx, mz, mw, mh, mi] of [
    [-340, -460, 420, 78, 0], [-80, -500, 480, 92, 1], [220, -480, 440, 82, 0],
    [470, -440, 360, 70, 1], [-560, -420, 340, 62, 1], [640, -330, 320, 58, 0],
    [0, -560, 620, 100, 1],
  ]) {
    const m = new THREE.Mesh(mountGeo, mi ? mountMat2 : mountMat1);
    m.position.set(mx, -3, mz);
    m.scale.set(mw, mh, mw * 0.42);
    group.add(m);
  }

  // ---------- v4: 펜스 옆 수풀 (인스턴스 1 드로우콜) ----------
  {
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4d8742, roughness: 0.92, flatShading: true, envMapIntensity: 0.3 });
    const N = 96;
    const inst = new THREE.InstancedMesh(bushGeo, bushMat, N);
    const dummy = new THREE.Object3D();
    const rb = (() => { let s = 77123; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    for (let i = 0; i < N; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bx = side < 0 ? YARD.x0 - 1.0 - rb() * 2.6 : YARD.x1 + 1.0 + rb() * 2.6;
      const bz = 12 - rb() * 98;
      const sc = 0.45 + rb() * 0.75;
      dummy.position.set(bx, sc * 0.42, bz);
      dummy.scale.set(sc * (0.9 + rb() * 0.5), sc * (0.65 + rb() * 0.35), sc * (0.9 + rb() * 0.5));
      dummy.rotation.set(rb(), rb() * 3, rb());
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    group.add(inst);
  }

  // ---------- 시험감독관 · 관리부스 · 대기석 · PA · 정박 바이크 ----------
  const props = buildExamProps(group);

  scene.add(group);
  return { props, lampHeadMat, lampGlowMat, lampLightSpots, apartmentMats };
}

// ---------- v4: 아퀼라 300 1인칭 계기판 (참고 영상) — 왼쪽 원형 타코미터 + 오른쪽 반원 푸른 백라이트 LCD ----------
function makeTachometer() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let last = '';
  const draw = (kmh) => {
    const k = Math.max(0, Math.min(99, Math.round(Number(kmh) || 0)));
    const key = String(k);
    if (key === last) return;
    last = key;
    const cx = 256, cy = 256;
    // 검은 원형 다이얼
    const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 252);
    bg.addColorStop(0, '#1b2129');
    bg.addColorStop(0.78, '#0b0f14');
    bg.addColorStop(1, '#030507');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx, cy, 252, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d4856'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 240, 0, Math.PI * 2); ctx.stroke();
    // 타코미터 눈금 (0~12 ×1000rpm, 135°~405°)
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    const rpmMax = 12;
    for (let i = 0; i <= rpmMax * 2; i++) {
      const a = a0 + (a1 - a0) * (i / (rpmMax * 2));
      const major = i % 2 === 0;
      const r1 = 190, r2 = major ? 158 : 172;
      ctx.strokeStyle = i / 2 >= 9 ? '#ff5340' : '#e8eef5';
      ctx.lineWidth = major ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
      if (major) {
        const n = i / 2;
        ctx.fillStyle = n >= 9 ? '#ff7a66' : '#cfd9e5';
        ctx.font = `800 30px ${KFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(n), cx + Math.cos(a) * 126, cy + Math.sin(a) * 126);
      }
    }
    // 레드존 호
    ctx.strokeStyle = 'rgba(255,70,52,0.85)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(cx, cy, 204, a0 + (a1 - a0) * (9 / rpmMax), a1); ctx.stroke();
    // 작은 속도 표시 (아래)
    ctx.fillStyle = '#9fb6d1';
    ctx.font = `800 26px ${KFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`${k} km/h`, cx, cy + 118);
    ctx.font = `700 20px ${KFONT}`;
    ctx.fillStyle = '#66788e';
    ctx.fillText('ODO 01234 km', cx, cy + 156);
    ctx.font = `700 18px ${KFONT}`;
    ctx.fillText('AQUILA', cx, cy - 112);
    // 바늘 (주황-빨강 — 속도에 비례해 1,150rpm → 최대)
    const rpm = Math.min(rpmMax, 1.1 + (k / 99) * 12 * 3.6);
    const na = a0 + (a1 - a0) * (Math.min(rpmMax, Math.max(0, rpm)) / rpmMax);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(na);
    ctx.shadowColor = 'rgba(255,80,40,0.8)'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff5a2c';
    ctx.beginPath();
    ctx.moveTo(-22, -7); ctx.lineTo(186, 0); ctx.lineTo(-22, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    const hub = ctx.createRadialGradient(cx - 8, cy - 8, 3, cx, cy, 34);
    hub.addColorStop(0, '#4a5563'); hub.addColorStop(1, '#10151b');
    ctx.fillStyle = hub;
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#56616f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.stroke();
    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, set: draw };
}

function makeLcdGauge() {
  const W = 320, H = 190;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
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
    // 푸른 백라이트 LCD
    const lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, '#3a9bff');
    lg.addColorStop(0.5, '#0f63da');
    lg.addColorStop(1, '#093a95');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 34); ctx.fill();
    ctx.strokeStyle = '#8fd6ff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 30); ctx.stroke();
    // 유리 반사
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(10, 10, W - 20, H * 0.42, 22); ctx.fill();
    // 방향지시등 화살표 (초록)
    ctx.fillStyle = '#5dff9a';
    const arrow = (ax, dir) => {
      ctx.beginPath();
      ctx.moveTo(ax + dir * 20, 28); ctx.lineTo(ax, 16); ctx.lineTo(ax, 22);
      ctx.lineTo(ax - dir * 20, 22); ctx.lineTo(ax - dir * 20, 34); ctx.lineTo(ax, 34); ctx.lineTo(ax, 40);
      ctx.closePath(); ctx.fill();
    };
    arrow(48, -1); arrow(W - 48, 1);
    // 시계
    ctx.fillStyle = '#e6f5ff';
    ctx.font = `800 24px ${KFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('12:48', W / 2, 30);
    // 큰 속도
    ctx.save();
    ctx.shadowColor = 'rgba(220,245,255,0.95)'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#f6fcff';
    ctx.font = `900 104px ${KFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(k), W / 2 - 24, 104);
    ctx.restore();
    ctx.fillStyle = '#bfe3ff';
    ctx.font = `800 22px ${KFONT}`; ctx.textAlign = 'left';
    ctx.fillText('km/h', W / 2 + 52, 122);
    // 기어
    ctx.fillStyle = gear === 'N' ? '#3dff8a' : '#ffe066';
    ctx.font = `900 44px ${KFONT}`; ctx.textAlign = 'center';
    ctx.fillText(gear, W - 54, 88);
    ctx.strokeStyle = 'rgba(220,240,255,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(W - 84, 62, 60, 52, 12); ctx.stroke();
    // 아래 줄
    ctx.fillStyle = '#cfeaff';
    ctx.font = `700 17px ${KFONT}`; ctx.textAlign = 'left';
    ctx.fillText('ODO 01234 km', 20, H - 22);
    ctx.textAlign = 'right';
    ctx.font = `800 14px ${KFONT}`;
    ctx.fillText('F', W - 118, H - 32);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i < 3 ? '#ffd24a' : '#1b5fb5'; ctx.fillRect(W - 112 + i * 22, H - 40, 16, 12); }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfeaff';
    ctx.fillText('T', W - 190, H - 32);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i < 2 ? '#5fe0ff' : '#1b5fb5'; ctx.fillRect(W - 172 + i * 22, H - 40, 16, 12); }
    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, set: draw };
}

// ---------- v4: 바이크 3종 & 헬멧 5색 (외형만 바뀜 — 주행 물리·축거·타이어 접지면 판정은 공식 그대로!) ----------
export const BIKE_STYLES = [
  { id: 'cruiser', name: '아퀼라 300S', short: '크루저', icon: '🏍️' },
  { id: 'naked', name: '네이키드 스트리트', short: '네이키드', icon: '⚡' },
  { id: 'classic', name: '클래식 레트로', short: '클래식', icon: '🎩' },
  { id: 'bobber', name: '커스텀 바버', short: '커스텀 바버', icon: '🖤' },
];
export const HELMET_COLORS = [
  { id: 'white', name: '화이트', hex: 0xf2f4f7, stripe: 0x15171b },
  { id: 'black', name: '블랙', hex: 0x1c1f25, stripe: 0x8f98a6 },
  { id: 'red', name: '레드', hex: 0xc41f2a, stripe: 0xf2f4f7 },
  { id: 'mint', name: '민트', hex: 0x3fd0b0, stripe: 0x123b33 },
  { id: 'gold', name: '골드', hex: 0xd9a83c, stripe: 0x2a2213 },
];

// ---------- v4: 아퀼라 300S / 네이키드 / 클래식 스타일 시험용 모터사이클 + 응시자 ----------
export function createBike(opts = {}) {
  const parked = !!opts.parked;
  const style = opts.style === 'naked' || opts.style === 'classic' || opts.style === 'bobber' ? opts.style : 'cruiser';
  const helmetSpec = HELMET_COLORS.find((h) => h.id === opts.helmetColor) || HELMET_COLORS[0];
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
    tank: style === 'bobber'
      ? phys({ color: 0xf2f1ec, roughness: 0.22, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.35 })
      : style === 'naked'
        ? std({ color: 0x4a5661, roughness: 0.28, metalness: 0.74, envMapIntensity: 1.55 })
        : style === 'classic'
          ? phys({ color: 0x0f5f4e, roughness: 0.2, metalness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.55 })
          : phys({ color: 0x121419, roughness: 0.32, metalness: 0.5, clearcoat: 0.85, clearcoatRoughness: 0.1, envMapIntensity: 1.3 }),
    fender: phys({ color: 0x101216, roughness: 0.46, metalness: 0.35, clearcoat: 0.45, clearcoatRoughness: 0.25, envMapIntensity: 1.05 }),
    gloss: phys({ color: 0x0b0c0f, roughness: 0.12, metalness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.4 }),
    leather: std({ color: 0x1b1917, roughness: 0.66 }),
    brownLeather: std({ color: 0x5a3a22, roughness: 0.72 }),
    rubber: std({ color: 0x0d0e10, roughness: 0.92 }),
    jacket: std({ color: 0x2a3546, roughness: 0.8 }),
    pants: std({ color: 0x202631, roughness: 0.85 }),
    boot: std({ color: 0x121418, roughness: 0.66 }),
    helmet: phys({ color: helmetSpec.hex, roughness: 0.2, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.3 }),
    helmetStripe: std({ color: helmetSpec.stripe, roughness: 0.42, metalness: 0.2 }),
    visor: phys({ color: 0x07090c, roughness: 0.04, metalness: 0.65, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
    skin: std({ color: 0xd8a886, roughness: 0.8 }),
    light: std({ color: 0xfff7e4, emissive: 0xfff0c4, emissiveIntensity: 0.95, roughness: 0.25 }),
    halo: new THREE.MeshBasicMaterial({ color: 0xeef8ff, toneMapped: false }),
    amber: std({ color: 0xffa22a, emissive: 0xff8500, emissiveIntensity: 1.25, roughness: 0.32 }),
    tail: std({ color: 0xd8232a, emissive: 0xc11a20, emissiveIntensity: 0.7, roughness: 0.3 }),
    vest: std({ color: 0xff7a00, emissive: 0x4a1e00, emissiveIntensity: 0.2, roughness: 0.65 }),
    spring: std({ color: 0x15171b, roughness: 0.62, metalness: 0.25, envMapIntensity: 0.25 }),
  };

  const WHEEL_R = 0.305;
  // v4 커스텀 바버: 노란 타이어 사이드월 원호 레터링 (BAJEULMO / MAGAZINE)
  const bobberSideMat = style === 'bobber'
    ? new THREE.MeshBasicMaterial({ map: makeTireSidewallTexture(), transparent: true, alphaTest: 0.08, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
    : null;

  // ---------- 바퀴 (검정 멀티스포크 알로이 + 브레이크 디스크/캘리퍼 + 뚱뚱한 보버 타이어) ----------
  const makeWheel = (isFront) => {
    const w = new THREE.Group();
    // v4 커스텀 바버: 뚱뚱한 앞/뒤 타이어 (같은 외경 유지 — 접지면 판정 무관, 외형만)
    const bob = style === 'bobber';
    const ringR = bob ? (isFront ? 0.205 : 0.198) : (isFront ? 0.225 : 0.228);
    const tubeR = bob ? (isFront ? 0.095 : 0.105) : (isFront ? 0.078 : 0.085); // 앞 120/80-16, 뒤 150/80-15
    const tire = new THREE.Mesh(new THREE.TorusGeometry(ringR, tubeR, 16, 36), M.tire);
    tire.rotation.y = Math.PI / 2;
    w.add(tire);
    // 타이어 옆면(사이드월) 링
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.TorusGeometry(ringR + tubeR * 0.42, 0.008, 6, 32), std({ color: 0x1c1e22, roughness: 0.8 }));
      sw.rotation.y = Math.PI / 2;
      sw.position.x = sx * tubeR * 0.72;
      w.add(sw);
      // v4 커스텀 바버: 노란 사이드월 포인트 링 + 원호 레터링 (BAJEULMO / MAGAZINE)
      if (bob) {
        const yl = new THREE.Mesh(new THREE.TorusGeometry(ringR + tubeR * 0.38, 0.005, 6, 36), std({ color: 0xf2c21a, roughness: 0.45, metalness: 0.05, emissive: 0x2a2000, emissiveIntensity: 0.25 }));
        yl.rotation.y = Math.PI / 2;
        yl.position.x = sx * tubeR * 0.82;
        w.add(yl);
        const rIn = ringR + tubeR * 0.45, rOut = ringR + tubeR * 0.79;
        const sideRing = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 56), bobberSideMat);
        sideRing.rotation.y = sx * Math.PI / 2;
        sideRing.position.x = sx * tubeR * 0.86;
        sideRing.renderOrder = 2;
        w.add(sideRing);
      }
    }
    const rimR = ringR - tubeR * 0.62;
    const rimMat = style === 'classic' ? M.chrome : M.rim;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.03, 10, 30), rimMat);
    rim.rotation.y = Math.PI / 2;
    w.add(rim);
    const rimInner = new THREE.Mesh(new THREE.TorusGeometry(rimR - 0.045, style === 'classic' ? 0.012 : 0.018, 8, 26), rimMat);
    rimInner.rotation.y = Math.PI / 2;
    w.add(rimInner);
    // 멀티스포크 — 크루저·네이키드: 검정 알로이 10/12개 / 클래식: 가는 크롬 와이어 스포크 20/24개
    const classicSpokes = style === 'classic';
    const nSp = classicSpokes ? (isFront ? 20 : 24) : (isFront ? 10 : 12);
    for (let i = 0; i < nSp; i++) {
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(classicSpokes ? 0.016 : (isFront ? 0.04 : 0.06), rimR * 1.9, classicSpokes ? 0.018 : 0.032),
        rimMat
      );
      sp.rotation.x = (i / nSp) * Math.PI;
      w.add(sp);
    }
    // 허브
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, isFront ? 0.13 : 0.16, 14), classicSpokes ? M.chrome : M.darkMetal);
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

  // 앞 보버 펜더 (v4: 스타일별 — 크루저 크롬 / 네이키드 숏 매트블랙 / 클래식 풀 크롬 / 커스텀 바버 초쇼트)
  const fenderMatFront = style === 'classic'
    ? M.chrome
    : style === 'naked'
      ? phys({ color: 0x1a1d22, roughness: 0.42, metalness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 1.0 })
      : style === 'bobber'
        ? std({ color: 0x121418, roughness: 0.5, metalness: 0.3 })
        : phys({ color: 0x8f98a6, roughness: 0.16, metalness: 0.92, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.7 });
  const ffender = new THREE.Mesh(
    new THREE.TorusGeometry(style === 'classic' ? 0.372 : 0.365, style === 'classic' ? 0.052 : 0.046, 12, 32, style === 'naked' ? 1.85 : (style === 'bobber' ? 1.3 : 2.55)),
    fenderMatFront
  );
  ffender.rotation.y = Math.PI / 2;
  ffender.rotation.z = style === 'naked' ? 0.78 : (style === 'bobber' ? 1.2 : 0.42);
  ffender.scale.x = style === 'naked' ? 1.45 : (style === 'classic' ? 1.78 : (style === 'bobber' ? 1.6 : 1.7));
  ffender.position.set(0, FA.y, FA.z);
  ffender.castShadow = true;
  steerGroup.add(ffender);
  // 펜더 스테이
  for (const sx of [-0.07, 0.07]) {
    rod(steerGroup, sx, FA.y + 0.05, FA.z - 0.10, sx, FA.y + 0.27, FA.z - 0.10, 0.008, M.darkMetal, 6);
  }

  // ---------- v4: 스타일별 헤드라이트 (같은 위치 — 1인칭 시야 그대로) ----------
  // v3.1: 1인칭에서 헤드라이트 아래로 앞 펜더·타이어 윗면이 보이도록 살짝 올리고 뒤로 붙임
  const hl = new THREE.Group();
  hl.position.set(0, 0.115, 0.165);
  if (style === 'classic') {
    // 클래식 — 큰 크롬 버킷 + 크롬 베젤 + 따뜻한 할로곤
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.098, 24, 16), M.chrome);
    b.scale.set(1, 1, 1.16); b.position.z = -0.025; hl.add(b);
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 12, 36), M.chrome);
    bez.position.z = 0.088; hl.add(bez);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.086, 36), M.light);
    lens.position.z = 0.086; hl.add(lens);
    const grid = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.084, 36), new THREE.MeshBasicMaterial({ color: 0xfff3cf, transparent: true, opacity: 0.25, toneMapped: false }));
    grid.position.z = 0.088; hl.add(grid);
  } else if (style === 'naked') {
    // 네이키드 — 매트 블랙 LED 라운드 램프 + 강한 화이트 LED 링
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 22, 16), M.matte);
    b.scale.set(1, 1, 1.08); b.position.z = -0.028; hl.add(b);
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.010, 12, 36), M.darkMetal);
    bez.position.z = 0.076; hl.add(bez);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.078, 36), M.halo);
    lens.position.z = 0.074; hl.add(lens);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.048, 0.062, 36), M.light);
    ring.position.z = 0.078; hl.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.032, 24), M.light);
    core.position.z = 0.079; hl.add(core);
  } else {
    // 크루저(아퀼라 300S) — 기존 그대로 / 커스텀 바버: 같은 형태에 매트 블랙 버킷
    const hlBucket = new THREE.Mesh(new THREE.SphereGeometry(0.086, 22, 16), style === 'bobber' ? M.matte : M.gloss);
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
  }
  // 헤드라이트 브래킷
  for (const sx of [-0.1, 0.1]) {
    rod(steerGroup, sx * 0.65, 0.05, 0.06, sx * 0.6, 0.03, 0.13, 0.012, M.darkMetal, 6);
  }
  steerGroup.add(hl);
  // v4: 야간·노을·비 올 때 켜지는 실제 헤드라이트 스포트라이트
  const headSpot = new THREE.SpotLight(0xfff1cf, 0, 40, 0.58, 0.7, 1.15);
  headSpot.position.set(0, 0.115, 0.26);
  const headTarget = new THREE.Object3D();
  headTarget.position.set(0, -0.25, 9);
  steerGroup.add(headSpot);
  steerGroup.add(headTarget);
  headSpot.target = headTarget;
  headSpot.visible = false;
  // 라운드 클래식 방향지시등 (v4: 참고 영상처럼 더 또렷한 주황 윙커 — 크롬 스토크 + 큰 앰버 볼)
  for (const sx of [-1, 1]) {
    rod(steerGroup, sx * 0.085, -0.01, 0.09, sx * 0.235, -0.05, 0.20, 0.010, M.chrome, 8);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 12), M.chrome);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sx * 0.24, -0.05, 0.225);
    steerGroup.add(collar);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), M.amber);
    bulb.scale.set(1, 1, 0.8);
    bulb.position.set(sx * 0.243, -0.05, 0.254);
    steerGroup.add(bulb);
  }

  // ---------- 플랫 알루미늄 테이퍼드 핸들바 + 클래식 그립 + 레버 + 미러 + 라운드 포드 계기판 ----------
  const mirrors = [];
  const BAR = { y: style === 'bobber' ? 0.205 : 0.245, z: style === 'bobber' ? -0.05 : -0.035 };
  // 라이저 (바버는 짧은 로우 라이저 — 로우 드래그 핸들바)
  for (const sx of [-0.055, 0.055]) {
    rod(steerGroup, sx, style === 'bobber' ? 0.19 : 0.185, 0.0, sx, BAR.y - 0.005, BAR.z, 0.019, M.darkMetal, 10);
  }
  const barClamp = new THREE.Mesh(new THREE.BoxGeometry(0.153, 0.034, 0.055), M.darkMetal);
  barClamp.position.set(0, BAR.y + 0.005, BAR.z);
  steerGroup.add(barClamp);
  // 테이퍼드 바 (가운데 굵고 끝으로 갈수록 가늘게)
  rod(steerGroup, -0.108, BAR.y, BAR.z, 0.108, BAR.y, BAR.z, 0.017, M.black, 10);
  for (const sx of [-1, 1]) {
    rod(steerGroup, sx * 0.108, BAR.y, BAR.z, sx * 0.189, BAR.y + 0.006, BAR.z - 0.012, 0.0145, M.black, 10);
    rod(steerGroup, sx * 0.189, BAR.y + 0.006, BAR.z - 0.012, sx * 0.243, BAR.y + 0.002, BAR.z - 0.004, 0.0135, M.black, 10);
    // 클래식 배럴 그립 (굵은 고무 + 링 홈 — 참고 영상 비율)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.135, 14), M.rubber);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.30375, BAR.y + 0.002, BAR.z - 0.004);
    steerGroup.add(grip);
    for (const gx of [0.27, 0.30375, 0.3375]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.004, 6, 16), M.rubber);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * gx, BAR.y + 0.002, BAR.z - 0.004);
      steerGroup.add(ring);
    }
    // 바엔드 웨이트 (작은 크롬 캡)
    const endW = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.024, 12), M.chrome);
    endW.rotation.z = Math.PI / 2;
    endW.position.set(sx * 0.3726, BAR.y + 0.002, BAR.z - 0.004);
    steerGroup.add(endW);
    // 스위치 하우징
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, 0.06), M.black);
    sw.position.set(sx * 0.2205, BAR.y, BAR.z - 0.005);
    steerGroup.add(sw);
    // v4: 오른쪽 스위치 하우징의 빨간 킬스위치 (참고 영상)
    if (sx === -1) {
      const kill = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.032), std({ color: 0xd8201e, emissive: 0x8a120c, emissiveIntensity: 0.9, roughness: 0.35 }));
      kill.position.set(sx * 0.2088, BAR.y + 0.032, BAR.z + 0.012);
      steerGroup.add(kill);
    }
    // 브레이크/클러치 레버 (크롬)
    rod(steerGroup, sx * 0.225, BAR.y, BAR.z + 0.03, sx * 0.3555, BAR.y - 0.004, BAR.z + 0.075, 0.008, M.chrome, 8);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), M.chrome);
    ball.position.set(sx * 0.3582, BAR.y - 0.004, BAR.z + 0.078);
    steerGroup.add(ball);
    // 원형 크롬 스토크 미러 (반사 유리 포함)
    rod(steerGroup, sx * 0.2475, BAR.y + 0.02, BAR.z, sx * 0.306, BAR.y + 0.18, BAR.z - 0.02, 0.008, M.chrome, 8);
    const mirHead = new THREE.Group();
    mirHead.position.set(sx * 0.3105, BAR.y + 0.20, BAR.z - 0.025);
    mirHead.rotation.y = Math.PI - sx * 0.16;
    mirHead.rotation.x = 0.1;
    const mirBack = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), M.gloss);
    mirBack.scale.set(1.06, 0.92, 1);
    mirBack.position.z = -0.006;
    mirBack.rotation.y = Math.PI;
    mirHead.add(mirBack);
    const mirRim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 10, 28), M.chrome);
    mirRim.scale.set(1.06, 0.92, 1);
    mirHead.add(mirRim);
    // v3.1: 실시간 후방 미러 — Game이 WebGLRenderTarget 텍스처를 map으로 갈아끼운다(초기값은 정적 폴백).
    const mirMat = new THREE.MeshBasicMaterial({ map: makeMirrorTexture(), toneMapped: false });
    const mirGlass = new THREE.Mesh(new THREE.CircleGeometry(0.070, 24), mirMat);
    mirGlass.scale.set(1.06, 0.92, 1);
    mirHead.add(mirGlass);
    const mirStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 6), M.darkMetal);
    mirStem.position.set(0, -0.078, -0.004);
    mirHead.add(mirStem);
    steerGroup.add(mirHead);
    mirrors.push({ side: sx, head: mirHead, glass: mirGlass, mat: mirMat });
  }

  // 라운드 클래식 타코미터 포드 — v4: 아퀼라 300 비대칭 계기판 (왼쪽 원형 타코미터 + 오른쪽 반원 푸른 백라이트 LCD)
  const gOff = style === 'bobber' ? -0.038 : 0;   // 바버: 로우 드래그 바에 맞춰 계기판도 약간 내림
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(0.122, 0.312 + gOff, -0.07);
  gaugeGroup.rotation.order = 'YXZ';
  gaugeGroup.rotation.y = 0.28;
  gaugeGroup.rotation.x = 0.92;
  const podBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 28), M.gloss);
  podBody.rotation.x = Math.PI / 2;
  gaugeGroup.add(podBody);
  const podBack = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 12), M.gloss);
  podBack.scale.set(1, 1, 0.45);
  podBack.position.z = 0.035;
  gaugeGroup.add(podBack);
  const podBezel = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.011, 12, 36), M.chrome);
  podBezel.position.z = -0.047;
  gaugeGroup.add(podBezel);
  const tach = parked ? null : makeTachometer();
  const lcd = parked ? null : makeLcdGauge();
  const dialMat = new THREE.MeshBasicMaterial({
    map: tach ? tach.texture : new THREE.CanvasTexture(document.createElement('canvas')),
    toneMapped: false,
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.076, 36), dialMat);
  dial.position.z = -0.048;
  dial.rotation.y = Math.PI;
  gaugeGroup.add(dial);
  rod(steerGroup, 0.055, 0.21, -0.03, 0.118, 0.278 + gOff, -0.07, 0.014, M.darkMetal, 8);
  steerGroup.add(gaugeGroup);
  // 오른쪽 LCD 유닛 (반원 느낌의 작은 푸른 백라이트 창 — 타코미터 오른쪽에 나란히)
  const lcdGroup = new THREE.Group();
  lcdGroup.position.set(-0.058, 0.292 + gOff, -0.056);
  lcdGroup.rotation.order = 'YXZ';
  lcdGroup.rotation.y = -0.18;
  lcdGroup.rotation.x = 0.98;
  const lcdBody = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.080, 0.028), M.gloss);
  lcdGroup.add(lcdBody);
  const lcdMat = new THREE.MeshBasicMaterial({
    map: lcd ? lcd.texture : new THREE.CanvasTexture(document.createElement('canvas')),
    toneMapped: false,
  });
  const lcdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.120, 0.071), lcdMat);
  lcdFace.position.z = -0.0152;
  lcdFace.rotation.y = Math.PI;
  lcdGroup.add(lcdFace);
  rod(steerGroup, -0.02, 0.21, -0.03, -0.054, 0.258 + gOff, -0.056, 0.011, M.darkMetal, 8);
  steerGroup.add(lcdGroup);
  const gauge = { set: (kmh) => { if (tach) tach.set(kmh); if (lcd) lcd.set(kmh); } };

  // ======================================================================
  //                       차체 — 아퀼라 300S 보버 크루저
  // ======================================================================
  // ---------- v4: 스타일별 연료탱크 (같은 Lathe 기본형 — 크기·재질·데칼만 변경) ----------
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
  if (style === 'naked') { tank.scale.set(1.2, 0.74, 0.94); tank.position.set(0, 0.88, 0.1); }
  else if (style === 'classic') { tank.scale.set(1.1, 0.84, 1.02); tank.position.set(0, 0.885, 0.1); }
  else if (style === 'bobber') { tank.scale.set(1.0, 0.70, 0.84); tank.position.set(0, 0.9, 0.09); }   // 화이트 피넛 탱크
  else { tank.scale.set(1.16, 0.76, 1); tank.position.set(0, 0.875, 0.11); }
  tank.castShadow = true;
  lean.add(tank);
  // 탱크 무릎 그립 패드 (크루저·네이키드) / 크롬 사이드 패널 (클래식) / 매트 블랙 패드 (바버)
  for (const sx of [-1, 1]) {
    const padMat = style === 'classic' ? M.chrome : M.matte;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), padMat);
    pad.scale.set(style === 'classic' ? 0.2 : (style === 'bobber' ? 0.22 : 0.28), style === 'classic' ? 1.15 : 1.35, style === 'classic' ? 1.35 : 1.5);
    pad.position.set(sx * (style === 'bobber' ? 0.128 : (style === 'naked' ? 0.152 : 0.146)), style === 'bobber' ? 0.885 : 0.865, 0.17);
    lean.add(pad);
    // 핀스트라이프 + 스타일 데칼
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.235, 0.059),
      new THREE.MeshStandardMaterial({ map: makeTankDecalTexture(style), transparent: true, alphaTest: 0.08, roughness: 0.45, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    decal.position.set(sx * (style === 'bobber' ? 0.133 : (style === 'naked' ? 0.158 : (style === 'classic' ? 0.148 : 0.153))), style === 'bobber' ? 0.915 : 0.905, 0.16);
    decal.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    decal.scale.setScalar(style === 'bobber' ? 0.86 : 1);
    lean.add(decal);
  }
  // 연료 캡 (크롬 — 바버는 블랙 캡)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.018, 16), style === 'bobber' ? M.black : M.chrome);
  cap.position.set(0, style === 'classic' ? 1.005 : (style === 'naked' ? 0.99 : (style === 'bobber' ? 0.985 : 0.995)), style === 'bobber' ? 0.24 : 0.27);
  lean.add(cap);

  // ---------- v4: 스타일별 시트 ----------
  if (style === 'naked') {
    // 네이키드 — 짧은 싱글 시트 + 각진 테일 카울
    const seatMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 6, 16), M.leather);
    seatMain.rotation.x = Math.PI / 2;
    seatMain.scale.set(1.16, 0.54, 1);
    seatMain.position.set(0, 0.755, -0.34);
    seatMain.castShadow = true;
    lean.add(seatMain);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.15, 0.36), M.tank);
    cowl.position.set(0, 0.80, -0.69);
    cowl.rotation.x = -0.16;
    cowl.castShadow = true;
    lean.add(cowl);
    const cowlTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.12), M.matte);
    cowlTip.position.set(0, 0.855, -0.9);
    lean.add(cowlTip);
    for (const sx of [-1, 1]) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.28), M.matte);
      sc.position.set(sx * 0.115, 0.665, -0.42);
      lean.add(sc);
    }
  } else if (style === 'classic') {
    // 클래식 — 두툼한 갈색 벤치 시트 + 크롬 트림
    const seatMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.40, 6, 16), M.brownLeather);
    seatMain.rotation.x = Math.PI / 2;
    seatMain.scale.set(1.2, 0.58, 1);
    seatMain.position.set(0, 0.765, -0.46);
    seatMain.castShadow = true;
    lean.add(seatMain);
    for (const sx of [-1, 1]) {
      rod(lean, sx * 0.15, 0.70, -0.16, sx * 0.145, 0.72, -0.80, 0.012, M.chrome, 8);
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.13, 0.32), M.chrome);
      sc.position.set(sx * 0.118, 0.685, -0.42);
      lean.add(sc);
    }
  } else if (style === 'bobber') {
    // v4 커스텀 바버 — 낮은 솔로 시트 + 크롬 스프링 + 짧은 사이드 커버
    const seatMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.10, 6, 16), M.leather);
    seatMain.rotation.x = Math.PI / 2;
    seatMain.scale.set(1.26, 0.58, 1);
    seatMain.position.set(0, 0.725, -0.30);
    seatMain.castShadow = true;
    lean.add(seatMain);
    for (const sx of [-0.09, 0.09]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 10), M.chrome);
      sp.position.set(sx, 0.675, -0.50);
      lean.add(sp);
    }
    for (const sx of [-1, 1]) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, 0.26), M.matte);
      sc.position.set(sx * 0.115, 0.65, -0.38);
      lean.add(sc);
    }
  } else {
    // 크루저 — 기존 다이아몬드 퀼팅 2중 시트 (낮은 710mm 보버 시트)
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
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.004, 4, 20, Math.PI), std({ color: 0x4a4038, roughness: 0.7 }));
      st.rotation.set(0, Math.PI / 2, Math.PI / 2);
      st.scale.set(1.1, 0.5, 1);
      st.position.set(0, 0.83, -0.26 - i * 0.14);
      lean.add(st);
    }
    for (const sx of [-1, 1]) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.34), M.matte);
      sc.position.set(sx * 0.12, 0.68, -0.42);
      lean.add(sc);
    }
  }

  // ---------- V-트윈 296cc 엔진 (60° V + 다크 실버 냉각 핀 — 바버: 45° V + 블랙아웃)
  const crank = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.25, 0.42), style === 'bobber' ? M.black : M.darkMetal);
  crank.position.set(0, 0.42, 0.0);
  lean.add(crank);
  for (const sx of [-1, 1]) {
    const cc = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.055, 20), style === 'bobber' ? M.darkMetal : M.brushed);
    cc.rotation.z = Math.PI / 2;
    cc.position.set(sx * 0.155, 0.42, 0.02);
    lean.add(cc);
    const cc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.065, 14), style === 'bobber' ? M.black : M.darkMetal);
    cc2.rotation.z = Math.PI / 2;
    cc2.position.set(sx * 0.17, 0.42, 0.02);
    lean.add(cc2);
  }
  const makeCylinder = (tilt, zoff) => {
    const cg = new THREE.Group();
    cg.position.set(0, 0.52, zoff);
    cg.rotation.x = tilt;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.25, 14), style === 'bobber' ? M.black : M.darkMetal);
    core.position.y = 0.125;
    cg.add(core);
    // 냉각 핀 7장 — 바버는 블랙아웃 핀
    const finMat = style === 'bobber' ? M.darkMetal : M.darkSilver;
    for (let i = 0; i < 7; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.1, 0.013, 16), finMat);
      fin.position.y = 0.04 + i * 0.034;
      cg.add(fin);
    }
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.045, 14), style === 'bobber' ? M.black : M.brushed);
    head.position.y = 0.275;
    cg.add(head);
    const capHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.028, 14), style === 'bobber' ? M.darkMetal : M.darkSilver);
    capHead.position.y = 0.305;
    cg.add(capHead);
    lean.add(cg);
    return cg;
  };
  // 바버 45° V트윈(±22.5°) / 기본 60° V트윈(±24°)
  const vTilt = style === 'bobber' ? 0.3927 : 0.42;
  makeCylinder(vTilt, 0.105);    // 앞 실린더 (+전방 24°)
  makeCylinder(-vTilt, -0.06);   // 뒤 실린더 (-후방 24°) → 60° V

  // 프레임 튜브 (매트 블랙) — v3.1: 1인칭 시선(핸들 아래→앞 펜더)을 가리지 않도록 헤드튜브·백본·다운튜브 앞단을 살짝 낮춤
  rod(lean, 0, 0.955, 0.50, 0, 1.01, 0.455, 0.028, M.darkMetal, 10);  // 헤드튜브
  rod(lean, 0, 0.86, 0.46, 0, 0.40, 0.22, 0.028, M.black, 10);        // 다운튜브
  rod(lean, 0, 0.86, 0.44, 0, 0.80, -0.26, 0.026, M.black, 10);       // 백본
  for (const sx of [-0.085, 0.085]) {
    rod(lean, sx, 0.80, -0.24, sx, 0.735, -0.88, 0.022, M.black, 8);  // 시트 레일
    rod(lean, sx * 1.2, 0.42, -0.20, sx * 1.1, 0.31, -0.72, 0.03, M.black, 10); // 스윙암
  }
  rod(lean, -0.105, 0.42, -0.20, 0.105, 0.42, -0.20, 0.026, M.darkMetal, 8); // 스윙암 피벗

  // ---------- v4: 스타일별 배기 — 크루저(기존 우측 트윈 샷건) / 네이키드(짧은 업스웩트) / 클래식(양쪽 크롬 피쉬테일) / 커스텀 바버(쇼트 듀얼) ----------
  if (style === 'bobber') {
    // v4 커스텀 바버: 짧고 굵은 듀얼 배기파이프 (오른쪽 2개, 블랙아웃 + 짙은 스틸 팁)
    const tipMat = std({ color: 0x7a828c, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.2 });
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.34, 16), M.matte);
    up.rotation.x = Math.PI / 2 + 0.06;
    up.position.set(-0.235, 0.425, -0.44);
    lean.add(up);
    const upTip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 16), tipMat);
    upTip.rotation.x = Math.PI / 2 + 0.06;
    upTip.position.set(-0.235, 0.435, -0.625);
    lean.add(upTip);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.046, 0.28, 16), M.matte);
    lo.rotation.x = Math.PI / 2 + 0.04;
    lo.position.set(-0.245, 0.345, -0.36);
    lean.add(lo);
    const loTip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 16), tipMat);
    loTip.rotation.x = Math.PI / 2 + 0.04;
    loTip.position.set(-0.245, 0.35, -0.51);
    lean.add(loTip);
    rod(lean, -0.07, 0.68, 0.18, -0.16, 0.47, 0.05, 0.026, M.black, 10);
    rod(lean, -0.16, 0.47, 0.05, -0.225, 0.445, -0.24, 0.026, M.black, 10);
    rod(lean, -0.07, 0.63, -0.08, -0.17, 0.40, -0.10, 0.025, M.black, 10);
    rod(lean, -0.17, 0.40, -0.10, -0.238, 0.36, -0.22, 0.025, M.black, 10);
  } else if (style === 'naked') {
    // 네이키드 — 매트 블랙 짧은 업스웩트 머플러 + 슬래쉬 크롬 팁
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.56, 16), M.matte);
    ex.rotation.x = Math.PI / 2 - 0.16;
    ex.position.set(-0.235, 0.50, -0.50);
    lean.add(ex);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.08, 16), M.chrome);
    tip.rotation.x = Math.PI / 2 - 0.16;
    tip.position.set(-0.235, 0.545, -0.78);
    lean.add(tip);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.06, 0.2, 16), M.darkMetal);
    shield.rotation.x = Math.PI / 2 - 0.16;
    shield.position.set(-0.235, 0.475, -0.34);
    lean.add(shield);
    rod(lean, -0.07, 0.70, 0.20, -0.16, 0.50, 0.05, 0.025, M.chrome, 10);
    rod(lean, -0.16, 0.50, 0.05, -0.225, 0.465, -0.22, 0.025, M.chrome, 10);
    // 네이키드 — 라디에이터 + 사이드 슈라우드 + 벨리팬
    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.07), M.darkMetal);
    rad.position.set(0, 0.60, 0.31);
    rad.rotation.x = 0.18;
    lean.add(rad);
    for (const sx of [-1, 1]) {
      const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.20), M.tank);
      shroud.position.set(sx * 0.17, 0.58, 0.22);
      shroud.rotation.y = sx * -0.25;
      lean.add(shroud);
    }
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.42), M.matte);
    belly.position.set(0, 0.29, 0.02);
    lean.add(belly);
  } else if (style === 'classic') {
    // 클래식 — 양쪽으로 나오는 긴 크롬 피쉬테일 머플러 (진짜 클래식의 상징)
    for (const sx of [-1, 1]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.74, 16), M.chrome);
      ex.rotation.x = Math.PI / 2 + 0.03;
      ex.position.set(sx * 0.225, 0.37, -0.58);
      lean.add(ex);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.12, 16), M.chrome);
      tip.rotation.x = Math.PI / 2 + 0.12;
      tip.position.set(sx * 0.225, 0.385, -0.99);
      lean.add(tip);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.05, 16), M.darkMetal);
      band.rotation.x = Math.PI / 2 + 0.03;
      band.position.set(sx * 0.225, 0.372, -0.28);
      lean.add(band);
      rod(lean, sx * 0.07, 0.70, 0.20, sx * 0.16, 0.43, 0.02, 0.024, M.chrome, 10);
      rod(lean, sx * 0.16, 0.43, 0.02, sx * 0.225, 0.40, -0.22, 0.024, M.chrome, 10);
      // 클래식 크롬 크래시 바 (엔진 앞쪽 작은 ¸자 가드)
      const bar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 8, 20, Math.PI), M.chrome);
      bar.rotation.set(0, Math.PI / 2, Math.PI / 2);
      bar.position.set(sx * 0.21, 0.50, 0.12);
      lean.add(bar);
    }
  } else {
    // 크루저 — 기존 우측 트윈 스태거드 샷건 머플러 + 방열 커버 그대로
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
    rod(lean, -0.07, 0.70, 0.20, -0.15, 0.47, 0.10, 0.025, M.chrome, 10);
    rod(lean, -0.15, 0.47, 0.10, -0.205, 0.45, -0.20, 0.025, M.chrome, 10);
    rod(lean, -0.07, 0.66, -0.10, -0.16, 0.42, -0.12, 0.024, M.chrome, 10);
    rod(lean, -0.16, 0.42, -0.12, -0.215, 0.37, -0.20, 0.024, M.chrome, 10);
    for (let i = 0; i < 4; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.02, 0.03), M.black);
      slot.position.set(-0.272, 0.44, -0.34 - i * 0.045);
      lean.add(slot);
    }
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

  // 리어 짧은 보버 펜더 (v4: 스타일별 크롬/매트/기본 — 바버는 타이어에 바짝 붙은 초쇼트 로우 펜더) + LED 테일램프 + 라운드 방향지시등 + 번호판
  const rfenderMat = style === 'classic' ? M.chrome : (style === 'naked' || style === 'bobber') ? M.matte : M.fender;
  const rfender = new THREE.Mesh(
    new THREE.TorusGeometry(style === 'bobber' ? 0.368 : 0.355, style === 'classic' ? 0.048 : (style === 'bobber' ? 0.05 : 0.042), 10, 24, style === 'naked' ? 1.15 : (style === 'bobber' ? 0.95 : 1.5)),
    rfenderMat
  );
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
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.31), M.helmetStripe);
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

  return {
    yaw, lean, steerGroup, frontWheel, rearWheel, legL, legR, upper, helmet, arms, rider, gauge, WHEEL_R, mirrors,
    headSpot, headTarget, style,
    setHelmet(id) {
      const h = HELMET_COLORS.find((c) => c.id === id) || HELMET_COLORS[0];
      M.helmet.color.setHex(h.hex);
      M.helmetStripe.color.setHex(h.stripe);
      return h.id;
    },
  };
}

// ---------- 월드 전체 ----------
export function buildWorld(scene, scoreboard) {
  const sky = buildSky(scene);
  const ground = buildGround(scene);
  const bg = buildBackground(scene, scoreboard);
  const props = bg.props;

  // 연속진로전환 콘 5개소 — v4.6: 각 지점에 콘 3개를 가로로 나란히(검-주-검) + 노란 연결바, 좌-우-좌-우-좌 지그재그
  const slalomCones = COURSES.slalom.cones.map((c, i) => {
    const m = makeSlalomConeGroup();
    m.position.set(c.x, 0, D2Z(c.d));
    m.userData = { index: i, knocked: false, fallT: 0, dir: 0 };
    scene.add(m);
    return m;
  });

  // 조명 (PMREM 환경광 + 해·달 그림자)
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8f927c, 0.55);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.06);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -21;
  sun.shadow.camera.right = 21;
  sun.shadow.camera.top = 21;
  sun.shadow.camera.bottom = -21;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.024;
  sun.shadow.radius = 1.9;
  scene.add(sun);
  scene.add(sun.target);
  const SUN_OFFSET = new THREE.Vector3(15, 30, 17);

  // ---------- v4: 가로등 포인트 라이트 (야간·노을·비 올 때만 켜짐) ----------
  const lampLights = [];
  const lampOrder = [0, 8, 9, 10, 2, 4, 7, 6];
  for (const idx of lampOrder) {
    const sp = bg.lampLightSpots[idx];
    if (!sp) continue;
    const pl = new THREE.PointLight(0xffe2b0, 0, 44, 1.7);
    pl.position.set(sp.x, 4.9, sp.z);
    pl.visible = false;
    scene.add(pl);
    lampLights.push(pl);
  }
  let lampBudget = lampLights.length;
  let lampLevel = 0;    // 0..1 — 날씨 프리셋의 lamps.lights

  // ---------- v4: 비 파티클 (LineSegments 한 드로우콜, 빗줄기) ----------
  const RAIN_MAX = 1200;
  let rainBudget = 800;
  let rainOn = false;
  const rainPos = new Float32Array(RAIN_MAX * 6);
  const rainDrop = new Float32Array(RAIN_MAX * 4); // x, y, z, speed
  const rnd = (() => { let s = 424242; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  for (let i = 0; i < RAIN_MAX; i++) {
    rainDrop[i * 4] = (rnd() - 0.5) * 48;
    rainDrop[i * 4 + 1] = rnd() * 22;
    rainDrop[i * 4 + 2] = (rnd() - 0.5) * 48;
    rainDrop[i * 4 + 3] = 17 + rnd() * 7;
  }
  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPos, 3);
  rainAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainAttr);
  rainGeo.setDrawRange(0, 0);
  const rainMat = new THREE.LineBasicMaterial({ color: 0xb9d3ee, transparent: true, opacity: 0.42, depthWrite: false, fog: false, toneMapped: false });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 3;
  scene.add(rainMesh);
  let rainCX = 0, rainCZ = 0;
  function updateRain(dt, bx, bd) {
    if (!rainOn) return;
    const n = Math.min(RAIN_MAX, rainBudget);
    const cx = bx, cz = -bd;
    for (let i = 0; i < n; i++) {
      let x = rainDrop[i * 4], y = rainDrop[i * 4 + 1], z = rainDrop[i * 4 + 2];
      const sp = rainDrop[i * 4 + 3];
      y -= sp * dt;
      x += 2.4 * dt;   // 살짝 부는 바람
      if (y < 0 || Math.abs(x - cx) > 30 || Math.abs(z - cz) > 30) {
        x = cx + (rnd() - 0.5) * 44;
        z = cz + (rnd() - 0.5) * 44;
        y = 10 + rnd() * 12;
      }
      rainDrop[i * 4] = x; rainDrop[i * 4 + 1] = y; rainDrop[i * 4 + 2] = z;
      const o = i * 6;
      // 빗줄기: 아래점 → 위점(진행 반대 방향으로 0.55m)
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x - 0.08; rainPos[o + 4] = y + 0.55; rainPos[o + 5] = z - 0.02;
    }
    rainAttr.needsUpdate = true;
    rainGeo.setDrawRange(0, n * 2);
  }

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

  // ---------- v4: 날씨 적용 ----------
  function applyLampLights() {
    for (let i = 0; i < lampLights.length; i++) {
      const pl = lampLights[i];
      const on = lampLevel > 0 && i < lampBudget;
      pl.visible = on;
      pl.intensity = on ? lampLevel * 260 : 0;
    }
  }
  function setWeather(id) {
    const p = getWeatherPreset(id);
    const u = sky.material.uniforms;
    u.top.value.setHex(p.sky.top);
    u.mid.value.setHex(p.sky.mid);
    u.bottom.value.setHex(p.sky.bottom);
    u.sunColor.value.setHex(p.sky.sunColor);
    u.sunDir.value.set(p.sun.offset[0], p.sun.offset[1], p.sun.offset[2]).normalize();
    u.cloudTh.value = p.sky.cloudTh;
    u.cloudMix.value = p.sky.cloudMix;
    u.cloudLight.value.set(p.sky.cloudLight[0], p.sky.cloudLight[1], p.sky.cloudLight[2]);
    u.cloudShade.value.set(p.sky.cloudShade[0], p.sky.cloudShade[1], p.sky.cloudShade[2]);
    u.stars.value = p.sky.stars;
    u.sunSize.value = p.sky.sunSize;
    u.horizonGlow.value = p.sky.horizonGlow;

    if (scene.fog) {
      scene.fog.color.setHex(p.fog.color);
      scene.fog.near = p.fog.near;
      scene.fog.far = p.fog.far;
    }
    hemi.color.setHex(p.hemi.sky);
    hemi.groundColor.setHex(p.hemi.ground);
    hemi.intensity = p.hemi.intensity;
    ambient.color.setHex(p.ambient.color);
    ambient.intensity = p.ambient.intensity;
    sun.color.setHex(p.sun.color);
    sun.intensity = p.sun.intensity;
    SUN_OFFSET.set(p.sun.offset[0], p.sun.offset[1], p.sun.offset[2]);
    // 그림자 카메라 거리 (낮은 해도 그림자가 길게)
    sun.shadow.camera.far = 120;

    bg.lampHeadMat.emissiveIntensity = p.lamps.emissive;
    bg.lampHeadMat.emissive.setHex(p.lamps.emissive > 1.5 ? 0xfff6dc : 0xfff3d0);
    bg.lampGlowMat.opacity = p.lamps.sprite;
    lampLevel = p.lamps.lights;
    applyLampLights();

    for (const m of bg.apartmentMats) m.emissiveIntensity = p.apartments.emissive;

    ground.grassMat.color.setHex(p.grass);
    ground.asphaltMat.color.setHex(p.asphalt);
    const wet = !!p.wet;
    ground.asphaltMat.roughness = wet ? 0.38 : 1.0;
    ground.asphaltMat.metalness = 0.0;
    ground.asphaltMat.envMapIntensity = wet ? 1.45 : 0.55;
    ground.asphaltMat.bumpScale = wet ? 0.75 : 1.4;
    ground.yellowMat.roughness = wet ? 0.34 : 1.0;
    ground.yellowMat.envMapIntensity = wet ? 1.25 : 0.5;
    ground.puddles.visible = wet;
    rainOn = !!p.rain;
    rainMesh.visible = rainOn;
    contactShadow.material.opacity = p.contactOpacity;
    return p;
  }

  function setLampBudget(n) { lampBudget = Math.max(0, n | 0); applyLampLights(); }
  function setRainBudget(n) { rainBudget = Math.max(0, Math.min(RAIN_MAX, n | 0)); }
  function setShadowQuality(size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }

  return {
    sky, ground, slalomCones, sun, SUN_OFFSET, hemi, ambient, contactShadow, props, lampLights,
    setWeather, setLampBudget, setRainBudget, setShadowQuality,
    update(dt, info) {
      props.update(dt, info);
      updateRain(dt, info.bx || 0, info.bd || 0);
    },
    react(kind) { props.react(kind); },
  };
}

// ---------- v4: 고스트 바이크 (반투명 시안/골드 실루엣) — 내 최고 기록과 나란히 주행 ----------
export function createGhostBike(colorHex = 0x35e0ff) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const matSoft = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false });
  const yaw = new THREE.Group();
  g.add(yaw);
  const lean = new THREE.Group();
  yaw.add(lean);
  // 바퀴 2개
  for (const z of [0.71, -0.72]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 8, 24), mat);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.305, z);
    lean.add(w);
  }
  // 프레임/포크
  const addRod = (ax, ay, az, bx, by, bz, r, m = mat) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), m);
    c.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    lean.add(c);
  };
  addRod(0, 0.305, 0.71, 0, 0.95, 0.5, 0.03);
  addRod(0, 0.5, 0.2, 0, 0.42, -0.72, 0.035);
  addRod(0, 0.9, 0.45, 0, 0.8, -0.35, 0.04);
  // 탱크 + 시트 + 꼬리
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), matSoft);
  tank.scale.set(0.95, 0.72, 1.55);
  tank.position.set(0, 0.9, 0.1);
  lean.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.62), matSoft);
  seat.position.set(0, 0.78, -0.45);
  lean.add(seat);
  // 핸들
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), mat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.13, 0.44);
  lean.add(bar);
  // 응시자 실루엣 (상체 + 헬멧)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 4, 8), matSoft);
  torso.position.set(0, 1.28, -0.32);
  lean.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat);
  helmet.position.set(0, 1.55, -0.3);
  lean.add(helmet);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  g.visible = false;
  g.userData.lean = lean;
  return g;
}

// ---------- v4: 감점 핀 마커 (반투명 빨간 기둥 + −10 스프라이트) ----------
export function createPenaltyPin(x, d, index) {
  const g = new THREE.Group();
  const red = 0xff3b30;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.40, 28),
    new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.renderOrder = 6;
  g.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.06, 2.4, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  beam.position.y = 1.22;
  beam.renderOrder = 5;
  g.add(beam);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: makePinSpriteTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  sprite.scale.set(0.72, 0.72, 1);
  sprite.position.y = 2.05;
  sprite.renderOrder = 7;
  g.add(sprite);
  g.position.set(x, 0, -d);
  g.userData.index = index;
  return g;
}
