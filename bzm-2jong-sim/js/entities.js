// 3D 월드(낮 기능시험장) + 시험용 모터사이클/응시자 모델
import * as THREE from 'three';
import { COURSES, ORDER, YARD, GUIDE_POINTS, courseBoundaryLines } from './course.js?v=18';
import {
  makeAsphaltTextures, makeGrassTexture, makeConcreteTexture, makeBuildingTexture, makeBuildingSideTexture,
  makeLabelTexture, makeChainLinkTexture, makeVestBackTexture, makeTankTexture, makeCloudTexture,
  makeBannerTexture, makeAdBannerTexture, KFONT,
} from './textures.js?v=18';

// ---------- v2: 시험장 광고 현수막 7종 (우리 채널 홍보) ----------
const AD_BANNERS = [
  { key: 'bajeulmo', bg: '#ff7a1a', bg2: '#ff5a00', accent: '#15171b', titleColor: '#ffffff', subText: '@bajeulmo · 글로벌 바이크 매거진', subColor: '#fff3e0', tag: '글로벌 바이크 매거진', tagBg: '#15171b', tagText: '#ffb400', title: '바즐모' },
  { key: 'dawn', bg: '#12203f', bg2: '#0b1428', accent: '#f0b54a', titleColor: '#f7e3b0', subText: '소등연기 · 서한 — 감성 락발라드 / R&B', subColor: '#c9b07a', tag: '새벽 레코드', tagBg: '#f0b54a', tagText: '#0b1428', title: '새벽 레코드' },
  { key: 'runpop', bg: '#f2fbff', bg2: '#d4f1ff', accent: '#06b6d4', titleColor: '#083b52', subText: '매거진 플리 — 달리는 순간의 플레이리스트', subColor: '#0e7490', tag: '매거진 플리', tagBg: '#06b6d4', tagText: '#ffffff', title: '러닝팝' },
  { key: 'pokemon', bg: '#e6312b', bg2: '#b71c1c', accent: '#ffffff', titleColor: '#ffffff', subText: '포켓몬 카드 공략 · 데일리 뉴스', subColor: '#ffe1de', tag: '리치맨 포켓몬', tagBg: '#ffffff', tagText: '#c62828', title: '리치맨 포켓몬' },
  { key: 'aibrief', bg: '#12306b', bg2: '#0a1d42', accent: '#ffc81a', titleColor: '#ffffff', subText: 'AI 뉴스 & 미스터리 도감', subColor: '#ffe28a', tag: '오늘의 AI 브리핑', tagBg: '#ffc81a', tagText: '#0a1d42', title: '오늘의 AI 브리핑' },
  { key: 'travel', bg: '#e8fbf5', bg2: '#c4f2e3', accent: '#0e9f7a', titleColor: '#065f46', subText: '초보 해외여행 가이드', subColor: '#0f766e', tag: '같이가자 여행', tagBg: '#0e9f7a', tagText: '#ffffff', title: '같이가자 여행' },
  { key: 'ad', bg: '#ffd21f', bg2: '#ffb800', accent: '#15171b', titleColor: '#15171b', subText: '바즐모 파트너 입점 환영 — 배너 · 협찬 문의', subColor: '#3a2a00', tag: '광고 · 협찬 문의', tagBg: '#15171b', tagText: '#ffd21f', title: '광고 · 협찬 문의' },
  // ↓ 제휴·협찬 자리 예시 배너 (특정 업체명 없이 일반 문구만 — 거짓 광고 아님)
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

// ---------- 하늘 ----------
function buildSky(scene) {
  const geo = new THREE.SphereGeometry(420, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2c74d2) },
      mid: { value: new THREE.Color(0x8ec4f1) },
      bottom: { value: new THREE.Color(0xeaf5ff) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
      void main(){
        float h = normalize(vP).y;
        vec3 c = mix(bottom, mid, smoothstep(0.0, 0.20, h));
        c = mix(c, top, smoothstep(0.20, 0.78, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -10;
  scene.add(sky);

  // 구름
  const cloudTex = makeCloudTexture();
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
  let seed = 5;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 22; i++) {
    const s = new THREE.Sprite(cloudMat);
    const ang = rnd() * Math.PI * 2;
    const rad = 180 + rnd() * 170;
    const y = 58 + rnd() * 80;
    s.position.set(Math.cos(ang) * rad, y, -40 + Math.sin(ang) * rad);
    const sc = 55 + rnd() * 95;
    s.scale.set(sc * 1.9, sc * 0.85, 1);
    scene.add(s);
  }
  return sky;
}

// ---------- 바닥/마킹 ----------
function buildGround(scene) {
  const group = new THREE.Group();

  // 풀밭(배경 전체)
  const grassTex = makeGrassTexture(4);
  grassTex.repeat.set(60, 60);
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520),
    new THREE.MeshStandardMaterial({ map: grassTex, color: 0x9bb67d, roughness: 1 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(-6, -0.03, -40);
  grass.receiveShadow = true;
  group.add(grass);

  // 아스팔트 시험장
  const yardW = YARD.x1 - YARD.x0;
  const yardL = YARD.d1 - YARD.d0;
  const { map: asphaltMap, rough: asphaltRough } = makeAsphaltTextures(8);
  asphaltMap.repeat.set(yardW / 7.5, yardL / 7.5);
  asphaltRough.repeat.copy(asphaltMap.repeat);
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(yardW, yardL),
    new THREE.MeshStandardMaterial({ map: asphaltMap, roughnessMap: asphaltRough, roughness: 1.0, metalness: 0.0, color: 0xffffff })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set((YARD.x0 + YARD.x1) / 2, 0, D2Z((YARD.d0 + YARD.d1) / 2));
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // 경계 커브(연석)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.9 });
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

  // 노란 검지선
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xffc81a });
  const lineGroup = new THREE.Group();
  for (const id of ORDER) {
    const c = COURSES[id];
    for (const [x1, d1, x2, d2] of courseBoundaryLines(c)) {
      lineGroup.add(segmentBox(x1, d1, x2, d2, 0.085, 0.012, yellowMat, 0.008));
    }
  }
  group.add(lineGroup);

  // 흰색 표선: 출발선, 결승선, 연결 구간 점선
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });
  group.add(segmentBox(-2.0, 2.3, 2.0, 2.3, 0.28, 0.012, whiteMat, 0.008));
  group.add(segmentBox(-15.2, 81.0, -10.8, 81.0, 0.30, 0.012, whiteMat, 0.008));
  // 결승선 체커 무늬
  const blackMat = new THREE.MeshBasicMaterial({ color: 0x15171b });
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 0) continue;
    const cx = -15.0 + (i + 0.5) * 0.733;
    const sq = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.013, 0.22), blackMat);
    sq.position.set(cx, 0.009, D2Z(81.0));
    group.add(sq);
  }
  // 연결 구간 점선 (출발 → 굴절, 굴절 → 곡선 등)
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xdfe5ea });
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

  // 좁은길 판(폭 40cm, 높이 5cm, 길이 15m)
  const concreteTex = makeConcreteTexture(4);
  concreteTex.repeat.set(1, 14);
  const plankMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xf2efe8, roughness: 0.92 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 15.0), plankMat);
  plank.position.set(-13, 0.025, D2Z(47.5));
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);
  // 판 위 노란 가장자리선
  for (const sx of [-0.165, 0.165]) {
    group.add(segmentBox(-13 + sx, 40.06, -13 + sx, 54.94, 0.04, 0.008, yellowMat, 0.054));
  }
  // 판 앞뒤 출입 경계 흰선
  group.add(segmentBox(-13.2, 40.0, -12.8, 40.0, 0.06, 0.008, whiteMat, 0.054));
  group.add(segmentBox(-13.2, 55.0, -12.8, 55.0, 0.06, 0.008, whiteMat, 0.054));

  // 추천 주행선(가이드라인) — 청록 점선 리본
  const guide = buildGuideMesh(GUIDE_POINTS);
  group.add(guide);

  // 코스 이름 라벨(아스팔트 페인트)
  const labelGroup = new THREE.Group();
  const addLabel = (tex, x, d, w, h, rot = 0) => {
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.96 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot;
    m.position.set(x, 0.015, D2Z(d));
    labelGroup.add(m);
  };
  addLabel(makeLabelTexture('출    발', { color: '#ffffff', size: 76, font: 900 }), 4.4, 2.3, 3.4, 1.0);
  addLabel(makeLabelTexture('① 굴절코스', { color: '#ffffff', sub: '폭 1.0m · 직각 두 번', size: 62 }), 5.7, 5.0, 4.9, 1.4);
  addLabel(makeLabelTexture('② 곡선코스', { color: '#ffffff', sub: '반지름 6m S자 · 폭 1.0m', size: 62 }), -1.4, 26.5, 6.0, 1.6);
  addLabel(makeLabelTexture('③ 좁은길코스', { color: '#ffffff', sub: '폭 40cm · 높이 5cm · 길이 15m', size: 58 }), -6.6, 45.0, 6.4, 1.7);
  addLabel(makeLabelTexture('④ 연속진로전환', { color: '#ffffff', sub: '콘 5개 · 4.5m 간격', size: 58 }), -6.6, 68.0, 6.4, 1.7);
  addLabel(makeLabelTexture('결 승', { color: '#ffffff', size: 72, font: 900 }), -8.0, 81.0, 3.0, 0.95);
  group.add(labelGroup);

  // 연습용 주황 콘(코스 옆 장식)
  const decoCones = [
    [-1.6, 2.3], [1.6, 2.3], [-8.6, 18.8], [-13.6, 37.8], [-12.4, 37.8], [-10.2, 56.2], [-15.8, 56.2], [-15.2, 80.2], [-10.8, 80.2],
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
  // 누적 거리 segs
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
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.55, metalness: 0.02 })
  );
  body.position.y = 0.045 + h / 2;
  g.add(body);
  const bandR1 = h * 0.30 * (1 - 0.36), bandR2 = h * 0.30 * (1 - 0.60);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(bandR2 + 0.006, bandR1 + 0.006, h * 0.2, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf6f7f8, roughness: 0.4, side: THREE.DoubleSide })
  );
  band.position.y = 0.045 + h * 0.48;
  g.add(band);
  setShadow(g, true, false);
  return g;
}

