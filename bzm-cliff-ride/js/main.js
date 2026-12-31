import * as THREE from 'three';
import { L, GAPS, roadX, roadDX, roadY, roadDY, roadHW, hasRoad, nearGap, nextGap, mulberry32 } from './track.js?v=4';
import { U, buildTemplate, createTile, createSky, createClouds } from './world.js?v=4';
import { createObstacleMesh, createGateMesh, createSpeedLines, createSparks, createBirds } from './entities.js?v=4';
import { createBike, createEnvMaps } from './bike.js?v=4';
import { createPost } from './post.js?v=4';
import { Sound } from './audio.js?v=4';
import { input, initInput, steerValue } from './input.js?v=4';

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const AUTO = qs.get('auto') === '1';            // 시험용 자동 주행
const DYN = qs.get('dyn') !== '0';              // 동적 해상도
const SHOW_FPS = qs.get('fps') === '1';
const S0 = +qs.get('s0') || 0;                // 시험용 시작 지점(m)
const NOPAUSE = qs.get('nopause') === '1';
const JUMP_V = 14, GRAV = 30;

function fatal(msg) { $('boot').classList.add('hidden'); const e = $('err'); e.textContent = msg; e.classList.remove('hidden'); }

try {
  init();
} catch (e) {
  console.error(e);
  fatal('화면을 시작하지 못했어요: ' + (e && e.message ? e.message : e));
}

