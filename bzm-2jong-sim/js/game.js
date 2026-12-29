// 바즐모 2종소형 기능시험 연습장 — 3D 씬 · 물리 · 판정 · 카메라
import * as THREE from 'three';
import { COURSES, ORDER, WHEELBASE, PASS_SCORE, YARD, courseAt, TIRE_FRONT_HALF, TIRE_REAR_HALF, LINE_TOUCH_COOLDOWN } from './course.js?v=22';
import { buildWorld, createBike } from './entities.js?v=22';
import { makeScoreboardDisplay } from './textures.js?v=22';

// v3.2: 최대 조향각 0.95rad(≈54°) — 1.43m 축거에서 저속 풀락(핸들 끝까지 + 차체 리임) 후륜 회전반경 ≈ 1.19m
//   → 공식 굴절코스(폭 1m·안쪽 모퉁이 반경 1m)를 바깥쪽으로 붙어 진입해 한 번에 꺾어 빠져나올 수 있는 회전 여유.
const MAX_STEER = 0.95;
const SPEED_FAST = 3.35;         // GO  (≈ 12 km/h)
const SPEED_MID = 1.9;           // GO + CLUTCH
const SPEED_CRAWL = 1.15;        // CLUTCH만 (≈ 4 km/h)
const BALANCE_MIN_V = 0.55;      // 2.0 km/h — 이 아래로 떨어지면 균형이 흔들림 (v2: 완화)
const START_LIMIT = 20;          // 출발 제한 20초
const FIXED_DT = 1 / 120;

// ---- v2 조향 곡선 (점진적·부드러운 핸들) ----
// 작게 누르면(각도 작을 때) 아주 천천히, 깊게 누를수록 각속도가 붙는 ease-in 곡선.
// 각속도(rad/s) = MIN + (MAX-MIN) * (|조향각|/MAX_STEER)^EXP
const STEER_BTN_MIN = 0.50, STEER_BTN_MAX = 3.20, STEER_BTN_EXP = 1.30;     // ◀▶ 버튼: 풀락까지 약 0.78초
const STEER_SLIDE_MIN = 0.90, STEER_SLIDE_MAX = 3.40, STEER_SLIDE_EXP = 1.15; // 슬라이드: 풀락까지 약 0.50초
const STEER_RETURN_MIN = 0.75, STEER_RETURN_MAX = 3.00, STEER_RETURN_EXP = 1.10; // 손을 떼면 부드럽게 셀프 센터링(약 0.55초)

// ---- v2 1인칭(운전자 눈) 카메라 / v3.1: 핸들·계기판 바로 앞 시점 + 앞 펜더·타이어 엿보기 ----
const CAM_ORDER = ['chase', 'fpv', 'top'];
const FPV_EYE = new THREE.Vector3(0, 1.52, -0.15);   // 가로: 핸들바 바로 뒤·위 — 계기판과 핸들이 가깝게 보이는 자세
const FPV_EYE_PORTRAIT = new THREE.Vector3(0, 1.56, -0.28); // 세로: 거울·핸들이 화면 안에 들어오도록 살짝 뒤로
const FPV_PITCH_PORTRAIT = -0.50;                    // 내려다보며 핸들·계기판·앞 펜더가 함께 보이게
const FPV_PITCH_LANDSCAPE = -0.48;
const FPV_FOV_PORTRAIT = 96;
const FPV_FOV_LANDSCAPE = 54;