// ---------- 건물/전광판/울타리/나무 ----------
function buildBackground(scene, scoreboard) {
  const group = new THREE.Group();

  // 기능시험장 건물
  const bw = 34, bh = 9.5, bd = 10;
  const frontTex = makeBuildingTexture();
  const sideTex = makeBuildingSideTexture();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.95 });
  const bMats = [
    new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.9 }),
    roofMat,
    wallMat,
    new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.85 }),
    wallMat,
  ];
  const building = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMats);
  building.position.set(-6, bh / 2, -88 - bd / 2);
  building.castShadow = true;
  building.receiveShadow = true;
  group.add(building);

  // 옥상 난간 + 물탱크
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.4, 0.45, bd + 0.4), new THREE.MeshStandardMaterial({ color: 0xd9d7d0, roughness: 0.9 }));
  parapet.position.set(-6, bh + 0.22, -88 - bd / 2);
  group.add(parapet);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.2, 16), new THREE.MeshStandardMaterial({ color: 0xaeb4bb, roughness: 0.7, metalness: 0.3 }));
  tank.position.set(-18, bh + 1.5, -94);
  tank.castShadow = true;
  group.add(tank);
  const ac1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.6), new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.8 }));
  ac1.position.set(3, bh + 0.95, -93);
  ac1.castShadow = true;
  group.add(ac1);

  // 차양(출입구 캐노피)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7, 0.28, 2.6), new THREE.MeshStandardMaterial({ color: 0x2b5f9e, roughness: 0.6 }));
  canopy.position.set(-6, 3.9, -86.9);
  canopy.castShadow = true;
  group.add(canopy);

  // 옥상 전광판(점수)
  const sbGroup = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.6, metalness: 0.3 }));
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

  // 철조망 울타리
  const fenceTex = makeChainLinkTexture(4);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.6, metalness: 0.5 });
  const fenceH = 2.1;
  const addFenceRun = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, fenceH, 8), postMat);
      post.position.set(x1 + dx * t, fenceH / 2, z1 + dz * t);
      post.castShadow = true;
      group.add(post);
    }
    const tex = fenceTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(len / 1.6, fenceH / 1.6);
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.28, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.3, color: 0xdfe6ec });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), mat);
    mesh.position.set((x1 + x2) / 2, fenceH / 2, (z1 + z2) / 2);
    mesh.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    group.add(mesh);
    // 상단 파이프
    for (const yy of [fenceH, fenceH * 0.5]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), postMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      pipe.position.set((x1 + x2) / 2, yy, (z1 + z2) / 2);
      group.add(pipe);
    }
  };
  addFenceRun(YARD.x0 - 0.3, D2Z(YARD.d0), YARD.x0 - 0.3, D2Z(YARD.d1) + 4);
  addFenceRun(YARD.x1 + 0.3, D2Z(YARD.d0), YARD.x1 + 0.3, D2Z(YARD.d1) + 4);
  addFenceRun(YARD.x0 - 0.3, D2Z(YARD.d0), YARD.x1 + 0.3, D2Z(YARD.d0));
  // 건물 좌우로 이어지는 뒷울타리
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

  // ---------- v2: 시험장 펜스·건물 광고 현수막 (채널 홍보) ----------
  // 절차적 캔버스 텍스처 — 외부 이미지 0. 코스 검지선을 가리지 않도록 경기장 바깥(펜스·건물)에만 배치.
  const adTex = AD_BANNERS.map((spec) => makeAdBannerTexture(spec));
  const adMat = adTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide }));
  const addFenceBanner = (specIdx, side, d, w = 5.6, h = 1.34, y = 1.24) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adMat[specIdx]);
    if (side === 'right') {
      m.position.set(YARD.x1 - 0.34, y, D2Z(d));   // 펜스 안쪽(경기장 쪽) — 철조망에 가려지지 않게
      m.rotation.y = -Math.PI / 2;
    } else {
      m.position.set(YARD.x0 + 0.34, y, D2Z(d));
      m.rotation.y = Math.PI / 2;
    }
    group.add(m);
    // 상·하단 현수막 고정끈(가늘게)
    for (const dy of [h / 2, -h / 2]) {
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, w), new THREE.MeshStandardMaterial({ color: 0x3b424b, roughness: 0.7 }));
      rope.position.set(m.position.x, y + dy, D2Z(d));
      group.add(rope);
    }
  };
  // 오른쪽 펜스 (x1) — 진행 방향 (기존 6m 지점 현수막과 겹치지 않게 16m부터)
  addFenceBanner(0, 'right', 16);
  addFenceBanner(2, 'right', 23.5);
  addFenceBanner(4, 'right', 38);
  addFenceBanner(7, 'right', 45.5);
  addFenceBanner(5, 'right', 53);
  addFenceBanner(1, 'right', 66.5);
  addFenceBanner(8, 'right', 74);
  // 왼쪽 펜스 (x0) — 진행 방향 (기존 10m 지점 현수막과 겹치지 않게 17.5m부터)
  addFenceBanner(3, 'left', 17.5);
  addFenceBanner(6, 'left', 27);
  addFenceBanner(9, 'left', 35);
  addFenceBanner(1, 'left', 43);
  addFenceBanner(2, 'left', 59);
  addFenceBanner(5, 'left', 67);
  addFenceBanner(4, 'left', 75);
  // 건물 외벽 대형 현수막 3장 (전 구간에서 잘 보이는 배경)
  const addWallBanner = (specIdx, x, y, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adMat[specIdx]);
    m.position.set(x, y, -87.9);
    group.add(m);
  };
  addWallBanner(0, -16.0, 6.5, 9.4, 2.35);
  addWallBanner(5, -6.2, 6.5, 9.4, 2.35);
  addWallBanner(4, 3.6, 6.5, 9.4, 2.35);
  // 펜스 밖 대형 입간판(무빙 포스트) 3개 — 펜스 위로 보이는 원경 광고판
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

  // 나무들
  const rnd = (() => { let s = 20261228; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b30, roughness: 0.95 });
  const leafCols = [0x3f7f3c, 0x4c8f42, 0x5a9c4a, 0x3a7638, 0x6aa650];
  const leafMats = leafCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
  const coneGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 8);
  const addTree = (x, z, s = 1) => {
    const t = new THREE.Group();
    const h = (3.0 + rnd() * 1.8) * s;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.set(s, h, s);
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    t.add(trunk);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const r = (1.25 + rnd() * 0.9) * s;
      const leaf = new THREE.Mesh(coneGeo, leafMats[Math.floor(rnd() * leafMats.length)]);
      leaf.scale.set(r, r * 0.92, r);
      leaf.position.set((rnd() - 0.5) * 1.2 * s, h + (rnd() - 0.2) * 1.3 * s, (rnd() - 0.5) * 1.2 * s);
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
  // 건물 옆 큰 나무
  addTree(-26.5, -91, 1.5);
  addTree(14.5, -91, 1.5);
  addTree(-27.5, 4, 1.2);
  addTree(15.5, 6, 1.2);

  scene.add(group);
  return group;
}

