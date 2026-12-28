// Low-poly stylised meshes for BZM NIGHT RIDE (bike, traffic, props).
import * as THREE from 'three';

function sprite(glowTex, color, w, h, opacity = 0.6) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(w, h, 1);
  return s;
}

function limb(a, b, rTop, rBot, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, 8);
  const m = new THREE.Mesh(geo, material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return m;
}

// ---------------------------------------------------------------------------
// MOTORCYCLE (viewed from behind, forward = -Z)
// ---------------------------------------------------------------------------
export function createBike(glowTex, plateTex, backTex) {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const chassis = new THREE.Group();
  lean.add(chassis);

  const carbon = new THREE.MeshStandardMaterial({ color: 0x181c24, metalness: 0.72, roughness: 0.3, envMapIntensity: 1.25 });
  const matte = new THREE.MeshStandardMaterial({ color: 0x0b0d12, metalness: 0.35, roughness: 0.62 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xd8dee8, metalness: 0.92, roughness: 0.22, envMapIntensity: 1.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.0, roughness: 0.95 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x6a727d, metalness: 0.95, roughness: 0.25, envMapIntensity: 1.4 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0x0e1117, metalness: 0.1, roughness: 0.62 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x090b0f, metalness: 0.05, roughness: 0.8 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.45, roughness: 0.14, envMapIntensity: 1.4 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xe11d48, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.4 });
  const amber = new THREE.MeshStandardMaterial({ color: 0x2a1400, emissive: 0xff8a1a, emissiveIntensity: 1.6, roughness: 0.4 });
  const cyanBit = new THREE.MeshStandardMaterial({ color: 0x083a44, emissive: 0x22d3ee, emissiveIntensity: 2.2, roughness: 0.3 });
  const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x4a4f57, metalness: 0.95, roughness: 0.28, envMapIntensity: 1.3 });

  function makeWheel(r, w) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22), rubber);
    tire.rotation.z = Math.PI / 2;
    g.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.012, 14), rim);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, r * 1.76, 0.045), rim);
      sp.rotation.x = (i * Math.PI) / 5;
      g.add(sp);
    }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.018, 6, 24), silver);
    lip.rotation.y = Math.PI / 2;
    g.add(lip);
    return g;
  }

  const wheelRear = makeWheel(0.34, 0.24);
  wheelRear.position.set(0, 0.34, 0.72);
  chassis.add(wheelRear);
  const wheelFront = makeWheel(0.32, 0.17);
  wheelFront.position.set(0, 0.32, -0.74);
  chassis.add(wheelFront);

  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const cyl = (rt, rb, h, mat, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    chassis.add(mesh);
    return mesh;
  };

  // swingarm + engine block
  add(box(0.44, 0.07, 0.62, rim), 0, 0.42, 0.36);
  add(box(0.42, 0.4, 0.6, matte), 0, 0.58, 0.05);
  // side fairings
  add(box(0.07, 0.36, 0.86, carbon), 0.26, 0.78, -0.08, 0.08, 0, -0.18);
  add(box(0.07, 0.36, 0.86, carbon), -0.26, 0.78, -0.08, 0.08, 0, 0.18);
  // red accent stripes
  add(box(0.075, 0.045, 0.56, red), 0.286, 0.86, -0.12, 0.08, 0, -0.18);
  add(box(0.075, 0.045, 0.56, red), -0.286, 0.86, -0.12, 0.08, 0, 0.18);

  // tail cowl / tip / seat / tank
  add(box(0.46, 0.2, 0.68, carbon), 0, 0.88, 0.6, -0.12, 0, 0);
  add(box(0.34, 0.12, 0.28, carbon), 0, 1.0, 0.92, -0.28, 0, 0);
  add(box(0.36, 0.08, 0.42, matte), 0, 1.03, 0.35, -0.06, 0, 0);
  add(box(0.44, 0.27, 0.52, carbon), 0, 0.98, -0.12, 0.14, 0, 0);
  add(box(0.455, 0.05, 0.5, silver), 0, 0.985, -0.14, 0.14, 0, 0);

  // rear hugger + plate
  add(box(0.3, 0.05, 0.36, matte), 0, 0.72, 0.82, 0.35, 0, 0);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.135),
    new THREE.MeshBasicMaterial({ map: plateTex, toneMapped: false })
  );
  add(plate, 0, 0.82, 1.06, -0.25, 0, 0);

  // tail light + glow
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x2a0207, emissive: 0xff1f3a, emissiveIntensity: 3.4, roughness: 0.3 });
  add(box(0.28, 0.06, 0.05, tailMat), 0, 1.0, 1.075, -0.28, 0, 0);
  add(box(0.05, 0.03, 0.03, amber), 0.2, 0.9, 1.0, -0.12, 0, 0);
  add(box(0.05, 0.03, 0.03, amber), -0.2, 0.9, 1.0, -0.12, 0, 0);
  const tailGlow = sprite(glowTex, 0xff2540, 1.5, 0.72, 0.85);
  tailGlow.position.set(0, 1.0, 1.16);
  chassis.add(tailGlow);

  // exhausts
  add(cyl(0.06, 0.08, 0.5, exhaustMat, 12), 0.21, 0.55, 0.88, Math.PI / 2 - 0.32, 0, 0);
  add(cyl(0.06, 0.08, 0.5, exhaustMat, 12), -0.21, 0.55, 0.88, Math.PI / 2 - 0.32, 0, 0);
  const exGlow = sprite(glowTex, 0xff7a2a, 0.42, 0.42, 0.32);
  exGlow.position.set(0.21, 0.63, 1.14);
  chassis.add(exGlow);
  const exGlow2 = exGlow.clone();
  exGlow2.position.x = -0.21;
  chassis.add(exGlow2);

  // windscreen + handlebar
  add(box(0.34, 0.26, 0.03, new THREE.MeshStandardMaterial({ color: 0x060b12, metalness: 0.85, roughness: 0.08, envMapIntensity: 1.5 })), 0, 1.24, -0.5, 0.5, 0, 0);
  add(cyl(0.022, 0.022, 0.72, matte, 8), 0, 1.04, -0.4, 0, 0, Math.PI / 2);

  // rider torso
  const rider = new THREE.Group();
  rider.position.set(0, 1.1, 0.34);
  rider.rotation.x = -0.42;
  chassis.add(rider);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), jacket);
  torso.position.set(0, 0.3, 0);
  torso.scale.set(1.05, 1, 0.82);
  rider.add(torso);
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.13),
    new THREE.MeshBasicMaterial({ map: backTex, transparent: true, depthWrite: false, toneMapped: false })
  );
  back.position.set(0, 0.36, 0.176);
  rider.add(back);

  // helmet
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), helmetMat);
  helmet.position.set(0, 1.9, 0.02);
  helmet.scale.set(1, 1.02, 1.1);
  chassis.add(helmet);
  const helmDot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.02), cyanBit);
  helmDot.position.set(0, 1.87, 0.205);
  chassis.add(helmDot);

  // arms
  for (const s of [1, -1]) {
    const sh = new THREE.Vector3(s * 0.23, 1.68, 0.12);
    const el = new THREE.Vector3(s * 0.33, 1.34, -0.12);
    const gr = new THREE.Vector3(s * 0.36, 1.04, -0.36);
    chassis.add(limb(sh, el, 0.062, 0.055, jacket));
    chassis.add(limb(el, gr, 0.052, 0.044, jacket));
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), matte);
    glove.position.copy(gr);
    chassis.add(glove);
  }
  // legs
  for (const s of [1, -1]) {
    const hip = new THREE.Vector3(s * 0.17, 1.07, 0.42);
    const knee = new THREE.Vector3(s * 0.35, 0.78, -0.04);
    const foot = new THREE.Vector3(s * 0.31, 0.47, 0.2);
    chassis.add(limb(hip, knee, 0.085, 0.07, pants));
    chassis.add(limb(knee, foot, 0.066, 0.055, pants));
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.24), matte);
    boot.position.set(s * 0.31, 0.44, 0.14);
    chassis.add(boot);
  }

  // headlight pool on the road (kept flat: attached to root, not the lean group)
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xbfe2ff,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 17), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.035, -9.5);
  root.add(pool);

  return { group: root, lean, chassis, wheelRear, wheelFront, tailMat, tailGlow, pool };
}