function init() {
  const canvas = $('c');
  const basePR = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: basePR < 1.75, powerPreference: 'high-performance', alpha: false });
  renderer.setClearColor(0x000000, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;   // 직접 렌더 폴백 경로에 적용(후처리 경로는 그레이딩 패스가 담당)
  renderer.info.autoReset = false;                                                           // 미러 패스 + 후처리 합산 통계
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcdc9cc, 0.002);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 2600);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xbfd2ff, 0x8a6a4a, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd7a0, 1.8); sun.position.copy(U.uSun.value).multiplyScalar(100); scene.add(sun);

  const sky = createSky(); scene.add(sky);
  const clouds = createClouds(); scene.add(clouds);
  const T = buildTemplate();
  const tiles = [createTile(T), createTile(T), createTile(T)];
  tiles.forEach((t) => scene.add(t.group));
  console.log('[BZM] 도시 인스턴스(루프 1회분):', T.totalInstances, '× 타일 3개 공유');

  const envs = createEnvMaps(renderer);
  const bike = createBike(envs); scene.add(bike.group); scene.add(bike.blob);
  const bikeLight = new THREE.PointLight(0x6ad0ff, 0, 16, 1.6); bikeLight.position.set(0, 2.6, 1.8); bike.group.add(bikeLight);
  const lines = createSpeedLines(camera);
  const sparks = createSparks(scene);
  const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const dust = createSparks(scene, 28, { size: 26, opacity: 0.2, color: 0xcfc4b4, blending: THREE.NormalBlending, grav: -1.5, map: puffTex });
  let kneeT = 0, dustT = 0, prevBo = false, mirrorFrame = 0; const _tp = new THREE.Vector3();
  const birds = createBirds(scene);
  const sound = new Sound();

  /* ───────── 상태 ───────── */
  const G = {
    mode: 'menu', s: 0, u: 0, y: roadY(0), vy: 0, v: 34, grounded: true, coyote: 0, jumpBuf: 0,
    fuel: 50, boost: 0, hp: 3, inv: 0, combo: 0, maxCombo: 0, comboT: 0, bonus: 0, maxV: 0,
    steer: 0, camYaw: 0, camU: 0, camLift: 0, squash: 0, camDip: 0, shake: 0, time: 0, overT: 0, reason: '', view: qs.get('view') === '1' ? 1 : 3, fall: false, pv: 32, brake: 0, dist0: 0,
    spawnS: 60, rnd: mulberry32(1), gateKeys: new Set(),
  };
  const obstacles = [], gates = [];
  const pool = { rock: [], barrier: [], drone: [], gateC: [], gateG: [] };
  const best = { score: +localStorage.getItem('bzm_cliff_best') || 0, maxV: +localStorage.getItem('bzm_cliff_maxv') || 0 };
  let night = localStorage.getItem('bzm_cliff_theme') === 'night';
  let nightCur = night ? 1 : 0; U.uNight.value = nightCur;

  let post = null;
  /* ───────── 테마 ───────── */
  const FOG_D = new THREE.Color(0.90, 0.80, 0.70), FOG_N = new THREE.Color(0.085, 0.042, 0.15);
  const SC_D = new THREE.Vector3(1.0, 0.72, 0.42), SC_N = new THREE.Vector3(0.5, 0.3, 0.8);
  const HS_D = new THREE.Color(0xbfd2ff), HS_N = new THREE.Color(0x3a2a7a), HG_D = new THREE.Color(0x8a6a4a), HG_N = new THREE.Color(0x1a0f33);
  const DL_D = new THREE.Color(0xffd7a0), DL_N = new THREE.Color(0xb48cff);
  function applyTheme() {
    const n = U.uNight.value;
    renderer.toneMappingExposure = 1.06 - 0.08 * n; if (post) post.setTheme(n);
    U.uFog.value.copy(FOG_D).lerp(FOG_N, n);
    U.uDens.value = 0.0020 - 0.0006 * n;
    U.uSunCol.value.copy(SC_D).lerp(SC_N, n);
    scene.fog.color.copy(U.uFog.value); scene.fog.density = U.uDens.value;
    bikeLight.intensity = 32 * n;
    hemi.color.copy(HS_D).lerp(HS_N, n); hemi.groundColor.copy(HG_D).lerp(HG_N, n); hemi.intensity = 1.0 - 0.52 * n;
    sun.color.copy(DL_D).lerp(DL_N, n); sun.intensity = 1.8 - 0.95 * n;
  }
  applyTheme();
  function setTheme(nt) {
    night = nt; localStorage.setItem('bzm_cliff_theme', nt ? 'night' : 'day');
    $('thDay').classList.toggle('on', !nt); $('thNight').classList.toggle('on', nt);
  }
  setTheme(night);

  /* ───────── 풀 ───────── */
  function getObstacle(type) {
    const p = pool[type]; let m = p.pop();
    if (!m) { m = createObstacleMesh(type); scene.add(m); }
    m.visible = true; return m;
  }
  function getGate(gold) {
    const p = gold ? pool.gateG : pool.gateC; let m = p.pop();
    if (!m) { m = createGateMesh(gold); m.userData.gold = gold; scene.add(m); }
    m.visible = true; m.userData.ring.visible = true; return m;
  }
  function clearEntities() {
    for (const o of obstacles) { o.mesh.visible = false; pool[o.type].push(o.mesh); }
    for (const g of gates) { g.mesh.visible = false; (g.mesh.userData.gold ? pool.gateG : pool.gateC).push(g.mesh); }
    obstacles.length = 0; gates.length = 0; G.gateKeys.clear();
  }
  function gapIndex(s) { const m = ((s % L) + L) % L; for (let i = 0; i < GAPS.length; i++) if (m >= GAPS[i][0] && m < GAPS[i][0] + GAPS[i][1]) return i; return -1; }

  function spawnAhead() {
    const rnd = G.rnd;
    while (G.spawnS < G.s + 520) {
      const s = G.spawnS;
      const dist = G.s;
      const step = Math.max(17, 38 - dist / 260) + rnd() * 20;
      G.spawnS += step;
      const gi = gapIndex(s);
      if (gi >= 0) {
        const key = Math.floor(s / L) * 10 + gi;
        if (!G.gateKeys.has(key)) {
          G.gateKeys.add(key);
          const gs = Math.floor(s / L) * L + GAPS[gi][0] + GAPS[gi][1] / 2;
          gates.push({ s: gs, u: 0, h: 5.0, mesh: getGate(true), done: false });
        }
        continue;
      }
      if (nearGap(s, 14, 30)) continue;
      const hw = roadHW(s), lim = hw - 2.3;
      const r = rnd();
      if (r < 0.34) {
        gates.push({ s, u: (rnd() * 2 - 1) * (hw - 3.2), h: 2.4, mesh: getGate(rnd() < 0.3), done: false });
      } else if (r < 0.88) {
        const kinds = ['rock', 'barrier', 'drone']; const type = kinds[Math.floor(rnd() * 3)];
        const u1 = (rnd() * 2 - 1) * lim;
        obstacles.push({ s, u: u1, type, spec: null, mesh: getObstacle(type), hit: false, passed: false });
        if (rnd() < Math.min(0.5, 0.2 + dist / 5000)) {
          const u2 = u1 > 0 ? u1 - 5 - rnd() * 2 : u1 + 5 + rnd() * 2;
          if (Math.abs(u2) < lim + 0.5) { const t2 = kinds[Math.floor(rnd() * 3)]; obstacles.push({ s: s + 3, u: u2, type: t2, spec: null, mesh: getObstacle(t2), hit: false, passed: false }); }
        }
      }
    }
  }

  /* ───────── 게임 흐름 ───────── */
  function resetRun() {
    clearEntities();
    Object.assign(G, { s: S0, u: 0, y: roadY(S0), vy: 0, v: 32, grounded: true, coyote: 0, jumpBuf: 0, fuel: 50, boost: 0, hp: 3, inv: 0, combo: 0, maxCombo: 0, comboT: 0, bonus: 0, maxV: 0, steer: 0, shake: 0, overT: 0, reason: '', fall: false, spawnS: S0 + 70, rnd: mulberry32((Date.now() & 0xffff) + 7), camU: 0, camYaw: -Math.atan(roadDX(S0)) });
  }
  function startGame() {
    sound.unlock(); sound.sfx('start');
    resetRun(); G.mode = 'play';
    $('ovStart').classList.add('hidden'); $('ovOver').classList.add('hidden'); $('ovPause').classList.add('hidden');
    $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden');
    hudDirty = true;
  }
  function toMenu() {
    G.mode = 'menu'; clearEntities();
    $('hud').classList.add('hidden'); $('controls').classList.add('hidden');
    $('sBest').textContent = best.score; $('sMax').textContent = best.maxV;
    $('ovStart').classList.remove('hidden'); $('ovOver').classList.add('hidden'); $('ovPause').classList.add('hidden');
  }
  function pauseToggle() {
    if (G.mode === 'play') { G.mode = 'paused'; $('ovPause').classList.remove('hidden'); }
    else if (G.mode === 'paused') { G.mode = 'play'; $('ovPause').classList.add('hidden'); }
  }
  function score() { return Math.floor(G.s) + G.bonus; }
  function gameOver(reason) {
    if (G.mode !== 'play') return;
    G.mode = 'over'; G.reason = reason; G.overT = 0;
    const sc = score(); const isNew = sc > best.score;
    if (isNew) { best.score = sc; localStorage.setItem('bzm_cliff_best', sc); }
    const mv = Math.round(G.maxV * 3.6);
    if (mv > best.maxV) { best.maxV = mv; localStorage.setItem('bzm_cliff_maxv', mv); }
    if (reason === '추락') sound.sfx('fall'); else sound.sfx('hit');
    if (isNew && sc > 0) setTimeout(() => sound.sfx('record'), 500);
    $('oReason').textContent = reason; $('oScore').textContent = sc; $('oDist').textContent = Math.floor(G.s) + ' m';
    $('oSpd').textContent = mv + ' km/h'; $('oCombo').textContent = 'x' + G.maxCombo; $('oBest').textContent = best.score;
    $('oNew').classList.toggle('hidden', !isNew || sc <= 0);
    setTimeout(() => { if (G.mode === 'over') $('ovOver').classList.remove('hidden'); }, 500);
  }
  function toast(t, color) {
    const el = $('toast'); el.textContent = t; el.style.color = color || '#fff';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  function addCombo(n, label, color) {
    G.combo += n; G.maxCombo = Math.max(G.maxCombo, G.combo); G.comboT = 5; G.bonus += 20 * Math.min(G.combo, 10);
    toast(label + (G.combo > 1 ? '  x' + G.combo : ''), color); comboPop = 1;
  }
  let comboPop = 0;

  /* ───────── AI(메뉴 배경/시험 자동 주행) ───────── */
  function ai() {
    const out = { steer: 0, jump: false, boost: false };
    const hw = roadHW(G.s); let tu = 0;
    for (const g of gates) if (!g.done && g.s > G.s && g.s - G.s < 70 && Math.abs(g.h) < 4) { tu = g.u; break; }
    for (const o of obstacles) {
      const d = o.s - G.s; if (d < -2 || d > 55) continue;
      const sp = o.mesh.userData.spec;
      if (Math.abs(o.u - G.u) < sp.hw + 1.7) {
        tu = G.u >= o.u ? o.u + sp.hw + 1.7 : o.u - sp.hw - 1.7;
        const lim = hw - 1.4; if (Math.abs(tu) > lim) tu = G.u >= o.u ? o.u - sp.hw - 1.7 : o.u + sp.hw + 1.7;
        break;
      }
    }
    out.steer = Math.max(-1, Math.min(1, (tu - G.u) / 2.2));
    const ng = nextGap(G.s);
    if (ng && ng.d > 0 && G.grounded) {
      const T = 2 * JUMP_V / GRAV; const launch = (G.v * T - ng.len) / 2;
      if (ng.d <= Math.max(1.5, launch) + 0.4) out.jump = true;
    }
    out.boost = G.fuel > 55 && !(ng && ng.d < 60);
    return out;
  }

  /* ───────── 물리/로직 ───────── */
  let prevJump = false;
  function step(dt) {
    G.time += dt;
    const playing = G.mode === 'play';
    const active = G.mode === 'play' || G.mode === 'menu' || G.mode === 'over';
    let ctl = { steer: 0, jump: false, boost: false };
    if (playing && !AUTO) { ctl.steer = steerValue(); ctl.jump = input.jump; ctl.boost = input.boost; }
    else if (G.mode === 'menu' || (playing && AUTO)) ctl = ai();
    let jumpPress = false;
    if (playing && !AUTO) { jumpPress = input.jumpEdge; input.jumpEdge = false; }
    else { jumpPress = ctl.jump && !prevJump; prevJump = ctl.jump; }
    if (jumpPress) G.jumpBuf = 0.14;
    G.jumpBuf = Math.max(0, G.jumpBuf - dt);

    // 속도
    const base = 32 + Math.min(24, G.s / 140);
    const canBoost = ctl.boost && G.fuel > 1 && G.mode !== 'over';
    G.boost += ((canBoost ? 1 : 0) - G.boost) * Math.min(1, dt * 6);
    if (canBoost) { if (G.fuel > 1) G.fuel = Math.max(0, G.fuel - 30 * dt); } else if (G.mode !== 'menu') G.fuel = Math.min(100, G.fuel + 1.8 * dt);
    if (G.mode === 'menu') G.fuel = 50;
    let vt = base + 19 * G.boost;
    if (G.mode === 'over') vt = G.fall ? G.v : 0;
    G.v += (vt - G.v) * Math.min(1, dt * (G.mode === 'over' ? 3.2 : (vt > G.v ? 1.1 : 2.2)));
    if (playing && G.boost > 0.6 && !G.boosting) { sound.sfx('boost'); G.boosting = true; }
    if (G.boost < 0.2) G.boosting = false;
    if (playing) G.maxV = Math.max(G.maxV, G.v);

    // 조향
    const hw = roadHW(G.s);
    G.steer += (ctl.steer - G.steer) * Math.min(1, dt * 10);
    if (G.mode !== 'over') {
      G.u += G.steer * (G.grounded ? 12.5 : 9.5) * dt;
      const lim = hw - 0.95;
      if (G.u > lim) { G.u = lim; } else if (G.u < -lim) { G.u = -lim; }
    }
    const prevS = G.s, prevRel = G.y - roadY(G.s);
    G.s += G.v * dt;
    G.dist0 = G.s;

    // 수직
    const gy = roadY(G.s), onRoad = hasRoad(G.s);
    if (G.grounded) {
      G.coyote = 0.12;
      if (onRoad) { G.y = gy; G.vy = 0; }
      else { G.grounded = false; G.vy = Math.min(7, roadDY(G.s) * G.v); }
    } else {
      G.coyote = Math.max(0, G.coyote - dt);
      G.vy -= GRAV * dt; G.y += G.vy * dt;
      if (onRoad && G.y <= gy && prevRel >= -0.7 && G.mode !== 'over') {
        if (G.vy < -9) { sound.sfx('land'); sparks.emit(roadX(G.s) + G.u, gy + 0.2, 0, 10, 0xffd9a0, 4); G.shake = 0.35; G.squash = Math.min(1, -G.vy / 15); G.camDip = Math.min(0.45, -G.vy * 0.028); dust.emit(roadX(G.s) + G.u, gy + 0.15, 0.6, 8, null, 3.5); }
        G.y = gy; G.vy = 0; G.grounded = true;
      } else if (G.y < gy - 8 && !G.fall && playing) { G.fall = true; gameOver('추락'); }
      else if (G.y < gy - 60 && G.mode === 'menu') { /* 데모 안전장치: 되돌림 */ G.y = gy; G.vy = 0; G.grounded = true; }
    }
    if ((G.mode === 'play' || G.mode === 'menu') && G.jumpBuf > 0 && (G.grounded || G.coyote > 0)) {
      G.vy = JUMP_V; G.grounded = false; G.coyote = 0; G.jumpBuf = 0;
      if (G.mode === 'play') { sound.sfx('jump'); G.squash = 0.65; }
    }

    // 엔티티
    if (playing) {
      spawnAhead();
      G.inv = Math.max(0, G.inv - dt);
      const ngc = nextGap(G.s);
      if (ngc && ngc.d > 0 && ngc.d < 62) { if (G.warnKey !== Math.round(G.s + ngc.d)) { G.warnKey = Math.round(G.s + ngc.d); toast('끊긴 구간 · 점프!', '#ffc23d'); } }
      G.comboT -= dt; if (G.comboT <= 0 && G.combo > 0) G.combo = 0;
      const by = G.y;
      for (const o of obstacles) {
        if (o.hit || o.passed) continue;
        const sp = o.mesh.userData.spec;
        const crossing = o.s >= prevS - sp.hd && o.s <= G.s + sp.hd;
        const du = Math.abs(o.u - G.u);
        if (crossing && du < sp.hw + 0.55 && (by - roadY(o.s)) < sp.h && G.inv <= 0) {
          o.hit = true; G.hp--; G.v *= 0.55; G.combo = 0; G.inv = 1.4; G.shake = 1; sound.sfx('hit');
          sparks.emit(roadX(o.s) + o.u, by + 0.8, 0, 16, 0xff9a40, 6); hudDirty = true;
          toast('충돌', '#ff8a9c');
          if (G.hp <= 0) { G.v *= 0.5; gameOver('충돌'); break; }
        } else if (G.s > o.s + sp.hd + 0.5) {
          o.passed = true;
          if (!o.hit && du < sp.hw + 1.6 && (by - roadY(o.s)) < sp.h + 0.5) { addCombo(1, '니어 미스', '#ffe27a'); sound.sfx('near'); }
        }
      }
      for (const g of gates) {
        if (g.done) continue;
        if (g.s >= prevS - 1.2 && g.s <= G.s + 1.2) {
          const dy = (by + 1.0) - (roadY(g.s) + g.h), du = G.u - g.u;
          if (du * du + dy * dy < 3.1 * 3.1) {
            g.done = true; g.mesh.userData.ring.visible = false;
            G.fuel = Math.min(100, G.fuel + 24); G.v += 3; addCombo(1, '부스트 게이트', g.mesh.userData.gold ? '#ffc23d' : '#32e6ff'); sound.sfx('gate');
            sparks.emit(roadX(g.s) + g.u, roadY(g.s) + g.h, 0, 12, g.mesh.userData.col, 5);
          }
        }
      }
      // 정리
      for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].s < G.s - 20) { const o = obstacles[i]; o.mesh.visible = false; pool[o.type].push(o.mesh); obstacles.splice(i, 1); }
      for (let i = gates.length - 1; i >= 0; i--) if (gates[i].s < G.s - 20) { const g = gates[i]; g.mesh.visible = false; (g.mesh.userData.gold ? pool.gateG : pool.gateC).push(g.mesh); gates.splice(i, 1); }
    }
    if (G.mode === 'over') G.overT += dt;
    G.shake = Math.max(0, G.shake - dt * 2.4);
    if (G.mode === 'menu') { G.hp = 3; }
    sound.drive(G.v, G.boost, G.mode === 'play' || G.mode === 'menu', !G.grounded);
    if (active && G.boost > 0.3) sparks.emit(roadX(G.s) + G.u + (Math.random() - 0.5) * 0.3, G.y + 0.6, 1.8, 1, 0x7fe9ff, 2);
  }

  /* ───────── 렌더 동기화 ───────── */
  const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _e = new THREE.Euler();
  function syncScene(dt) {
    const s = G.s;
    // 타일 (720m 심리스 루프) 배치
    const k0 = Math.floor((s - 100) / L);
    for (let i = 0; i < 3; i++) {
      const kk = k0 + i, tile = tiles[((kk % 3) + 3) % 3];
      tile.k = kk; tile.group.position.z = s - kk * L;
      for (const c of tile.chunks) { const d = kk * L + c.slc - s; c.mesh.visible = d > -170 && d < 880; }
      for (const b of tile.beams) { const d = kk * L + b.userData.s - s; b.visible = d > -120 && d < 820; }
    }
    // 엔티티 위치
    for (const o of obstacles) {
      const x = roadX(o.s) + o.u, y = roadY(o.s), m = o.mesh;
      m.userData.spec = m.userData.spec || {};
      o.spec = m.userData.spec;
      m.position.set(x, y + (m.userData.off || 0) + (o.type === 'drone' ? 0.5 + Math.sin(G.time * 3 + o.s) * 0.25 : 0), s - o.s);
      m.rotation.y = -Math.atan(roadDX(o.s)) + (o.type === 'rock' ? o.s : 0) + (o.type === 'drone' ? G.time : 0);
      m.visible = !o.hit;
    }
    for (const g of gates) {
      const m = g.mesh; m.position.set(roadX(g.s) + g.u, roadY(g.s) + g.h, s - g.s);
      m.rotation.y = -Math.atan(roadDX(g.s)); m.rotation.z = G.time * 0.6;
      const dc = m.position.distanceTo(camera.position); const far = dc > 16; m.children[1].visible = far; m.children[2].visible = far;
    }
    // 바이크
    const gy = roadY(s), x = roadX(s) + G.u;
    const hd = -Math.atan(roadDX(s));
    const pitchG = Math.atan(roadDY(s));
    const pitch = G.grounded ? pitchG : Math.max(-0.5, Math.min(0.5, G.vy * 0.025 + pitchG * 0.5));
    bike.group.position.set(x, G.y, 0);
    bike.group.rotation.order = 'YXZ';
    const roll = -G.steer * 0.32 * (G.grounded ? 1 : 0.6);
    bike.group.rotation.set(pitch, hd - G.steer * 0.18, roll);
    // 브레이크/가속 판단 (테일램프·자세)
    const dv = dt > 0 ? (G.v - G.pv) / dt : 0; G.pv = G.v;
    let brakeT = Math.max(0, Math.min(1, -dv / 5));
    if (G.inv > 1.0 || G.mode === 'over') brakeT = 1;
    for (const o of obstacles) { const dd = o.s - s; if (dd > 0 && dd < 14 && !o.hit && Math.abs(o.u - G.u) < 2.4 && G.grounded) { brakeT = Math.max(brakeT, 0.7); break; } }
    let gapD = 999, gateD = 999;
    { const ng = nextGap(s); if (ng && ng.d > 0) gapD = ng.d; for (const g of gates) if (!g.done && g.s > s) { gateD = Math.min(gateD, g.s - s); } }
    G.squash *= Math.exp(-dt * 7); G.camDip *= Math.exp(-dt * 5);
    const kmhBike = G.v * 3.6; G.kmh = kmhBike;
    if (dt > 0) bike.update(dt, { v: G.v, steer: G.steer, boost: G.boost, brake: brakeT, accel: Math.max(-1, Math.min(1, dv / 10)), night: U.uNight.value, view: G.view, fuel: G.fuel, combo: G.combo, s, u: G.u, hasRoad, gapD, gateD, gates, squash: G.squash });
    bike.group.visible = G.view === 1 || (G.inv <= 0 || Math.floor(G.time * 14) % 2 === 0);
    const onR = hasRoad(s);
    bike.blob.visible = onR && G.view === 3;
    bike.blob.position.set(x, gy + 0.06, 0); bike.blob.rotation.set(-Math.PI / 2 + pitchG, hd, 0, 'YXZ');
    const air = Math.max(0, G.y - gy); bike.blob.scale.set(0.8 / (1 + air * 0.12), 1.6 / (1 + air * 0.12), 1);
    bike.blob.material.opacity = 0.35 / (1 + air * 0.25);
    bike.group.updateMatrixWorld(true);
    if (dt > 0 && G.mode === 'play') {
      const as = Math.abs(G.steer);
      if (G.grounded && as > 0.72 && G.v > 24) { kneeT -= dt; if (kneeT <= 0) { kneeT = 0.04; sparks.emit(x + Math.sign(G.steer) * 0.62, gy + 0.16, 0.3, 2, 0xffb040, 3.2); } }
      if (G.grounded && as > 0.5 && G.v > 24) { dustT -= dt; if (dustT <= 0) { dustT = 0.07; dust.emit(x, gy + 0.12, 1.0, 1, null, 1.6); } }
      const bo = G.boost > 0.5;
      if (bo && !prevBo) { for (const sd of [-1, 1]) { bike.tipWorld(sd, _tp); sparks.emit(_tp.x, _tp.y, _tp.z, 4, 0xffa040, 3.5); } sound.sfx('backfire'); }
      prevBo = bo;
    }
    // 카메라
    G.camYaw += (hd - G.camYaw) * Math.min(1, dt * 4.5);
    G.camU += (G.u - G.camU) * Math.min(1, dt * 5);
    const vk = Math.min(1, Math.max(0, (G.v - 30) / 40));
    const aspect = camera.aspect;
    camera.fov = (G.view === 1 ? (aspect < 1 ? 98 : 72) : (aspect < 1 ? 76 : 58)) + vk * 10 + G.boost * 8;
    camera.updateProjectionMatrix();
    const sy = Math.sin(G.camYaw), cy = Math.cos(G.camYaw);
    const camBackDist = (aspect < 1 ? 5.8 : 5.5) + vk * 0.6 - G.boost * 0.5;
    const camH = (aspect < 1 ? 2.1 : 2.0);
    const sh = G.shake * 0.25 + G.boost * 0.012;
    const sx = (Math.random() - 0.5) * sh * (1 + G.boost * 0.3), syy = (Math.random() - 0.5) * sh;
    const bobY = G.view === 3 ? Math.max(G.y - 0.4 * (G.y - gy), gy) : G.y;
    if (G.view === 3) {
      _v.set(x + sy * camBackDist - (G.u - G.camU) * 1.0, Math.max(bobY, G.y * 0.6 + gy * 0.4) + camH, camBackDist * cy);
      // 뒤쪽 도로가 더 높을 때(오목 구간) 카메라가 도로를 뚫고 들어가지 않도록 지면 위로 끌어올림
      { let need = -1e9; for (const f of [0.35, 0.7, 1.0, 1.25]) { const sc = s - camBackDist * f; if (hasRoad(sc)) need = Math.max(need, roadY(sc) + 1.5 + (1 - f) * 0.6); }
        const tl = Math.max(0, need - _v.y); G.camLift += (tl - G.camLift) * Math.min(1, dt * (tl > G.camLift ? 24 : 5)); _v.y += G.camLift - G.camDip; }
      camera.position.set(_v.x + sx, _v.y + syy, _v.z);
      _t.set(x - sy * 20, G.y + 1.4 + pitchG * 14 * 0.5, -cy * 20);
    }
    if (G.view === 3) {
      const rl = -roll * 0.4;
      camera.up.set(Math.sin(rl), Math.cos(rl), 0);
      camera.lookAt(_t);
    } else {
      _v.set(0, 1.58, 0.0); bike.group.localToWorld(_v);
      camera.position.set(_v.x + sx, _v.y + syy, _v.z);
      _e.set(pitch * 0.7 - 0.17, hd - G.steer * 0.1, roll * 0.45, 'YXZ'); camera.quaternion.setFromEuler(_e);
    }
    if (window.__dbgCam) { const d = window.__dbgCam; camera.position.set(d.pos[0], d.pos[1], d.pos[2]); camera.up.set(0, 1, 0); camera.lookAt(d.tgt[0], d.tgt[1], d.tgt[2]); if (d.fov) { camera.fov = d.fov; camera.updateProjectionMatrix(); } }
    sky.position.copy(camera.position);
    clouds.position.set(camera.position.x, 0, camera.position.z);
    U.uOff.value.y = s; U.uTime.value = G.time;
    lines.update(dt, G.v, G.boost); sparks.update(dt, G.v); dust.update(dt, G.v);
    birds.update(G.time, s);
    // 이펙트 컨텍스트용 theme
    const tn = night ? 1 : 0;
    if (Math.abs(U.uNight.value - tn) > 0.001) { U.uNight.value += (tn - U.uNight.value) * Math.min(1, dt * 3); applyTheme(); }
    else if (U.uNight.value !== tn) { U.uNight.value = tn; applyTheme(); }
  }

  /* ───────── HUD ───────── */
  let hudDirty = true, hudT = 0;
  let lastPulse = 0;
  const el = { gear: $('hGear'), dist: $('hDist'), spd: $('hSpd'), max: $('hMax'), combo: $('hCombo'), fuel: $('hFuel'), hp: $('hHp').children };
  function hud(dt) {
    hudT -= dt; if (hudT > 0 && !hudDirty) return; hudT = 0.09; hudDirty = false;
    el.dist.textContent = Math.floor(G.s); { const kk = Math.round(G.v * 3.6); el.spd.textContent = kk; if (kk >= lastPulse + 5 || kk < lastPulse - 12) { if (kk > lastPulse) { el.spd.classList.remove('pulse'); void el.spd.offsetWidth; el.spd.classList.add('pulse'); } lastPulse = kk; } } el.max.textContent = Math.round(G.maxV * 3.6);
    el.fuel.style.width = G.fuel + '%';
    { const k = G.v * 3.6; el.gear.textContent = k < 6 ? 'N' : String(Math.min(6, 1 + Math.floor(k / 42))); }
    for (let i = 0; i < 3; i++) el.hp[i].classList.toggle('off', i >= G.hp);
    el.combo.innerHTML = '콤보 <b>x' + G.combo + '</b>';
    el.combo.classList.toggle('on', G.combo > 0);
    if (comboPop > 0) { el.combo.classList.add('pop'); setTimeout(() => el.combo.classList.remove('pop'), 140); comboPop = 0; }
  }

  /* ───────── 크기/해상도 ───────── */
  let resScale = 1;
  function applySize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(basePR * resScale);
    renderer.setSize(w, h, false);
    if (post) post.setSize(w, h, basePR * resScale);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', applySize);
  window.addEventListener('orientationchange', () => setTimeout(applySize, 120));
  applySize();
  if (qs.get('post') !== '0') {
    try { post = createPost(renderer, scene, camera, window.innerWidth, window.innerHeight, basePR * resScale, basePR < 1.75 ? 4 : 0); post.setTheme(U.uNight.value); }
    catch (e) { post = null; console.log('[BZM] 후처리 비활성(폴백):', e && e.message); }
  }

  /* ───────── 입력 연결 ───────── */
  const muteUI = () => { $('btnMute').classList.toggle('muted', sound.muted); };
  muteUI();
  initInput({
    unlock: () => sound.unlock(),
    pause: () => pauseToggle(),
    mute: () => { sound.setMuted(!sound.muted); muteUI(); },
    restart: () => { if (G.mode !== 'menu') startGame(); },
    view: () => { G.view = G.view === 3 ? 1 : 3; },
    enter: () => { if (G.mode === 'menu' || G.mode === 'over') startGame(); else if (G.mode === 'paused') pauseToggle(); },
  });
  const tap = (id, fn) => { const b = $(id); b.addEventListener('click', (e) => { e.preventDefault(); sound.unlock(); fn(); }); };
  tap('btnStart', startGame); tap('btnRetry', startGame); tap('btnRestartP', startGame); tap('btnResume', pauseToggle);
  tap('btnPause', pauseToggle); tap('btnMute', () => { sound.setMuted(!sound.muted); muteUI(); });
  tap('thDay', () => setTheme(false)); tap('thNight', () => setTheme(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !NOPAUSE && !AUTO) pauseToggle(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ───────── 메인 루프 ───────── */
  let last = performance.now(), emaMs = 16, chk = 0, okRuns = 0, frames = 0, fpsT = 0, fps = 0, first = true;
  const fpsEl = SHOW_FPS ? Object.assign(document.createElement('div'), { style: 'position:fixed;left:6px;bottom:6px;z-index:99;font:11px monospace;color:#0f0;background:#0008;padding:2px 4px' }) : null;
  if (fpsEl) document.body.appendChild(fpsEl);
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1; if (dt <= 0) return;
    if (G.mode !== 'paused') step(dt);
    syncScene(G.mode === 'paused' ? 0 : dt);
    if (G.mode === 'play' || G.mode === 'over') hud(dt);
    renderer.info.reset();
    if (G.view === 1 && G.mode !== 'paused') bike.cockpit.renderMirrors(renderer, scene, [bike.group, bike.blob, lines.lines], mirrorFrame++);
    if (post && post.enabled) post.render(dt, Math.min(1, G.boost), G.time); else renderer.render(scene, camera);
    if (first) { first = false; $('boot').classList.add('hidden'); toMenu(); }
    // 성능 측정 + 동적 해상도
    emaMs += (dt * 1000 - emaMs) * 0.05; frames++; fpsT += dt;
    if (fpsT >= 1) { fps = frames / fpsT; frames = 0; fpsT = 0; window.__fps = fps; if (fpsEl) fpsEl.textContent = fps.toFixed(0) + 'fps ' + emaMs.toFixed(1) + 'ms x' + resScale.toFixed(2) + ' ' + renderer.info.render.calls + 'dc ' + (renderer.info.render.triangles / 1000).toFixed(0) + 'k'; }
    chk += dt;
    if (DYN && chk > 1.5 && G.mode !== 'paused') {
      chk = 0;
      if (post && post.enabled && emaMs > 27 && resScale <= 0.75) { post.enabled = false; console.log('[BZM] 성능 저하 → 후처리 자동 해제'); }
      if (emaMs > 24 && resScale > 0.55) { resScale = Math.max(0.55, resScale - 0.1); applySize(); okRuns = 0; }
      else if (emaMs < 15.5 && resScale < 1) { if (++okRuns >= 3) { resScale = Math.min(1, resScale + 0.05); applySize(); okRuns = 0; } }
      else okRuns = 0;
    }
  }
  requestAnimationFrame(frame);

  window.__bzm = { G, obstacles, gates, renderer, scene, camera, post: () => post, startGame, toMenu, gameOver, setTheme, sound, T, tiles,
    stats: () => ({ fps, emaMs, resScale, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geoms: renderer.info.memory.geometries }) };
  if (qs.get('start') === '1') setTimeout(startGame, 400);
  if (qs.get('night') === '1') setTheme(true);
}


