// ---- v3.1 실시간 사이드미러 (1인칭에서만 렌더) ----
const MIRROR_SIZE_DESKTOP = 256;
const MIRROR_SIZE_MOBILE = 192;
const MIRROR_FOV = 52;
const MIRROR_DOWN = 1.02;    // rad — 뒤·아래로 (뒷바퀴 뒤 노면·노란 선)
const MIRROR_INWARD = 0.40;  // rad — 바이크 안쪽(뒷바퀴·머플러·뒷펜더 쪽)으로
const MIRROR_OUT = 0.17;     // 거울 바깥쪽 오프셋(m)
const MIRROR_UP = 0.27;      // 거울 위쪽 오프셋(m)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export class Game {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.audio = audio;
    this.callbacks = callbacks;
    this.input = { left: false, right: false, go: false, clutch: false, slide: 0 };
    this.steerMode = 'button'; // 'button' | 'slide'

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfe2f4, 135, 520);

    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 900);
    this.camera.position.set(-1, 7.5, 9.5);

    // v3: 프로시저럴 스카이/그라운드 환경맵 (PMREM) — 크롬·유리·페인트에 실제 반사
    try { this.setupEnvironment(); } catch (e) { /* env optional */ }

    this.scoreboard = makeScoreboardDisplay();
    this.world = buildWorld(this.scene, this.scoreboard);
    this.bikeObj = createBike();
    this.scene.add(this.bikeObj.yaw);
    this.setupMirrors();

    this.camMode = 'chase';
    this.guideVisible = true;
    this.world.ground.guide.visible = true;

    // 상태
    this.phase = 'idle'; // idle | armed | run | paused | done
    this.mode = 'full';
    this.run = null;
    this.bike = this.makeBikeState(0, 0, 0);
    this.inputEnabled = false;
    this.courseState = { contactCd: 0, onLine: false, courseId: null };
    this.cones = COURSES.slalom.cones.map((c, i) => ({ x: c.x, d: c.d, knocked: false, mesh: this.world.slalomCones[i], fallT: 0, dir: 1 }));
    this.footTimer = 0;
    this.footSide = 1;
    this.armT = 0;
    this.clockT = 0;
    this.screenT = 0;
    this.acc = 0;
    this.lastTime = 0;
    this.raf = 0;

    this.camPos = new THREE.Vector3(-1.5, 7.5, 9.5);
    this.camLook = new THREE.Vector3(-5, 3.2, -40);
    this.camUp = new THREE.Vector3(0, 1, 0);
    this._fpvPos = new THREE.Vector3();

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindAutoPause();

    this.placeBikeVisual(0);
    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  makeBikeState(x, d, phi) {
    return { x, d, phi, v: 0, steer: 0, tilt: 0, wobblePhase: 0, lean: 0, y: 0 };
  }

  // ---------- v3.1: 실시간 사이드미러 (WebGLRenderTarget + 후방 카메라) ----------
  setupMirrors() {
    this.mirrorRT = [];
    this.mirrorCams = [];
    this.mirrorFrame = 0;
    this._mv = new THREE.Vector3();
    this._mt = new THREE.Vector3();
    const mirrors = (this.bikeObj && this.bikeObj.mirrors) || [];
    if (!mirrors.length) return;
    let size = MIRROR_SIZE_DESKTOP;
    try {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (coarse || Math.min(window.innerWidth || 999, window.innerHeight || 999) < 700) size = MIRROR_SIZE_MOBILE;
    } catch (e) { /* ignore */ }
    for (const m of mirrors) {
      const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, stencilBuffer: false });
      rt.texture.minFilter = THREE.LinearFilter;
      rt.texture.magFilter = THREE.LinearFilter;
      rt.texture.generateMipmaps = false;
      rt.texture.wrapS = THREE.RepeatWrapping;
      rt.texture.wrapT = THREE.ClampToEdgeWrapping;
      rt.texture.repeat.x = -1; // 좌우 반전(거울상)
      rt.texture.offset.x = 1;
      m.mat.map = rt.texture;
      m.mat.needsUpdate = true;
      const cam = new THREE.PerspectiveCamera(MIRROR_FOV, 1, 0.06, 380);
      cam.rotation.order = 'YXZ';
      this.mirrorRT.push(rt);
      this.mirrorCams.push(cam);
    }
  }

  // 1인칭에서만, 2프레임마다 두 거울의 실제 후방 시야를 렌더링
  renderMirrors() {
    const mirrors = this.bikeObj && this.bikeObj.mirrors;
    if (!mirrors || !mirrors.length || !this.mirrorRT.length) return;
    if (this.camMode !== 'fpv' || this.phase === 'idle') return;
    this.mirrorFrame++;
    if ((this.mirrorFrame & 1) !== 0) return;

    const yaw = this.bikeObj.yaw;
    yaw.updateMatrixWorld(true);
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    for (const m of mirrors) m.glass.visible = false; // 거울이 자기 뒷면을 비추지 않게
    const rider = this.bikeObj.rider;
    const riderWas = rider ? rider.visible : false;
    if (rider) rider.visible = false; // 응시자 몸통(무릎·골반)이 후방 시야를 가리지 않게
    for (let i = 0; i < mirrors.length; i++) {
      const m = mirrors[i];
      const cam = this.mirrorCams[i];
      m.glass.updateWorldMatrix(true, false);
      this._mv.setFromMatrixPosition(m.glass.matrixWorld);
      const side = m.side; // +1: bike left(+x), -1: bike right(-x)
      // 카메라를 거울 유리에서 바깥·위로 살짝 띄워 탱크·시트에 막히지 않게
      this._mt.set(side * MIRROR_OUT, MIRROR_UP, 0);
      yaw.localToWorld(this._mt);
      this._mt.sub(yaw.position); // 회전만 적용된 오프셋 벡터
      cam.position.copy(this._mv).add(this._mt);
      // 뒤를 보며 아래·안쪽으로 살짝 기울임 — 뒷바퀴 옆구리·뒷펜더 + 뒷바퀴 뒤 노란 선/노면
      cam.rotation.order = 'YXZ';
      cam.rotation.set(-MIRROR_DOWN, yaw.rotation.y + side * MIRROR_INWARD, 0);
      cam.fov = MIRROR_FOV;
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      renderer.setRenderTarget(this.mirrorRT[i]);
      renderer.render(this.scene, cam);
    }
    if (rider) rider.visible = riderWas;
    for (const m of mirrors) m.glass.visible = true;
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
  }

  // ---------- v3: PMREM 환경맵 ----------
  setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    const geo = new THREE.SphereGeometry(60, 32, 16);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(0.30, 0.58, 1.12);
    const horC = new THREE.Color(1.12, 1.10, 1.0);
    const gndC = new THREE.Color(0.27, 0.28, 0.30);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 60;
      if (y >= 0) c.copy(horC).lerp(topC, Math.min(1, y * 1.35));
      else c.copy(horC).lerp(gndC, Math.min(1, -y * 3.0));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    // 태양 (HDR 광원)
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(13, 11.5, 8.5) }));
    sunMesh.position.set(15, 30, 17).normalize().multiplyScalar(42);
    env.add(sunMesh);
    // 반대편 필 라이트
    const fill = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.4, 3.8) }));
    fill.position.set(-24, 18, -22);
    env.add(fill);
    const rt = pmrem.fromScene(env, 0.03);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    geo.dispose();
  }

  react(kind) {
    if (this.world && this.world.react) this.world.react(kind);
  }

  // ---------- 크기 ----------
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.isPortrait = w < h * 0.9;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = this.isPortrait ? 62 : 56;
    this.camera.updateProjectionMatrix();
    this.vw = w;
    this.vh = h;
  }

  bindAutoPause() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.phase === 'run') {
        this.pause();
        if (this.callbacks.onAutoPause) this.callbacks.onAutoPause();
      }
    });
  }

  // ---------- 모드/시작 ----------
  setGuideVisible(v) {
    this.guideVisible = !!v;
    this.world.ground.guide.visible = this.guideVisible;
  }

  toggleGuide() {
    this.setGuideVisible(!this.guideVisible);
    return this.guideVisible;
  }

  setSteerMode(m) {
    this.steerMode = m === 'slide' ? 'slide' : 'button';
    this.input.slide = 0;
    this.input.left = false;
    this.input.right = false;
    return this.steerMode;
  }

  setCamMode(m) {
    this.camMode = CAM_ORDER.includes(m) ? m : 'chase';
    this.snapCamera = true;
    this.applyCamVisibility();
  }

  toggleCam() {
    // 3인칭 → 1인칭 → 탑뷰 → 3인칭
    const i = CAM_ORDER.indexOf(this.camMode);
    this.setCamMode(CAM_ORDER[(i + 1) % CAM_ORDER.length]);
    return this.camMode;
  }

  // 1인칭일 때는 응시자 머리·상체·팔을 숨겨 시야를 가리지 않게 한다(시작 화면에서는 그대로 표시)
  applyCamVisibility() {
    const o = this.bikeObj;
    const fpv = this.camMode === 'fpv' && this.phase !== 'idle';
    if (o.helmet) o.helmet.visible = !fpv;
    if (o.upper) o.upper.visible = !fpv;
    if (o.arms) o.arms.visible = !fpv;
  }

  goHome() {
    this.phase = 'idle';
    this.inputEnabled = false;
    this.audio.stopEngine();
    this.resetCones();
    this.bike = this.makeBikeState(0, 0, 0);
    this.input.slide = 0;
    this.input.left = false;
    this.input.right = false;
    this.run = null;
    this.scoreboard.draw(100);
    this.screenT = 0;
    this.placeBikeVisual(0);
    this.applyCamVisibility();
  }

  startRun(mode) {
    this.mode = mode === 'full' ? 'full' : (COURSES[mode] ? mode : 'full');
    const st = this.mode === 'full' ? { x: 0, d: 0, phi: 0 } : COURSES[this.mode].start;
    this.bike = this.makeBikeState(st.x, st.d, st.phi);
    this.startD = st.d;
    this.finishD = this.mode === 'full' ? COURSES.slalom.finishD : COURSES[this.mode].finishD;
    this.run = {
      mode: this.mode,
      score: 100,
      penalties: [],
      t: 0,
      moved: false,
      finished: false,
      disqualified: null,
    };
    this.courseState = { contactCd: 0, onLine: false, courseId: null };
    this.resetCones();
    this.footTimer = 0;
    this.currentCourseId = null;
    this.phase = 'armed';
    this.armT = 0.85;
    this.inputEnabled = true;
    this.scoreboard.draw(100, {});
    this.placeBikeVisual(0);
    this.snapCamera = true;
    this.applyCamVisibility();
    this.audio.startEngine();
  }

  resetCones() {
    for (const c of this.cones) {
      c.knocked = false;
      c.fallT = 0;
      c.mesh.rotation.set(0, 0, 0);
      c.mesh.position.y = 0;
    }
  }

  pause() {
    if (this.phase !== 'run' && this.phase !== 'armed') return;
    this.pausedFrom = this.phase;
    this.phase = 'paused';
    this.inputEnabled = false;
    this.audio.stopEngine();
    this.audio.stopSpeech();
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = this.pausedFrom || 'run';
    this.inputEnabled = true;
    this.audio.startEngine();
    this.lastTime = performance.now();
  }

  // ---------- 판정 ----------
  activeCourseAt(d) {
    if (this.mode !== 'full') {
      const c = COURSES[this.mode];
      return d >= c.zone.d0 && d <= c.zone.d1 ? c.id : null;
    }
    return courseAt(d);
  }

  addPenalty(reason, courseId) {
    const r = this.run;
    if (!r || r.finished) return;
    r.score = Math.max(0, r.score - 10);
    r.penalties.push({ reason, course: courseId, t: r.t });
    this.scoreboard.draw(r.score, { pass: r.score >= PASS_SCORE });
    this.audio.buzzer();
    if (this.callbacks.onPenalty) this.callbacks.onPenalty({ reason, course: courseId, score: r.score });
  }

  footDown() {
    const r = this.run;
    if (!r || r.finished || this.footTimer > 0) return;
    const b = this.bike;
    this.footSide = Math.sin(b.wobblePhase) >= 0 ? 1 : -1;
    this.footTimer = 1.0;
    b.tilt = 0;
    b.v = Math.max(b.v, 0.95);
    this.audio.footThud();
    const cid = this.currentCourseId || this.activeCourseAt(b.d) || (this.mode === 'full' ? 'guljeol' : this.mode);
    this.addPenalty('발 땅에 닿음', cid);
  }

  finishRun() {
    const r = this.run;
    if (r.finished) return;
    r.finished = true;
    this.phase = 'done';
    this.inputEnabled = false;
    const pass = r.score >= PASS_SCORE;
    this.scoreboard.draw(r.score, { pass });
    this.audio.stopEngine();
    this.audio.finish(pass);
    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({ mode: r.mode, score: r.score, pass, dq: null, time: r.t, penalties: r.penalties.slice() });
    }
  }

  disqualify(reason) {
    const r = this.run;
    if (!r || r.finished) return;
    r.finished = true;
    r.disqualified = reason;
    this.phase = 'done';
    this.inputEnabled = false;
    this.scoreboard.draw(r.score, { dq: true });
    this.audio.stopEngine();
    this.audio.disqualify();
    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({ mode: r.mode, score: r.score, pass: false, dq: reason, time: r.t, penalties: r.penalties.slice() });
    }
  }

  // ---------- 물리(고정 스텝) ----------
  step(dt) {
    const b = this.bike;
    const inp = this.inputEnabled ? this.input : { left: false, right: false, go: false, clutch: false };
    const vPrev = b.v;

    // 조향 (v2: 점진적 ease-in 곡선 + 부드러운 셀프 센터링)
    const speedK = clamp(b.v / SPEED_FAST, 0, 1);
    const maxSteer = MAX_STEER * (1 - 0.22 * speedK);
    const slideMode = this.steerMode === 'slide';
    let sIn;
    if (slideMode) {
      let sv = inp.slide || 0;
      if (inp.left) sv += 1;
      if (inp.right) sv -= 1;
      sIn = clamp(sv, -1, 1);
    } else {
      sIn = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    }
    const steerTarget = sIn * maxSteer;
    const dSteer = steerTarget - b.steer;
    if (Math.abs(dSteer) > 1e-4) {
      const prog = Math.min(1, Math.abs(b.steer) / MAX_STEER);
      const centering = Math.abs(steerTarget) < 1e-4 || b.steer * steerTarget < 0;
      let rate;
      if (centering) rate = STEER_RETURN_MIN + (STEER_RETURN_MAX - STEER_RETURN_MIN) * Math.pow(prog, STEER_RETURN_EXP);
      else if (slideMode) rate = STEER_SLIDE_MIN + (STEER_SLIDE_MAX - STEER_SLIDE_MIN) * Math.pow(prog, STEER_SLIDE_EXP);
      else rate = STEER_BTN_MIN + (STEER_BTN_MAX - STEER_BTN_MIN) * Math.pow(prog, STEER_BTN_EXP);
      b.steer += Math.sign(dSteer) * Math.min(Math.abs(dSteer), rate * dt);
    }

    // 속도 (스로틀 / 반클러치)
    let target = 0;
    if (inp.clutch) target = inp.go ? SPEED_MID : SPEED_CRAWL;
    else if (inp.go) target = SPEED_FAST;
    if (b.v < target) {
      const acc = inp.clutch ? 1.25 : 2.1;
      b.v = Math.min(target, b.v + acc * dt);
    } else if (b.v > target) {
      const dec = inp.clutch ? 1.5 : (inp.go ? 1.2 : 1.75);
      b.v = Math.max(target, b.v - dec * dt);
    }

    // 바이시클 모델
    const omega = (b.v / WHEELBASE) * Math.tan(b.steer);
    b.phi += omega * dt;
    b.x += -b.v * Math.sin(b.phi) * dt;
    b.d += b.v * Math.cos(b.phi) * dt;

    // 균형(저속 흔들림)
    if (b.v > 0.35) {
      if (!this.run.moved) {
        this.run.moved = true;
      }
    }
    if (this.run.moved) {
      b.wobblePhase += dt * (7.0 + b.tilt * 5.0);
      if (this.footTimer > 0) {
        this.footTimer -= dt;
        b.tilt = Math.max(0, b.tilt - dt * 2.5);
      } else {
        const crawling = b.v >= BALANCE_MIN_V;
        const clutchStable = inp.clutch && b.v >= 0.12;
        if (crawling || clutchStable) {
          b.tilt = Math.max(0, b.tilt - dt * 2.6);
        } else {
          // v2: 저속 균형 완화 — 흔들림 증가 0.72/s (약 1.4초 여유), 2.0 km/h 이상이면 안정
          b.tilt += dt * 0.72;
          if (b.tilt >= 1) this.footDown();
        }
      }
    }

    // 기울기(시각)
    const wobble = Math.sin(b.wobblePhase) * b.tilt;
    const leanTarget = b.steer * Math.min(1, b.v / 2.2) * 0.58 + wobble * 0.40;
    b.lean += (leanTarget - b.lean) * Math.min(1, dt * 9);

    // 좁은길 판 높이 (경사부 0.4m 램프 포함)
    const jopPlank = COURSES.jopbeun.plank;
    let plankH = 0;
    if (Math.abs(b.x - jopPlank.x) <= 0.24 && b.d >= jopPlank.d0 - jopPlank.ramp && b.d <= jopPlank.d1 + 0.05) {
      plankH = jopPlank.h * Math.min(1, Math.max(0, (b.d - (jopPlank.d0 - jopPlank.ramp)) / jopPlank.ramp));
    }
    b.y += (plankH - b.y) * Math.min(1, dt * 14);
    void vPrev;

    // ---- 코스 판정 ----
    const r = this.run;
    r.t += dt;
    const cid = this.activeCourseAt(b.d);
    this.currentCourseId = cid;
    // 감점 쿨다운 타이머는 코스 밖에서도 흐른다
    const cs = this.courseState;
    if (cs.contactCd > 0) cs.contactCd = Math.max(0, cs.contactCd - dt);
    if (cid) {
      const c = COURSES[cid];
      if (cs.courseId !== cid) { cs.courseId = cid; cs.onLine = false; } // 코스가 바뀌면 접촉 상태 새로 시작
      if (cid === 'slalom') {
        this.checkCones();
      } else {
        const fx = b.x - WHEELBASE * Math.sin(b.phi);
        const fd = b.d + WHEELBASE * Math.cos(b.phi);
        // v3.2: 판정은 실제 앞·뒷바퀴 접지면(타이어 폭)만 — 앞 120/80-16(반폭 6cm), 뒤 150/80-15(반폭 7.5cm)
        const inF = c.contains(fx, fd, TIRE_FRONT_HALF);
        const inR = c.contains(b.x, b.d, TIRE_REAR_HALF);
        const touching = !inF || !inR;
        // 접촉 이벤트 기반: 처음 닿을 때만 감점, 그대로 스쳐 이어지면 재감점 없음.
        // 쿨다운(LINE_TOUCH_COOLDOWN=1.8초)이 지난 뒤 “벗어났다가 다시 닿을 때만” 재감점.
        if (touching) {
          if (!cs.onLine) {
            cs.onLine = true;
            if (cs.contactCd <= 0) {
              this.addPenalty(cid === 'jopbeun' ? '좁은길 이탈' : '검지선 접촉', cid);
              cs.contactCd = LINE_TOUCH_COOLDOWN;
            }
          }
        } else {
          cs.onLine = false;
        }
      }
    }

    // 출발 지연 실격
    if (!r.moved && r.t > START_LIMIT) {
      this.disqualify('출발 지연 (20초 초과)');
      return;
    }
    // 시험장 이탈 실격
    if (b.x < YARD.limitX0 || b.x > YARD.limitX1 || b.d < YARD.limitD0 || b.d > YARD.limitD1) {
      this.disqualify('시험장 이탈');
      return;
    }
    // 완주
    if (b.d >= this.finishD) {
      this.finishRun();
    }
  }

  checkCones() {
    const b = this.bike;
    const fx = b.x - WHEELBASE * Math.sin(b.phi), fd = b.d + WHEELBASE * Math.cos(b.phi);
    const mx = b.x - WHEELBASE * 0.5 * Math.sin(b.phi), md = b.d + WHEELBASE * 0.5 * Math.cos(b.phi);
    for (const c of this.cones) {
      if (c.knocked) continue;
      const dd = Math.abs(c.d - b.d);
      if (dd > 1.4) continue;
      let hit = false;
      for (const [px, pd] of [[b.x, b.d], [fx, fd], [mx, md]]) {
        if (Math.hypot(px - c.x, pd - c.d) < 0.30) hit = true;
      }
      if (hit) {
        c.knocked = true;
        c.fallT = 0;
        c.dir = (b.x >= c.x) ? 1 : -1;
        this.audio.coneHit();
        this.addPenalty('콘 접촉', 'slalom');
      }
    }
  }

  // ---------- 시각 갱신 ----------
  placeBikeVisual(dt) {
    const b = this.bike;
    const o = this.bikeObj;
    o.yaw.position.set(b.x, b.y, -b.d);
    o.yaw.rotation.y = b.phi + Math.PI;
    o.lean.rotation.z = -b.lean;
    o.steerGroup.rotation.y = b.steer * 0.92;
    if (o.gauge) o.gauge.set(b.v * 3.6);
    const spin = (b.v * dt) / o.WHEEL_R;
    o.frontWheel.rotation.x += spin;
    o.rearWheel.rotation.x += spin;
    // 발 내딛기
    const amt = this.footTimer > 0 ? Math.sin(Math.PI * clamp(1 - this.footTimer / 1.0, 0, 1)) : 0;
    if (this.footSide > 0) {
      o.legL.rotation.z = -1.05 * amt;
      o.legR.rotation.z = 0;
    } else {
      o.legR.rotation.z = 1.05 * amt;
      o.legL.rotation.z = 0;
    }
    // 콘 쓰러짐
    for (const c of this.cones) {
      if (c.knocked) {
        c.fallT = Math.min(1, c.fallT + dt * 5.5);
        const e = 1 - Math.pow(1 - c.fallT, 2);
        c.mesh.rotation.z = -c.dir * 1.42 * e;
        c.mesh.rotation.x = 0.12 * e;
      }
    }
    // 해 그림자 추적
    const sun = this.world.sun;
    sun.position.set(b.x + this.world.SUN_OFFSET.x, this.world.SUN_OFFSET.y, -b.d + this.world.SUN_OFFSET.z);
    sun.target.position.set(b.x, 0, -b.d);
    sun.target.updateMatrixWorld();
    // v3: 접지 그림자 블롭 추적
    if (this.world.contactShadow) this.world.contactShadow.position.set(b.x, 0.016, -b.d);
  }

  updateCamera(dt) {
    const cam = this.camera;
    const b = this.bike;
    const bx = b.x, bz = -b.d;
    const t = this.clockT;
    const kPos = 1 - Math.exp(-dt * 6.5);
    const kLook = 1 - Math.exp(-dt * 8.0);

    if (this.phase === 'idle') {
      // 시작 화면: 기능시험장을 바라보는 시네마틱 (야드 안쪽 — 바이크·건물·전광판·대기석이 함께 보이게)
      const px = (this.isPortrait ? 2.3 : 1.2) + Math.sin(t * 0.22) * 0.6;
      const py = this.isPortrait ? 2.35 : 3.6;
      const pz = this.isPortrait ? 11.6 : 11.5;
      this.camPos.lerp(new THREE.Vector3(px, py, pz), 1 - Math.exp(-dt * 2.5));
      this.camLook.lerp(new THREE.Vector3(this.isPortrait ? 0.9 : -0.8, this.isPortrait ? -1.2 : 1.2, this.isPortrait ? -20 : -30), 1 - Math.exp(-dt * 2.5));
      this.camUp.set(0, 1, 0);
      cam.fov = this.isPortrait ? 68 : 58;
      cam.updateProjectionMatrix();
      cam.position.copy(this.camPos);
      cam.up.copy(this.camUp);
      cam.lookAt(this.camLook);
      return;
    }

    const fx = -Math.sin(b.phi), fz = -Math.cos(b.phi); // 월드 전방
    if (this.camMode === 'fpv') {
      // 1인칭 — 핸들바 바로 뒤·위 운전자 눈에서 전방 주시. 핸들·계기판·미러는 조향을 따라 함께 회전.
      this.bikeObj.yaw.updateMatrixWorld(true);
      this._fpvPos.copy(this.isPortrait ? FPV_EYE_PORTRAIT : FPV_EYE);
      this.bikeObj.lean.localToWorld(this._fpvPos);
      cam.position.copy(this._fpvPos);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(
        this.isPortrait ? FPV_PITCH_PORTRAIT : FPV_PITCH_LANDSCAPE,
        b.phi + b.steer * 0.16,
        b.lean * 0.38
      );
      cam.fov = this.isPortrait ? FPV_FOV_PORTRAIT : FPV_FOV_LANDSCAPE;
      cam.updateProjectionMatrix();
      this.snapCamera = false;
      return;
    }
    if (this.camMode === 'top') { // 탑뷰(연습)
      cam.rotation.order = 'XYZ';
      const ahead = 1.2;
      const tx = bx + fx * ahead, tz = bz + fz * ahead;
      const h = this.isPortrait ? 17 : 12.5;
      this.camPos.lerp(new THREE.Vector3(tx, h, tz), this.snapCamera ? 1 : 1 - Math.exp(-dt * 6));
      this.camLook.lerp(new THREE.Vector3(tx, 0, tz), this.snapCamera ? 1 : 1 - Math.exp(-dt * 8));
      this.camUp.set(0, 0, -1);
      cam.fov = this.isPortrait ? 52 : 46;
      cam.updateProjectionMatrix();
      cam.position.copy(this.camPos);
      cam.up.copy(this.camUp);
      cam.lookAt(this.camLook);
    } else {
      cam.rotation.order = 'XYZ';
      const dist = this.isPortrait ? 5.2 : 6.0;
      const hgt = this.isPortrait ? 2.75 : 2.55;
      const desired = new THREE.Vector3(bx - fx * dist, b.y + hgt, bz - fz * dist);
      const look = new THREE.Vector3(bx + fx * 2.2, b.y + 1.15, bz + fz * 2.2);
      if (this.snapCamera) {
        this.camPos.copy(desired);
        this.camLook.copy(look);
      } else {
        this.camPos.lerp(desired, kPos);
        this.camLook.lerp(look, kLook);
      }
      this.camUp.set(0, 1, 0);
      cam.fov = this.isPortrait ? 74 : 56;
      cam.updateProjectionMatrix();
      cam.position.copy(this.camPos);
      cam.up.copy(this.camUp);
      cam.lookAt(this.camLook);
    }
    this.snapCamera = false;
  }

  // ---------- 루프 ----------
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);
    this.clockT += dt;
    this.screenT += dt;

    if (this.phase === 'armed') {
      this.armT -= dt;
      if (this.armT <= 0) {
        this.phase = 'run';
        this.audio.chimeStart();
        if (this.callbacks.onStart) this.callbacks.onStart();
      }
    }

    if (this.phase === 'run') {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FIXED_DT && steps < 8) {
        this.step(FIXED_DT);
        this.acc -= FIXED_DT;
        steps++;
        if (this.phase !== 'run') break;
      }
      if (steps >= 8) this.acc = 0;
    }

    if (this.phase === 'run' || this.phase === 'armed') {
      this.audio.updateEngine(this.bike.v * 3.6, this.inputEnabled && this.input.go);
    }

    this.placeBikeVisual(this.phase === 'paused' ? 0 : dt);
    if (this.world.update) this.world.update(dt, { t: this.clockT, bx: this.bike.x, bd: this.bike.d, phase: this.phase, camMode: this.camMode });
    this.updateCamera(dt);
    this.renderMirrors();
    this.renderer.render(this.scene, this.camera);

    if (this.callbacks.onFrame) {
      const r = this.run;
      this.callbacks.onFrame({
        phase: this.phase,
        mode: this.mode,
        score: r ? r.score : 100,
        speed: this.bike.v * 3.6,
        time: r ? r.t : 0,
        courseId: this.currentCourseId,
        tilt: this.bike.tilt,
        moved: r ? r.moved : false,
        countdown: r ? Math.max(0, Math.ceil(START_LIMIT - r.t)) : START_LIMIT,
        v: this.bike.v,
        d: this.bike.d,
        camMode: this.camMode,
        guide: this.guideVisible,
        steer: this.bike.steer,
        steerMax: MAX_STEER,
        steerMode: this.steerMode,
        slide: this.input.slide || 0,
      });
    }
  }
}