// ---------------------------------------------------------------------------
// TRAFFIC CAR (variants: sedan / suv / truck)
// ---------------------------------------------------------------------------
export function createCar(glowTex, spec = {}) {
  const type = spec.type || 'sedan';
  const color = spec.color ?? 0x2a3140;
  const group = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.32, envMapIntensity: 1.25 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x060b13, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x0b0c10, metalness: 0.25, roughness: 0.65 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95, metalness: 0 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x2a0207, emissive: 0xff1f3a, emissiveIntensity: 3.1, roughness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xfff0cf, emissiveIntensity: 2.4, roughness: 0.2 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: 0x565d68, metalness: 0.35, roughness: 0.55, envMapIntensity: 0.8 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x8e97a3, roughness: 0.5 });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const axle = (r, w, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), tire);
    m.rotation.z = Math.PI / 2;
    m.position.set(0, r, z);
    group.add(m);
    return m;
  };

  let halfW;
  let halfD;
  let tailY;
  let tailZ;

  if (type === 'truck') {
    halfW = 1.26;
    halfD = 3.3;
    box(2.36, 2.1, 1.9, paint, 0, 1.5, -2.32);
    box(2.2, 0.62, 0.1, glass, 0, 1.98, -3.26);
    box(2.46, 2.8, 5.0, cargoMat, 0, 2.02, 0.58);
    box(2.35, 2.55, 0.08, trim, 0, 2.0, 3.12);
    box(0.08, 2.55, 0.06, paint, 0, 2.0, 3.17);
    box(2.46, 0.24, 0.24, trim, 0, 0.55, 3.16);
    axle(0.46, 2.34, -2.25);
    axle(0.46, 2.34, 1.75);
    axle(0.46, 2.34, 0.85);
    tailY = 0.98;
    tailZ = 3.2;
    box(1.95, 0.13, 0.06, tailMat, 0, tailY, tailZ);
    box(0.22, 0.16, 0.06, tailMat, 0.95, tailY, tailZ);
    box(0.22, 0.16, 0.06, tailMat, -0.95, tailY, tailZ);
    box(1.7, 0.05, 0.06, tailMat, 0, 3.36, 3.06);
    box(1.3, 0.08, 0.06, headMat, 0, 0.92, -3.32);
    box(0.48, 0.14, 0.03, plateMat, 0, 0.62, 3.29);
    const g1 = sprite(glowTex, 0xff2540, 2.3, 0.7, 0.55);
    g1.position.set(0, 0.98, 3.35);
    group.add(g1);
    const g2 = sprite(glowTex, 0xffd9a0, 1.8, 0.7, 0.4);
    g2.position.set(0, 0.92, -3.42);
    group.add(g2);
  } else if (type === 'suv') {
    halfW = 1.03;
    halfD = 2.25;
    box(2.06, 0.82, 4.5, paint, 0, 0.8, 0);
    box(1.86, 0.52, 2.95, glass, 0, 1.42, -0.1);
    box(1.74, 0.08, 2.8, paint, 0, 1.7, -0.1);
    box(2.06, 0.22, 0.16, trim, 0, 0.42, 2.2);
    axle(0.38, 2.04, -1.42);
    axle(0.38, 2.04, 1.42);
    tailY = 1.03;
    tailZ = 2.27;
    box(1.8, 0.1, 0.06, tailMat, 0, tailY, tailZ);
    box(1.3, 0.08, 0.06, headMat, 0, 0.88, -2.27);
    box(0.44, 0.13, 0.03, plateMat, 0, 0.66, 2.29);
    const g1 = sprite(glowTex, 0xff2540, 2.1, 0.62, 0.55);
    g1.position.set(0, tailY, 2.38);
    group.add(g1);
    const g2 = sprite(glowTex, 0xffd9a0, 1.8, 0.7, 0.38);
    g2.position.set(0, 0.88, -2.4);
    group.add(g2);
  } else {
    halfW = 1.0;
    halfD = 2.2;
    box(2.0, 0.58, 4.4, paint, 0, 0.65, 0);
    box(1.78, 0.44, 2.25, glass, 0, 1.14, -0.08);
    box(1.62, 0.07, 1.9, paint, 0, 1.39, -0.1);
    box(2.0, 0.18, 0.14, trim, 0, 0.38, 2.18);
    axle(0.34, 2.0, -1.35);
    axle(0.34, 2.0, 1.35);
    tailY = 0.86;
    tailZ = 2.21;
    box(1.76, 0.085, 0.06, tailMat, 0, tailY, tailZ);
    box(1.3, 0.08, 0.06, headMat, 0, 0.76, -2.21);
    box(0.44, 0.13, 0.03, plateMat, 0, 0.58, 2.23);
    const g1 = sprite(glowTex, 0xff2540, 2.1, 0.56, 0.55);
    g1.position.set(0, tailY, 2.32);
    group.add(g1);
    const g2 = sprite(glowTex, 0xffd9a0, 1.7, 0.65, 0.36);
    g2.position.set(0, 0.76, -2.34);
    group.add(g2);
  }

  return { group, type, halfW, halfD, active: false, x: 0, z: 0, speed: 0 };
}

