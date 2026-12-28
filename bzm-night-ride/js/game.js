// BZM NIGHT RIDE — core 3D game (Three.js r169, no build step).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  makeAsphaltTextures,
  makeMarkingTexture,
  makeGlowTexture,
  makeEnvironmentTexture,
  makeWindowTexture,
  makeSignTexture,
  makePlateTexture,
  makeBackTexture,
  makeRailTexture,
  makeNeonTexture,
  makeSkyTextures,
} from './textures.js?v=8';
import {
  createBike,
  createCar,
  createBarrel,
  createToken,
  createLamp,
  createBuilding,
  createGantry,
  createNeonSignMaterial,
} from './entities.js?v=8';
import { BIKE_ORDER, BIKES, WEATHERS } from './config.js?v=8';

const STEP = 1 / 60;
const LANES = [-3, 0, 3];
const ROAD_W = 10.4;
const BIKE_LIMIT = 3.85;
const SPAWN_Z = -110;
const DESPAWN_Z = 26;
const NITRO_MAX = 100;
const RAIN_MAX = 1500;
const SPRAY_N = 150;
const SPEEDLINE_N = 64;
const LAMP_COUNT = 8;
const LAMP_SPAN = 320;
const BUILDING_COUNT = 22;
const BUILDING_SPAN = 360;
const NEON_COUNT = 6;
const GANTRY_SPAN = 540;
const clamp = THREE.MathUtils.clamp;

export class Game {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.audio = audio;
    this.onGameOver = callbacks.onGameOver || (() => {});
    this.onToken = callbacks.onToken || (() => {});
    this.onEvent = callbacks.onEvent || (() => {});
    this.onFrame = callbacks.onFrame || (() => {});

    // ---- state ----
    this.state = 'menu';
    this.time = 0;
    this.acc = 0;
    this.input = { left: false, right: false, nitro: false };

    this.x = 0;
    this.vx = 0;
    this.lean = 0;
    this.speed = 26;
    this.baseSpeed = 26;
    this.distance = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.comboMax = 0;
    this.fuel = 55;
    this.boosting = false;
    this.boostT = 0;
    this.topSpeed = 0;
    this.invuln = 0;
    this.shake = 0;
    this.crashT = 0;
    this.overShown = false;
    this.nextSpawnAt = 55;
    this.lastWasDouble = false;
    this.prevFree = [0, 1, 2];
    this.wheelAngle = 0;

