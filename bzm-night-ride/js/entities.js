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
// MOTORCYCLE (viewed from behind, forward = -Z) — 3 original BZM models:
//   supersport / naked / cruiser. Shared rear-view craft: sculpted treaded
//   rear tyre + rim accent + brake disc, swingarm, BZM plate, LED tail light,
//   exhaust flame sprites, articulated rider with BZM jacket emblem & helmet.
// ---------------------------------------------------------------------------
export function createBike(glowTex, plateTex, backTex, variant = 'supersport') {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const chassis = new THREE.Group();
  lean.add(chassis);

  // ---- shared materials ---------------------------------------------------
  const rubber = new THREE.MeshStandardMaterial({ color: 0x070709, metalness: 0.0, roughness: 0.93 });
  const rubberLite = new THREE.MeshStandardMaterial({ color: 0x17181d, metalness: 0.05, roughness: 0.82 });
  const matte = new THREE.MeshStandardMaterial({ color: 0x0a0c11, metalness: 0.32, roughness: 0.62 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4ccd8, metalness: 0.95, roughness: 0.2, envMapIntensity: 1.55 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd2d9e4, metalness: 1.0, roughness: 0.16, envMapIntensity: 1.4 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.86, roughness: 0.34, envMapIntensity: 1.25 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x8f98a6, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0x10131a, metalness: 0.12, roughness: 0.58 });
  const seam = new THREE.MeshStandardMaterial({ color: 0x2c3442, metalness: 0.22, roughness: 0.5 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x090b0f, metalness: 0.05, roughness: 0.8 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x07080c, metalness: 0.55, roughness: 0.1, envMapIntensity: 1.7 });
  const amber = new THREE.MeshStandardMaterial({ color: 0x2a1400, emissive: 0xff8a1a, emissiveIntensity: 1.7, roughness: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x2a0207, emissive: 0xff1f3a, emissiveIntensity: 3.4, roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x060b12, metalness: 0.9, roughness: 0.07, envMapIntensity: 1.7 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0a1a24,
    emissive: 0x66d6f5,
    emissiveIntensity: 0.55,
    metalness: 0.9,
    roughness: 0.06,
    envMapIntensity: 1.8,
  });

  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const cyl = (rt, rb, h, mat, seg = 14) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0, parent = chassis) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };
  const addLimb = (a, b, rA, rB, mat, parent = chassis) => {
    const m = limb(a, b, rA, rB, mat);
    parent.add(m);
    return m;
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---- glow sprite collectors ---------------------------------------------
  const tailGlows = [];
  const addTailGlow = (x, y, z, w, h, color = 0xff2540, opacity = 0.85) => {
    const s = sprite(glowTex, color, w, h, opacity);
    s.position.set(x, y, z);
    s.userData = { w, h, opacity };
    chassis.add(s);
    tailGlows.push(s);
    return s;
  };
  const flames = [];
  const addFlame = (x, y, z, w = 0.5, h = 0.5, color = 0xff8a3a, opacity = 0.55) => {
    const s = sprite(glowTex, color, w, h, opacity);
    s.position.set(x, y, z);
    s.userData = { w, h, opacity };
    chassis.add(s);
    flames.push(s);
    return s;
  };

  // ---- rear wheel with sculpted tread, rim accent & brake disc ------------
  function makeWheel(r, w, rimMat, accentMat) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 26), rubber);
    tire.rotation.z = Math.PI / 2;
    g.add(tire);
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.99, r * 0.9, w * 0.1, 26), rubber);
      shoulder.rotation.z = Math.PI / 2;
      shoulder.position.x = s * (w * 0.5 + 0.004);
      g.add(shoulder);
    }
    // sculpted tread blocks around the circumference
    const treadN = 20;
    for (let i = 0; i < treadN; i++) {
      const a = (i / treadN) * Math.PI * 2;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.032, r * 0.17), rubberLite);
      blk.position.set(0, Math.cos(a) * (r + 0.006), Math.sin(a) * (r + 0.006));
      blk.rotation.x = a;
      g.add(blk);
    }
    // rim barrel + 5 spokes + lip + accent ring
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.026, 18), rimMat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.032, r * 1.78, 0.05), rimMat);
      sp.rotation.x = (i * Math.PI) / 5;
      g.add(sp);
    }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.87, 0.02, 6, 26), rimMat);
    lip.rotation.y = Math.PI / 2;
    g.add(lip);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, 0.014, 6, 26), accentMat);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    // brake disc + caliper hint (right side)
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.012, 20), discMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = w * 0.5 + 0.012;
    g.add(disc);
    const discIn = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.022, 14), darkMetal);
    discIn.rotation.z = Math.PI / 2;
    discIn.position.x = w * 0.5 + 0.024;
    g.add(discIn);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.08), darkMetal);
    caliper.position.set(w * 0.5 + 0.03, r * 0.2, -r * 0.36);
    g.add(caliper);
    return g;
  }

  const addPlate = (x, y, z, rx, w = 0.27, h = 0.135) => {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: plateTex, toneMapped: false })
    );
    plate.position.set(x, y, z);
    plate.rotation.x = rx;
    chassis.add(plate);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.014), matte);
    frame.position.set(x, y, z - 0.009);
    frame.rotation.x = rx;
    chassis.add(frame);
    return plate;
  };

  // ---- articulated rider (shared, posture passed per bike) ----------------
  function addRider(o) {
    const rider = new THREE.Group();
    rider.position.set(o.pos[0], o.pos[1], o.pos[2]);
    rider.rotation.x = o.tilt;
    chassis.add(rider);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 16), jacket);
    torso.position.set(0, 0.3, 0);
    torso.scale.set(1.06, 1, 0.84);
    rider.add(torso);

    // jacket seams + accent yoke
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.48, 0.02), seam);
    zip.position.set(0, 0.28, 0.172);
    rider.add(zip);
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.02, 0.02), seam);
    waist.position.set(0, 0.1, 0.162);
    rider.add(waist);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.032, 0.03), o.accentMat);
    yoke.position.set(0, 0.545, 0.14);
    rider.add(yoke);

    // BZM emblem on the back
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(0.27, 0.135),
      new THREE.MeshBasicMaterial({ map: backTex, transparent: true, depthWrite: false, toneMapped: false })
    );
    back.position.set(0, 0.36, 0.18);
    rider.add(back);

    // articulated shoulders + accent epaulette
    for (const s of [1, -1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), jacket);
      sh.position.set(s * o.shoulder[0], o.shoulder[1], o.shoulder[2]);
      sh.scale.set(1.05, 0.92, 1);
      chassis.add(sh);
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.07), o.accentMat);
      patch.position.set(s * (o.shoulder[0] + 0.01), o.shoulder[1] + 0.083, o.shoulder[2]);
      patch.rotation.z = -s * 0.25;
      chassis.add(patch);
    }

    // arms
    for (const s of [1, -1]) {
      const sh = v3(s * o.shoulder[0], o.shoulder[1], o.shoulder[2]);
      const el = v3(s * o.elbow[0], o.elbow[1], o.elbow[2]);
      const gr = v3(s * o.grip[0], o.grip[1], o.grip[2]);
      chassis.add(limb(sh, el, 0.066, 0.056, jacket));
      chassis.add(limb(el, gr, 0.054, 0.045, jacket));
      const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), seam);
      elbowPad.position.copy(el);
      chassis.add(elbowPad);
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), matte);
      glove.position.copy(gr);
      chassis.add(glove);
    }

    // legs, knee pads, boots on pegs
    for (const s of [1, -1]) {
      const hip = v3(s * o.hip[0], o.hip[1], o.hip[2]);
      const knee = v3(s * o.knee[0], o.knee[1], o.knee[2]);
      const foot = v3(s * o.foot[0], o.foot[1], o.foot[2]);
      chassis.add(limb(hip, knee, 0.09, 0.074, pants));
      chassis.add(limb(knee, foot, 0.068, 0.056, pants));
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), pants);
      pad.position.copy(knee);
      chassis.add(pad);
      const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.08), seam);
      kneeCap.position.set(knee.x, knee.y + 0.048, knee.z + 0.04);
      kneeCap.rotation.x = 0.5;
      chassis.add(kneeCap);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.09, 0.27), matte);
      boot.position.set(foot.x, foot.y - 0.015, foot.z + 0.03);
      chassis.add(boot);
      const bootToe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.1), seam);
      bootToe.position.set(foot.x, foot.y + 0.005, foot.z + 0.16);
      chassis.add(bootToe);
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), steel);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(foot.x - s * 0.02, foot.y - 0.085, foot.z + 0.02);
      chassis.add(peg);
    }

    // helmet: glossy shell, accent crown stripe, rear spoiler, visor glint
    const hg = new THREE.Group();
    hg.position.set(o.helmet[0], o.helmet[1], o.helmet[2]);
    chassis.add(hg);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), helmetMat);
    shell.scale.set(1, 1.03, 1.13);
    hg.add(shell);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.31), o.accentMat);
    crown.position.set(0, 0.165, -0.015);
    hg.add(crown);
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.07), o.accentMat);
    rearStripe.position.set(0, 0.13, 0.14);
    rearStripe.rotation.x = 0.6;
    hg.add(rearStripe);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.032, 0.08), o.bodyMat);
    spoiler.position.set(0, 0.078, 0.178);
    spoiler.rotation.x = 0.52;
    hg.add(spoiler);
    for (const s of [1, -1]) {
      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.05, 0.115), visorMat);
      glint.position.set(s * 0.142, 0.004, 0.03);
      glint.rotation.y = s * 0.92;
      hg.add(glint);
    }
    return rider;
  }

  // ---- model build --------------------------------------------------------
  let wheelRear;
  let wheelFront;

  if (variant === 'naked') {
    // ===== NAKED — gunmetal + electric cyan, exposed trellis, upright rider ==
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a414c, metalness: 0.86, roughness: 0.3, envMapIntensity: 1.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0b5563,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.25,
      metalness: 0.4,
      roughness: 0.3,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x4d5663, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.3 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.5 });

    wheelRear = makeWheel(0.34, 0.22, rimMat, accentMat);
    wheelRear.position.set(0, 0.34, 0.72);
    chassis.add(wheelRear);
    wheelFront = makeWheel(0.32, 0.15, rimMat, accentMat);
    wheelFront.position.set(0, 0.32, -0.74);
    chassis.add(wheelFront);

    // forks
    for (const s of [-1, 1]) {
      addLimb(v3(s * 0.125, 1.04, -0.46), v3(s * 0.11, 0.32, -0.74), 0.038, 0.032, steel);
    }
    // wide flat handlebar + grips + bar-end mirrors
    add(cyl(0.022, 0.022, 0.84, matte, 8), 0, 1.18, -0.34, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      add(cyl(0.032, 0.032, 0.13, matte, 8), s * 0.42, 1.18, -0.34, 0, 0, Math.PI / 2);
      addLimb(v3(s * 0.43, 1.18, -0.34), v3(s * 0.46, 1.27, -0.37), 0.012, 0.012, darkMetal);
      add(box(0.1, 0.06, 0.02, darkMetal), s * 0.47, 1.29, -0.375, 0.12, s * 0.25, s * 0.15);
    }
    // round headlight + tiny fly screen
    add(cyl(0.115, 0.13, 0.12, bodyMat, 18), 0, 1.13, -0.55, Math.PI / 2, 0, 0);
    add(
      cyl(
        0.095,
        0.095,
        0.02,
        new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xfff0cf, emissiveIntensity: 1.9 }),
        18
      ),
      0,
      1.13,
      -0.615,
      Math.PI / 2,
      0,
      0
    );
    add(box(0.24, 0.1, 0.02, glassMat), 0, 1.27, -0.5, 0.6, 0, 0);

    // exposed trellis frame
    for (const s of [-1, 1]) {
      addLimb(v3(s * 0.14, 0.98, -0.36), v3(s * 0.25, 0.56, 0.22), 0.028, 0.028, frameMat);
      addLimb(v3(s * 0.14, 0.98, -0.36), v3(s * 0.23, 0.6, -0.02), 0.024, 0.024, frameMat);
      addLimb(v3(s * 0.24, 0.92, -0.12), v3(s * 0.24, 0.58, 0.2), 0.024, 0.024, frameMat);
      addLimb(v3(s * 0.25, 0.56, 0.22), v3(s * 0.19, 0.84, 0.56), 0.026, 0.026, frameMat);
      addLimb(v3(s * 0.24, 0.92, -0.12), v3(s * 0.2, 0.82, 0.5), 0.022, 0.022, frameMat);
      addLimb(v3(s * 0.25, 0.56, 0.22), v3(s * 0.2, 0.42, 0.4), 0.03, 0.03, frameMat);
    }
    addLimb(v3(0, 1.0, -0.36), v3(0, 0.6, 0.16), 0.045, 0.045, frameMat);

    // exposed engine + cooling fins
    add(box(0.4, 0.42, 0.54, darkMetal), 0, 0.6, 0.02);
    for (let k = 0; k < 4; k++) add(box(0.46, 0.022, 0.42, steel), 0, 0.68 + k * 0.055, -0.02);

    // swingarm
    for (const s of [-1, 1]) add(box(0.055, 0.1, 0.66, frameMat), s * 0.2, 0.42, 0.38, -0.04, 0, 0);
    add(box(0.04, 0.02, 0.6, steel), 0.24, 0.43, 0.38, -0.04, 0, 0);

    // tank with bevel + cyan stripe
    add(box(0.45, 0.27, 0.56, bodyMat), 0, 0.99, -0.1, 0.08, 0, 0);
    add(box(0.3, 0.1, 0.46, bodyMat), 0, 1.15, -0.1, 0.08, 0, 0);
    add(box(0.08, 0.02, 0.44, accentMat), 0, 1.207, -0.1, 0.08, 0, 0);

    // seat + compact tail with cyan under-trim
    add(box(0.32, 0.08, 0.46, matte), 0, 1.03, 0.34, -0.05, 0, 0);
    add(box(0.3, 0.13, 0.36, bodyMat), 0, 1.0, 0.68, -0.2, 0, 0);
    add(box(0.31, 0.03, 0.3, accentMat), 0, 0.925, 0.7, -0.2, 0, 0);

    // compact split LED tail lights
    for (const s of [-1, 1]) {
      add(box(0.11, 0.05, 0.045, tailMat), s * 0.105, 1.0, 0.93, -0.22, 0, s * 0.1);
      addTailGlow(s * 0.105, 1.0, 0.99, 0.5, 0.32, 0xff2540, 0.68);
      add(box(0.045, 0.03, 0.03, amber), s * 0.19, 0.86, 0.86, -0.15, 0, 0);
    }
    // hugger + plate
    add(box(0.28, 0.05, 0.32, matte), 0, 0.7, 0.84, 0.34, 0, 0);
    addPlate(0, 0.8, 1.0, -0.3);

    // twin compact underbelly exhausts
    const exA = Math.PI / 2 - 0.16;
    for (const s of [-1, 1]) {
      add(cyl(0.062, 0.078, 0.36, rimMat, 12), s * 0.24, 0.42, 0.6, exA, 0, 0);
      add(cyl(0.082, 0.082, 0.045, darkMetal, 12), s * 0.24, 0.447, 0.768, exA, 0, 0);
      addFlame(s * 0.24, 0.47, 0.86, 0.42, 0.42, 0xff8a3a);
    }

    addRider({
      pos: [0, 1.06, 0.34],
      tilt: -0.16,
      shoulder: [0.225, 1.55, 0.26],
      elbow: [0.38, 1.26, -0.04],
      grip: [0.42, 1.18, -0.34],
      hip: [0.17, 1.06, 0.4],
      knee: [0.35, 0.8, 0.0],
      foot: [0.31, 0.5, 0.2],
      helmet: [0, 1.86, 0.19],
      accentMat,
      bodyMat,
    });
  } else if (variant === 'cruiser') {
    // ===== CRUISER — gloss black + brushed gold, low & wide, relaxed rider ===
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, metalness: 0.7, roughness: 0.14, envMapIntensity: 1.65 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.92,
      roughness: 0.34,
      envMapIntensity: 1.12,
      emissive: 0x4a3608,
      emissiveIntensity: 0.32,
    });
    const leather = new THREE.MeshStandardMaterial({ color: 0x15100c, metalness: 0.1, roughness: 0.78 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcfc6ae, metalness: 0.95, roughness: 0.2, envMapIntensity: 1.55 });

    wheelRear = makeWheel(0.35, 0.3, rimMat, accentMat);
    wheelRear.position.set(0, 0.35, 0.74);
    chassis.add(wheelRear);
    wheelFront = makeWheel(0.34, 0.16, rimMat, accentMat);
    wheelFront.position.set(0, 0.34, -0.78);
    chassis.add(wheelFront);

    // long raked chrome forks
    for (const s of [-1, 1]) {
      addLimb(v3(s * 0.14, 1.08, -0.38), v3(s * 0.12, 0.34, -0.78), 0.042, 0.036, chrome);
    }
    // wide swept handlebars + grips + bar-end mirrors
    add(cyl(0.024, 0.024, 0.56, matte, 8), 0, 1.18, -0.36, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      addLimb(v3(s * 0.26, 1.18, -0.36), v3(s * 0.47, 1.1, -0.14), 0.026, 0.03, darkMetal);
      addLimb(v3(s * 0.47, 1.1, -0.14), v3(s * 0.52, 1.085, -0.01), 0.036, 0.036, matte);
      addLimb(v3(s * 0.49, 1.1, -0.09), v3(s * 0.5, 1.24, -0.11), 0.01, 0.01, darkMetal);
      add(cyl(0.055, 0.055, 0.02, chrome, 14), s * 0.5, 1.245, -0.115, Math.PI / 2, 0, s * 0.4);
    }

    // low spine frame + V-twin with chrome cooling fins
    addLimb(v3(0, 1.02, -0.44), v3(0, 0.6, 0.34), 0.05, 0.05, darkMetal);
    add(box(0.36, 0.34, 0.44, darkMetal), 0, 0.55, 0.04);
    add(box(0.3, 0.24, 0.22, darkMetal), 0, 0.79, -0.1, 0.35, 0, 0);
    add(box(0.3, 0.24, 0.22, darkMetal), 0, 0.79, 0.17, -0.35, 0, 0);
    for (let k = 0; k < 5; k++) add(box(0.38, 0.02, 0.06, chrome), 0, 0.62 + k * 0.05, -0.06);
    for (const s of [-1, 1]) add(box(0.06, 0.1, 0.72, darkMetal), s * 0.19, 0.42, 0.4, -0.03, 0, 0);

    // long low tank + gold stripe
    add(box(0.44, 0.25, 0.64, bodyMat), 0, 0.97, -0.14, 0.07, 0, 0);
    add(box(0.1, 0.022, 0.6, accentMat), 0, 1.102, -0.14, 0.07, 0, 0);
    // low seat + pillion pad
    add(box(0.37, 0.1, 0.5, leather), 0, 0.9, 0.36, -0.03, 0, 0);
    add(box(0.32, 0.07, 0.26, leather), 0, 0.93, 0.8, -0.1, 0, 0);

    // rear fender arc (gloss + gold trim)
    add(box(0.42, 0.06, 0.5, bodyMat), 0, 0.87, 0.78, -0.08, 0, 0);
    add(box(0.42, 0.06, 0.42, bodyMat), 0, 0.74, 1.06, 0.5, 0, 0);
    add(box(0.43, 0.025, 0.44, accentMat), 0, 0.775, 1.07, 0.5, 0, 0);

    // twin saddlebags with gold trim, buckles and indicators
    for (const s of [-1, 1]) {
      add(box(0.17, 0.38, 0.54, leather), s * 0.43, 0.7, 0.68, 0.02, 0, 0);
      add(box(0.175, 0.04, 0.55, accentMat), s * 0.43, 0.83, 0.68, 0.02, 0, 0);
      add(box(0.02, 0.07, 0.09, accentMat), s * 0.52, 0.76, 0.86, 0, 0, 0);
      add(box(0.05, 0.03, 0.03, amber), s * 0.43, 0.88, 0.965, 0, 0, 0);
    }

    // classic horizontal LED strip tail light + gloss housing with gold trim
    add(box(0.38, 0.1, 0.05, bodyMat), 0, 0.93, 1.12, -0.1, 0, 0);
    add(box(0.4, 0.02, 0.055, accentMat), 0, 0.988, 1.12, -0.1, 0, 0);
    add(box(0.32, 0.055, 0.04, tailMat), 0, 0.93, 1.15, -0.1, 0, 0);
    addTailGlow(0, 0.93, 1.2, 1.15, 0.4, 0xff2540, 0.66);
    addPlate(0, 0.62, 1.17, -0.1, 0.3, 0.15);

    // wide rounded dual chrome exhausts with gold bands
    const exA = Math.PI / 2 - 0.07;
    for (const s of [-1, 1]) {
      add(cyl(0.07, 0.092, 0.72, chrome, 16), s * 0.31, 0.36, 0.64, exA, 0, 0);
      add(cyl(0.095, 0.095, 0.05, accentMat, 16), s * 0.31, 0.379, 0.9, exA, 0, 0);
      add(cyl(0.076, 0.076, 0.03, matte, 14), s * 0.31, 0.386, 1.01, exA, 0, 0);
      addFlame(s * 0.31, 0.42, 1.08, 0.46, 0.46, 0xff8a3a);
    }

    addRider({
      pos: [0, 1.0, 0.42],
      tilt: 0.02,
      shoulder: [0.23, 1.5, 0.43],
      elbow: [0.42, 1.27, 0.22],
      grip: [0.49, 1.1, -0.07],
      hip: [0.18, 1.0, 0.46],
      knee: [0.36, 0.78, 0.12],
      foot: [0.34, 0.48, -0.12],
      helmet: [0, 1.82, 0.43],
      accentMat,
      bodyMat,
    });
  } else {
    // ===== SUPERSPORT — matte carbon + racing red, sharp fairing, tucked rider
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x171b24, metalness: 0.78, roughness: 0.27, envMapIntensity: 1.35 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      metalness: 0.55,
      roughness: 0.3,
      emissive: 0xe11d48,
      emissiveIntensity: 0.5,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x7f8792, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.5 });
    const tiTipMat = new THREE.MeshStandardMaterial({
      color: 0x3d5bd8,
      metalness: 0.95,
      roughness: 0.22,
      emissive: 0x1b3bb0,
      emissiveIntensity: 0.45,
      envMapIntensity: 1.5,
    });

    wheelRear = makeWheel(0.35, 0.27, rimMat, accentMat);
    wheelRear.position.set(0, 0.35, 0.74);
    chassis.add(wheelRear);
    wheelFront = makeWheel(0.33, 0.16, rimMat, accentMat);
    wheelFront.position.set(0, 0.33, -0.76);
    chassis.add(wheelFront);

    // forks + clip-on handlebar
    for (const s of [-1, 1]) {
      addLimb(v3(s * 0.13, 1.02, -0.5), v3(s * 0.11, 0.33, -0.76), 0.036, 0.03, steel);
    }
    add(cyl(0.022, 0.022, 0.68, matte, 8), 0, 1.04, -0.44, 0, 0, Math.PI / 2);

    // twin swingarm + chain hint + engine
    for (const s of [-1, 1]) add(box(0.055, 0.11, 0.7, darkMetal), s * 0.2, 0.43, 0.4, -0.06, 0, 0);
    add(box(0.05, 0.02, 0.62, steel), 0.24, 0.44, 0.4, -0.06, 0, 0);
    add(box(0.42, 0.42, 0.58, matte), 0, 0.6, 0.02);

    // full fairing side panels + red blade + belly pan
    for (const s of [-1, 1]) {
      add(box(0.075, 0.34, 0.9, bodyMat), s * 0.265, 0.8, -0.06, 0.1, 0, -s * 0.22);
      add(box(0.085, 0.055, 0.66, accentMat), s * 0.285, 0.9, -0.14, 0.1, 0, -s * 0.22);
      add(box(0.06, 0.14, 0.6, accentMat), s * 0.22, 0.5, -0.05, 0, 0, -s * 0.08);
    }
    // sharp tail cowl + tip + red top stripe
    add(box(0.44, 0.19, 0.62, bodyMat), 0, 0.93, 0.62, -0.16, 0, 0);
    add(box(0.3, 0.11, 0.3, bodyMat), 0, 1.05, 0.96, -0.32, 0, 0);
    add(box(0.22, 0.025, 0.26, accentMat), 0, 1.125, 0.94, -0.32, 0, 0);
    // seat
    add(box(0.34, 0.075, 0.4, matte), 0, 1.035, 0.36, -0.06, 0, 0);
    // fuel tank + red top stripe
    add(box(0.46, 0.27, 0.52, bodyMat), 0, 1.0, -0.12, 0.14, 0, 0);
    add(box(0.1, 0.02, 0.48, accentMat), 0, 1.143, -0.12, 0.14, 0, 0);
    // dark windscreen
    add(box(0.32, 0.25, 0.03, glassMat), 0, 1.27, -0.5, 0.52, 0, 0);

    // V / wing LED tail light
    for (const s of [-1, 1]) {
      add(box(0.17, 0.045, 0.045, tailMat), s * 0.075, 1.03, 1.065, -0.3, 0, s * 0.26);
      add(box(0.05, 0.03, 0.03, amber), s * 0.225, 0.925, 1.02, -0.14, 0, 0);
    }
    add(box(0.07, 0.065, 0.05, tailMat), 0, 0.985, 1.07, -0.3, 0, 0);
    addTailGlow(0, 1.02, 1.12, 1.0, 0.46, 0xff2540, 0.62);

    // rear hugger + BZM plate
    add(box(0.3, 0.05, 0.34, matte), 0, 0.74, 0.86, 0.35, 0, 0);
    addPlate(0, 0.84, 1.08, -0.24);

    // high single-side titanium exhaust with blue heat tint
    const exAngle = Math.PI / 2 - 0.5;
    const exDir = v3(0, Math.sin(0.5), Math.cos(0.5));
    add(cyl(0.06, 0.082, 0.5, rimMat, 14), 0.25, 0.72, 0.82, exAngle, 0, 0);
    const tipPos = v3(0.25, 0.72, 0.82).addScaledVector(exDir, 0.21);
    add(cyl(0.085, 0.085, 0.1, tiTipMat, 14), tipPos.x, tipPos.y, tipPos.z, exAngle, 0, 0);
    const bore = tipPos.clone().addScaledVector(exDir, 0.055);
    add(cyl(0.066, 0.066, 0.02, matte, 14), bore.x, bore.y, bore.z, exAngle, 0, 0);
    addFlame(tipPos.x, tipPos.y + 0.06, tipPos.z + 0.12, 0.56, 0.56, 0xff8a3a);

    addRider({
      pos: [0, 1.14, 0.28],
      tilt: -0.7,
      shoulder: [0.22, 1.52, -0.04],
      elbow: [0.34, 1.25, -0.28],
      grip: [0.34, 1.04, -0.44],
      hip: [0.17, 1.12, 0.34],
      knee: [0.34, 0.84, -0.02],
      foot: [0.3, 0.52, 0.24],
      helmet: [0, 1.8, -0.16],
      accentMat,
      bodyMat,
    });
  }

  // headlight pool on the road (kept flat: attached to root, not the lean group)
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xbfe2ff,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 17), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.035, -9.5);
  root.add(pool);

  return {
    group: root,
    lean,
    chassis,
    wheelRear,
    wheelFront,
    tailMat,
    tailGlows,
    flames,
    poolMat,
    variant,
  };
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
    opacity: 0.13,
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
    emissiveIntensity: 0.6,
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
