import * as THREE from 'three';
import { roadX, roadDX, roadY, roadHW, mulberry32 } from './track.js?v=1';

const lam = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0x000000 });

/* ───────── 바이크(오리지널 BZM 머신, 프리미티브 조합) ───────── */
export function createBike() {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const tire = lam(0x15161a), rim = lam(0xbfc6d0), frame = lam(0x23252c), accent = lam(0xff8a1f, 0x331500), steel = lam(0x8d95a3);
  const mkWheel = (z) => {
    const w = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16), tire); t.rotation.z = Math.PI / 2; w.add(t);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 10), rim); r.rotation.z = Math.PI / 2; w.add(r);
    w.position.set(0, 0.4, z); body.add(w); return w;
  };
  const rear = mkWheel(0.72), front = mkWheel(-0.78);
  const box = (sx, sy, sz, m, x, y, z, rx) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; body.add(o); return o; };
  box(0.34, 0.34, 1.2, frame, 0, 0.72, 0.08);
  box(0.42, 0.3, 0.62, accent, 0, 0.99, -0.16);
  box(0.3, 0.12, 0.7, lam(0x111114), 0, 0.96, 0.46);
  box(0.09, 0.8, 0.09, steel, 0, 0.78, -0.66, -0.28);
  box(0.74, 0.06, 0.07, frame, 0, 1.2, -0.58);
  box(0.22, 0.22, 0.12, lam(0xfff1c0, 0xffd27a), 0, 1.05, -0.84);
  box(0.2, 0.1, 0.06, lam(0x550000, 0xff2020), 0, 0.98, 0.9);
  box(0.12, 0.12, 0.7, steel, 0.2, 0.46, 0.5);
  // 라이더
  const riderM = lam(0x2b3a55), helm = lam(0xf2f2f0), visor = lam(0x101820, 0x10304a);
  const torso = box(0.42, 0.6, 0.3, riderM, 0, 1.45, 0.22, -0.55);
  box(0.16, 0.5, 0.16, riderM, 0.26, 1.28, -0.1, -0.85);
  box(0.16, 0.5, 0.16, riderM, -0.26, 1.28, -0.1, -0.85);
  box(0.18, 0.5, 0.2, riderM, 0.2, 0.95, 0.35, -0.2);
  box(0.18, 0.5, 0.2, riderM, -0.2, 0.95, 0.35, -0.2);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), helm); head.position.set(0, 1.9, -0.06); body.add(head);
  box(0.3, 0.1, 0.1, visor, 0, 1.92, -0.22);
  // 부스트 화염
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 8), new THREE.MeshBasicMaterial({ color: 0x55ddff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI / 2; flame.position.set(0, 0.56, 1.7); flame.visible = false; body.add(flame);
  // 바닥 그림자 블롭
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.scale.set(0.7, 1.4, 1);
  return { group: g, body, rear, front, flame, blob, torso, head };
}

/* ───────── 장애물 / 부스트 게이트 풀 ───────── */
const OB_TYPES = {
  rock: { hw: 0.95, hd: 0.9, h: 1.3 },
  barrier: { hw: 1.7, hd: 0.45, h: 1.1 },
  drone: { hw: 0.8, hd: 0.8, h: 1.6 },
};
export function createObstacleMesh(type) {
  let m;
  if (type === 'rock') {
    m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), lam(0x7a6e66));
    m.scale.set(1.0, 0.75, 1.0); m.userData.off = 0.7;
  } else if (type === 'barrier') {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 0.35), lam(0xf4ede0)); a.position.y = 0.9;
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 0.36), lam(0xff7a1a, 0x401a00)); b.position.y = 0.9;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.1, 0.25), lam(0x333640)); pL.position.set(-1.55, 0.55, 0);
    const pR = pL.clone(); pR.position.x = 1.55;
    g.add(a, b, pL, pR); m = g; m.userData.off = 0;
  } else {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), lam(0x2d3550, 0x4020a0)); g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 6, 18), new THREE.MeshBasicMaterial({ color: 0xff3d7a })); ring.rotation.x = Math.PI / 2; g.add(ring);
    m = g; m.userData.off = 0.9;
  }
  m.userData.type = type; m.userData.spec = OB_TYPES[type];
  return m;
}
export function createGateMesh(gold) {
  const g = new THREE.Group();
  const col = gold ? 0xffc23d : 0x32e6ff;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.2, 8, 32), new THREE.MeshBasicMaterial({ color: col }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.55, 6, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  g.add(ring, halo, disc);
  g.userData.ring = ring; g.userData.col = col;
  return g;
}

