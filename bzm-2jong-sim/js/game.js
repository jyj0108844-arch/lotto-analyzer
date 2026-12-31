// 바즐모 2종소형 기능시험 연습장 — 3D 씬 · 물리 · 판정 · 카메라 (v4: 날씨·커스터마이즈·고스트·감점 핀·품질)
import * as THREE from 'three';
import { COURSES, ORDER, WHEELBASE, PASS_SCORE, YARD, courseAt, TIRE_FRONT_HALF, TIRE_REAR_HALF, LINE_TOUCH_COOLDOWN, PENALTY_GRACE, PENALTY_GRACE_HARD, SL_CONE_R } from './course.js?v=36';
import { buildWorld, createBike, createGhostBike, createPenaltyPin } from './entities.js?v=36';
import { makeScoreboardDisplay } from './textures.js?v=36';
import { getWeatherPreset } from './weather.js?v=36';

// v4.1: 바이크 3D 모델의 기하 상수 — 판정점(타이어 접지 중심)과 1:1로 맞춘다.
//   · 모델 원점 = 앞·뒷바퀴 축의 중간(앞축 +0.71, 뒤축 -0.72)
//   · 시각 모델은 뒷바퀴가 b(물리 기준점)에 오도록 진행방향으로 centerToRear(0.72m) 앞에 배치한다.
//   · 앞바퀴 접지 중심 = 헤드튜브 피벗(z=0.50)을 축으로 핸들각×steerRatio 만큼 돌아간 앞축(z=0.21) 위치.
// v4.7 (?v=30): steerRatio 0.92 → 1.00 — 3D 핸들바·앞포크·앞바퀴의 회전각을 실제 물리 조향각(b.steer)과 1:1로 맞춘다.
//   (v4.0~v4.6은 시각 회전만 0.92배 = 8% 덜 꺾여서, omega=v/L·tan(steer)로 도는 실제 회전과 핸들 표시가 어긋났다.
//    이제 모든 시점(추적·탑뷰·1인칭)에서 보이는 핸들 회전각 = 물리 조향각 = HUD 조향 도(°).)
const WM = { centerToRear: 0.72, centerToFront: 0.71, headPivotZ: 0.50, frontAxleZ: 0.21, steerRatio: 1.0, wheelR: 0.305 };

// v4: 그래픽 품질 프리셋 (자동/고화질/가볍게) — 드로우콜·섀도우맵·파티클 예산
const QUALITY_CFG = {
  high: { dpr: 2, shadow: 2048, rain: 1200, lampLights: 8, mirrorEvery: 2 },
  medium: { dpr: 1.5, shadow: 1024, rain: 700, lampLights: 4, mirrorEvery: 3 },
  light: { dpr: 1, shadow: 512, rain: 380, lampLights: 2, mirrorEvery: 4 },
};

// v5.2: 최대 조향각 0.6632rad(38.0° = π×38/180) — 노멀·하드(실전) 공통 '실제 바이크 각도'.
//   전융제 님 확정("사실 둘다 실제 각도 각이 나와야지 공평하지" → "똑같이해")으로 v3.2~v5.1의 0.95rad(54.4°)를 내렸다.
//   1.43m 축거 기준 정지 후륜 회전반경 R≈1.83m · 반클러치 크롤(1.15m/s·35.1°) R≈2.03m
//   → 공식 굴절코스(폭 1m·안쪽 모퉁이 반경 1m)를 바깥 노란선에 붙여 최대 타각으로 감아 빠져나가는 정석 라인.
const MAX_STEER = 0.6632;
const SPEED_FAST = 3.35;         // GO  (≈ 12 km/h)
const SPEED_MID = 1.9;           // GO + CLUTCH
const SPEED_CRAWL = 1.15;        // CLUTCH만 (≈ 4 km/h)
const BALANCE_MIN_V = 0.55;      // 2.0 km/h — 이 아래로 떨어지면 균형이 흔들림 (v2: 완화)
const START_LIMIT = 20;          // 출발 제한 20초
const FIXED_DT = 1 / 120;

// ---- v2 조향 곡선 (점진적·부드러운 핸들) ----
// 작게 누르면(각도 작을 때) 아주 천천히, 깊게 누를수록 각속도가 붙는 ease-in 곡선.
// 각속도(rad/s) = MIN + (MAX-MIN) * (|조향각|/MAX_STEER)^EXP
// v5.1 (?v=36): 버튼·슬라이드·키보드가 **같은 각속도 곡선 하나**를 쓴다.
//   v2~v5.0은 슬라이드만 STEER_SLIDE(0.90→3.40·지수 1.15)를 따로 써서 버튼(0.50→3.20·지수 1.30)보다 약 1.8~1.9배 빨랐다
//   — 같은 0.5초에 버튼 22.8° vs 슬라이드 47.5°, 풀락 0.77초 vs 0.54초 — 입력 방식에 따라 핸들 꺾이는 각도가 달랐다.
const STEER_TURN_MIN = 0.50, STEER_TURN_MAX = 3.20, STEER_TURN_EXP = 1.30;     // ◀▶ 버튼 · ↔ 슬라이드 · 키보드 공통: 풀락(38°)까지 약 0.53초
const STEER_RETURN_MIN = 0.75, STEER_RETURN_MAX = 3.00, STEER_RETURN_EXP = 1.10; // 손을 떼면 부드럽게 셀프 센터링(약 0.55초)