    // ---- renderer ----
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.dprCap = this.pixelRatio;
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060c);
    scene.fog = new THREE.FogExp2(0x060b15, 0.0165);
    this.scene = scene;

    // ---- environment reflection for wet surfaces ----
    const envTex = makeEnvironmentTexture();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromEquirectangular(envTex);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.9;
    envTex.dispose();
    pmrem.dispose();

    // ---- textures ----
    const glowTex = makeGlowTexture();
    this.glowTex = glowTex;
    const asphalt = makeAsphaltTextures(this.maxAniso);
    this.roadMap = asphalt.map;
    this.roadRough = asphalt.roughnessMap;
    this.markTex = makeMarkingTexture(this.maxAniso);
    this.railTex = makeRailTexture(this.maxAniso);
    const windowTex = makeWindowTexture();
    const signTex = makeSignTexture();
    const plateTex = makePlateTexture();
    const backTex = makeBackTexture();
    const neonTextures = [makeNeonTexture('BZM', '#22d3ee'), makeNeonTexture('바즐모', '#ff2d55'), makeNeonTexture('NIGHT RIDE', '#e5e9ef')];
    const neonMats = neonTextures.map((t) => createNeonSignMaterial(t));

    // ---- sky dome + stars (per-weather sky gradient) ----
    this.skyTextures = makeSkyTextures();
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTextures.clear,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), this.skyMat);
    sky.position.set(0, 0, -60);
    sky.renderOrder = -1000;
    sky.frustumCulled = false;
    scene.add(sky);

    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const elev = Math.random() * Math.PI * 0.42;
      const r = 300;
      starPos[i * 3] = Math.cos(elev) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = 14 + Math.sin(elev) * r;
      starPos[i * 3 + 2] = Math.cos(elev) * Math.sin(theta) * r - 80;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdfeaff,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const stars = new THREE.Points(starGeo, this.starMat);
    stars.frustumCulled = false;
    scene.add(stars);

    // ---- lights ----
    this.hemi = new THREE.HemisphereLight(0x3a5a8c, 0x06080c, 1.05);
    scene.add(this.hemi);
    const key = new THREE.DirectionalLight(0x8fc4ff, 0.75);
    key.position.set(-6, 12, 8);
    scene.add(key);
    this.keyLight = key;
    const rim = new THREE.DirectionalLight(0x7a9cff, 0.18);
    rim.position.set(6, 8, -10);
    scene.add(rim);
    this.rimLight = rim;

    // ---- road ----
    this.roadMap.repeat.set(1, 60);
    this.roadRough.repeat.set(1, 60);
    const roadMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.roadMap,
      roughnessMap: this.roadRough,
      roughness: 1.0,
      metalness: 0.5,
      clearcoat: 0.7,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.1,
    });
    this.roadMat = roadMat;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 420), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -180);
    scene.add(road);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 480),
      new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.9, metalness: 0.1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.06, -190);
    scene.add(ground);

    // lane markings plane (scrolling texture)
    this.markTex.repeat.set(1, 420 / 16);
    const marks = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_W, 420),
      new THREE.MeshBasicMaterial({
        map: this.markTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    marks.rotation.x = -Math.PI / 2;
    marks.position.set(0, 0.02, -180);
    scene.add(marks);

    // guardrails
    this.railTex.repeat.set(420 / 12, 1);
    const railMat = new THREE.MeshBasicMaterial({ map: this.railTex, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.PlaneGeometry(420, 0.42), railMat);
      rail.rotation.y = Math.PI / 2;
      rail.position.set(s * 5.65, 0.62, -180);
      scene.add(rail);
    }

    // ---- street lamps ----
    this.lamps = [];
    for (let i = 0; i < LAMP_COUNT; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const lamp = createLamp(glowTex, side);
      lamp.group.position.set(side * 6.15, 0, 20 - i * 40);
      scene.add(lamp.group);
      this.lamps.push(lamp);
    }

    this.lampLightA = new THREE.PointLight(0xffd9a0, 230, 34, 2);
    this.lampLightB = new THREE.PointLight(0xffd9a0, 230, 34, 2);
    this.lampLightA.position.set(4.25, 7.1, -20);
    this.lampLightB.position.set(-4.25, 7.1, -60);
    scene.add(this.lampLightA, this.lampLightB);
    this.tailLight = new THREE.PointLight(0xff2440, 9, 7, 2);
    this.frontLight = new THREE.PointLight(0x66d8ff, 16, 14, 2);
    this.bikeFill = new THREE.PointLight(0xbfd8ff, 14, 11, 2);
    this.bikeFill.position.set(1.4, 3.3, 2.6);
    scene.add(this.tailLight, this.frontLight, this.bikeFill);

    // ---- buildings / neon signs / gantries ----
    this.buildings = [];
    for (let i = 0; i < BUILDING_COUNT; i++) {
      const mesh = createBuilding(windowTex);
      scene.add(mesh);
      const entry = { mesh, z: 0 };
      this.placeBuilding(entry, 26 - i * (BUILDING_SPAN / BUILDING_COUNT) - Math.random() * 8);
      this.buildings.push(entry);
    }

    this.neonMats = neonMats;
    this.neons = [];
    for (let i = 0; i < NEON_COUNT; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), neonMats[i % neonMats.length]);
      mesh.scale.set(6.4, 2.0, 1);
      scene.add(mesh);
      const entry = { mesh, z: 0 };
      this.placeNeon(entry, 10 - i * (BUILDING_SPAN / NEON_COUNT) - Math.random() * 20);
      this.neons.push(entry);
    }

    this.gantries = [];
    for (let i = 0; i < 2; i++) {
      const g = createGantry(signTex);
      g.position.z = -90 - i * GANTRY_SPAN;
      scene.add(g);
      this.gantries.push(g);
    }

    // ---- pools: traffic, barrels, tokens ----
    const carSpecs = [
      { type: 'sedan', color: 0x212836 },
      { type: 'sedan', color: 0x3a4150 },
      { type: 'sedan', color: 0x5a5f6b },
      { type: 'sedan', color: 0x1d2d3c },
      { type: 'sedan', color: 0x4a2429 },
      { type: 'sedan', color: 0x8a919d },
      { type: 'suv', color: 0x2c3a2f },
      { type: 'suv', color: 0x2a2f3a },
      { type: 'suv', color: 0x46363f },
      { type: 'suv', color: 0x30404e },
      { type: 'suv', color: 0x4f5560 },
      { type: 'truck', color: 0x26394d },
      { type: 'truck', color: 0x3c2f2a },
    ];
    this.carPool = carSpecs.map((spec) => {
      const c = createCar(glowTex, spec);
      c.group.visible = false;
      scene.add(c.group);
      return c;
    });
    this.cars = [];

    this.barrelPool = [];
    for (let i = 0; i < 10; i++) {
      const b = createBarrel(glowTex);
      b.group.visible = false;
      scene.add(b.group);
      this.barrelPool.push(b);
    }
    this.barrels = [];

    this.tokenPool = [];
    for (let i = 0; i < 24; i++) {
      const tk = createToken(glowTex);
      tk.group.visible = false;
      scene.add(tk.group);
      this.tokenPool.push(tk);
    }
    this.tokens = [];

    // ---- bikes (3 selectable original models; only the chosen one is visible) ----
    this.bikes = {
      supersport: createBike(glowTex, plateTex, backTex, 'supersport'),
      naked: createBike(glowTex, plateTex, backTex, 'naked'),
      cruiser: createBike(glowTex, plateTex, backTex, 'cruiser'),
    };
    for (const key of BIKE_ORDER) {
      this.bikes[key].group.visible = false;
      scene.add(this.bikes[key].group);
    }
    this.bike = null;
    this.bikeId = 'supersport';
    this.bikeSpec = BIKES.supersport;
    this.bikeSwapT = 0;
    this.comboTimeMax = this.bikeSpec.comboTime;
    this.weather = 'clear';
    this.weatherCfg = WEATHERS.clear;

    // ---- camera ----
    this.portrait = window.innerWidth / window.innerHeight < 0.85;
    this.camera = new THREE.PerspectiveCamera(this.portrait ? 74 : 58, window.innerWidth / window.innerHeight, 0.1, 700);
    this.fov = this.camera.fov;
    this.camera.position.set(0, this.portrait ? 3.7 : 2.55, this.portrait ? 8.6 : 5.9);
    this.camera.lookAt(0, 0.9, -10);

    // ---- rain ----
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_MAX * 6), 3));
    this.rainDrops = new Float32Array(RAIN_MAX * 4);
    for (let i = 0; i < RAIN_MAX; i++) {
      this.rainDrops[i * 4] = (Math.random() - 0.5) * 36;
      this.rainDrops[i * 4 + 1] = Math.random() * 22;
      this.rainDrops[i * 4 + 2] = -30 + Math.random() * 36;
      this.rainDrops[i * 4 + 3] = 26 + Math.random() * 15;
    }
    this.rainBase = this.coarse ? 900 : RAIN_MAX;
    this.rainCount = this.rainBase;
    rainGeo.setDrawRange(0, this.rainCount * 2);
    this.rainGeo = rainGeo;
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0x9dc7e8,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rain = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rain.frustumCulled = false;
    scene.add(this.rain);

    // ---- wet spray ----
    const sprayGeo = new THREE.BufferGeometry();
    const sprayPos = new Float32Array(SPRAY_N * 3);
    for (let i = 0; i < SPRAY_N; i++) sprayPos[i * 3 + 1] = -100;
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    this.sprayGeo = sprayGeo;
    this.sprayVel = new Float32Array(SPRAY_N * 3);
    this.sprayLife = new Float32Array(SPRAY_N);
    this.sprayCursor = 0;
    this.sprayAcc = 0;
    const sprayMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xa8cee0,
      size: 0.55,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.sprayMat = sprayMat;
    const spray = new THREE.Points(sprayGeo, sprayMat);
    spray.frustumCulled = false;
    scene.add(spray);

    // ---- nitro speed lines ----
    const speedGeo = new THREE.BufferGeometry();
    speedGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPEEDLINE_N * 6), 3));
    this.speedGeo = speedGeo;
    this.speedData = new Float32Array(SPEEDLINE_N * 4);
    for (let i = 0; i < SPEEDLINE_N; i++) {
      const i4 = i * 4;
      this.speedData[i4] = (Math.random() - 0.5) * 15;
      this.speedData[i4 + 1] = 0.3 + Math.random() * 5.5;
      this.speedData[i4 + 2] = -34 + Math.random() * 40;
    }
    this.speedMat = new THREE.LineBasicMaterial({
      color: 0xcfefff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedLines = new THREE.LineSegments(speedGeo, this.speedMat);
    this.speedLines.frustumCulled = false;
    this.speedLines.visible = false;
    scene.add(this.speedLines);

    // ---- post-processing ----
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.52, 0.55, 0.78);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // apply defaults (overridden by saved selections from main.js)
    this.setBike('supersport');
    this.setWeather('clear');

    this.resize();

    // fps monitor
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this._last = performance.now();
    this._tick = this._frame.bind(this);
    requestAnimationFrame(this._tick);
  }

  // ------------------------------------------------------------------
  // world helpers
  // ------------------------------------------------------------------
  placeBuilding(entry, z) {
    const side = Math.random() < 0.5 ? 1 : -1;
    const w = 8 + Math.random() * 7;
    const d = 8 + Math.random() * 8;
    const h = 9 + Math.random() * 26;
    const x = side * (13 + Math.random() * 24);
    entry.mesh.scale.set(w, h, d);
    entry.mesh.position.set(x, h / 2, z);
    entry.z = z;
  }

  placeNeon(entry, z) {
    const side = Math.random() < 0.5 ? 1 : -1;
    const x = side * (14.5 + Math.random() * 5);
    const y = 9 + Math.random() * 14;
    entry.mesh.position.set(x, y, z);
    entry.mesh.material = this.neonMats[Math.floor(Math.random() * this.neonMats.length)];
    entry.z = z;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.portrait = w / h < 0.85;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
  }

  get maxKmh() {
    const s = this.bikeSpec;
    return (26 + 36) * s.maxSpeed * s.nitroPower * 3.6;
  }

  // ------------------------------------------------------------------
  // v2 selectable bike / weather
  // ------------------------------------------------------------------
  setBike(id) {
    const key = BIKES[id] ? id : 'supersport';
    this.bikeId = key;
    this.bikeSpec = BIKES[key];
    this.comboTimeMax = this.bikeSpec.comboTime;
    for (const k of BIKE_ORDER) {
      if (this.bikes[k]) this.bikes[k].group.visible = k === key;
    }
    this.bike = this.bikes[key];
    this.bikeSwapT = 0.4;
    if (this.bike) this.bike.poolMat.opacity = this.weatherCfg ? this.weatherCfg.pool : 0.22;
    if (this.audio && this.audio.setBike) this.audio.setBike(this.bikeSpec.enginePitch, this.bikeSpec.rumble);
    if (this.state === 'menu' || this.state === 'gameover') this.speed = 26 * this.bikeSpec.maxSpeed;
  }

  setWeather(id) {
    const key = WEATHERS[id] ? id : 'clear';
    const w = WEATHERS[key];
    this.weather = key;
    this.weatherCfg = w;
    // sky + fog + stars
    this.skyMat.map = this.skyTextures[key];
    this.skyMat.needsUpdate = true;
    this.scene.fog.color.setHex(w.fogColor);
    this.scene.fog.density = w.fogDensity;
    this.scene.background.setHex(w.fogColor);
    this.starMat.opacity = w.stars;
    // lights & reflections
    this.hemi.color.setHex(w.hemiColor);
    this.hemi.intensity = w.hemiIntensity;
    this.keyLight.intensity = w.keyIntensity;
    this.rimLight.intensity = w.rimIntensity;
    this.scene.environmentIntensity = w.envIntensity;
    this.bloom.strength = w.bloom;
    // road wetness / roughness
    this.roadMat.clearcoat = w.roadClearcoat;
    this.roadMat.clearcoatRoughness = w.roadCCRough;
    this.roadMat.metalness = w.roadMetalness;
    this.roadMat.envMapIntensity = w.roadEnv;
    // rain
    this.rainCount = Math.round(this.rainBase * w.rainDensity);
    this.rainGeo.setDrawRange(0, this.rainCount * 2);
    this.rainMat.opacity = w.rainOpacity;
    this.rain.visible = this.rainCount > 0;
    // wet spray & headlight pool & soft bike fill
    this.sprayMat.opacity = w.spray;
    this.bikeFill.intensity = w.fill;
    for (const k of BIKE_ORDER) {
      const b = this.bikes[k];
      if (b) b.poolMat.opacity = w.pool;
    }
    if (this.audio && this.audio.setWeather) this.audio.setWeather(key, w.rainSound);
  }

  advanceWorld(dt, v) {
    const dz = v * dt;
    if (dz <= 0) return;

    for (let i = 0; i < this.lamps.length; i++) {
      const l = this.lamps[i];
      l.group.position.z += dz;
      if (l.group.position.z > 28) l.group.position.z -= LAMP_SPAN;
    }
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      b.z += dz;
      b.mesh.position.z = b.z;
      if (b.z > 34) this.placeBuilding(b, b.z - BUILDING_SPAN);
    }
    for (let i = 0; i < this.neons.length; i++) {
      const n = this.neons[i];
      n.z += dz;
      n.mesh.position.z = n.z;
      if (n.z > 34) this.placeNeon(n, n.z - BUILDING_SPAN);
    }
    for (let i = 0; i < this.gantries.length; i++) {
      const g = this.gantries[i];
      g.position.z += dz;
      if (g.position.z > 30) g.position.z -= GANTRY_SPAN;
    }

    this.roadMap.offset.y += dz / 7;
    this.roadRough.offset.y += dz / 7;
    this.markTex.offset.y += dz / 16;
    this.railTex.offset.x += dz / 12;
  }

  // ------------------------------------------------------------------
  // lifecycle
  // ------------------------------------------------------------------
  releaseAll() {
    while (this.cars.length) this.releaseCar(this.cars.length - 1);
    while (this.barrels.length) this.releaseBarrel(this.barrels.length - 1);
    while (this.tokens.length) this.releaseToken(this.tokens.length - 1);
  }

  start() {
    this.releaseAll();
    this.x = 0;
    this.vx = 0;
    this.lean = 0;
    this.speed = 26 * this.bikeSpec.maxSpeed;
    this.baseSpeed = 26 * this.bikeSpec.maxSpeed;
    this.distance = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.comboMax = 0;
    this.fuel = 55;
    this.boosting = false;
    this.boostT = 0;
    this.topSpeed = 0;
    this.invuln = 0;
    this.shake = 0;
    this.crashT = 0;
    this.overShown = false;
    this.nextSpawnAt = 55;
    this.lastWasDouble = false;
    this.prevFree = [0, 1, 2];
    this.acc = 0;
    this.time = 0;
    this.fov = this.portrait ? 74 : 58;
    this.state = 'playing';
    if (this.audio) this.audio.setScene('playing');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    if (this.audio) this.audio.setScene('paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.acc = 0;
    if (this.audio) this.audio.setScene('playing');
  }

  toMenu() {
    this.releaseAll();
    this.state = 'menu';
    this.x = 0;
    this.vx = 0;
    this.speed = 26 * this.bikeSpec.maxSpeed;
    this.boosting = false;
    this.boostT = 0;
    this.shake = 0;
    this.fov = this.portrait ? 74 : 58;
    this.time = 0;
    if (this.audio) this.audio.setScene('menu');
  }

  getStats() {
    return {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      topSpeed: Math.round(this.topSpeed),
      comboMax: this.comboMax,
      bike: this.bikeId,
      weather: this.weather,
    };
  }

  // ------------------------------------------------------------------
  // spawning
  // ------------------------------------------------------------------
  spawnCarAt(laneIdx, z, wantTruck = false, speedFactor = null) {
    const free = this.carPool.filter((c) => !c.active);
    if (!free.length) return false;
    let pick;
    if (wantTruck) {
      const trucks = free.filter((c) => c.type === 'truck');
      pick = trucks.length ? trucks[Math.floor(Math.random() * trucks.length)] : free[Math.floor(Math.random() * free.length)];
    } else {
      const cars = free.filter((c) => c.type !== 'truck');
      pick = cars.length ? cars[Math.floor(Math.random() * cars.length)] : free[Math.floor(Math.random() * free.length)];
    }
    pick.active = true;
    pick.x = LANES[laneIdx];
    pick.z = z;
    const base = this.baseSpeed;
    if (speedFactor !== null) pick.speed = base * speedFactor;
    else if (pick.type === 'truck') pick.speed = base * (0.38 + Math.random() * 0.1);
    else pick.speed = base * (0.48 + Math.random() * 0.14);
    pick.group.position.set(pick.x, 0, z);
    pick.group.visible = true;
    this.cars.push(pick);
    return true;
  }

  spawnBarrelAt(laneIdx, z) {
    const b = this.barrelPool.find((x) => !x.active);
    if (!b) return false;
    b.active = true;
    b.x = LANES[laneIdx] + (Math.random() - 0.5) * 0.3;
    b.z = z;
    b.group.position.set(b.x, 0, z);
    b.group.visible = true;
    this.barrels.push(b);
    return true;
  }

  spawnTokenAt(x, z) {
    const tk = this.tokenPool.find((t) => !t.active);
    if (!tk) return false;
    tk.active = true;
    tk.x = x;
    tk.z = z;
    tk.group.position.set(x, 1.15, z);
    tk.group.visible = true;
    this.tokens.push(tk);
    return true;
  }

  releaseCar(i) {
    const c = this.cars[i];
    c.active = false;
    c.group.visible = false;
    this.cars.splice(i, 1);
  }

  releaseBarrel(i) {
    const b = this.barrels[i];
    b.active = false;
    b.group.visible = false;
    this.barrels.splice(i, 1);
  }

  releaseToken(i) {
    const tk = this.tokens[i];
    tk.active = false;
    tk.group.visible = false;
    this.tokens.splice(i, 1);
  }

  spawnRow() {
    const diff = Math.min(1, this.distance / 2400);
    const gap = Math.max(28, this.speed * (0.74 - 0.14 * diff)) + Math.random() * 10;
    this.nextSpawnAt = this.distance + gap;

    const zBase = SPAWN_Z + (Math.random() - 0.5) * 6;
    const freeOf = (arr) => [0, 1, 2].filter((l) => arr.indexOf(l) === -1);
    // a row is fair when, from one of the previous row's free lanes, a free lane of this row is reachable (<= 1 lane step)
    const reachable = (arr) =>
      freeOf(arr).some((f) => this.prevFree.some((p) => Math.abs(f - p) <= 1));
    const randLane = () => Math.floor(Math.random() * 3);

    let pattern = 'car';
    if (this.distance < 80) {
      pattern = 'opener';
    } else {
      const r = Math.random();
      if (r < 0.36) pattern = 'car';
      else if (r < 0.60) pattern = this.distance > 220 && !this.lastWasDouble ? 'double' : 'car';
      else if (r < 0.82) pattern = this.distance > 90 ? 'barrels' : 'car';
      else pattern = this.distance > 140 ? 'truck' : 'car';
    }

    let laneA = randLane();
    let laneB = -1;
    let blocked = [laneA];

    if (pattern === 'opener') {
      laneA = 0;
      blocked = [0];
    } else if (pattern === 'double') {
      const others = [0, 1, 2].filter((l) => l !== laneA);
      laneB = others[Math.floor(Math.random() * 2)];
      blocked = [laneA, laneB];
      if (!reachable(blocked)) {
        pattern = 'car';
        laneB = -1;
        blocked = [laneA];
      }
    }

    if (pattern === 'opener') {
      // gentle opener: one slow car closer to the player so the first dodge comes within a few seconds
      blocked = this.spawnCarAt(0, -68, false, 0.35) ? [0] : [];
    } else if (pattern === 'double') {
      const okA = this.spawnCarAt(laneA, zBase);
      const okB = this.spawnCarAt(laneB, zBase + (Math.random() < 0.5 ? 1 : -1) * (3 + Math.random() * 3));
      blocked = [];
      if (okA) blocked.push(laneA);
      if (okB) blocked.push(laneB);
      this.lastWasDouble = blocked.length >= 2;
    } else if (pattern === 'barrels') {
      const n = 2 + (Math.random() < 0.55 ? 1 : 0);
      let ok = false;
      for (let k = 0; k < n; k++) {
        if (this.spawnBarrelAt(laneA, zBase + k * 3.2 + (Math.random() - 0.5) * 0.3)) ok = true;
      }
      blocked = ok ? [laneA] : [];
    } else if (pattern === 'truck') {
      blocked = this.spawnCarAt(laneA, zBase, true) ? [laneA] : [];
    } else {
      blocked = this.spawnCarAt(laneA, zBase) ? [laneA] : [];
    }

    if (blocked.length < 2) this.lastWasDouble = false;
    const freeLanes = freeOf(blocked);
    if (freeLanes.length) this.prevFree = freeLanes;

    // BZM token trail in a free lane ahead of the row
    if (freeLanes.length && Math.random() < 0.82) {
      const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
      const count = 4 + Math.floor(Math.random() * 3);
      const startZ = zBase - 12 - Math.random() * 12;
      for (let k = 0; k < count; k++) {
        this.spawnTokenAt(LANES[lane], startZ - k * 6.5);
      }
    }
  }

  // ------------------------------------------------------------------
  // events
  // ------------------------------------------------------------------
  collectToken(i) {
    const tk = this.tokens[i];
    tk.active = false;
    tk.group.visible = false;
    this.tokens.splice(i, 1);

    this.combo += 1;
    this.comboTime = this.comboTimeMax;
    if (this.combo > this.comboMax) this.comboMax = this.combo;
    const mult = 1 + Math.min(this.combo, 20) * 0.1;
    const gain = Math.round(40 * mult);
    this.score += gain;
    this.fuel = Math.min(NITRO_MAX, this.fuel + 8);
    if (this.audio) this.audio.chime(this.combo);
    this.onToken(this.combo, gain);
  }

  hitBarrel(b) {
    this.invuln = 1.4;
    this.speed *= 0.52;
    this.combo = 0;
    this.comboTime = 0;
    this.shake = Math.max(this.shake, 0.45);
    if (this.audio) this.audio.thud();
    const idx = this.barrels.indexOf(b);
    if (idx >= 0) this.releaseBarrel(idx);
    this.onEvent('cone');
  }

  crash() {
    if (this.state !== 'playing') return;
    this.state = 'crash';
    this.crashT = 0;
    this.overShown = false;
    this.shake = 1;
    this.boosting = false;
    this.vx = 0;
    if (this.audio) {
      this.audio.crash();
      this.audio.setScene('crash');
    }
    this.onEvent('crash');
  }

  // ------------------------------------------------------------------
  // fixed-step simulation (playing)
  // ------------------------------------------------------------------
  step(dt) {
    this.time += dt;
    const inp = this.input;

    // steering (bike-specific response & lateral limit)
    const spec = this.bikeSpec;
    const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (steer !== 0) this.vx += steer * 58 * spec.steer * dt;
    this.vx -= this.vx * 8.2 * dt;
    const vxLim = 8.2 * spec.steer;
    this.vx = clamp(this.vx, -vxLim, vxLim);
    this.x += this.vx * dt;
    if (this.x > BIKE_LIMIT) {
      this.x = BIKE_LIMIT;
      if (this.vx > 0) this.vx = 0;
    } else if (this.x < -BIKE_LIMIT) {
      this.x = -BIKE_LIMIT;
      if (this.vx < 0) this.vx = 0;
    }

    // speed / difficulty / nitro
    const diff = Math.min(1, this.distance / 2400);
    this.baseSpeed = (26 + 36 * diff) * spec.maxSpeed;
    this.boosting = inp.nitro && this.fuel > 0.5;
    if (this.boosting) {
      this.fuel -= 26 * spec.nitroDrain * dt;
      if (this.fuel <= 0) {
        this.fuel = 0;
        this.boosting = false;
      }
    } else {
      this.fuel = Math.min(NITRO_MAX, this.fuel + 2.0 * spec.nitroRegen * dt);
    }
    const target = this.baseSpeed * (this.boosting ? spec.nitroPower : 1);
    this.speed += (target - this.speed) * Math.min(1, dt * (this.boosting ? 2.4 : 1.1));
    if (this.speed < 12) this.speed = 12;

    this.distance += this.speed * dt;
    this.score += this.speed * dt;
    const kmh = this.speed * 3.6;
    if (kmh > this.topSpeed) this.topSpeed = kmh;

    // combo timer
    if (this.combo > 0) {
      this.comboTime -= dt;
      if (this.comboTime <= 0) {
        this.combo = 0;
        this.comboTime = 0;
      }
    }
    if (this.invuln > 0) this.invuln -= dt;

    // scroll the world
    this.advanceWorld(dt, this.speed);

    // spawn next row
    if (this.distance >= this.nextSpawnAt) this.spawnRow();

    // cars
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      c.z += (this.speed - c.speed) * dt;
      c.group.position.z = c.z;
      if (c.z > DESPAWN_Z) {
        this.releaseCar(i);
        continue;
      }
      if (Math.abs(c.z) < c.halfD + 0.95 && Math.abs(c.x - this.x) < c.halfW + 0.42) {
        this.crash();
        return;
      }
    }

    // barrels
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      b.z += this.speed * dt;
      b.group.position.z = b.z;
      if (b.z > 12) {
        this.releaseBarrel(i);
        continue;
      }
      if (this.invuln <= 0 && Math.abs(b.z) < 0.9 && Math.abs(b.x - this.x) < 0.72) {
        this.hitBarrel(b);
      }
    }

    // tokens
    for (let i = this.tokens.length - 1; i >= 0; i--) {
      const tk = this.tokens[i];
      tk.z += this.speed * dt;
      tk.group.position.z = tk.z;
      if (tk.z > 10) {
        this.releaseToken(i);
        continue;
      }
      if (Math.abs(tk.z) < 1.7 && Math.abs(tk.x - this.x) < 1.15) {
        this.collectToken(i);
      }
    }
  }

  // ------------------------------------------------------------------
  // per-frame visual update
  // ------------------------------------------------------------------
  updateRain(dt, v) {
    const n = this.rainCount;
    if (n <= 0) return;
    const wc = this.weatherCfg;
    const pos = this.rainGeo.attributes.position.array;
    const drops = this.rainDrops;
    const windX = wc.rainWind;
    const L = wc.rainLen + this.boostT * 0.035;
    for (let i = 0; i < n; i++) {
      const i4 = i * 4;
      let x = drops[i4];
      let y = drops[i4 + 1];
      let z = drops[i4 + 2];
      const sp = drops[i4 + 3];
      y -= sp * dt;
      x += windX * dt;
      z += v * 0.45 * dt;
      if (y < 0.05) {
        y = 15 + Math.random() * 8;
        x = (Math.random() - 0.5) * 36;
        z = -30 + Math.random() * 34;
      }
      if (z > 8) z -= 38;
      if (x < -20) x += 20;
      if (x > 20) x -= 20;
      drops[i4] = x;
      drops[i4 + 1] = y;
      drops[i4 + 2] = z;
      const i6 = i * 6;
      pos[i6] = x;
      pos[i6 + 1] = y;
      pos[i6 + 2] = z;
      pos[i6 + 3] = x - windX * L;
      pos[i6 + 4] = y + sp * L;
      pos[i6 + 5] = z - v * 0.45 * L;
    }
    this.rainGeo.attributes.position.needsUpdate = true;
  }

  updateSpray(dt) {
    const pos = this.sprayGeo.attributes.position.array;
    const vel = this.sprayVel;
    const life = this.sprayLife;

    if (this.state === 'playing' && this.weatherCfg.spray > 0.001) {
      const speed01 = clamp((this.speed - 20) / 60, 0, 1);
      this.sprayAcc += dt * (40 + speed01 * 110 + this.boostT * 80) * (0.4 + this.weatherCfg.spray * 2.4);
      let guard = 0;
      while (this.sprayAcc >= 1 && guard < 12) {
        this.sprayAcc -= 1;
        guard++;
        const i = this.sprayCursor;
        this.sprayCursor = (this.sprayCursor + 1) % SPRAY_N;
        const i3 = i * 3;
        pos[i3] = this.x + (Math.random() - 0.5) * 0.34;
        pos[i3 + 1] = 0.18 + Math.random() * 0.15;
        pos[i3 + 2] = 0.86 + Math.random() * 0.15;
        vel[i3] = (Math.random() - 0.5) * 2.2;
        vel[i3 + 1] = 1.4 + Math.random() * 2.4 + speed01 * 1.4;
        vel[i3 + 2] = 2.2 + this.speed * 0.16 + Math.random() * 2.6;
        life[i] = 0.28 + Math.random() * 0.32;
      }
    }

    for (let i = 0; i < SPRAY_N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) {
        pos[i3 + 1] = -100;
        continue;
      }
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      vel[i3 + 1] -= 6.5 * dt;
      if (pos[i3 + 1] < 0.03) {
        pos[i3 + 1] = 0.03;
        vel[i3 + 1] = 0;
      }
    }
    this.sprayGeo.attributes.position.needsUpdate = true;
  }

  updateSpeedLines(dt, v) {
    const pos = this.speedGeo.attributes.position.array;
    const data = this.speedData;
    const L = 2 + this.boostT * 9;
    for (let i = 0; i < SPEEDLINE_N; i++) {
      const i4 = i * 4;
      let z = data[i4 + 2] + v * 2.2 * dt;
      if (z > 6) z = -34 - Math.random() * 10;
      data[i4 + 2] = z;
      const i6 = i * 6;
      const x = data[i4];
      const y = data[i4 + 1];
      pos[i6] = x;
      pos[i6 + 1] = y;
      pos[i6 + 2] = z;
      pos[i6 + 3] = x;
      pos[i6 + 4] = y;
      pos[i6 + 5] = z - L;
    }
    this.speedGeo.attributes.position.needsUpdate = true;
    this.speedMat.opacity = this.boostT * 0.5;
    this.speedLines.visible = this.boostT > 0.02;
  }

  renderFrame(dt) {
    const t = this.time;
    const st = this.state;
    const playing = st === 'playing';

    const boostTarget = this.boosting && playing ? 1 : 0;
    this.boostT += (boostTarget - this.boostT) * Math.min(1, dt * (boostTarget > this.boostT ? 7 : 4));

    // ---- bike pose ----
    let bikeX = this.x;
    let leanTarget = 0;
    if (st === 'menu') {
      bikeX = Math.sin(t * 0.7) * 1.15;
      leanTarget = Math.cos(t * 0.7) * 0.32;
    } else if (playing) {
      const steerSpan = 6.2 * this.bikeSpec.steer;
      leanTarget = clamp(this.vx / steerSpan, -1, 1);
    } else if (st === 'crash' || st === 'gameover') {
      leanTarget = 1;
    }
    const leanRate = st === 'crash' || st === 'gameover' ? 5.5 : 10;
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * leanRate);

    const bike = this.bike;
    bike.group.position.x = bikeX;
    bike.lean.rotation.z = -this.lean * 0.52;
    bike.lean.rotation.y = -this.lean * 0.12;

    // gentle suspension bobbing over road bumps + quick "swap in" pop when changing bike
    const swapK = this.bikeSwapT > 0 ? Math.pow(this.bikeSwapT / 0.4, 2) : 0;
    if (this.bikeSwapT > 0) this.bikeSwapT = Math.max(0, this.bikeSwapT - dt);
    const bob =
      st === 'playing' || st === 'menu'
        ? Math.sin(t * 9) * (0.006 + 0.014 * this.boostT) +
          Math.sin(t * 21.7 + 1.3) * (0.004 + 0.01 * this.boostT) +
          Math.sin(t * 3.1 + 0.4) * 0.004
        : 0;
    bike.chassis.position.y = bob;
    bike.chassis.position.z = swapK * 0.42;
    const swapScale = 1 + swapK * 0.05;
    bike.chassis.scale.setScalar(swapScale);

    const scrollV = playing ? this.speed : st === 'menu' ? 8 : 0;
    if (st !== 'paused' && st !== 'gameover') this.wheelAngle += (scrollV / 0.34) * dt;
    bike.wheelRear.rotation.x = -this.wheelAngle;
    bike.wheelFront.rotation.x = -this.wheelAngle * 0.94;

    // tail light LEDs, glow sprites (tail + exhaust flames) — scale with boost
    bike.tailMat.emissiveIntensity = 2.8 + this.boostT * 3.8;
    const glowBase = st === 'paused' ? 0 : this.boostT;
    for (let i = 0; i < bike.tailGlows.length; i++) {
      const g = bike.tailGlows[i];
      const u = g.userData;
      g.material.opacity = u.opacity + glowBase * 0.15;
      g.scale.set(u.w * (1 + glowBase * 0.35), u.h * (1 + glowBase * 0.3), 1);
    }
    const flick = 1 + Math.sin(t * 43.0) * 0.07 + Math.sin(t * 27.3) * 0.05;
    const flameOn = st === 'paused' ? 0.12 : 0.16 + this.boostT * 0.74;
    const flameScale = 0.42 + this.boostT * 0.98;
    for (let i = 0; i < bike.flames.length; i++) {
      const f = bike.flames[i];
      const u = f.userData;
      f.material.opacity = flameOn * flick;
      f.scale.set(u.w * flameScale * flick, u.h * flameScale * flick, 1);
    }

    this.tailLight.position.set(bikeX, 1.1, 2.1);
    this.frontLight.position.set(bikeX, 1.4, -2.2);
    this.bikeFill.position.set(bikeX + 1.4, 3.3 + bob * 2, 2.6);

    // ---- tokens animation ----
    for (let i = 0; i < this.tokens.length; i++) {
      const tk = this.tokens[i];
      tk.group.rotation.y += dt * 2.4;
      tk.inner.rotation.x += dt * 3.1;
      tk.group.position.y = 1.15 + Math.sin(t * 4 + tk.z * 0.35) * 0.07;
    }

    // ---- nearest lamps → real point lights ----
    let near1 = null;
    let near2 = null;
    for (let i = 0; i < this.lamps.length; i++) {
      const l = this.lamps[i];
      const z = l.group.position.z;
      if (z > 8) continue;
      if (!near1 || z > near1.group.position.z) {
        near2 = near1;
        near1 = l;
      } else if (!near2 || z > near2.group.position.z) {
        near2 = l;
      }
    }
    if (near1) this.lampLightA.position.set(near1.headX, 7.1, near1.group.position.z);
    if (near2) this.lampLightB.position.set(near2.headX, 7.1, near2.group.position.z);

    // ---- camera ----
    const portrait = this.portrait;
    const speed01 = playing ? clamp((this.speed - 24) / 56, 0, 1) : st === 'menu' ? 0.06 : 0;
    const baseFov = portrait ? 74 : 58;
    const targetFov = baseFov + speed01 * 7 + this.boostT * 10;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 5);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    this.shake = Math.max(0, this.shake - dt * 1.8);
    const sh = this.shake * this.shake;
    const nShake = this.boostT * 0.018;
    const sx = (Math.sin(t * 71) * 0.5 + Math.sin(t * 43.3)) * (nShake + sh * 0.5);
    const sy = (Math.sin(t * 67.7 + 1) * 0.5 + Math.sin(t * 39.1)) * (nShake + sh * 0.42);

    const follow = portrait ? 0.78 : 0.5;
    const lookX = bikeX * (portrait ? 0.42 : 0.3);
    const baseY = portrait ? 3.7 : 2.55;
    const baseZ = portrait ? 8.6 : 5.9;
    const lookY = portrait ? 0.7 : 1.05;
    const lookZ = portrait ? -10 : -12;
    let camX = bikeX * follow + sx;
    let camY = baseY + sy - this.boostT * 0.06;
    let camZ = baseZ + this.boostT * 0.45;
    let lookAtX = lookX + sx * 0.4;
    let lookAtY = lookY + sy * 0.3;
    // START screen: slow showcase sway with the bike framed in the free band
    // (portrait: lower half below the title/selectors; landscape: right half)
    if (st === 'menu') {
      if (portrait) {
        camX = bikeX * 0.78 + Math.sin(t * 0.33) * 0.5;
        camY = 2.5 + Math.sin(t * 0.47 + 0.5) * 0.1;
        camZ = 6.4 + Math.cos(t * 0.33) * 0.35;
        lookAtX = bikeX * 0.42;
        lookAtY = 2.0;
      } else {
        const off = -2.2;
        camX = bikeX * 0.5 + off + Math.sin(t * 0.33) * 0.45;
        camY = 2.6 + Math.sin(t * 0.47 + 0.5) * 0.1;
        camZ = 5.9 + Math.cos(t * 0.33) * 0.35;
        lookAtX = bikeX * 0.3 + off;
        lookAtY = 1.15;
      }
    }
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(lookAtX, lookAtY, lookZ);

    // ---- particles / weather ----
    const pdt = st === 'paused' || st === 'gameover' ? 0 : dt;
    if (pdt > 0) {
      this.updateRain(pdt, scrollV);
      this.updateSpray(pdt);
    }
    this.updateSpeedLines(pdt, scrollV);

    // ---- audio ----
    if (this.audio) {
      const eng01 = clamp((this.speed - 24) / 56, 0, 1);
      this.audio.updateEngine(eng01, this.boostT, playing ? 1 : 0);
    }

    this.composer.render();
  }

  _frame(now) {
    requestAnimationFrame(this._tick);
    let dt = (now - this._last) / 1000;
    this._last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.1) dt = 0.1;

    // adaptive resolution
    this._fpsAcc += dt;
    this._fpsFrames++;
    if (this._fpsAcc >= 1.5) {
      const fps = this._fpsFrames / this._fpsAcc;
      this._fpsAcc = 0;
      this._fpsFrames = 0;
      if (fps < 40 && this.pixelRatio > 0.7) {
        this.pixelRatio = Math.max(0.7, this.pixelRatio * 0.82);
        this.resize();
      } else if (fps > 57 && this.pixelRatio < this.dprCap) {
        this.pixelRatio = Math.min(this.dprCap, this.pixelRatio * 1.08);
        this.resize();
      }
    }

    const st = this.state;
    if (st === 'playing') {
      this.acc += dt;
      let iter = 0;
      while (this.acc >= STEP && iter < 6) {
        this.step(STEP);
        this.acc -= STEP;
        iter++;
        if (this.state !== 'playing') break;
      }
      if (iter >= 6) this.acc = 0;
    } else if (st === 'menu') {
      this.time += dt;
      this.advanceWorld(dt, 8);
    } else if (st === 'crash') {
      this.crashT += dt;
      this.time += dt;
      const roll = Math.max(0, 1 - this.crashT * 4);
      if (roll > 0) this.advanceWorld(dt, this.speed * roll * 0.6);
      if (this.crashT >= 0.9 && !this.overShown) {
        this.overShown = true;
        this.state = 'gameover';
        this.onGameOver(this.getStats());
      }
    }

    this.renderFrame(dt);
    this.onFrame(this, dt);
  }
}