/* ───────── 속도선 / 스파크 / 새 ───────── */
export function createSpeedLines(camera, count = 64) {
  const pos = new Float32Array(count * 6);
  const data = [];
  for (let i = 0; i < count; i++) data.push({ x: 0, y: 0, z: 0, l: 0 });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; lines.renderOrder = 20;
  camera.add(lines);
  const respawn = (d, far) => {
    const a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 5.5;
    d.x = Math.cos(a) * r * 1.2; d.y = Math.sin(a) * r * 0.8; d.z = far ? -(4 + Math.random() * 38) : -42; d.l = 2 + Math.random() * 5;
  };
  data.forEach((d) => respawn(d, true));
  return {
    lines,
    update(dt, speed, boost) {
      const k = Math.max(0, Math.min(1, (speed - 28) / 40));
      mat.opacity = k * 0.5 + boost * 0.25;
      mat.color.setHex(boost > 0.2 ? 0xa8f0ff : 0xfff1d0);
      for (let i = 0; i < count; i++) {
        const d = data[i]; d.z += speed * dt * 1.15;
        if (d.z > -1.5) respawn(d, false);
        const L = d.l * (0.6 + k * 1.6);
        pos[i * 6] = d.x; pos[i * 6 + 1] = d.y; pos[i * 6 + 2] = d.z;
        pos[i * 6 + 3] = d.x; pos[i * 6 + 4] = d.y; pos[i * 6 + 5] = d.z - L;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function createSparks(scene, count = 48) {
  const pos = new Float32Array(count * 3), vel = new Float32Array(count * 3), life = new Float32Array(count);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffd27a, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  for (let i = 0; i < count; i++) { pos[i * 3 + 1] = -9999; }
  let head = 0;
  return {
    emit(x, y, z, n, color, spread = 3) {
      if (color != null) mat.color.setHex(color);
      for (let k = 0; k < n; k++) {
        const i = head; head = (head + 1) % count;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = (Math.random() - 0.5) * spread; vel[i * 3 + 1] = Math.random() * spread; vel[i * 3 + 2] = Math.random() * spread + 2;
        life[i] = 0.5 + Math.random() * 0.4;
      }
    },
    update(dt, speed) {
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) { pos[i * 3 + 1] = -9999; continue; }
        life[i] -= dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += (vel[i * 3 + 1] - 6 * (0.9 - life[i])) * dt; pos[i * 3 + 2] += (vel[i * 3 + 2] + speed) * dt;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function createBirds(scene, n = 7) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x1b1f2a, side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.4, 0, 0.2, 0.7, 0, -0.6], 3));
  wing.setIndex([0, 1, 2]);
  const rnd = mulberry32(5);
  const birds = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat); r.scale.x = -1;
    g.add(l, r); g.scale.setScalar(1.5 + rnd());
    scene.add(g);
    birds.push({ g, l, r, s: 0, off: (rnd() - 0.5) * 140, h: 14 + rnd() * 40, ph: rnd() * 6.28, sp: 10 + rnd() * 8, init: false });
  }
  return {
    update(t, s) {
      for (const b of birds) {
        if (!b.init || b.s < s - 60) { b.s = s + 50 + Math.random() * 360; b.init = true; }
        b.s += 0; // 새는 지면 기준으로 천천히 날아감
        const sb = b.s + Math.sin(t * 0.2 + b.ph) * 0 - 0;
        const ss = sb + (t * b.sp) % 400 * 0; // 단순화
        const x = roadX(ss) + b.off + Math.sin(t * 0.4 + b.ph) * 12;
        b.g.position.set(x, roadY(ss) + b.h + Math.sin(t * 0.7 + b.ph) * 3, s - ss);
        b.g.rotation.y = Math.PI * 0.5 * Math.sin(t * 0.3 + b.ph) * 0.3;
        const f = Math.sin(t * 7 + b.ph) * 0.6;
        b.l.rotation.z = f; b.r.rotation.z = -f;
      }
    },
  };
}