// ---- v4.3 하드(실전) 모드 물리 → v4.4 실전 크루저 체감 → v5.2 조향각 통일 ----
//   · 무게감·관성: 실제 180kg대 크루저/아퀼라 300 느낌 — 핸들 반응·복귀를 느리게, 가속·감속을 둔중하게
//   · v5.2 조향각 통일: 노멀·하드 모두 실제 바이크 각도 maxSteer 0.6632rad(38.0° = π×38/180) — 정지 R≈1.83m / 반클러치 크롤(1.15m/s·35.1°) R≈2.03m.
//     (v4.4~v5.1 하드 27.5°는 전융제 님 피드백 "핸들각도가 너무작아" → 확정 "사실 둘다 실제 각도 각이 나와야지 공평하지"·"똑같이해"로 노멀·하드 동일 38°)
//     노멀/하드 차이는 균형·무게감·조향 속도(steerScale·returnScale)·감점 유예로만 낸다.
//     → 1m 굴절코스는 '바깥 노란선 직전까지 붙여 들어가 최대 타각으로 감아 도는' 정석 라인으로 통과(가운데 진입은 검지선 접촉)
//   · 저속 균형: 반클러치 없이 저속이거나 너무 느리게(2.2 km/h 미만) 오래 기어가면 롤이 쌓여 발 착지,
//     0.5초 이상 멈춰 서면 발 착지(-10점). 최대 타각으로 감아 도는 것 자체는 감점하지 않는다(실전 굴절의 필수 동작).
//   · 반클러치 손맛: 저속 엔진 토크 서지(속도 잔떨림) + 핸들 좌우 미세 흔들림(가로 속도) + 시각 롤
//   · 약한 측풍: 굴절·좁은길·연속진로전환에서 아주 약한 랜덤 가로 바람
//   · 판정: PENALTY_GRACE_HARD(1.2s), 검지선 여유는 실제 타이어 반폭 그대로(노멀과 동일한 정직한 판정)
const HARD = {
  maxSteer: 0.6632,        // v5.2: 노멀(MAX_STEER)과 동일 38.0° = π×38/180 — 정지 R≈1.83m · 반클러치 크롤(1.15m/s, 35.1°) R≈2.03m
  steerScale: 0.58,        // 조향 각속도 배율 (풀락 약 0.91초)
  returnScale: 0.60,       // 셀프 센터링 배율
  accelScale: 0.62,        // 가속 둔중
  decelScale: 0.55,        // 감속·엔진브레이크 둔중 (미리 브레이크)
  lowV0: 0.42,             // 1.5 km/h — 이 아래로 내려가면 정지 균형
  lowV1: 3.06,             // 11 km/h — 저속 균형 흔들림 구간 상한
  stopLimit: 0.5,          // 0.5초 이상 정지 → 발 착지
  slowV: 0.62,             // v4.4: 2.2 km/h 미만 — 너무 느리게 오래 기어가면 균형이 무너진다
  slowWobble: 0.55,        // 너무 느린 크롤 시 tilt 증가율(/s) → 약 1.8초에 한계
  noClutchWobble: 0.40,    // 반클러치 없이 저속이면 tilt 증가율(/s)
  tiltRecover: 1.5,        // 안정 구간에서 tilt 회복(/s)
  rollAmp: 0.105,          // 저속 미세 롤(시각) 진폭
  windAmp: 0.045,          // 측풍 가로 속도(m/s) — 아주 약한 체감 수준
  clutchJitter: 0.085,     // v4.4: 저속 반클러치 속도 잔떨림(m/s) — 엔진 토크 서지(0.045→0.085)
  weaveAmp: 0.05,         // v4.4: 저속 반클러치 좌우 미세 흔들림 — 가로 속도(m/s)
};
const WIND_ZONES = ['guljeol', 'jopbeun', 'slalom'];