// ---------------------------------------------------------------------------
// CONSTRUCTION BARREL ("cone")
// ---------------------------------------------------------------------------
export function createBarrel(glowTex) {
  const g = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xff5a00, emissive: 0xff4200, emissiveIntensity: 0.55, roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.78, 16), orange);
  body.position.y = 0.42;
  g.add(body);
  for (const y of [0.26, 0.58]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.13, 16), white);
    band.position.y = y;
    g.add(band);
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), dark);
  base.position.y = 0.03;
  g.add(base);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xffaa22, emissiveIntensity: 2.8 });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 10), beaconMat);
  beacon.position.y = 0.87;
  g.add(beacon);
  const glow = sprite(glowTex, 0xff9a2a, 1.3, 1.3, 0.55);
  glow.position.y = 0.82;
  g.add(glow);

  return { group: g, active: false, x: 0, z: 0 };
}

// ---------------------------------------------------------------------------
// BZM FUEL / BOOST TOKEN
// ---------------------------------------------------------------------------
export function createToken(glowTex) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x06343c, emissive: 0x22d3ee, emissiveIntensity: 2.4, roughness: 0.25, metalness: 0.5 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x0a3f48, emissive: 0x9ff4ff, emissiveIntensity: 3.2, roughness: 0.2 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 10, 28), ringMat);
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), coreMat);
  g.add(inner);
  const inner2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), coreMat);
  inner2.rotation.y = Math.PI / 4;
  inner2.scale.setScalar(0.72);
  g.add(inner2);
  const glow = sprite(glowTex, 0x22d3ee, 2.1, 2.1, 0.65);
  g.add(glow);

  return { group: g, inner, active: false, x: 0, z: 0 };
}