// ---------- v2: 핸들 마운트 디지털 속도계 (1인칭 시야용, 조향을 따라 회전) ----------
function makeGaugeMesh() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  let last = -1;
  const draw = (kmh) => {
    const k = Math.max(0, Math.min(99, Math.round(Number(kmh) || 0)));
    if (k === last) return;
    last = k;
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ff8a00';
    ctx.lineWidth = 9;
    ctx.strokeRect(4.5, 4.5, 247, 119);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 92px ${KFONT}`;
    ctx.fillText(String(k), 152, 68);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 28px ${KFONT}`;
    ctx.fillText('km/h', 162, 86);
    ctx.fillStyle = '#7fd6ff';
    ctx.font = `800 24px ${KFONT}`;
    ctx.fillText('속도', 162, 44);
    t.needsUpdate = true;
  };
  draw(0);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.14),
    new THREE.MeshBasicMaterial({ map: t, toneMapped: false })
  );
  return { mesh, set: draw };
}

// ---------- 시험용 모터사이클 + 응시자 ----------
export function createBike() {
  const yaw = new THREE.Group();       // 위치 + 방향(rotation.y = phi + PI)
  const lean = new THREE.Group();      // 기울기(rotation.z)
  yaw.add(lean);

  const M = {
    tire: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.92 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xd7dbe0, roughness: 0.32, metalness: 0.85 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.22, metalness: 0.95 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.7 }),
    black: new THREE.MeshStandardMaterial({ color: 0x191b1f, roughness: 0.45, metalness: 0.35 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff8a00, roughness: 0.55 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8 }),
    jacket: new THREE.MeshStandardMaterial({ color: 0x27313f, roughness: 0.8 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.85 }),
    boot: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.7 }),
    helmet: new THREE.MeshStandardMaterial({ color: 0xf3f5f7, roughness: 0.22, metalness: 0.05 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x12161c, roughness: 0.15, metalness: 0.6 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd8a886, roughness: 0.8 }),
    light: new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.7, roughness: 0.3 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd8232a, emissive: 0xc11a20, emissiveIntensity: 0.55, roughness: 0.4 }),
  };

  const add = (parent, mesh, x = 0, y = 0, z = 0) => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const cyl = (r1, r2, h, mat, seg = 14) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

  // 원통을 두 점 사이에 연결
  const rod = (parent, ax, ay, az, bx, by, bz, r, mat, seg = 10) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    parent.add(m);
    return m;
  };

  // 휠 생성 함수
  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.058, 12, 28), M.tire);
    tire.rotation.y = Math.PI / 2; // 축을 X축으로
    w.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 8, 26), M.rim);
    rim.rotation.y = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 12), M.darkMetal);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5), M.rim);
      sp.rotation.x = a; // 휠 평면(X축 직교면) 회전
      w.add(sp);
    }
    // 브레이크 디스크
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 18), M.chrome);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = 0.05;
    w.add(disc);
    return w;
  };

  const WHEEL_R = 0.30;

  // ----- 앞부분(조향 그룹): 피벗은 헤드튜브 -----
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 1.02, 0.52);
  lean.add(steerGroup);
  const FZ = 0.70 - 0.52;    // 0.18
  const FY = WHEEL_R - 1.02; // -0.72
  const frontWheel = makeWheel();
  frontWheel.position.set(0, FY, FZ);
  steerGroup.add(frontWheel);
  // 포크 2개 (휠 중심 ~ 헤드튜브)
  for (const fx of [-0.085, 0.085]) {
    rod(steerGroup, fx, FY, FZ, fx, 0.0, 0.0, 0.026, M.chrome, 10);
  }
  // 앞 펜더
  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 8, 20, Math.PI * 0.95), M.black);
  fender.rotation.y = Math.PI / 2;
  fender.rotation.x = 0;
  fender.rotation.z = Math.PI * 0.02;
  fender.position.set(0, FY, FZ);
  fender.scale.set(1.0, 1.0, 1.25);
  steerGroup.add(fender);
  // 헤드라이트
  const hlBody = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), M.chrome);
  hlBody.scale.set(1, 1, 1.15);
  hlBody.position.set(0, 0.02, 0.12);
  steerGroup.add(hlBody);
  const hlLens = new THREE.Mesh(new THREE.CircleGeometry(0.098, 20), M.light);
  hlLens.position.set(0, 0.02, 0.245);
  steerGroup.add(hlLens);
  // 핸들바
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.70, 10), M.darkMetal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.06, -0.04);
  steerGroup.add(bar);
  for (const gx of [-0.3, 0.3]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 10), M.black);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(gx, 0.06, -0.04);
    steerGroup.add(grip);
    // 미러
    rod(steerGroup, gx * 0.92, 0.07, -0.04, gx * 1.02, 0.30, -0.04, 0.012, M.darkMetal, 6);
    const mir = box(0.13, 0.085, 0.03, M.darkMetal);
    mir.position.set(gx * 1.04, 0.33, -0.04);
    steerGroup.add(mir);
    // 클러치/브레이크 레버
    rod(steerGroup, gx * 0.9, 0.06, -0.02, gx * 1.12, 0.05, 0.10, 0.01, M.chrome, 6);
  }
  // 계기판 + v2 디지털 속도계 + 스크린(카울)
  const dash = box(0.28, 0.05, 0.17, M.darkMetal);
  dash.position.set(0, 0.24, 0.02);
  dash.rotation.x = 0.5;
  steerGroup.add(dash);
  const gauge = makeGaugeMesh();
  gauge.mesh.position.set(0, 0.288, 0.045);
  gauge.mesh.rotation.x = -(Math.PI / 2) - 0.61;
  gauge.mesh.rotation.z = Math.PI;
  steerGroup.add(gauge.mesh);
  // 헤드라이트 카울(주황 네이셸) + 스모크 스크린
  const cowlMat = new THREE.MeshStandardMaterial({ color: 0xff8a00, roughness: 0.45, metalness: 0.15 });
  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 12), cowlMat);
  cowl.scale.set(1.02, 0.8, 1.0);
  cowl.position.set(0, 0.02, 0.09);
  steerGroup.add(cowl);
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x18222e, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.13), screenMat);
  screenMesh.position.set(0, 0.235, 0.135);
  screenMesh.rotation.x = -0.5;
  steerGroup.add(screenMesh);

  // ----- 차체 -----
  // 엔진 블록
  add(lean, box(0.34, 0.34, 0.44, M.darkMetal), 0, 0.50, 0.02);
  add(lean, box(0.30, 0.17, 0.30, M.chrome), 0, 0.70, 0.10);
  // 실린더 피트
  for (let i = 0; i < 4; i++) add(lean, box(0.33, 0.02, 0.24, M.black), 0, 0.63 + i * 0.045, 0.11);
  // 프레임 다운튜브
  rod(lean, 0, 0.96, 0.47, 0, 0.52, 0.20, 0.03, M.black, 8);
  rod(lean, 0, 0.95, 0.46, 0, 0.80, -0.45, 0.035, M.black, 8);
  // 연료탱크 (구형 + 스트라이프 텍스처)
  const tankTex = makeTankTexture();
  const tankMat = new THREE.MeshStandardMaterial({ map: tankTex, roughness: 0.3, metalness: 0.45 });
  const tankGeo = new THREE.SphereGeometry(1, 24, 16);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.scale.set(0.205, 0.19, 0.43);
  tank.position.set(0, 0.86, 0.16);
  lean.add(tank);
  // 시트
  const seat = box(0.30, 0.085, 0.62, M.seat);
  seat.position.set(0, 0.95, -0.34);
  lean.add(seat);
  const seatRear = box(0.26, 0.10, 0.12, M.seat);
  seatRear.position.set(0, 1.0, -0.66);
  lean.add(seatRear);
  // 리어 펜더 / 테일램프 / 번호판
  const rfender = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 20, Math.PI * 0.8), M.black);
  rfender.rotation.y = Math.PI / 2;
  rfender.rotation.z = Math.PI * 0.25;
  rfender.position.set(0, WHEEL_R, -0.70);
  rfender.scale.set(1, 1, 1.2);
  lean.add(rfender);
  const tail = box(0.14, 0.06, 0.05, M.tail);
  tail.position.set(0, 0.72, -1.0);
  lean.add(tail);
  const plate = box(0.19, 0.12, 0.02, new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.6 }));
  plate.position.set(0, 0.58, -1.03);
  plate.rotation.x = -0.25;
  lean.add(plate);
  // 리어 휠
  const rearWheel = makeWheel();
  rearWheel.position.set(0, WHEEL_R, -0.70);
  lean.add(rearWheel);
  // 리어 쇽업소버
  for (const sx of [-0.135, 0.135]) {
    rod(lean, sx, WHEEL_R + 0.03, -0.70, sx, 0.84, -0.52, 0.026, M.chrome, 8);
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 10), M.orange);
    spring.position.set(sx, 0.74, -0.62);
    spring.rotation.x = 0.42;
    lean.add(spring);
  }
  // 배기구 (오른쪽 -x? 왼쪽 +x) — +x 쪽에
  rod(lean, 0.13, 0.42, 0.18, 0.20, 0.34, -0.5, 0.036, M.chrome, 10);
  const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.62, 12), M.chrome);
  muff.position.set(0.21, 0.37, -0.78);
  muff.rotation.x = Math.PI / 2 - 0.14;
  lean.add(muff);
  // 발판(페그)
  for (const sx of [-0.21, 0.21]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), M.darkMetal);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(sx, 0.42, 0.0);
    lean.add(peg);
  }

  // ----- 응시자 -----
  // 상체(앞으로 살짝 기울임)
  const upper = new THREE.Group();
  upper.position.set(0, 1.0, -0.30);
  upper.rotation.x = 0.24;
  lean.add(upper);

  // 조끼 몸통 + 등판 패치
  const vestTex = makeVestBackTexture();
  const vestMats = [M.orange, M.orange, M.orange, M.orange, M.orange, new THREE.MeshStandardMaterial({ map: vestTex, roughness: 0.65 })];
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.50, 0.30), vestMats);
  // BoxGeometry 면 순서: +x, -x, +y, -y, +z(앞), -z(뒤) → 등판(-z)에 패치 텍스처
  vest.position.set(0, 0.34, 0.02);
  upper.add(vest);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.20, 6, 12), M.jacket);
  torso.position.set(0, 0.50, 0.04);
  upper.add(torso);
  // 목
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), M.skin);
  neck.position.set(0, 0.68, 0.0);
  upper.add(neck);

  // 헬멧
  const helmet = new THREE.Group();
  helmet.position.set(0, 1.78, -0.02);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 16), M.helmet);
  hd.scale.set(1, 1.02, 1.08);
  helmet.add(hd);
  const visor = box(0.22, 0.085, 0.08, M.visor);
  visor.position.set(0, 0.01, 0.145);
  helmet.add(visor);
  const stripe = box(0.055, 0.03, 0.30, M.black);
  stripe.position.set(0, 0.158, -0.01);
  helmet.add(stripe);
  lean.add(helmet);

  // 팔 (어깨 → 그립) — 1인칭에서는 숨김
  const arms = new THREE.Group();
  lean.add(arms);
  for (const sx of [-1, 1]) {
    rod(arms, sx * 0.22, 1.50, -0.08, sx * 0.30, 1.30, 0.14, 0.055, M.jacket, 10);
    rod(arms, sx * 0.30, 1.30, 0.14, sx * 0.30, 1.08, 0.48, 0.05, M.jacket, 10);
    // 장갑 손
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), M.boot);
    hand.position.set(sx * 0.30, 1.07, 0.49);
    arms.add(hand);
  }
  // 어꺼 연결
  rod(arms, -0.22, 1.50, -0.08, 0.22, 1.50, -0.08, 0.07, M.jacket, 10);

  // 다리(골반 피벗 그룹) — 발 내딛기 애니메이션용
  const makeLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, 1.0, -0.22);
    // 허벅지
    rod(g, 0, 0, 0, side * 0.06, -0.20, 0.34, 0.075, M.pants, 10);
    // 정강이
    rod(g, side * 0.06, -0.20, 0.34, side * 0.07, -0.58, 0.26, 0.06, M.pants, 10);
    // 부츠
    const bt = box(0.11, 0.11, 0.27, M.boot);
    bt.position.set(side * 0.07, -0.64, 0.34);
    g.add(bt);
    lean.add(g);
    return g;
  };
  const legL = makeLeg(1);   // +x = 차체 왼쪽
  const legR = makeLeg(-1);
  // 골반
  const hips = box(0.34, 0.16, 0.26, M.pants);
  hips.position.set(0, 1.02, -0.30);
  lean.add(hips);

  setShadow(lean, true, false);
  gauge.mesh.castShadow = false;
  gauge.mesh.receiveShadow = false;
  return { yaw, lean, steerGroup, frontWheel, rearWheel, legL, legR, upper, helmet, arms, gauge, WHEEL_R };
}

// ---------- 월드 전체 ----------
export function buildWorld(scene, scoreboard) {
  buildSky(scene);
  const ground = buildGround(scene);
  buildBackground(scene, scoreboard);

  // 연속진로전환 콘 5개
  const slalomCones = COURSES.slalom.cones.map((c, i) => {
    const m = makeSmallCone(0.62);
    m.position.set(c.x, 0, D2Z(c.d));
    m.userData = { index: i, knocked: false, fallT: 0, dir: 0 };
    scene.add(m);
    return m;
  });

  // 조명
  const hemi = new THREE.HemisphereLight(0xd6ecff, 0x8f9678, 0.95);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.12);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1da, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(sun.target);
  const SUN_OFFSET = new THREE.Vector3(15, 30, 17);

  return { ground, slalomCones, sun, SUN_OFFSET, hemi };
}