// ---- v2 1인칭(운전자 눈) 카메라 / v3.1: 핸들·계기판 바로 앞 시점 + 앞 펜더·타이어 엿보기 ----
const CAM_ORDER = ['chase', 'fpv', 'top'];
const FPV_EYE = new THREE.Vector3(0, 1.52, -0.15);   // 가로: 핸들바 바로 뒤·위 — 계기판과 핸들이 가깝게 보이는 자세
const FPV_EYE_PORTRAIT = new THREE.Vector3(0, 1.56, -0.28); // 세로: 거울·핸들이 화면 안에 들어오도록 살짝 뒤로
const FPV_PITCH_PORTRAIT = -0.50;                    // 내려다보며 핸들·계기판·앞 펜더가 함께 보이게
const FPV_PITCH_LANDSCAPE = -0.48;
// v4.4: 1인칭 시야각(FOV) 자연 시야로 다듬기 — 세로 96°→86°(수평 54.3°→47.3°), 가로 54°→46°(수평 95.6°→85.2°)
//   → 광각(어안) 왜곡을 줄여 1m 코스가 실제보다 광활해 보이던 느낌을 바로잡는다.
const FPV_FOV_PORTRAIT = 86;
const FPV_FOV_LANDSCAPE = 46;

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
    this.steerInput = 0;       // v5.1: 마지막 물리 스텝의 정규화 조향 입력 [-1..+1] (버튼·슬라이드·키보드 공통 눈금)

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

    this.scoreboard = makeScoreboardDisplay();
    this.world = buildWorld(this.scene, this.scoreboard);
    this.bikeStyle = 'cruiser';
    this.helmetColor = 'white';
    this.bikeObj = createBike({ style: this.bikeStyle, helmetColor: this.helmetColor });
    this.scene.add(this.bikeObj.yaw);
    this.setupMirrors();

    // v4: 환경맵 캐시 · 날씨 · 품질 · 고스트 · 감점 핀
    this.envMaps = new Map();
    this.weather = 'day';
    this.quality = 'auto';
    this.qualityCfg = QUALITY_CFG.high;
    this.mirrorEvery = 2;
    this.pinGroup = new THREE.Group();
    this.scene.add(this.pinGroup);
    this.ghostObj = createGhostBike();
    this.scene.add(this.ghostObj);
    this.ghostEnabled = true;
    this.ghost = null;
    this.ghostActiveNow = false;
    this.prevV = 0;
    this.pitch = 0;
    this.vibT = 0;

    // v4(전융제 님 지시): 처음 시작 시 기본 카메라 시점은 언제나 1인칭(fpv)!
    this.camMode = 'fpv';
    // v4.3: 난이도 (normal | hard) — 기본 노멀
    this.difficulty = 'normal';
    this.guideVisible = true;
    this.world.ground.guide.visible = true;

    // 상태
    this.phase = 'idle'; // idle | armed | run | paused | done
    this.mode = 'full';
    this.run = null;
    this.bike = this.makeBikeState(0, 0, 0);
    this.inputEnabled = false;
    this.courseState = { contactCd: 0, onLine: false, courseId: null };
    this.cones = COURSES.slalom.cones.map((c, i) => ({ x: c.x, d: c.d, parts: c.parts, knocked: false, mesh: this.world.slalomCones[i], fallT: 0, dir: 1 }));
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

    // v4: 기본 품질(자동) + 기본 날씨(맑은 낮) 적용
    try { this.setQuality('auto'); } catch (e) { /* optional */ }
    try { this.setWeather('day'); } catch (e) { /* optional */ }

    this.placeBikeVisual(0);
    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  makeBikeState(x, d, phi) {
    return { x, d, phi, v: 0, steer: 0, tilt: 0, wobblePhase: 0, lean: 0, y: 0, stopT: 0 };
  }

  // ---------- v3.1: 실시간 사이드미러 (WebGLRenderTarget + 후방 카메라) ----------
  setupMirrors() {
    // v4: 바이크 외형 교체 시 예전 거울 렌더타깃은 GPU 메모리에서 해제
    if (this.mirrorRT && this.mirrorRT.length) {
      for (const rt of this.mirrorRT) { try { rt.dispose(); } catch (e) { /* ignore */ } }
    }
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
    if ((this.mirrorFrame % Math.max(1, this.mirrorEvery)) !== 0) return;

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

  // ---------- v4: 날씨별 커스텀 스카이 PMREM 환경맵 (크롬·탱크·바이저에 진짜 주변 하늘 반사) ----------
  buildEnvMap(p) {
    const e = p.env;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    const geo = new THREE.SphereGeometry(60, 32, 16);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(e.top[0], e.top[1], e.top[2]);
    const horC = new THREE.Color(e.hor[0], e.hor[1], e.hor[2]);
    const gndC = new THREE.Color(e.gnd[0], e.gnd[1], e.gnd[2]);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 60;
      if (y >= 0) c.copy(horC).lerp(topC, Math.min(1, y * 1.35));
      else c.copy(horC).lerp(gndC, Math.min(1, -y * 3.0));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    // 해(달) HDR 광원
    const sd = new THREE.Vector3(e.sunDir[0], e.sunDir[1], e.sunDir[2]).normalize();
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(e.sun[0] > 5 ? 5 : 3.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.sun[0], e.sun[1], e.sun[2]) }));
    sunMesh.position.copy(sd).multiplyScalar(42);
    env.add(sunMesh);
    // 반대편 필 라이트
    const fill = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.fill[0], e.fill[1], e.fill[2]) }));
    fill.position.set(e.fillPos[0], e.fillPos[1], e.fillPos[2]);
    env.add(fill);
    const rt = pmrem.fromScene(env, 0.03);
    pmrem.dispose();
    geo.dispose();
    sunMesh.geometry.dispose();
    fill.geometry.dispose();
    return rt;
  }

  applyEnvMap(p) {
    let rt = this.envMaps.get(p.id);
    if (!rt) {
      rt = this.buildEnvMap(p);
      this.envMaps.set(p.id, rt);
    }
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = p.env.intensity;
  }

  // ---------- v4: 날씨 적용 (시간대 4종) ----------
  setWeather(id) {
    const p = getWeatherPreset(id);
    this.weather = p.id;
    this.world.setWeather(p.id);
    try { this.applyEnvMap(p); } catch (e) { /* env optional */ }
    this.renderer.toneMappingExposure = p.exposure;
    const spot = this.bikeObj && this.bikeObj.headSpot;
    if (spot) {
      spot.visible = p.headlight > 0;
      spot.intensity = p.headlight * 150;
    }
    if (this.audio && this.audio.setRain) this.audio.setRain(!!p.rain);
    if (this.callbacks.onWeather) this.callbacks.onWeather(p.id, p);
    return p.id;
  }

  // ---------- v4: 그래픽 품질 (자동/고화질/가볍게) ----------
  setQuality(q) {
    const mode = (q === 'high' || q === 'light') ? q : 'auto';
    this.quality = mode;
    let resolved = mode;
    if (mode === 'auto') {
      let mobile = false;
      try {
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        const small = Math.min(window.innerWidth || 999, window.innerHeight || 999) < 700;
        mobile = !!(coarse || small);
      } catch (e) { /* ignore */ }
      resolved = mobile ? 'medium' : 'high';
    }
    const cfg = QUALITY_CFG[resolved];
    this.qualityCfg = cfg;
    this.resolvedQuality = resolved;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dpr));
    this.resize();
    this.world.setShadowQuality(cfg.shadow);
    this.world.setRainBudget(cfg.rain);
    this.world.setLampBudget(cfg.lampLights);
    this.mirrorEvery = cfg.mirrorEvery;
    return resolved;
  }

  // ---------- v4: 바이크 3종 외형 전환 (판정·물리는 그대로) ----------
  setBikeStyle(styleId) {
    const s = (styleId === 'naked' || styleId === 'classic' || styleId === 'bobber') ? styleId : 'cruiser';
    if (s === this.bikeStyle && this.bikeObj) return s;
    this.bikeStyle = s;
    const old = this.bikeObj;
    if (old && old.yaw) {
      this.scene.remove(old.yaw);
      this._disposeObj(old.yaw);
    }
    this.bikeObj = createBike({ style: s, helmetColor: this.helmetColor });
    this.scene.add(this.bikeObj.yaw);
    this.setupMirrors();
    this.applyCamVisibility();
    const p = getWeatherPreset(this.weather);
    const spot = this.bikeObj.headSpot;
    if (spot) { spot.visible = p.headlight > 0; spot.intensity = p.headlight * 150; }
    this.placeBikeVisual(0);
    return s;
  }

  _disposeObj(root) {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose && o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          for (const k of ['map', 'alphaMap', 'emissiveMap', 'roughnessMap']) {
            const t = m[k];
            if (t && t.isTexture && !t.isRenderTargetTexture) t.dispose && t.dispose();
          }
          m.dispose && m.dispose();
        }
      }
    });
  }

  setHelmet(id) {
    this.helmetColor = this.bikeObj.setHelmet(id);
    return this.helmetColor;
  }

  // ---------- v4: 고스트 리플레이 ----------
  setGhost(data) {
    if (!data || !data.t || !data.t.length) { this.ghost = null; return; }
    this.ghost = {
      score: data.score || 0, time: data.time || 0,
      t: data.t, x: data.x, d: data.d, phi: data.phi || data.t.map(() => 0), steer: data.steer || data.t.map(() => 0),
    };
    if (this.ghostObj) {
      const col = this.ghost.score >= 100 ? 0xffd24a : 0x35e0ff;
      this.ghostObj.traverse((o) => { if (o.isMesh && o.material) o.material.color.setHex(col); });
    }
  }

  setGhostEnabled(on) {
    this.ghostEnabled = !!on;
    if (!this.ghostEnabled && this.ghostObj) this.ghostObj.visible = false;
  }

  // v4.1: 판정 기준점 = 3D 모델의 실제 타이어 접지 중심과 1:1.
  //   · b.(x,d)는 뒷바퀴 접지 중심(바이시클 모델 기준점) — 기울기(lean)와 무관하게 제자리
  //   · 앞바퀴는 헤드튜브 피벗(z=0.50)을 축으로 핸들각(steer×WM.steerRatio, v4.7부터 1.00)만큼 돌아간 앞축(z=0.21)이
  //     기울기(lean)만큼 기울었을 때의 타이어 최하점(접지점)을 그대로 계산한다. (placeBikeVisual의 변환과 동일)
  wheelPoints(b = this.bike) {
    const st = b.steer * WM.steerRatio;
    const sl = Math.sin(b.lean), cl = Math.cos(b.lean);
    const lx = WM.frontAxleZ * Math.sin(st);                              // lean 프레임: 바이크 왼쪽(+x)
    const lz = WM.headPivotZ + WM.frontAxleZ * Math.cos(st);              // lean 프레임: 앞쪽(+z)
    const r = WM.wheelR;
    // yaw 프레임(월드 정렬)에서 앞바퀴 중심과 기울어진 바퀴면의 법선
    //   중심 = R_z(-lean) · (lx, r, lz)
    const cxn = lx * cl + r * sl;
    const nx = Math.cos(st) * cl, ny = -Math.cos(st) * sl, nz = -Math.sin(st);
    // 지면 아래(0,-1,0)를 바퀴면에 투영한 방향 = 타이어 최하점(접지점) 방향
    const dot = -ny;
    let dx = -dot * nx, dy = -1 - dot * ny, dz = -dot * nz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    const qx = cxn + r * dx;              // yaw 프레임 접지점: 왼쪽(+x) 오프셋
    const pz = lz + r * dz;               // yaw 프레임 접지점: 앞쪽(+z) 거리
    const ahead = WM.centerToRear + pz;
    const c = Math.cos(b.phi), s = Math.sin(b.phi);
    return {
      rx: b.x, rd: b.d,
      fx: b.x - qx * c - ahead * s,
      fd: b.d - qx * s + ahead * c,
    };
  }

  updateGhost() {
    const g = this.ghostObj, gh = this.ghost;
    if (!g) return;
    const show = this.ghostEnabled && !!gh && (this.phase === 'run' || this.phase === 'armed' || this.phase === 'paused');
    if (!show) { g.visible = false; this.ghostActiveNow = false; return; }
    g.visible = true;
    this.ghostActiveNow = true;
    const t = this.run ? this.run.t : 0;
    const T = gh.t;
    if (t <= T[0]) {
      g.position.set(gh.x[0] - WM.centerToRear * Math.sin(gh.phi[0]), 0, -(gh.d[0] + WM.centerToRear * Math.cos(gh.phi[0])));
      g.rotation.y = gh.phi[0] + Math.PI;
      g.userData.lean.rotation.z = -gh.steer[0] * 0.4;
      return;
    }
    const last = T.length - 1;
    if (t >= T[last]) {
      g.position.set(gh.x[last] - WM.centerToRear * Math.sin(gh.phi[last]), 0, -(gh.d[last] + WM.centerToRear * Math.cos(gh.phi[last])));
      g.rotation.y = gh.phi[last] + Math.PI;
      g.userData.lean.rotation.z = 0;
      return;
    }
    let lo = 0, hi = last;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - T[lo]) / Math.max(1e-6, T[hi] - T[lo]);
    const x = gh.x[lo] + (gh.x[hi] - gh.x[lo]) * f;
    const d = gh.d[lo] + (gh.d[hi] - gh.d[lo]) * f;
    let p0 = gh.phi[lo], p1 = gh.phi[hi];
    while (p1 - p0 > Math.PI) p1 -= Math.PI * 2;
    while (p1 - p0 < -Math.PI) p1 += Math.PI * 2;
    const phi = p0 + (p1 - p0) * f;
    const st = gh.steer[lo] + (gh.steer[hi] - gh.steer[lo]) * f;
    g.position.set(x - WM.centerToRear * Math.sin(phi), 0, -(d + WM.centerToRear * Math.cos(phi)));
    g.rotation.y = phi + Math.PI;
    g.userData.lean.rotation.z = -st * 0.4;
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
  setDifficulty(d) {
    this.difficulty = d === 'hard' ? 'hard' : 'normal';
    // 하드(실전): 하늘색 주행 가이드라인 강제 OFF / 노멀: 다시 ON
    this.setGuideVisible(this.difficulty !== 'hard');
    return this.difficulty;
  }

  setGuideVisible(v) {
    // v4.3: 하드(실전)에서는 주행선을 켤 수 없다 (실제 시험장처럼 노란 검지선·정지선·콘만 보고 주행)
    const on = this.difficulty === 'hard' ? false : !!v;
    this.guideVisible = on;
    this.world.ground.guide.visible = on;
  }

  toggleGuide() {
    if (this.difficulty === 'hard') { this.setGuideVisible(false); return false; }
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
    this.clearPins();
    this.footArmed = true;
    this.penaltyCd = 0;
    this.bike = this.makeBikeState(0, 0, 0);
    this.input.slide = 0;
    this.input.left = false;
    this.input.right = false;
    this.steerInput = 0;
    this.run = null;
    this.scoreboard.draw(100);
    this.screenT = 0;
    this.pitch = 0; this.prevV = 0;
    this.placeBikeVisual(0);
    this.applyCamVisibility();
  }

  clearPins() {
    if (!this.pinGroup) return;
    while (this.pinGroup.children.length) {
      const c = this.pinGroup.children.pop();
      this._disposeObj(c);
    }
  }

  startRun(mode) {
    this.mode = mode === 'full' ? 'full' : (COURSES[mode] ? mode : 'full');
    const st = this.mode === 'full' ? { x: 0, d: 0, phi: 0 } : COURSES[this.mode].start;
    this.bike = this.makeBikeState(st.x, st.d, st.phi);
    this.startD = st.d;
    this.finishD = this.mode === 'full' ? COURSES.slalom.finishD : COURSES[this.mode].finishD;
    this.run = {
      mode: this.mode,
      difficulty: this.difficulty,
      score: 100,
      penalties: [],
      t: 0,
      moved: false,
      finished: false,
      disqualified: null,
      weather: this.weather,
      windPhase: Math.random() * Math.PI * 2,
      wind: 0,
      weave: 0,
      trace: { t: [0], x: [st.x], d: [st.d], phi: [st.phi], steer: [0] },
      traceAcc: 0,
      slalomPass: [],            // v4.6: 연속진로전환 5개 콘 묶음 통과 측 기록 (지그재그 순서 검사)
    };
    this.bike.stopT = 0;
    if (this.difficulty === 'hard') this.setGuideVisible(false);
    this.courseState = { contactCd: 0, onLine: false, courseId: null };
    this.penaltyCd = 0;
    this.resetCones();
    this.clearPins();
    this.footTimer = 0;
    this.footArmed = true;
    this.currentCourseId = null;
    this.pitch = 0; this.prevV = 0;
    this.ghostActiveNow = false;
    this.phase = 'armed';
    this.armT = 0.85;
    this.steerInput = 0;
    this.inputEnabled = true;
    this.scoreboard.draw(100, {});
    this.placeBikeVisual(0);
    this.snapCamera = true;
    this.applyCamVisibility();
    this.audio.startEngine(this.bikeStyle);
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
    this.audio.startEngine(this.bikeStyle);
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
    // v4.1: 한 번의 실수가 이중 감점으로 번지지 않게 — 직전 감점과 2.5초 안에 겹치면 점수를 또 깎지 않는다
    // v4.3: 하드(실전)는 유예를 1.2초로 단축해 더 엄격하게 판정한다
    if (this.penaltyCd > 0) return;
    this.penaltyCd = this.difficulty === 'hard' ? PENALTY_GRACE_HARD : PENALTY_GRACE;
    r.score = Math.max(0, r.score - 10);
    const b = this.bike;
    const idx = r.penalties.length;
    r.penalties.push({ reason, course: courseId, t: r.t, x: +b.x.toFixed(2), d: +b.d.toFixed(2), idx });
    // v4: 3D 월드에 반투명 빨간 감점 핀 마커 표시
    try {
      const pin = createPenaltyPin(b.x, b.d, idx + 1);
      this.pinGroup.add(pin);
    } catch (e) { /* optional */ }
    this.scoreboard.draw(r.score, { pass: r.score >= PASS_SCORE });
    this.audio.buzzer();
    if (this.callbacks.onPenalty) this.callbacks.onPenalty({ reason, course: courseId, score: r.score, x: b.x, d: b.d });
    // v4.6 (전융제 님 지시 — 실제 시험장 규칙): 기준 점수(90점) 미만이 되는 순간 그 자리에서 바로 시험 종료! (불합격)
    //   감점 1회(90점)까지는 계속 주행 가능, 2회째(80점)부터는 끝까지 진행하지 않고 즉시 종료한다.
    if (r.score < PASS_SCORE && !r.finished) this.finishRun(true);
  }

  footDown() {
    const r = this.run;
    if (!r || r.finished || this.footTimer > 0) return;
    if (!this.footArmed) return;               // v4.1: 한 번 멈춤에 한 번만 — 같은 정지에서 발 착지가 반복되며 -10이 쏟아지지 않게
    this.footArmed = false;
    const b = this.bike;
    this.footSide = Math.sin(b.wobblePhase) >= 0 ? 1 : -1;
    this.footTimer = 1.0;
    b.tilt = 0;
    b.v = Math.max(b.v, 0.95);
    this.audio.footThud();
    const cid = this.currentCourseId || this.activeCourseAt(b.d) || (this.mode === 'full' ? 'guljeol' : this.mode);
    this.addPenalty('발 땅에 닿음', cid);
    // 같은 순간에 검지선 쿠다운도 맞춰 둔다 — 푸시오프로 선을 스쳐도 이중 감점 없음
    if (this.courseState) this.courseState.contactCd = Math.max(this.courseState.contactCd || 0, LINE_TOUCH_COOLDOWN);
  }

  finishRun(earlyFail = false) {
    const r = this.run;
    if (r.finished) return;
    r.finished = true;
    r.earlyFail = !!earlyFail && r.score < PASS_SCORE;
    this.phase = 'done';
    this.inputEnabled = false;
    const pass = r.score >= PASS_SCORE;
    this.scoreboard.draw(r.score, { pass });
    this.audio.stopEngine();
    this.audio.finish(pass);
    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({ mode: r.mode, difficulty: r.difficulty, score: r.score, pass, dq: null, earlyFail: r.earlyFail, time: r.t, penalties: r.penalties.slice(), trace: r.trace, weather: r.weather });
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
    if (this.callbacks.onDisqualify) this.callbacks.onDisqualify({ reason });
    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({ mode: r.mode, difficulty: r.difficulty, score: r.score, pass: false, dq: reason, earlyFail: false, time: r.t, penalties: r.penalties.slice(), trace: r.trace, weather: r.weather });
    }
  }

  // ---------- 물리(고정 스텝) ----------
  step(dt) {
    const b = this.bike;
    const inp = this.inputEnabled ? this.input : { left: false, right: false, go: false, clutch: false };
    const vPrev = b.v;
    const hard = this.difficulty === 'hard';

    // 조향 (v2: 점진적 ease-in 곡선 + 부드러운 셀프 센터링)
    const speedK = clamp(b.v / SPEED_FAST, 0, 1);
    // v5.2: 노멀·하드 모두 실제 바이크 각도 38°(MAX_STEER = HARD.maxSteer = 0.6632) — 하드는 같은 각도에서 균형·무게감·조향 속도로만 어렵다
    const steerLimit = hard ? HARD.maxSteer : MAX_STEER;
    const maxSteer = steerLimit * (1 - 0.22 * speedK);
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
    this.steerInput = sIn;     // v5.1: 입력 방식과 무관하게 같은 정규화 입력 [-1..+1]
    const steerTarget = sIn * maxSteer;
    const dSteer = steerTarget - b.steer;
    if (Math.abs(dSteer) > 1e-4) {
      const prog = Math.min(1, Math.abs(b.steer) / MAX_STEER);
      const centering = Math.abs(steerTarget) < 1e-4 || b.steer * steerTarget < 0;
      let rate;
      if (centering) rate = STEER_RETURN_MIN + (STEER_RETURN_MAX - STEER_RETURN_MIN) * Math.pow(prog, STEER_RETURN_EXP);
      // v5.1: 버튼·슬라이드·키보드 모두 같은 ease-in 곡선 — 같은 정규화 입력이면 같은 시간에 같은 각도
      else rate = STEER_TURN_MIN + (STEER_TURN_MAX - STEER_TURN_MIN) * Math.pow(prog, STEER_TURN_EXP);
      // v4.3 하드: 무거운 차체 — 핸들 반응·복귀가 느리다 (급격한 방향 전환 어려움)
      if (hard) rate *= centering ? HARD.returnScale : HARD.steerScale;
      b.steer += Math.sign(dSteer) * Math.min(Math.abs(dSteer), rate * dt);
    }

    // 속도 (스로틀 / 반클러치)
    let target = 0;
    if (inp.clutch) target = inp.go ? SPEED_MID : SPEED_CRAWL;
    else if (inp.go) target = SPEED_FAST;
    // v4.3 하드: 무거운 관성 + 저속 반클러치 속도 미세 잔떨림
    if (hard) {
      if (inp.clutch && b.v < 1.5) target += Math.sin(this.run.t * 4.7 + this.run.windPhase) * HARD.clutchJitter;
      const acc = (inp.clutch ? 1.25 : 2.1) * HARD.accelScale;
      const dec = (inp.clutch ? 1.5 : (inp.go ? 1.2 : 1.75)) * HARD.decelScale;
      if (b.v < target) b.v = Math.min(target, b.v + acc * dt);
      else if (b.v > target) b.v = Math.max(target, b.v - dec * dt);
    } else if (b.v < target) {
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

    // v4.3 하드: 약한 측풍 — 굴절·좁은길·연속진로전환에서만, 아주 약한 가로 흔들림
    if (hard && this.run) {
      const zc = this.activeCourseAt(b.d);
      const r = this.run;
      if (r.moved && WIND_ZONES.includes(zc)) {
        const gust = 0.55 + 0.45 * Math.sin(r.t * 0.55 + r.windPhase * 1.7);
        r.wind = (Math.sin(r.t * 0.85 + r.windPhase) * 0.65 + Math.sin(r.t * 1.9 + r.windPhase * 2.3) * 0.35) * gust * HARD.windAmp;
        b.x += r.wind * dt;
      } else {
        r.wind = 0;
      }
      // v4.4: 반클러치 저속 미세 흔들림 — 엔진 진동·핸들 잔떨림을 가로 속도로 체감(저속일수록 크게)
      if (r.moved && b.v < HARD.lowV1) {
        const lowK = 0.55 + 0.45 * clamp(1 - b.v / HARD.lowV1, 0, 1);
        r.weave = (Math.sin(r.t * 1.65 + r.windPhase * 1.3) * 0.70 + Math.sin(r.t * 3.30 + r.windPhase * 0.7) * 0.30) * HARD.weaveAmp * lowK;
        b.x += r.weave * dt;
      } else {
        r.weave = 0;
      }
    }

    // 균형(저속 흔들림)
    if (b.v > 1.05 && !this.footArmed) this.footArmed = true;   // 다시 달릴 만큼 속도가 나면 다음 정지에 다시 발 착지 감점
    if (b.v > 0.35) {
      if (!this.run.moved) {
        this.run.moved = true;
      }
    }
    if (this.run.moved) {
      b.wobblePhase += dt * (7.0 + b.tilt * 5.0);
      if (hard) {
        // ---- 하드(실전) 저속 균형 (v4.4) ----
        //  · 0.5초 이상 정지(1.5 km/h 미만) → 발 착지(-10)
        //  · 반클러치 없이 저속으로 가면 롤이 쌓인다
        //  · 너무 느리게(slowV=0.62 m/s = 2.2 km/h 미만) 오래 기어가면 균형을 잃는다 → 발 착지
        //  · 최대 타각으로 감아 도는 것 자체는 감점하지 않는다 — 실전 굴절은 최대 타각이 필요하므로
        if (this.footTimer > 0) {
          this.footTimer -= dt;
          b.tilt = Math.max(0, b.tilt - dt * 2.5);
          b.stopT = 0;
        } else if (b.v < HARD.lowV0) {
          b.stopT = (b.stopT || 0) + dt;
          b.tilt = Math.max(0, b.tilt - dt * 1.2);
          if (b.stopT >= HARD.stopLimit && this.footArmed) {
            b.stopT = 0;
            this.footDown();
          }
        } else {
          b.stopT = 0;
          if (b.v < HARD.lowV1) {
            let grow = 0;
            if (b.v < HARD.slowV) grow += HARD.slowWobble;                       // 너무 느린 크롤(기어가듯)
            else if (!inp.clutch && b.v < 2.2) grow += HARD.noClutchWobble;      // 반클러치 없이 저속
            if (grow > 0) {
              b.tilt += dt * grow;
              if (b.tilt >= 1) {
                if (this.footArmed) this.footDown();
                else b.tilt = 1;
              }
            } else {
              b.tilt = Math.max(0, b.tilt - dt * HARD.tiltRecover);
            }
          } else {
            b.tilt = Math.max(0, b.tilt - dt * 2.6);
          }
        }
      } else if (this.footTimer > 0) {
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
          if (b.tilt >= 1) {
            if (this.footArmed) this.footDown();
            else b.tilt = 1;     // 이미 발을 내딪은 정지 — 같은 정지에 또 감점하지 않는다
          }
        }
      }
    }

    // 기울기(시각)
    let wobble = Math.sin(b.wobblePhase) * b.tilt;
    let windLean = 0;
    if (hard) {
      // 저속 미세 롤 — 1.5~11 km/h 구간에서 항상 살짝 흔들린다(급조향일수록 크게)
      const lowK = clamp((b.v - 0.3) / 0.6, 0, 1) * clamp(1 - b.v / 3.2, 0, 1);
      if (lowK > 0) {
        const rollAmp = HARD.rollAmp * lowK * (0.45 + 0.55 * Math.abs(b.steer) / HARD.maxSteer);
        wobble += Math.sin(b.wobblePhase * 1.73 + this.run.windPhase) * rollAmp;
      }
      windLean = ((this.run.wind || 0) + (this.run.weave || 0) * 0.5) * 0.45;
    }
    const leanTarget = b.steer * Math.min(1, b.v / 2.2) * 0.58 + wobble * 0.40 + windLean;
    b.lean += (leanTarget - b.lean) * Math.min(1, dt * (hard ? 6.5 : 9));

    // 좁은길 판 높이 (경사부 0.4m 램프 포함) — 바이크 중앙(뒷바퀴에서 0.72m 앞) 기준
    const jopPlank = COURSES.jopbeun.plank;
    const pcx = b.x - WM.centerToRear * Math.sin(b.phi), pcd = b.d + WM.centerToRear * Math.cos(b.phi);
    let plankH = 0;
    if (Math.abs(pcx - jopPlank.x) <= 0.24 && pcd >= jopPlank.d0 - jopPlank.ramp && pcd <= jopPlank.d1 + 0.05) {
      plankH = jopPlank.h * Math.min(1, Math.max(0, (pcd - (jopPlank.d0 - jopPlank.ramp)) / jopPlank.ramp));
    }
    b.y += (plankH - b.y) * Math.min(1, dt * 14);
    void vPrev;

    // ---- 코스 판정 ----
    const r = this.run;
    r.t += dt;
    // v4: 궤적 샘플 기록 (0.05초 간격 — 결과 지도·고스트 리플레이용)
    r.traceAcc = (r.traceAcc || 0) + dt;
    if (r.traceAcc >= 0.05) {
      r.traceAcc -= 0.05;
      const tr = r.trace;
      tr.t.push(+r.t.toFixed(2));
      tr.x.push(+b.x.toFixed(3));
      tr.d.push(+b.d.toFixed(3));
      tr.phi.push(+b.phi.toFixed(3));
      tr.steer.push(+b.steer.toFixed(3));
    }
    const cid = this.activeCourseAt(b.d);
    this.currentCourseId = cid;
    // 감점 쿨다운 타이머는 코스 밖에서도 흐른다
    const cs = this.courseState;
    if (cs.contactCd > 0) cs.contactCd = Math.max(0, cs.contactCd - dt);
    if (this.penaltyCd > 0) this.penaltyCd = Math.max(0, this.penaltyCd - dt);
    if (cid) {
      const c = COURSES[cid];
      if (cs.courseId !== cid) { cs.courseId = cid; cs.onLine = false; } // 코스가 바뀌면 접촉 상태 새로 시작
      if (cid === 'slalom') {
        this.checkCones();
        this.checkSlalomOrder();
      } else {
        // v4.1: 판정점 = 실제 3D 타이어 접지 중심과 1:1 (wheelPoints ↔ placeBikeVisual·entities 모델)
        //   뒷바퀴 = (b.x, b.d), 앞바퀴 = 조향각까지 반영한 앞축 접지 중심
        const wp = this.wheelPoints(b);
        // v3.2: 판정은 실제 앞·뒷바퀴 접지면(타이어 폭)만 — 앞 120/80-16(반폭 6cm), 뒤 150/80-15(반폭 7.5cm)
        const inF = c.contains(wp.fx, wp.fd, TIRE_FRONT_HALF);
        const inR = c.contains(wp.rx, wp.rd, TIRE_REAR_HALF);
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
    // v4.1: 콘 접촉도 실제 앞·뒷바퀴 접지 중심(+중간점)으로 — 판정·시각 1:1
    // v4.6: 각 지점은 콘 3개 가로 묶음(검-주-검) — 세 콘 중 어느 하나에 닿아도 콘 접촉(-10점)
    //   판정 원(반경 0.24m)은 콘 사각 받침(한 변 0.34m, 반폭 0.17m)보다 살짝 큰 값 → 시각과 1:1
    const wp = this.wheelPoints(b);
    const fx = wp.fx, fd = wp.fd;
    const mx = (b.x + fx) * 0.5, md = (b.d + fd) * 0.5;
    const pts = [[b.x, b.d], [fx, fd], [mx, md]];
    for (const c of this.cones) {
      if (c.knocked) continue;
      if (Math.min(Math.abs(c.d - b.d), Math.abs(c.d - fd), Math.abs(c.d - md)) > 1.2) continue;
      const parts = c.parts || [{ x: c.x, d: c.d, r: SL_CONE_R }];
      let hit = false, hitX = c.x;
      for (const part of parts) {
        const rad = part.r || SL_CONE_R;
        for (const [px, pd] of pts) {
          if (Math.hypot(px - part.x, pd - part.d) < rad) { hit = true; hitX = part.x; break; }
        }
        if (hit) break;
      }
      if (hit) {
        c.knocked = true;
        c.fallT = 0;
        c.dir = (b.x >= hitX) ? 1 : -1;
        this.audio.coneHit();
        this.addPenalty('콘 접촉', 'slalom');
      }
    }
  }

  // v4.6 (전융제 님 지시): 연속진로전환은 지그재그로 5개 콘 묶음을 순서대로 다 통과해야 한다.
  //   좌-우-좌-우-좌 배치의 반대쪽 틈 — 1번 오른쪽 → 2번 왼쪽 → 3번 오른쪽 → 4번 왼쪽 → 5번 오른쪽.
  //   바이크 중심이 각 콘 묶음의 d 좌표를 지날 때 통과 측을 기록하고, 정석 순서가 아니면
  //   (한쪽으로 그냥 직진·건너뛰기) 즉시 '진로 미전환 (과제 미이행)' 경고 후 실격 처리한다.
  checkSlalomOrder() {
    const r = this.run;
    if (!r || r.finished) return;
    const b = this.bike;
    const cones = COURSES.slalom.cones;
    const cx = b.x - WM.centerToRear * Math.sin(b.phi);
    const cd = b.d + WM.centerToRear * Math.cos(b.phi);
    if (!r.slalomPass) r.slalomPass = [];
    while (r.slalomPass.length < cones.length && cd >= cones[r.slalomPass.length].d) {
      const i = r.slalomPass.length;
      const grp = cones[i];
      const side = cx > grp.x ? 1 : -1;      // +1: 묶음 오른쪽, −1: 묶음 왼쪽
      const expect = -grp.side;               // 1·3·5번째(왼쪽에 치우친 묶음)는 오른쪽, 2·4번째(오른쪽 묶음)는 왼쪽
      const ok = side === expect;
      r.slalomPass.push({ i, side, expect, ok, d: grp.d, x: +cx.toFixed(2) });
      if (!ok) {
        this.slalomOrderViolation(i);
        return;
      }
    }
  }

  slalomOrderViolation(i) {
    const r = this.run;
    if (!r || r.finished) return;
    const b = this.bike;
    const grp = COURSES.slalom.cones[i];
    const reason = '진로 미전환 (과제 미이행)';
    const cx = b.x - WM.centerToRear * Math.sin(b.phi);
    // 감점 지점 지도·핀 목록에 위반 콘 위치를 찍는다
    const idx = r.penalties.length;
    r.penalties.push({ reason, course: 'slalom', t: +r.t.toFixed(2), x: +cx.toFixed(2), d: grp.d, idx });
    try {
      const pin = createPenaltyPin(cx, grp.d, idx + 1);
      this.pinGroup.add(pin);
    } catch (e) { /* optional */ }
    if (this.callbacks.onWarning) this.callbacks.onWarning({ reason, cone: i + 1, course: 'slalom' });
    this.disqualify(reason);
  }

  // ---------- 시각 갱신 ----------
  placeBikeVisual(dt) {
    const b = this.bike;
    const o = this.bikeObj;
    // v4.1: 모델 원점은 두 바퀴 축의 중앙 → 뒷바퀴(판정점 b)보다 진행방향으로 0.72m 앞에 배치한다.
    //   (v4까지는 원점을 b에 두어 시각 뒷바퀴가 판정점보다 0.72m 뒤에 그려졌고, 그 결과 "보이는 뒷바퀴"와
    //    "감점되는 뒷바퀴"가 0.72m 어긋났다.)
    const cx = b.x - WM.centerToRear * Math.sin(b.phi);
    const cd = b.d + WM.centerToRear * Math.cos(b.phi);
    // v4: 서스펜션 눌림(가속 시 앞 들림 / 감속·브레이킹 시 앞 쏠림) + 엔진 아이들 미세 진동
    let accel = 0;
    if (dt > 0) accel = (b.v - this.prevV) / dt;
    this.prevV = b.v;
    const pitchTarget = clamp(-accel * 0.011, -0.032, 0.030);
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt > 0 ? dt * 7 : 1);
    let vib = 0, vibRoll = 0;
    const running = this.phase === 'run' || this.phase === 'armed';
    if (running && dt > 0) {
      this.vibT += dt;
      const k = clamp(b.v / 3.35, 0, 1);
      const amp = (0.0020 + (this.input.go ? 0.0014 : 0)) * (1 - k * 0.35);
      vib = Math.sin(this.vibT * 47) * amp + Math.sin(this.vibT * 31.3) * amp * 0.5;
      vibRoll = Math.sin(this.vibT * 43.7) * 0.0045 * (1 - k * 0.4);
    }
    o.yaw.position.set(cx, b.y + vib, -cd);
    o.yaw.rotation.y = b.phi + Math.PI;
    o.yaw.rotation.x = this.pitch;
    // v4.1: 차체 기울기(lean)는 접지선(y=0, x=0)을 축으로 회전 — 기울어도 뒷바퀴 접지점은 제자리
    o.lean.rotation.set(0, 0, -b.lean);
    o.lean.position.set(0, 0, 0);
    o.steerGroup.rotation.y = b.steer * WM.steerRatio;   // v4.7: = b.steer (물리 조향각 그대로 — 0.92 클램프 제거)
    o.steerGroup.rotation.z = vibRoll;
    o.steerGroup.position.y = 0.88 - Math.max(0, this.pitch) * 0.30 - vib * 0.5;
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
    // 해 그림자 추적 (v4.1: 바이크 중앙 = 뒷바퀴에서 진행방향 0.72m 앞)
    const sun = this.world.sun;
    sun.position.set(cx + this.world.SUN_OFFSET.x, this.world.SUN_OFFSET.y, -cd + this.world.SUN_OFFSET.z);
    sun.target.position.set(cx, 0, -cd);
    sun.target.updateMatrixWorld();
    // v3: 접지 그림자 블롭 추적
    if (this.world.contactShadow) this.world.contactShadow.position.set(cx, 0.016, -cd);
  }

  updateCamera(dt) {
    const cam = this.camera;
    const b = this.bike;
    // v4.1: 체이스·탑뷰 카메라 기준점 = 바이크 중앙(뒷바퀴 b에서 0.72m 앞)
    const bx = b.x - WM.centerToRear * Math.sin(b.phi), bz = -(b.d + WM.centerToRear * Math.cos(b.phi));
    const t = this.clockT;
    const kPos = 1 - Math.exp(-dt * 6.5);
    const kLook = 1 - Math.exp(-dt * 8.0);

    if (this.phase === 'idle') {
      // 시작 화면: 시험장을 내려다보는 시네마틱 (v4: 대기석·PA폴에 가리지 않는 높은 구도 — 하늘·아파트·산이 함께 보임)
      const px = (this.isPortrait ? 2.1 : 0.6) + Math.sin(t * 0.22) * (this.isPortrait ? 0.35 : 0.65);
      const py = this.isPortrait ? 4.0 : 6.6;
      const pz = this.isPortrait ? 12.8 : 12.6;
      this.camPos.lerp(new THREE.Vector3(px, py, pz), 1 - Math.exp(-dt * 2.5));
      this.camLook.lerp(new THREE.Vector3(this.isPortrait ? 0.6 : -1.2, this.isPortrait ? 0.3 : 1.4, this.isPortrait ? -22 : -30), 1 - Math.exp(-dt * 2.5));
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
      // v4.7: 카메라 yaw 는 차체 진행방향(b.phi) 그대로 — 예전의 +steer×0.16 시선 꺾기를 빼서
      //       1인칭에서도 핸들바가 보이는 회전각 = 실제 조향각(b.steer)과 일치한다.
      this.bikeObj.yaw.updateMatrixWorld(true);
      this._fpvPos.copy(this.isPortrait ? FPV_EYE_PORTRAIT : FPV_EYE);
      this.bikeObj.lean.localToWorld(this._fpvPos);
      cam.position.copy(this._fpvPos);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(
        this.isPortrait ? FPV_PITCH_PORTRAIT : FPV_PITCH_LANDSCAPE,
        b.phi,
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
      const inp = this.inputEnabled ? this.input : null;
      const thr = !!(inp && inp.go);
      const cl = !!(inp && inp.clutch);
      this.audio.updateEngine(this.bike.v * 3.6, thr, { clutch: cl });
      // v4: 반클러치 마찰/슬립음 정도
      let slip = 0;
      if (cl && this.phase === 'run') {
        const low = clamp(1 - this.bike.v / 1.6, 0, 1);
        slip = low * (thr ? 1 : 0.4);
        if (this.bike.v < 0.2) slip = Math.max(slip, thr ? 0.85 : 0.32);
      }
      if (this.audio.setClutchSlip) this.audio.setClutchSlip(slip);
    } else if (this.audio.setClutchSlip) {
      this.audio.setClutchSlip(0);
    }

    this.placeBikeVisual(this.phase === 'paused' ? 0 : dt);
    this.updateGhost();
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
        steerMax: this.difficulty === 'hard' ? HARD.maxSteer : MAX_STEER,
        steerInput: this.steerInput,
        steerMode: this.steerMode,
        slide: this.input.slide || 0,
      });
    }
  }
}
