// v2 — BZM 스포츠 네이키드 모터사이클(전면 재제작) + 1인칭 콕핏 + 환경맵
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roadX } from './track.js?v=4';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  t.canvas = c; return t;
}

/* ───────── 환경맵(노을/야경 그라디언트 → PMREM) ───────── */
export function createEnvMaps(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const mk = (night) => {
    const t = canvasTex(512, 256, (g, W, H) => {
      const grd = g.createLinearGradient(0, 0, 0, H);
      if (!night) { [[0, '#2c5aa8'], [.30, '#78a0d2'], [.45, '#f6d6a8'], [.5, '#ecbf8a'], [.52, '#80654c'], [1, '#33271f']].forEach(([p, c]) => grd.addColorStop(p, c)); }
      else { [[0, '#04050e'], [.34, '#171046'], [.47, '#6a2d86'], [.5, '#42205e'], [.52, '#150f2a'], [1, '#06040d']].forEach(([p, c]) => grd.addColorStop(p, c)); }
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      const glow = (x, y, r, c0, c1) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c0); rg.addColorStop(1, c1); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); };
      if (!night) { glow(.18 * W, .348 * H, 70, 'rgba(255,244,214,1)', 'rgba(255,170,70,0)'); glow(.18 * W, .348 * H, 150, 'rgba(255,190,100,.55)', 'rgba(255,170,70,0)'); }
      else {
        glow(.328 * W, .331 * H, 40, 'rgba(210,225,255,1)', 'rgba(120,120,255,0)');
        let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (let i = 0; i < 90; i++) { g.fillStyle = ['#ffb347', '#4de8ff', '#ff4fd8', '#ffe9b0'][Math.floor(r() * 4)]; g.fillRect(r() * W, H * (.44 + r() * .06), 2 + r() * 4, 2 + r() * 2); }
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pm.fromEquirectangular(t); t.dispose(); return rt.texture;
  };
  const env = { day: mk(false), night: mk(true) };
  pm.dispose(); return env;
}

/* ───────── 공통 지오메트리 도우미 ───────── */
function tube(parent, a, b, r0, r1, mat, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, seg, 1), mat);
  _d.subVectors(b, a); const len = _d.length();
  m.position.copy(a).addScaledVector(_d, .5); m.quaternion.setFromUnitVectors(UP, _d.normalize()); m.scale.y = len;
  parent.add(m); return m;
}
function strut(parent, a, b, sx, sy, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 1), mat);
  _d.subVectors(b, a); const len = _d.length();
  m.position.copy(a).addScaledVector(_d, .5); m.quaternion.setFromUnitVectors(ZAX, _d.normalize()); m.scale.z = len;
  parent.add(m); return m;
}
function ball(parent, p, sx, sy, sz, mat, seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(8, seg * .75 | 0)), mat);
  m.position.copy(p); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function box(parent, p, sx, sy, sz, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.copy(p); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
// 가동 팔다리(원통 + 관절구)
function limb(parent, r0, r1, mat) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 10, 1), mat);
  const s0 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat), s1 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
  s0.scale.setScalar(r0); s1.scale.setScalar(r1); g.add(c, s0, s1); parent.add(g);
  return {
    g, set(a, b) {
      _d.subVectors(b, a); const len = _d.length();
      c.position.copy(a).addScaledVector(_d, .5); c.quaternion.setFromUnitVectors(UP, _d.normalize()); c.scale.set(1, len, 1);
      s0.position.copy(a); s1.position.copy(b);
    },
  };
}


// 같은 재질의 정적 파츠를 한 메시로 병합 → 드로우콜 절감(모바일)
function mergeStatic(parent) {
  const byMat = new Map();
  for (const c of parent.children) {
    if (c.isMesh && !c.userData.keep && c.geometry && !c.isInstancedMesh) { if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const gs = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      return g;
    });
    const mm = new THREE.Mesh(mergeGeometries(gs, false), mat);
    parent.add(mm); list.forEach((m) => { parent.remove(m); m.geometry.dispose(); });
  }
}
/* ───────── 타이어/휠 ───────── */
function tireGeo(R, t, w, seg = 44) {
  const rc = R - t / 2, hh = t / 2, hw = w / 2, e = .55, pts = [], N = 30;
  const sp = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p);
  for (let i = 0; i <= N; i++) { const ph = -Math.PI + (i / N) * Math.PI * 2; pts.push(new THREE.Vector2(rc + hh * sp(Math.cos(ph), e), hw * sp(Math.sin(ph), e))); }
  return new THREE.LatheGeometry(pts, seg);
}
function treadTex() {
  return canvasTex(512, 128, (g, W, H) => {
    g.fillStyle = '#2a2a2d'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#050505'; g.lineWidth = 5;
    for (let k = 0; k < 64; k++) {
      const x = k * W / 64;
      g.beginPath(); g.moveTo(x, H * .5); g.lineTo(x + 10, H * .2); g.stroke();
      g.beginPath(); g.moveTo(x, H * .5); g.lineTo(x + 10, H * .8); g.stroke();
    }
    g.fillStyle = '#050505'; g.fillRect(0, H * .495, W, 4);
    g.fillStyle = '#3a3a3e'; g.fillRect(0, 0, W, H * .12); g.fillRect(0, H * .88, W, H * .12);
  }, { linear: true });
}
function discTex() {
  return canvasTex(256, 256, (g, W) => {
    g.clearRect(0, 0, W, W);
    g.fillStyle = '#c9cfd8'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let ring = 0; ring < 3; ring++) { const rr = 78 + ring * 17, n = 18 + ring * 4; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring * .2; g.beginPath(); g.arc(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr, 4.5, 0, 7); g.fill(); } }
    g.beginPath(); g.arc(128, 128, 54, 0, 7); g.fill();
  });
}
function makeWheel(R, t, w, M, discs) {
  const spin = new THREE.Group(), inner = new THREE.Group(); inner.rotation.z = Math.PI / 2; spin.add(inner);
  const tire = new THREE.Mesh(tireGeo(R, t, w), M.tire); inner.add(tire);
  for (const sg of [-1, 1]) { const g = new THREE.RingGeometry(R - t * .95, R - .02, 40); g.rotateX(sg > 0 ? -Math.PI / 2 : Math.PI / 2); const m = new THREE.Mesh(g, M.sw); m.position.y = sg * (w * .5 + .003); m.renderOrder = 2; inner.add(m); }
  const Rin = R - t;
  const rim = new THREE.Mesh(new THREE.LatheGeometry([V2(Rin - .028, -.05), V2(Rin + .004, -.062), V2(Rin + .004, .062), V2(Rin - .028, .05)], 36), M.alloy); rim.material.side = THREE.DoubleSide; inner.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .1, 14), M.alloy); inner.add(hub);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, rm = (.04 + Rin - .02) / 2, len = Rin - .06;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(.03, .016, len), M.alloy);
    sp.position.set(Math.sin(a) * rm, 0, Math.cos(a) * rm); sp.rotation.y = a; inner.add(sp);
  }
  for (const d of discs) {
    const g = new THREE.RingGeometry(d.r0, d.r1, 48); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, M.disc); m.position.y = d.y; inner.add(m);
  }
  return spin;
}
const V2 = (x, y) => new THREE.Vector2(x, y);
function swTex() {
  return canvasTex(512, 512, (g, W) => {
    g.clearRect(0, 0, W, W); g.translate(W / 2, W / 2);
    const txt = 'BZM SPORT', rad = W * .405; g.fillStyle = 'rgba(232,236,244,.88)'; g.font = '800 40px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = .115, a0 = -step * (txt.length - 1) / 2;
    for (let i = 0; i < txt.length; i++) { g.save(); g.rotate(a0 + i * step); g.translate(0, -rad); g.fillText(txt[i], 0, 0); g.restore(); }
    g.font = '700 26px system-ui,Arial,sans-serif'; g.fillStyle = 'rgba(255,170,60,.85)';
    const t2 = 'CLIFF RIDE', s2 = .09, b0 = -s2 * (t2.length - 1) / 2;
    for (let i = 0; i < t2.length; i++) { g.save(); g.rotate(Math.PI + b0 + i * s2); g.translate(0, -rad); g.fillText(t2[i], 0, 0); g.restore(); }
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2 + Math.PI / 4); g.fillRect(-2, -rad - 14, 4, 28); g.restore(); }
  });
}