// ---------------------------------------------------------------------------
// STREET LAMP (pole placed at x = side * 6.15 by the game)
// ---------------------------------------------------------------------------
export function createLamp(glowTex, side = 1) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x30363f, metalness: 0.8, roughness: 0.45 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 7.6, 8), metal);
  pole.position.y = 3.8;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.12), metal);
  arm.position.set(-side * 0.95, 7.55, 0);
  g.add(arm);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffdf9e, emissiveIntensity: 2.7, roughness: 0.4 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.34), headMat);
  head.position.set(-side * 1.9, 7.47, 0);
  g.add(head);
  const glow = sprite(glowTex, 0xffd89a, 5.4, 3.2, 0.5);
  glow.position.set(-side * 1.9, 7.42, 0);
  g.add(glow);
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffcf8a,
    transparent: true,
    opacity: 0.17,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 17), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-side * 2.7, 0.04, 0);
  g.add(pool);

  return { group: g, side, headX: side * 4.25 };
}

// ---------------------------------------------------------------------------
// CITY BUILDING & OVERHEAD GANTRY
// ---------------------------------------------------------------------------
export function createBuilding(windowTex) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0a0e15,
    roughness: 0.85,
    metalness: 0.15,
    map: windowTex,
    emissive: 0xffffff,
    emissiveMap: windowTex,
    emissiveIntensity: 0.72,
  });
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
}

export function createNeonSignMaterial(tex) {
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function createGantry(signTex) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b313a, metalness: 0.8, roughness: 0.45 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.3, 0.24), metal);
    p.position.set(s * 5.95, 3.15, 0);
    g.add(p);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.3, 0.3), metal);
  bar.position.set(0, 6.35, 0);
  g.add(bar);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 2.05, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.6 })
  );
  board.position.set(-0.5, 5.05, 0.1);
  g.add(board);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(5.3, 1.9),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false })
  );
  face.position.set(-0.5, 5.05, 0.17);
  g.add(face);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff1cf, emissiveIntensity: 1.6 });
  for (const dx of [-1.8, 0, 1.8]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.12), lampMat);
    l.position.set(-0.5 + dx, 6.14, 0.3);
    g.add(l);
  }
  return g;
}