/* ───────── 바이크 본체 ───────── */
export function createBike(env) {
  const group = new THREE.Group(), ext = new THREE.Group(); group.add(ext);
  group.scale.setScalar(1.3);
  const envMats = [];
  const reg = (m) => { envMats.push(m); return m; };
  const phys = (o) => reg(new THREE.MeshPhysicalMaterial(o)), std = (o) => reg(new THREE.MeshStandardMaterial(o));

  const tankTex = canvasTex(256, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#ff9a2a'; g.fillRect(0, H * .72, W, 5); g.fillStyle = '#35e6ff'; g.fillRect(0, H * .72 + 9, W, 3);
    g.font = '900 64px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.fillText('BZM', W / 2, H * .55);
    g.font = '700 14px system-ui,Arial,sans-serif'; g.fillStyle = '#ffc23d'; g.fillText('CLIFF RIDE', W / 2, H * .72 - 6);
  });
  const quiltTex = canvasTex(128, 128, (g, W) => {
    g.fillStyle = '#434859'; g.fillRect(0, 0, W, W);
    g.strokeStyle = '#1c1f27'; g.lineWidth = 3;
    for (let i = -W; i < W * 2; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + W, W); g.stroke(); g.beginPath(); g.moveTo(i, W); g.lineTo(i + W, 0); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 0; y < W; y += 22) for (let x = 0; x < W; x += 22) g.fillRect(x + 8, y + 8, 5, 5);
  }, { repeat: [2, 2] });
  const patchTex = canvasTex(256, 160, (g, W, H) => {
    g.fillStyle = '#12141a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ff9a2a'; g.fillRect(0, 0, W, 12); g.fillStyle = '#35e6ff'; g.fillRect(0, 18, W, 6);
    g.font = '900 78px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('BZM', W / 2, H * .72);
  });
  const plateTex = canvasTex(128, 80, (g, W, H) => { g.fillStyle = '#f2f2ea'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(3, 3, W - 6, H - 6); g.fillStyle = '#111'; g.font = '900 46px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.fillText('BZM', W / 2, H * .66); });
  const tread = treadTex();

  const M = {
    tire: std({ color: 0x2a2a2d, roughness: .9, metalness: 0, map: tread, bumpMap: tread, bumpScale: 1.2 }),
    alloy: std({ color: 0xc7ccd4, metalness: .9, roughness: .25, envMapIntensity: 1.1 }),
    disc: std({ map: discTex(), alphaTest: .5, metalness: .85, roughness: .35, side: THREE.DoubleSide }),
    paint: phys({ color: 0x262a35, metalness: .7, roughness: .28, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.25 }),
    amber: phys({ color: 0xff8a1f, metalness: .6, roughness: .3, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.2 }),
    tank: phys({ color: 0x2c3240, metalness: .75, roughness: .26, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.4 }),
    dark: std({ color: 0x25282e, metalness: .8, roughness: .45 }),
    engine: std({ color: 0x3a3d44, metalness: .75, roughness: .42 }),
    ti: std({ color: 0xb09c82, metalness: .95, roughness: .28, envMapIntensity: 1.2 }),
    carbon: phys({ color: 0x2b2e36, metalness: .3, roughness: .35, clearcoat: .8, clearcoatRoughness: .2 }),
    gold: std({ color: 0xe0a93a, metalness: .9, roughness: .3 }),
    rubber: std({ color: 0x111113, roughness: .9, metalness: 0 }),
    seat: std({ color: 0x24262d, roughness: .8, metalness: .05 }),
    chrome: std({ color: 0xdfe3ea, metalness: 1, roughness: .12, envMapIntensity: 1.3 }),
    glassTint: reg(new THREE.MeshStandardMaterial({ color: 0x20303f, metalness: .2, roughness: .05, transparent: true, opacity: .45 })),
    visor: std({ color: 0x0b1118, metalness: 1, roughness: .06, envMapIntensity: 1.6 }),
    helmet: phys({ color: 0xe9e6df, metalness: .25, roughness: .22, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.2 }),
    jacket: std({ color: 0xffffff, map: quiltTex, roughness: .55, metalness: .05 }),
    pants: std({ color: 0x30363f, roughness: .7, metalness: .05 }),
    glove: std({ color: 0x17181c, roughness: .6, metalness: .1 }),
    boot: std({ color: 0x131417, roughness: .55, metalness: .1 }),
    mirrorGlass: std({ color: 0xffffff, metalness: 1, roughness: .03, envMapIntensity: 1.5 }),
    amberLens: new THREE.MeshBasicMaterial({ color: 0xff9a1f }),
    caliper: std({ color: 0xff8a1f, metalness: .5, roughness: .35 }),
    slider: std({ color: 0xff5a1a, metalness: .3, roughness: .5 }),
    sw: std({ map: swTex(), transparent: true, roughness: .85, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    plate: std({ color: 0xffffff, map: plateTex, roughness: .5 }),
    patch: new THREE.MeshBasicMaterial({ map: patchTex }),
    tailLed: new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1208, emissiveIntensity: .8, roughness: .3 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xfff0c0, emissiveIntensity: .6, roughness: .2 }),
  };
  const chainTex = canvasTex(32, 32, (g, W) => { g.fillStyle = '#2a2b2f'; g.fillRect(0, 0, W, W); g.fillStyle = '#b9bdc6'; g.fillRect(4, 3, 24, 11); g.fillStyle = '#6b6e75'; g.fillRect(4, 18, 24, 10); g.fillStyle = '#111'; g.beginPath(); g.arc(16, 8, 3, 0, 7); g.arc(16, 23, 3, 0, 7); g.fill(); }, { repeat: [1, 16] });
  M.chain = new THREE.MeshStandardMaterial({ map: chainTex, metalness: .8, roughness: .45 });

  /* 휠 */
  const FR = V(0, .31, -.72), RR = V(0, .31, .73);
  const frontSpin = makeWheel(.31, .095, .13, M, [{ r0: .06, r1: .145, y: .045 }, { r0: .06, r1: .145, y: -.045 }]);
  const rearSpin = makeWheel(.31, .105, .19, M, [{ r0: .055, r1: .12, y: -.062 }]);
  frontSpin.position.copy(FR); rearSpin.position.copy(RR); ext.add(rearSpin);

  /* 프런트 조향부 (조향축 기준으로 회전) */
  const P = V(0, .98, -.43), D = V(0, .915, .402).normalize();
  const steer = new THREE.Group(); steer.position.copy(P); ext.add(steer);
  const L_ = (v) => v.clone().sub(P);
  frontSpin.position.copy(L_(FR)); steer.add(frontSpin);
  for (const sd of [-1, 1]) {
    const a0 = FR.clone().addScaledVector(D, .02).add(V(sd * .098, 0, 0)), a1 = FR.clone().addScaledVector(D, .44).add(V(sd * .098, 0, 0));
    tube(steer, L_(a0), L_(a1), .017, .017, M.gold, 10);                              // 인너 튜브(골드)
    const b0 = FR.clone().addScaledVector(D, .38).add(V(sd * .098, 0, 0)), b1 = FR.clone().addScaledVector(D, .74).add(V(sd * .098, 0, 0));
    tube(steer, L_(b0), L_(b1), .025, .027, M.dark, 12);                              // 아우터 튜브(USD)
    // 캘리퍼
    box(steer, L_(V(sd * .1, .31 + .0, -.72 + .17)), .035, .07, .1, M.caliper, -.25);
  }
  box(steer, L_(FR.clone().addScaledVector(D, .76)), .3, .035, .08, M.alloy);            // 상부 트리플 클램프
  box(steer, L_(FR.clone().addScaledVector(D, .6)), .24, .03, .07, M.alloy);             // 하부 클램프
  {
    const g = new THREE.TorusGeometry(.36, .05, 8, 22, 1.3); const f = new THREE.Mesh(g, M.paint);
    f.scale.set(1, 1, 1.8); f.rotation.set(0, Math.PI / 2, Math.PI / 2 - .65 - .12); f.position.copy(L_(FR)); steer.add(f);       // 프런트 펜더
  }
  // 핸들바·그립·레버·스위치
  const barY = 1.16, barZ = -.44;
  tube(steer, L_(V(-.31, barY + .02, barZ + .02)), L_(V(.31, barY + .02, barZ + .02)), .011, .011, M.dark, 8).rotation.z = Math.PI / 2;
  for (const sd of [-1, 1]) {
    tube(steer, L_(V(sd * .21, barY + .02, barZ + .02)), L_(V(sd * .31, barY + .02, barZ + .02)), .019, .019, M.rubber, 10);
    box(steer, L_(V(sd * .325, barY + .02, barZ + .02)), .02, .028, .028, M.amber);
    strut(steer, L_(V(sd * .27, barY + .005, barZ - .03)), L_(V(sd * .25, barY - .01, barZ - .13)), .012, .01, M.alloy); // 레버
    box(steer, L_(V(sd * .2, barY, barZ)), .05, .03, .045, M.dark);
    strut(steer, L_(V(sd * .06, barY - .1, barZ + .02)), L_(V(sd * .2, barY, barZ + .01)), .02, .02, M.dark);
  }
  // 카울(노즈) + 윈드스크린 + 헤드램프 + 방향지시등
  ball(steer, L_(V(0, 1.0, -.56)), .165, .145, .2, M.paint, 20);
  box(steer, L_(V(0, 1.21, -.54)), .2, .13, .006, M.glassTint, -.75);
  for (const sd of [-1, 1]) {
    ball(steer, L_(V(sd * .06, 1.0, -.735)), .055, .04, .035, M.lamp, 14);
    ball(steer, L_(V(sd * .165, 1.06, -.64)), .018, .018, .02, M.amberLens, 8);
    // 미러
    tube(steer, L_(V(sd * .17, 1.17, -.5)), L_(V(sd * .33, 1.29, -.44)), .008, .008, M.dark, 6);
    ball(steer, L_(V(sd * .345, 1.295, -.435)), .07, .042, .03, M.paint, 14);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(.036, 14), M.mirrorGlass); gl.scale.set(1.5, .85, 1); gl.position.copy(L_(V(sd * .345, 1.295, -.404))); steer.add(gl);
  }
  // 헤드라이트 스포트 + 빔 콘(밤)
  const spot = new THREE.SpotLight(0xfff0d0, 0, 70, .5, .6, 1.1); spot.position.copy(L_(V(0, 1.0, -.7))); spot.target.position.copy(L_(V(0, .4, -22))); steer.add(spot, spot.target);
  const beamGeo = new THREE.ConeGeometry(2.6, 16, 24, 1, true); beamGeo.translate(0, -8, 0); beamGeo.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xfff2cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.copy(L_(V(0, 1.0, -.74))); steer.add(beam);

  /* 엔진/배기/프레임 */
  box(ext, V(0, .36, .02), .3, .24, .4, M.engine);
  { const cc = new THREE.Mesh(new THREE.CylinderGeometry(.095, .095, .04, 20), M.alloy); cc.rotation.z = Math.PI / 2; cc.position.set(.17, .37, .02); ext.add(cc); const cc2 = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .05, 12), M.amber); cc2.rotation.z = Math.PI / 2; cc2.position.set(.18, .37, .02); ext.add(cc2); }
  box(ext, V(-.16, .35, .08), .04, .17, .2, M.dark);
  const cyl = new THREE.Group(); cyl.position.set(0, .6, -.14); cyl.rotation.x = -.35; ext.add(cyl);
  box(cyl, V(0, 0, 0), .24, .26, .2, M.engine);
  box(cyl, V(0, .17, 0), .27, .09, .22, M.dark);
  box(cyl, V(0, .23, 0), .25, .03, .2, M.amber);
  for (let i = 0; i < 7; i++) box(cyl, V(0, -.11 + i * .035, 0), .285, .012, .225, M.alloy);
  const hdr = (sd) => new THREE.CatmullRomCurve3([V(sd * .06, .70, -.28), V(sd * .08, .52, -.37), V(sd * .06, .30, -.29), V(sd * .04, .20, -.05), V(sd * .05, .19, .2), V(sd * .17, .30, .42)]);
  for (const sd of [-1, 1]) {
    ext.add(new THREE.Mesh(new THREE.TubeGeometry(hdr(sd), 28, .02, 8), M.ti));
    const mA = V(sd * .17, .31, .42), mB = V(sd * .195, .44, .99);
    tube(ext, mA, mB, .05, .046, M.ti, 14);                                   // 머플러 본체
    tube(ext, mA.clone().lerp(mB, .15), mA.clone().lerp(mB, .62), .056, .056, M.carbon, 14); // 카본 슬리브
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.046, .008, 8, 16), M.chrome); ring.position.copy(mB); ring.rotation.x = Math.PI / 2 - .2; ext.add(ring);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.04, 14), new THREE.MeshBasicMaterial({ color: 0x020202 })); hole.position.copy(mB).add(V(0, .0, .003)); hole.rotation.x = -.2; ext.add(hole);
    box(ext, V(sd * .205, .37, .30), .035, .04, .035, M.alloy);               // 풋페그 행거
    tube(ext, V(sd * .205, .37, .30), V(sd * .27, .37, .30), .012, .012, M.rubber, 8);
    // 스윙암
    strut(ext, V(sd * .13, .4, .3), V(sd * .118, .31, .73), .04, .065, M.alloy);
    // 프레임 트렐리스 (앰버)
    tube(ext, V(sd * .09, 1.0, -.36), V(sd * .13, .62, .3), .017, .017, M.amber, 8);
    tube(ext, V(sd * .08, .9, -.34), V(sd * .13, .42, .3), .015, .015, M.amber, 8);
    tube(ext, V(sd * .13, .62, .3), V(sd * .11, .85, .62), .014, .014, M.dark, 8);
  }
  box(ext, V(0, .38, .38), .26, .035, .045, M.alloy);   // 스윙암 크로스
  tube(ext, V(0, .62, .30), V(0, .37, .52), .022, .022, M.gold, 10);  // 리어 쇼크
  box(ext, V(0, .37, .52), .05, .05, .05, M.dark);
  { const a = V(0, .60, .31), b = V(0, .40, .50), dv = b.clone().sub(a), dn = dv.clone().normalize();
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.036, .0065, 6, 14), M.amber); r.position.copy(a).addScaledVector(dv, (i + .5) / 9); r.quaternion.setFromUnitVectors(ZAX, dn); ext.add(r); } }
  box(ext, V(.088, .27, .60), .03, .06, .085, M.caliper, .1);                 // 리어 캘리퍼
  // 체인·스프로킷(왼쪽)
  const sp1 = V(-.11, .34, .30), sp2 = V(-.11, .31, .73);
  const spr1 = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .012, 14), M.alloy); spr1.rotation.z = Math.PI / 2; spr1.position.copy(sp1); ext.add(spr1);
  const spr2 = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .012, 28), M.alloy); spr2.rotation.z = Math.PI / 2; spr2.position.copy(sp2); ext.add(spr2);
  strut(ext, sp1.clone().add(V(0, .05, 0)), sp2.clone().add(V(0, .105, 0)), .012, .014, M.chain);
  strut(ext, sp1.clone().add(V(0, -.05, 0)), sp2.clone().add(V(0, -.105, 0)), .012, .014, M.chain);
  // 벨리 팬 + 리어 허거
  ball(ext, V(0, .22, .02), .16, .05, .3, M.paint, 14);
  box(ext, V(0, .66, .86), .16, .02, .3, M.carbon, .3);

  /* 연료탱크 + 시트 + 테일 */
  ball(ext, V(0, .98, -.14), .215, .165, .36, M.tank, 28);
  ball(ext, V(0, .95, .1), .19, .13, .24, M.tank, 20);
  for (const sd of [-1, 1]) {
    ball(ext, V(sd * .02, 1.135, -.13), .03, .02, .27, M.amber, 12);                        // 앰버 스트라이프
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(.32, .16), new THREE.MeshBasicMaterial({ map: tankTex, transparent: true, depthWrite: false }));
    dec.position.set(sd * .212, .995, -.13); dec.rotation.y = sd * Math.PI / 2; ext.add(dec);
    ball(ext, V(sd * .04, 1.135, -.13), .01, .02, .27, new THREE.MeshBasicMaterial({ color: 0x35e6ff }), 8);
  }
  { const s = new THREE.Mesh(new THREE.CapsuleGeometry(.1, .42, 4, 12), M.seat); s.rotation.x = Math.PI / 2; s.scale.set(1.3, 1, .55); s.position.set(0, .9, .33); ext.add(s); }
  {
    const sh = new THREE.Shape(); [[.0, .0], [.34, .04], [.52, .12], [.57, .085], [.55, -.01], [.4, -.07], [.0, -.09]].forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]));
    const g = new THREE.ExtrudeGeometry(sh, { depth: .15, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 }); g.translate(0, 0, -.075);
    const t = new THREE.Mesh(g, M.paint); t.rotation.y = -Math.PI / 2; t.position.set(0, .93, .44); ext.add(t);   // 뾰족한 테일 (끝 z≈1.06)
  }
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(.21, .024, .02), M.tailLed); ledBar.position.set(0, 1.03, 1.075); ext.add(ledBar);
  const ledGlow = new THREE.Mesh(new THREE.PlaneGeometry(.36, .14), new THREE.MeshBasicMaterial({ map: canvasTex(64, 32, (g, W, H) => { const r = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); r.addColorStop(0, 'rgba(255,60,40,1)'); r.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); }), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  ledGlow.position.set(0, 1.03, 1.1); ext.add(ledGlow);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.17, .105), M.plate); plate.position.set(0, .86, 1.0); plate.rotation.set(.3, 0, 0); plate.material.side = THREE.DoubleSide; ext.add(plate);
  box(ext, V(0, .8, .93), .05, .03, .14, M.dark);
  for (const sd of [-1, 1]) ball(ext, V(sd * .13, 1.0, 1.04), .016, .016, .016, M.amberLens, 8);

  /* 라이더 */
  const H = V(0, .99, .42);
  const riderUp = new THREE.Group(); riderUp.position.copy(H); ext.add(riderUp);
  const lH = (v) => v.clone().sub(H);
  const torso = tube(riderUp, lH(H), lH(V(0, 1.43, -.04)), .115, .14, M.jacket, 14); torso.scale.x = 1.4;
  for (const sd of [-1, 1]) ball(riderUp, lH(V(sd * .2, 1.40, -.02)), .085, .085, .09, M.jacket, 12);
  ball(riderUp, lH(V(0, 1.45, -.02)), .17, .06, .1, M.jacket, 12);   // 승모/칼라
  ball(riderUp, lH(V(0, 1.47, .15)), .125, .10, .17, M.jacket, 14);    // 에어로 험프
  for (const sd of [-1, 1]) { ball(riderUp, lH(V(sd * .19, 1.30, .0)), .06, .06, .08, M.carbon, 8); ball(riderUp, lH(V(sd * .25, 1.2, -.05)), .045, .05, .05, M.carbon, 8); }   // 어깨·팔꿈치 패드
  const dec = new THREE.Mesh(new THREE.PlaneGeometry(.24, .15), M.patch); dec.position.copy(lH(V(0, 1.31, .27))); dec.rotation.x = -.8; riderUp.add(dec);
  box(riderUp, lH(V(0, 1.2, .24)), .3, .012, .05, M.amberLens, -.8).material = new THREE.MeshBasicMaterial({ color: 0xff9a2a });
  const headC = V(0, 1.6, -.12);
  ball(riderUp, lH(headC), .122, .132, .15, M.helmet, 24);
  ball(riderUp, lH(headC.clone().add(V(0, -.02, -.07))), .108, .062, .105, M.visor, 18);
  box(riderUp, lH(headC.clone().add(V(0, .1, .11))), .06, .035, .08, M.amber, .5);   // 헬멧 스포일러
  box(riderUp, lH(headC.clone().add(V(0, .0, .0))), .008, .27, .3, M.amber).scale.set(1, .5, .5);
  // 다리 (고정)
  for (const sd of [-1, 1]) {
    const hip = V(sd * .11, .97, .42), knee = V(sd * .235, .83, -.0), ank = V(sd * .2, .45, .3);
    const th = limb(ext, .095, .075, M.pants); th.set(hip, knee);
    const sn = limb(ext, .07, .055, M.pants); sn.set(knee, ank);
    box(ext, ank.clone().add(V(0, -.06, -.03)), .1, .11, .27, M.boot, .1);
    ball(ext, knee.clone().add(V(sd * .03, 0, -.02)), .05, .06, .05, M.amber, 8);
    { const pk = new THREE.Mesh(new THREE.CylinderGeometry(.036, .04, .016, 14), M.slider); pk.rotation.z = Math.PI / 2; pk.position.copy(knee).add(V(sd * .088, -.01, -.02)); ext.add(pk); }   // 무릎 슬라이더(픽)
  }
  // 팔 (그립 위치에 맞춰 매 프레임 갱신)
  const arms = [-1, 1].map((sd) => ({
    sd, up: limb(ext, .052, .044, M.jacket), fore: limb(ext, .044, .038, M.jacket),
    glove: (() => {
      const gv = new THREE.Group(); ext.add(gv);
      ball(gv, V(0, 0, 0), .055, .05, .062, M.glove, 10);
      box(gv, V(0, .04, -.024), .092, .024, .046, M.carbon);                  // 너클 가드
      for (let i = -1; i <= 1; i++) box(gv, V(i * .027, .026, -.056), .023, .028, .034, M.glove);   // 손가락 마디
      return gv;
    })(),
  }));
  const shLocal = (sd) => lH(V(sd * .21, 1.40, -.02));
  const gripAbs = (sd) => V(sd * .285, barY + .02, barZ + .02);

  /* 배기 불꽃 + 열기 */
  const flames = [];
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uI: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uI; uniform float uSeed;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){
        float v=vUv.y; float x=(vUv.x-.5)*2.;
        float wob=(n(vec2(v*4.-uT*9.+uSeed,uSeed))-.5)*.5*v;
        x+=wob;
        float w=pow(1.-v,.85)*smoothstep(0.,.07,v);
        float d=abs(x)/max(w,.001);
        float body=smoothstep(1.,.25,d);
        float core=smoothstep(.55,0.,d)*(1.-v*.7);
        float fl=.75+.25*n(vec2(v*7.-uT*14.,uSeed*3.));
        float dia=.8+.2*sin(v*26.-uT*5.);
        vec3 col=mix(vec3(.12,.38,1.),vec3(.55,.85,1.),core);
        col=mix(col,vec3(1.),core*core*.9);
        float a=body*fl*dia*(1.-smoothstep(.55,1.,v))*uI;
        gl_FragColor=vec4(col*a*1.5,a);
      }`,
  });
  for (const sd of [-1, 1]) {
    const mA = V(sd * .17, .31, .42), mB = V(sd * .195, .44, .99);
    const dirv = mB.clone().sub(mA).normalize();
    const fg = new THREE.Group(); fg.position.copy(mB).add(dirv.clone().multiplyScalar(.01)); fg.visible = false;
    fg.quaternion.setFromUnitVectors(V(0, 0, 1), dirv);
    const mats = [];
    for (let k = 0; k < 2; k++) {
      const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); g.rotateX(Math.PI / 2); if (k) g.rotateZ(Math.PI / 2);
      const mt = flameMat.clone(); mt.uniforms = { uT: { value: 0 }, uI: { value: 0 }, uSeed: { value: sd * 3.7 + k * 1.3 } };
      const m = new THREE.Mesh(g, mt); m.renderOrder = 5; m.userData.keep = true; fg.add(m); mats.push(m);
    }
    ext.add(fg); flames.push({ fg, meshes: mats });
  }
  const hazeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uI: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uI;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 c=vUv-.5; float r=length(c*vec2(1.,1.6));
        float w=n(vec2(vUv.x*6.+sin(uT*3.+vUv.y*8.)*.6, vUv.y*5.-uT*4.));
        float a=smoothstep(.5,.05,r)*w*uI*.12; gl_FragColor=vec4(vec3(1.,.82,.6)*a,a); }`,
  });
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .8), hazeMat); haze.position.set(0, .62, 1.55); haze.visible = false; ext.add(haze);

  /* 배기 스모크 (상한 12) */
  const SM = 12, smPos = new Float32Array(SM * 3), smCol = new Float32Array(SM * 3), smLife = new Float32Array(SM), smVel = new Float32Array(SM * 3);
  for (let i = 0; i < SM; i++) smPos[i * 3 + 1] = -9999;
  const smGeo = new THREE.BufferGeometry(); smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3)); smGeo.setAttribute('color', new THREE.BufferAttribute(smCol, 3));
  const puffTex = canvasTex(32, 32, (g, W) => { const r = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, W, W); });
  const smoke = new THREE.Points(smGeo, new THREE.PointsMaterial({ size: 16, sizeAttenuation: false, map: puffTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  smoke.frustumCulled = false; smoke.userData.keep = true; ext.add(smoke);
  let smHead = 0, smT = 0, smSide = 1;

  /* 블롭 그림자 */
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.scale.set(.7, 1.4, 1);

  /* 1인칭 콕핏 */
  const cockpit = createCockpit(M, reg);
  group.add(cockpit.group); cockpit.group.visible = false;

  [ext, steer, riderUp, cyl, frontSpin.children[0], rearSpin.children[0]].forEach(mergeStatic);
  const setEnv = (t) => { for (const m of envMats) { m.envMap = t; } cockpit.setNight(t === env.night); };
  setEnv(env.day);
  let envNight = false, spinA = 0, flameT = 0, brakeV = 0, crouch = 0, leanS = 0, pitchS = 0;
  const tmpA = V(), tmpB = V(), tmpC = V(), steerQ = new THREE.Quaternion();

  function update(dt, st) {
    const view1 = st.view === 1;
    ext.visible = !view1; cockpit.group.visible = view1;
    const wantNight = st.night > .5;
    if (wantNight !== envNight) { envNight = wantNight; setEnv(envNight ? env.night : env.day); }
    // 휠 회전 + 체인 흐름
    spinA += st.v * dt / .31; frontSpin.rotation.x = spinA; rearSpin.rotation.x = spinA;
    chainTex.offset.y -= st.v * dt * .9;
    // 조향 / 린 / 크라우치
    leanS += (st.steer - leanS) * clamp(dt * 8, 0, 1);
    steerQ.setFromAxisAngle(D, -leanS * .24); steer.quaternion.copy(steerQ);
    crouch += (st.boost - crouch) * clamp(dt * 5, 0, 1);
    brakeV += (st.brake - brakeV) * clamp(dt * 12, 0, 1);
    pitchS += ((-brakeV * .05 + (st.accel || 0) * .02) - pitchS) * clamp(dt * 6, 0, 1);
    const sq = st.squash || 0;
    riderUp.rotation.set(.12 * crouch + pitchS * 1.5 - brakeV * .05 + sq * .2, -leanS * .07, -leanS * .36);
    riderUp.position.set(leanS * .17, H.y - .03 * crouch - sq * .035, H.z - .03 * crouch + brakeV * -.02 + Math.abs(leanS) * .02);
    riderUp.updateMatrix();
    ext.rotation.x = pitchS; ext.position.y = -sq * .035;
    // 팔: 그립 추적
    for (const a of arms) {
      tmpA.copy(shLocal(a.sd)).applyMatrix4(riderUp.matrix);                         // 어깨(바디 좌표)
      tmpB.copy(gripAbs(a.sd)).sub(P).applyQuaternion(steerQ).add(P);                 // 그립
      tmpC.copy(tmpA).lerp(tmpB, .5).add(V(a.sd * .085, -.08, .06));                  // 팔꿈치
      a.up.set(tmpA, tmpC); a.fore.set(tmpC, tmpB); a.glove.position.copy(tmpB);
    }
    // 테일램프(브레이크 시 강하게)
    const night = st.night;
    M.tailLed.emissiveIntensity = (.7 + night * .5) + brakeV * 4.2;
    ledGlow.material.opacity = clamp(.08 + night * .12 + brakeV * .75, 0, .9);
    // 배기 불꽃 + 열기
    const fi = Math.max(st.boost, clamp((st.v - 38.9) / 20, 0, .07));
    flameT += dt;
    for (const f of flames) {
      f.fg.visible = fi > .02 && !view1;
      if (f.fg.visible) {
        const fl = .85 + Math.random() * .3, len = (.12 + fi * 1.5) * fl, wd = .05 + fi * .12;
        for (const m of f.meshes) { m.scale.set(wd, wd, len); m.material.uniforms.uT.value = flameT; m.material.uniforms.uI.value = clamp(.35 + fi * .9, 0, 1.1); }
      }
    }
    // 스모크: 부스트 시 진하게, 평상시 옅게
    smT -= dt;
    if (smT <= 0 && !view1 && st.v > 8) {
      smT = .05 + (1 - clamp(st.boost, 0, 1)) * .13; smSide = -smSide;
      const i = smHead; smHead = (smHead + 1) % SM;
      smPos[i * 3] = smSide * .195; smPos[i * 3 + 1] = .47; smPos[i * 3 + 2] = 1.03;
      smVel[i * 3] = smSide * .05 + (Math.random() - .5) * .1; smVel[i * 3 + 1] = .12 + Math.random() * .12; smVel[i * 3 + 2] = .8 + st.v * .03;
      smLife[i] = .5 + Math.random() * .4;
    }
    const sI = .10 + st.boost * .22;
    for (let i = 0; i < SM; i++) {
      if (smLife[i] <= 0) { smPos[i * 3 + 1] = -9999; continue; }
      smLife[i] -= dt; smPos[i * 3] += smVel[i * 3] * dt; smPos[i * 3 + 1] += smVel[i * 3 + 1] * dt; smPos[i * 3 + 2] += smVel[i * 3 + 2] * dt;
      const k = Math.max(0, smLife[i]) * sI; smCol[i * 3] = .62 * k; smCol[i * 3 + 1] = .64 * k; smCol[i * 3 + 2] = .70 * k;
    }
    smGeo.attributes.position.needsUpdate = true; smGeo.attributes.color.needsUpdate = true;
    haze.visible = fi > .25 && !view1; hazeMat.uniforms.uT.value = flameT; hazeMat.uniforms.uI.value = fi;
    // 헤드라이트
    M.lamp.emissiveIntensity = .6 + night * 3.2;
    spot.intensity = 90 * night; beam.material.opacity = .018 * night;
    if (view1) cockpit.update(dt, st, leanS, steerQ);
  }

  const tipWorld = (sd, out) => { out.set(sd * .195, .46, 1.03); return ext.localToWorld(out); };
  return { group, ext, cockpit, blob, update, setEnv, M, tipWorld };
}

/* ───────── 1인칭 콕핏 ───────── */
function createCockpit(M, reg) {
  const group = new THREE.Group(), cp = new THREE.Group(); group.add(cp);
  const PV = V(0, 1.0, -.44); cp.position.copy(PV);
  const L_ = (x, y, z) => V(x, y, z).sub(PV);
  const barY = 1.16, barZ = -.44;
  // 핸들바 · 그립 · 레버 · 스위치 하우징 (자연스럽게 이어지는 구성)
  tube(cp, L_(-.33, barY + .02, barZ + .02), L_(.33, barY + .02, barZ + .02), .012, .012, M.dark, 10);
  for (const sd of [-1, 1]) {
    tube(cp, L_(sd * .195, barY + .02, barZ + .02), L_(sd * .325, barY + .02, barZ + .02), .0215, .0215, M.rubber, 14);   // 그립(길게)
    tube(cp, L_(sd * .318, barY + .02, barZ + .02), L_(sd * .335, barY + .02, barZ + .02), .015, .015, M.alloy, 10);        // 바엔드
    // 스위치 하우징 (그립 안쪽)
    box(cp, L_(sd * .16, barY + .018, barZ + .012), .075, .04, .055, M.dark);
    box(cp, L_(sd * .16, barY + .042, barZ + .004), .05, .008, .03, M.carbon);
    ball(cp, L_(sd * .145, barY + .049, barZ - .005), .008, .004, .008, M.amberLens, 6);
    ball(cp, L_(sd * .175, barY + .049, barZ - .005), .008, .004, .008, M.alloy, 6);
    // 레버 마운트 + 레버(앞쪽으로 휘어 내려옴)
    box(cp, L_(sd * .205, barY + .002, barZ - .03), .04, .03, .05, M.alloy);
    strut(cp, L_(sd * .215, barY - .002, barZ - .05), L_(sd * .255, barY - .012, barZ - .19), .011, .008, M.alloy);
    ball(cp, L_(sd * .257, barY - .013, barZ - .2), .009, .009, .012, M.alloy, 6);
  }
  // 계기판 클러스터 (더 크고 선명하게)
  const cl = canvasTex(768, 384, () => {});
  const clMat = new THREE.MeshBasicMaterial({ map: cl });
  box(cp, L_(0, 1.225, -.51), .335, .19, .03, M.carbon, -.62);
  const clMesh = new THREE.Mesh(new THREE.PlaneGeometry(.30, .15), clMat); clMesh.position.copy(L_(0, 1.242, -.494)); clMesh.rotation.x = -.62; cp.add(clMesh);
  // 스마트폰 내비 (마운트, 1.6배)
  const ph = canvasTex(320, 560, () => {}); const phMat = new THREE.MeshBasicMaterial({ map: ph });
  box(cp, L_(0, 1.42, -.64), .2, .345, .012, M.dark, -.36);
  const phMesh = new THREE.Mesh(new THREE.PlaneGeometry(.18, .315), phMat); phMesh.position.copy(L_(0, 1.42 + .002, -.632)); phMesh.rotation.x = -.36; cp.add(phMesh);
  tube(cp, L_(0, 1.17, -.52), L_(0, 1.30, -.63), .012, .012, M.alloy, 8);
  // 소형 스포츠 미러 (각진 하우징 + 짧은 스템, 하늘/도로 그라디언트 거울면)
  const mirrorRT = [], mirrorCam = [], mirrorAnch = [];
  const vigTex = canvasTex(64, 64, (g, W) => { const r = g.createRadialGradient(W / 2, W / 2, W * .26, W / 2, W / 2, W * .74); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(6,10,22,.9)'); g.fillStyle = r; g.fillRect(0, 0, W, W); });
  const vigMat = new THREE.MeshBasicMaterial({ map: vigTex, transparent: true, depthWrite: false });
  for (const sd of [-1, 1]) {
    tube(cp, L_(sd * .19, 1.235, -.47), L_(sd * .215, 1.33, -.50), .008, .008, M.dark, 8);
    const hs = box(cp, L_(sd * .222, 1.36, -.512), .084, .05, .022, M.carbon, 0, sd * -.5, 0);
    hs.rotation.x = -.22;
    const rt = new THREE.WebGLRenderTarget(224, 128, { depthBuffer: true }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(.07, .04), new THREE.MeshBasicMaterial({ map: rt.texture, color: 0xdce8f8, toneMapped: false }));
    gl.position.copy(L_(sd * .216, 1.36, -.494)); gl.rotation.set(-.22, sd * -.5, 0); gl.scale.x = -1; gl.userData.keep = true; cp.add(gl);
    const vg = new THREE.Mesh(gl.geometry, vigMat); vg.position.set(0, 0, .0008); vg.userData.keep = true; gl.add(vg);
    const an = new THREE.Object3D(); an.position.copy(gl.position); cp.add(an);
    mirrorRT.push(rt); mirrorAnch.push(an); mirrorCam.push(new THREE.PerspectiveCamera(48, 224 / 128, .2, 210));
  }
  const _mp = V(), _md = V(), _mu = V();
  function renderMirrors(renderer, scene, hide, idx) {
    const i = idx & 1, cam = mirrorCam[i], an = mirrorAnch[i], sd = i ? 1 : -1;
    an.getWorldPosition(_mp);
    _md.set(sd * .18, -.07, 1).transformDirection(an.matrixWorld);
    _mu.set(0, 1, 0).transformDirection(an.matrixWorld);
    cam.position.copy(_mp); cam.up.copy(_mu); cam.lookAt(_mp.x + _md.x, _mp.y + _md.y, _mp.z + _md.z); cam.updateMatrixWorld();
    const vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(mirrorRT[i]); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    hide.forEach((o, k) => { o.visible = vis[k]; });
  }
  // 연료탱크: 낮고 각진 스포츠 상판 + 얇은 스트라이프 + 골드 캡 링 (조향 영향 없음)
  {
    const sh = new THREE.Shape(); [[-.15, -.22], [.15, -.22], [.175, -.02], [.105, .2], [.07, .25], [-.07, .25], [-.105, .2], [-.175, -.02]].forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]));
    const g = new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .035, bevelSegments: 4 });
    g.rotateX(-Math.PI / 2);
    const t = new THREE.Mesh(g, M.tank); t.position.set(0, .895, -.2); group.add(t);
  }
  for (const sd of [-1, 1]) {
    box(group, V(sd * .062, 1.0005, -.2), .012, .003, .42, M.amber);
    box(group, V(sd * .082, 1.0005, -.2), .006, .003, .40, new THREE.MeshBasicMaterial({ color: 0x35e6ff }));
  }
  { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .012, 24), M.gold); cap.position.set(0, 1.0035, -.27); group.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.037, .005, 8, 24), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(0, 1.006, -.27); group.add(ring);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .016, 12), M.dark); hub.position.set(0, 1.007, -.27); group.add(hub); }
  // 전조등 빔(밤) — 시야 앞에 은은한 빛 번짐
  const glowM = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), new THREE.MeshBasicMaterial({ color: 0xfff2cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowM.position.set(0, .9, -5); glowM.visible = false; group.add(glowM);

  group.children.forEach((c) => { c.position.y += .13; });
  mergeStatic(cp); mergeStatic(group);
  const ctx = cl.canvas.getContext('2d'), pctx = ph.canvas.getContext('2d');
  let acc = 0, rpmS = .2, needle = 0;
  function drawCluster(st) {
    const g = ctx, W = 512, H = 256; g.setTransform(1.5, 0, 0, 1.5, 0, 0);
    g.fillStyle = '#05080e'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(53,230,255,.10)'); gr.addColorStop(1, 'rgba(255,154,42,.10)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const cx = 150, cy = 140, R = 108, a0 = Math.PI * .75, a1 = Math.PI * 2.25;
    g.lineWidth = 6; g.strokeStyle = '#2a3340'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
    g.strokeStyle = '#ff3b30'; g.beginPath(); g.arc(cx, cy, R, a0 + (a1 - a0) * .84, a1); g.stroke();
    g.strokeStyle = st.boost > .3 ? '#35e6ff' : '#ffb347'; g.beginPath(); g.arc(cx, cy, R, a0, a0 + (a1 - a0) * rpmS); g.stroke();
    g.font = '700 16px system-ui,Arial'; g.fillStyle = '#c8d2e0'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; g.lineWidth = i % 2 ? 2 : 3; g.strokeStyle = i >= 9 ? '#ff3b30' : '#9fb0c4'; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); g.lineTo(cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); g.stroke(); if (i % 2 === 0) g.fillText(String(i), cx + Math.cos(a) * (R - 40), cy + Math.sin(a) * (R - 40)); }
    const na = a0 + (a1 - a0) * needle; g.strokeStyle = '#ff9a2a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - Math.cos(na) * 14, cy - Math.sin(na) * 14); g.lineTo(cx + Math.cos(na) * (R - 16), cy + Math.sin(na) * (R - 16)); g.stroke();
    g.fillStyle = '#10151d'; g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.fill(); g.strokeStyle = '#ffb347'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#7f8da0'; g.font = '700 14px system-ui,Arial'; g.fillText('RPM x1000', cx, cy + 46);
    // 속도
    g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '800 96px system-ui,Arial'; g.fillText(String(Math.round(st.v * 3.6)), 438, 118);
    g.textAlign = 'left'; g.fillStyle = '#ffb347'; g.font = '700 24px system-ui,Arial'; g.fillText('km/h', 446, 128);
    // 기어
    g.fillStyle = '#0e141d'; g.fillRect(296, 154, 72, 70); g.strokeStyle = '#35e6ff'; g.lineWidth = 2; g.strokeRect(296, 154, 72, 70);
    g.textAlign = 'center'; g.fillStyle = '#35e6ff'; g.font = '800 54px system-ui,Arial'; g.fillText(st.gear, 332, 191);
    // 연료 + 콤보
    g.textAlign = 'left'; g.fillStyle = '#7f8da0'; g.font = '700 14px system-ui,Arial'; g.fillText('FUEL', 384, 164);
    g.fillStyle = '#1d2632'; g.fillRect(384, 172, 112, 12); g.fillStyle = st.fuel < 20 ? '#ff3b30' : '#35e6ff'; g.fillRect(384, 172, 112 * clamp(st.fuel / 100, 0, 1), 12);
    g.fillStyle = '#7f8da0'; g.font = '700 14px system-ui,Arial'; g.fillText('COMBO', 384, 204); g.fillStyle = '#ffc23d'; g.font = '800 34px system-ui,Arial'; g.fillText('x' + st.combo, 384, 238);
    if (st.boost > .3) { g.fillStyle = '#35e6ff'; g.font = '800 20px system-ui,Arial'; g.fillText('BOOST', 20, 24); }
    g.fillStyle = '#7f8da0'; g.font = '700 14px system-ui,Arial'; g.fillText(Math.floor(st.s) + ' m', 20, 236);
    cl.needsUpdate = true;
  }
  function drawPhone(st) {
    const g = pctx, W = 320, H = 560;
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#16233a'; g.fillRect(0, 0, W, 46); g.fillStyle = '#35e6ff'; g.font = '800 26px system-ui,Arial'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('BZM NAV', 14, 33);
    g.fillStyle = '#7f8da0'; g.font = '700 18px system-ui,Arial'; g.textAlign = 'right'; g.fillText(Math.floor(st.s) + ' m', W - 14, 31);
    // 미니맵: 내 위치 기준 앞 200m (위가 진행 방향)
    const mx0 = 8, my0 = 54, mw = W - 16, mh = 352, base = my0 + mh - 40, AH = 200, ky = (mh - 70) / AH, kx = 5.6;
    const mg = g.createLinearGradient(0, my0, 0, my0 + mh); mg.addColorStop(0, '#101c32'); mg.addColorStop(1, '#0a1220'); g.fillStyle = mg; g.fillRect(mx0, my0, mw, mh);
    g.save(); g.beginPath(); g.rect(mx0, my0, mw, mh); g.clip();
    g.strokeStyle = 'rgba(120,150,200,.10)'; g.lineWidth = 1;
    for (let d = 0; d <= AH; d += 50) { const y = base - d * ky; g.beginPath(); g.moveTo(mx0, y); g.lineTo(mx0 + mw, y); g.stroke(); g.fillStyle = 'rgba(160,180,210,.5)'; g.font = '700 15px system-ui,Arial'; g.textAlign = 'left'; g.fillText(d + 'm', mx0 + 6, y - 4); }
    const cx0 = roadX(st.s) + st.u;
    const pt = (d, off) => [W / 2 + (roadX(st.s + d) - cx0 + off) * kx, base - d * ky];
    g.lineJoin = 'round'; g.lineCap = 'butt';
    const path = (a, b) => { g.beginPath(); let first = true; for (let d = a; d <= b; d += 4) { const p = pt(d, 0); if (first) { g.moveTo(p[0], p[1]); first = false; } else g.lineTo(p[0], p[1]); } g.stroke(); };
    // 도로 본체 (갭 구간은 건너뜀)
    let runStart = null;
    for (let d = -12; d <= AH + 4; d += 4) {
      const ok = d < 0 ? true : st.hasRoad(st.s + d);
      if (ok && runStart === null) runStart = d;
      if ((!ok || d >= AH) && runStart !== null) {
        const e = ok ? d : d - 4;
        g.strokeStyle = '#5b78a6'; g.lineWidth = 51; path(runStart, e);
        g.strokeStyle = '#2b3d5e'; g.lineWidth = 45; path(runStart, e);
        g.strokeStyle = '#ffb347'; g.lineWidth = 2.5; g.setLineDash([10, 9]); path(runStart, e); g.setLineDash([]);
        runStart = null;
      }
    }
    // 갭 마커 (붉은 빗금 띠)
    for (let d = 0; d < AH; d += 4) {
      if (!st.hasRoad(st.s + d)) { const p = pt(d, 0); g.fillStyle = 'rgba(255,59,48,.85)'; g.fillRect(p[0] - 30, p[1] - 3, 60, 7); }
    }
    // 게이트 마커
    if (st.gates) for (const gt of st.gates) {
      const d = gt.s - st.s; if (d < -4 || d > AH || gt.done) continue;
      const p = pt(d, gt.u); const gold = gt.mesh && gt.mesh.userData.gold;
      g.fillStyle = gold ? '#ffc23d' : '#35e6ff'; g.shadowColor = g.fillStyle; g.shadowBlur = 10;
      g.beginPath(); g.arc(p[0], p[1], gold ? 11 : 8, 0, 7); g.fill(); g.shadowBlur = 0;
      g.fillStyle = '#0b1220'; g.beginPath(); g.arc(p[0], p[1], gold ? 5 : 3.5, 0, 7); g.fill();
    }
    g.restore();
    // 플레이어 화살표
    g.fillStyle = '#ffffff'; g.shadowColor = '#35e6ff'; g.shadowBlur = 14;
    g.beginPath(); g.moveTo(W / 2, base - 18); g.lineTo(W / 2 - 13, base + 14); g.lineTo(W / 2, base + 6); g.lineTo(W / 2 + 13, base + 14); g.closePath(); g.fill(); g.shadowBlur = 0;
    // 안내 문구
    const near = st.gapD < 60;
    g.fillStyle = near ? '#3a1216' : '#101a2c'; g.fillRect(0, mh + 56, W, H - mh - 56);
    g.textAlign = 'left'; g.fillStyle = '#9fb0c4'; g.font = '700 22px system-ui,Arial'; g.fillText(near ? '점프 준비!' : '다음 갭', 16, mh + 90);
    g.fillStyle = near ? '#ff6a5e' : '#ffffff'; g.font = '800 64px system-ui,Arial'; g.fillText(st.gapD < 900 ? Math.max(0, Math.round(st.gapD)) + ' m' : '--', 14, mh + 152);
    g.fillStyle = '#35e6ff'; g.font = '700 22px system-ui,Arial'; g.fillText('게이트 ' + (st.gateD < 900 ? Math.round(st.gateD) + ' m' : '--'), 16, mh + 186);
    ph.needsUpdate = true;
  }
  function update(dt, st, leanS, steerQ) {
    cp.rotation.y = -leanS * .2;
    const kmh = st.v * 3.6;
    const gear = kmh < 6 ? 'N' : String(Math.min(6, 1 + Math.floor(kmh / 42)));
    const frac = (kmh % 42) / 42;
    const tr = clamp(.24 + .6 * frac + st.boost * .12, .15, .98);
    rpmS += (tr - rpmS) * clamp(dt * 8, 0, 1); needle = rpmS;
    glowM.visible = st.night > .3; glowM.material.opacity = .05 * st.night;
    acc += dt; if (acc < .05) return; acc = 0;
    drawCluster({ v: st.v, boost: st.boost, fuel: st.fuel, combo: st.combo, gear, s: st.s });
    drawPhone(st);
  }
  return { group, update, renderMirrors, setNight: () => {} };
}










