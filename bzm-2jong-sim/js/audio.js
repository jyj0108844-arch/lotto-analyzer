// v4: Web Audio API 절차적 사운드 — 아퀼라 300S(V트윈 296cc) 감성의 묵직한 저음 배기음
//   · 아이들 포테토 비트 → RPM 비례 상승 (듀얼 사인/소우투스 + 밴드패스 + 디스토션)
//   · 반클러치 마찰/슬립음, 스로틀 부하음(인테이크 노이즈)
//   · 비 오는 날 빗소리 앰비언스 · 감점 비프 · 합격 팡파레 — 외부 오디오 파일 없음

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engine = null;
    this.rain = null;
    this.rainOn = false;
    this._speechOn = true;
    this._noiseBuf = null;
    this._distCurve = null;
    this.engineMode = 'default';   // 'default'(아퀼라/네이키드/클래식) | 'bobber'(커스텀 바버 45° V트윈)
    this._bobberBuf = null;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        this._buildRain();
        this._applyRain();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) {
      /* audio unavailable */
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    if (this.muted) this.stopSpeech();
  }

  ready() {
    return this.ctx && this.ctx.state !== 'closed';
  }

  _now() {
    return this.ctx.currentTime;
  }

  _getNoiseBuffer(seconds = 2.0) {
    if (this._noiseBuf) return this._noiseBuf;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    // 살짝 핑크빛(저역이 조금 더 있는) 노이즈
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
    this._noiseBuf = buf;
    return buf;
  }

  _getDistortionCurve() {
    if (this._distCurve) return this._distCurve;
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 3.2);
    }
    this._distCurve = curve;
    return curve;
  }

  tone(freq, dur, { type = 'sine', gain = 0.12, when = 0, slideTo = null, attack = 0.005 } = {}) {
    if (!this.ready() || this.muted) return;
    const t0 = this._now() + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  noise(dur, { gain = 0.1, freq = 800, q = 0.8, when = 0, type = 'lowpass' } = {}) {
    if (!this.ready() || this.muted) return;
    const t0 = this._now() + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
  }

  // ======================================================================
  //   v4: V-트윈 296cc 배기음 (아이들 포테토 비트 → RPM 비례 상승)
  // ======================================================================
  // ======================================================================
  //   v4 커스텀 바버: 45° V트윈 "두둥-두둥" 불규칙 말발굽 아이들 (270°/450° 비대칭 펄스)
  //   — 720° 사이클마다 270°(0.375)·450°(0.625) 간격으로 두 번 폭발하는 푸시로드 V트윈 배기음을
  //     절차적으로 버퍼에 렌더해 두고 playbackRate 로 RPM 비례 상승시킨다.
  // ======================================================================
  _getBobberBuffer() {
    if (this._bobberBuf) return this._bobberBuf;
    const sr = this.ctx.sampleRate;
    const baseCycleHz = 7.5;            // 900 rpm = 15 rev/s = 7.5 사이클(720°)/s
    const cycles = 8;
    const len = Math.floor(sr * (cycles / baseCycleHz));
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const cycSec = 1 / baseCycleHz;
    // 펄스 하나의 파형 (dt: 펄스 시작 후 경과 초)
    const pulse = (dt, amp) => {
      if (dt < 0 || dt > 0.16) return 0;
      const e1 = Math.exp(-dt * 30) * amp;         // "둥" 본체 — 빠르게 식는 저음
      const e2 = Math.exp(-dt * 11) * amp * 0.55; // 여운 — 낮게 깔리는 서브
      const thump = Math.sin(Math.PI * 2 * 58 * dt) * e1 + Math.sin(Math.PI * 2 * 34 * dt + 0.4) * e1 * 0.7 + Math.sin(Math.PI * 2 * 87 * dt) * e1 * 0.25;
      const sub = Math.sin(Math.PI * 2 * 29 * dt) * e2;
      const grit = (Math.random() * 2 - 1) * Math.exp(-dt * 120) * amp * 0.55;  // 박힘(배기 "툭")
      return thump + sub + grit;
    };
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const inCycle = t % cycSec;
      // 비대칭 발화 간격: 270° → 450° (0.375 · 0.625 사이클)
      const p1 = inCycle;                          // 사이클 시작(270° 지점) — 강한 "두"
      const p2 = inCycle - cycSec * 0.375;       // 270° 뒤 — 살짝 다른 "둥"
      const p2wrap = p2 < 0 ? p2 + cycSec : p2;   // 이전 사이클의 두 번째 펄스
      let s = pulse(p1, 1.0) + pulse(p2wrap, 0.88);
      // 사이클 사이 저역 쉭소리 (인테이크 / 여운)
      s += (Math.sin(Math.PI * 2 * 7.5 * t) * 0.12 + Math.sin(Math.PI * 2 * 15 * t) * 0.06) * (0.7 + 0.3 * Math.sin(Math.PI * 2 * 3.75 * t));
      // 살짝 거친 오버드라이브
      d[i] = Math.tanh(s * 1.55) * 0.85;
    }
    // 경계 이음매가 튀지 않게 첫·끝 구간 짧게 크로스페이드
    const fade = Math.floor(sr * 0.004);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
    this._bobberBuf = buf;
    return buf;
  }

  startEngine(style = 'default') {
    if (!this.ready()) return;
    this.stopEngine();
    this.engineMode = style === 'bobber' ? 'bobber' : 'default';
    if (this.engineMode === 'bobber') return this._startBobberEngine();
    try {
      const ctx = this.ctx;
      const t = this._now();
      const sub = ctx.createOscillator(); sub.type = 'sine';
      const saw = ctx.createOscillator(); saw.type = 'sawtooth';
      const sq = ctx.createOscillator(); sq.type = 'square';
      const lope = ctx.createOscillator(); lope.type = 'sine';          // 불규칙한 포테토 비트 LFO
      const subG = ctx.createGain(); subG.gain.value = 0.75;
      const sawG = ctx.createGain(); sawG.gain.value = 0.50;
      const sqG = ctx.createGain(); sqG.gain.value = 0.32;
      const pre = ctx.createGain(); pre.gain.value = 0.40;
      const shaper = ctx.createWaveShaper(); shaper.curve = this._getDistortionCurve(); shaper.oversample = '2x';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 1.4;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.9;
      const am = ctx.createGain(); am.gain.value = 0.68;
      const lopeDepth = ctx.createGain(); lopeDepth.gain.value = 0.32;
      const engGain = ctx.createGain(); engGain.gain.value = 0.0001;
      const noiseSrc = ctx.createBufferSource(); noiseSrc.buffer = this._getNoiseBuffer(2.0); noiseSrc.loop = true;
      const noiseGain = ctx.createGain(); noiseGain.gain.value = 0.0001;
      // 아이들 기본 주파수 (rpm 1150 → 2기통 4행정 = 2×rpm/60 ≈ 38Hz)
      sub.frequency.value = 19; saw.frequency.value = 38; sq.frequency.value = 19; lope.frequency.value = 9.5;

      sub.connect(subG).connect(pre);
      saw.connect(sawG).connect(pre);
      sq.connect(sqG).connect(pre);
      pre.connect(shaper).connect(lp).connect(am).connect(engGain).connect(this.master);
      lope.connect(lopeDepth).connect(am.gain);
      noiseSrc.connect(bp).connect(noiseGain).connect(am);

      sub.start(t); saw.start(t); sq.start(t); lope.start(t); noiseSrc.start(t);
      engGain.gain.setValueAtTime(0.0001, t);
      engGain.gain.linearRampToValueAtTime(0.05, t + 0.22);

      // 반클러치 마찰/슬립 사운드 (노이즈 밴드패스 + 살짝 울리는 클러치 디스크)
      const clNoise = ctx.createBufferSource(); clNoise.buffer = this._getNoiseBuffer(2.0); clNoise.loop = true;
      const clBp = ctx.createBiquadFilter(); clBp.type = 'bandpass'; clBp.frequency.value = 1750; clBp.Q.value = 2.6;
      const clGain = ctx.createGain(); clGain.gain.value = 0.0001;
      const clRing = ctx.createOscillator(); clRing.type = 'triangle'; clRing.frequency.value = 540;
      const clRingG = ctx.createGain(); clRingG.gain.value = 0.0001;
      clNoise.connect(clBp).connect(clGain).connect(this.master);
      clRing.connect(clRingG).connect(this.master);
      clNoise.start(t); clRing.start(t);

      this.engine = { kind: 'default', sub, saw, sq, lope, lp, am, lopeDepth, engGain, noiseGain, clGain, clRing, clRingG };
    } catch (e) {
      this.engine = null;
    }
  }

  _startBobberEngine() {
    try {
      const ctx = this.ctx;
      const t = this._now();
      const src = ctx.createBufferSource(); src.buffer = this._getBobberBuffer(); src.loop = true;
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 15;
      const subG = ctx.createGain(); subG.gain.value = 0.28;
      const pre = ctx.createGain(); pre.gain.value = 0.85;
      const shaper = ctx.createWaveShaper(); shaper.curve = this._getDistortionCurve(); shaper.oversample = '2x';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 1.9;
      const am = ctx.createGain(); am.gain.value = 0.86;
      const lope = ctx.createOscillator(); lope.type = 'sine'; lope.frequency.value = 15;   // 두둥 리듬 언둴레이션
      const lopeDepth = ctx.createGain(); lopeDepth.gain.value = 0.14;
      const engGain = ctx.createGain(); engGain.gain.value = 0.0001;
      const noiseSrc = ctx.createBufferSource(); noiseSrc.buffer = this._getNoiseBuffer(2.0); noiseSrc.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 260; bp.Q.value = 0.7;
      const noiseGain = ctx.createGain(); noiseGain.gain.value = 0.0001;
      src.connect(pre);
      sub.connect(subG).connect(pre);
      pre.connect(shaper).connect(lp).connect(am).connect(engGain).connect(this.master);
      lope.connect(lopeDepth).connect(am.gain);
      noiseSrc.connect(bp).connect(noiseGain).connect(am);
      src.start(t); sub.start(t); lope.start(t); noiseSrc.start(t);
      engGain.gain.setValueAtTime(0.0001, t);
      engGain.gain.linearRampToValueAtTime(0.065, t + 0.22);
      // 반클러치 마찰/슬립
      const clNoise = ctx.createBufferSource(); clNoise.buffer = this._getNoiseBuffer(2.0); clNoise.loop = true;
      const clBp = ctx.createBiquadFilter(); clBp.type = 'bandpass'; clBp.frequency.value = 1650; clBp.Q.value = 2.4;
      const clGain = ctx.createGain(); clGain.gain.value = 0.0001;
      const clRing = ctx.createOscillator(); clRing.type = 'triangle'; clRing.frequency.value = 500;
      const clRingG = ctx.createGain(); clRingG.gain.value = 0.0001;
      clNoise.connect(clBp).connect(clGain).connect(this.master);
      clRing.connect(clRingG).connect(this.master);
      clNoise.start(t); clRing.start(t);
      this.engine = { kind: 'bobber', src, sub, lope, lp, am, engGain, noiseGain, clGain, clRing, clRingG };
    } catch (e) {
      this.engine = null;
    }
  }

  updateEngine(speedKmh, throttle, opts = {}) {
    if (!this.engine || !this.ready()) return;
    const t = this._now();
    const k = clamp(speedKmh / 12, 0, 1);
    const clutch = !!opts.clutch;
    if (this.engine.kind === 'bobber') {
      // 커스텀 바버 — 900rpm 아이들 "두둥-두둥" → 고RPM에서는 난폭한 저음 포효
      const rpm = 900 + k * 3600 + (throttle ? 260 : 0) + (clutch && speedKmh < 2 ? 90 : 0);
      const rate = rpm / 900;
      try {
        this.engine.src.playbackRate.setTargetAtTime(rate, t, 0.09);
        this.engine.sub.frequency.setTargetAtTime(15 * rate, t, 0.09);
        this.engine.lope.frequency.setTargetAtTime(15 * rate * 0.5, t, 0.09);
        this.engine.lp.frequency.setTargetAtTime(430 + k * 1100 + (throttle ? 320 : 0), t, 0.08);
        this.engine.engGain.gain.setTargetAtTime(0.062 + k * 0.05 + (throttle ? 0.03 : 0), t, 0.09);
        this.engine.noiseGain.gain.setTargetAtTime(0.016 + k * 0.04 + (throttle ? 0.022 : 0), t, 0.09);
      } catch (e) { /* ignore */ }
      return;
    }
    const rpm = 1150 + k * 4300 + (throttle ? 320 : 0) + (clutch && speedKmh < 2 ? 140 : 0);
    const f = rpm / 30;   // 2기통 4행정 — 1회전에 2번 폭발
    try {
      this.engine.saw.frequency.setTargetAtTime(f, t, 0.07);
      this.engine.sq.frequency.setTargetAtTime(f * 0.5, t, 0.07);
      this.engine.sub.frequency.setTargetAtTime(f * 0.5, t, 0.07);
      this.engine.lope.frequency.setTargetAtTime(f * 0.25, t, 0.07);
      this.engine.lopeDepth.gain.setTargetAtTime(0.22 + (1 - k) * 0.16, t, 0.1);
      this.engine.lp.frequency.setTargetAtTime(330 + k * 1500 + (throttle ? 420 : 0), t, 0.08);
      this.engine.engGain.gain.setTargetAtTime(0.048 + k * 0.05 + (throttle ? 0.022 : 0), t, 0.09);
      this.engine.noiseGain.gain.setTargetAtTime(0.018 + k * 0.045 + (throttle ? 0.02 : 0), t, 0.09);
    } catch (e) { /* ignore */ }
  }

  setClutchSlip(v) {
    if (!this.engine || !this.ready()) return;
    const t = this._now();
    const s = clamp(v, 0, 1);
    try {
      this.engine.clGain.gain.setTargetAtTime(s * 0.085, t, 0.05);
      this.engine.clRingG.gain.setTargetAtTime(s * 0.018, t, 0.06);
    } catch (e) { /* ignore */ }
  }

  stopEngine() {
    if (!this.engine || !this.ready()) { this.engine = null; return; }
    try {
      const e = this.engine;
      const t = this._now();
      e.engGain.gain.setTargetAtTime(0.0001, t, 0.05);
      e.clGain.gain.setTargetAtTime(0.0001, t, 0.05);
      e.clRingG.gain.setTargetAtTime(0.0001, t, 0.05);
      const oscs = e.kind === 'bobber' ? [e.src, e.sub, e.lope, e.clRing] : [e.sub, e.saw, e.sq, e.lope, e.clRing];
      for (const n of oscs) { try { n.stop(t + 0.28); } catch (er) { /* */ } }
    } catch (e) { /* ignore */ }
    this.engine = null;
  }

  // ======================================================================
  //   v4: 비 오는 날 빗소리 앰비언스
  // ======================================================================
  _buildRain() {
    if (this.rain || !this.ready()) return;
    try {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(2.0);
      src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 520;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.4;
      const g = ctx.createGain(); g.gain.value = 0.0001;
      // 낮은 빗소리 럼블 한 겹
      const rumble = ctx.createBiquadFilter(); rumble.type = 'lowpass'; rumble.frequency.value = 220;
      const rg = ctx.createGain(); rg.gain.value = 0.0001;
      src.connect(hp).connect(lp).connect(g).connect(this.master);
      src.connect(rumble).connect(rg).connect(this.master);
      src.start(ctx.currentTime);
      this.rain = { src, g, rg };
    } catch (e) {
      this.rain = null;
    }
  }

  _applyRain() {
    if (!this.rain || !this.ready()) return;
    const t = this._now();
    try {
      this.rain.g.gain.setTargetAtTime(this.rainOn ? 0.06 : 0.0001, t, 0.6);
      this.rain.rg.gain.setTargetAtTime(this.rainOn ? 0.05 : 0.0001, t, 0.6);
    } catch (e) { /* ignore */ }
  }

  setRain(on) {
    this.rainOn = !!on;
    if (!this.rain) this._buildRain();
    this._applyRain();
  }

  // ======================================================================
  //   효과음
  // ======================================================================
  uiClick() {
    this.tone(720, 0.055, { type: 'triangle', gain: 0.075 });
  }

  chimeStart() {
    this.tone(659.25, 0.16, { type: 'sine', gain: 0.16 });
    this.tone(880, 0.30, { type: 'sine', gain: 0.16, when: 0.17 });
    this.speak('출발하세요.');
  }

  // 시험장 안내방송 차임 (딩동)
  paChime() {
    this.tone(880, 0.18, { type: 'sine', gain: 0.14 });
    this.tone(659.25, 0.34, { type: 'sine', gain: 0.14, when: 0.20 });
  }

  // 코스 진입 안내음
  paTick() {
    this.tone(988, 0.09, { type: 'triangle', gain: 0.10 });
    this.tone(1318.5, 0.14, { type: 'triangle', gain: 0.10, when: 0.11 });
  }

  horn() {
    this.tone(440, 0.22, { type: 'square', gain: 0.07 });
    this.tone(554, 0.22, { type: 'square', gain: 0.06 });
  }

  // v4: 감점 비프 — 날카로운 2단 "삐-빅"
  buzzer() {
    this.tone(255, 0.13, { type: 'square', gain: 0.14, slideTo: 215 });
    this.tone(128, 0.13, { type: 'sawtooth', gain: 0.09, slideTo: 108 });
    this.tone(190, 0.26, { type: 'square', gain: 0.13, when: 0.15, slideTo: 150 });
    this.tone(95, 0.30, { type: 'sawtooth', gain: 0.09, when: 0.15, slideTo: 78 });
    this.noise(0.04, { gain: 0.05, freq: 1800, when: 0.01 });
  }

  coneHit() {
    this.noise(0.14, { gain: 0.22, freq: 700 });
    this.tone(94, 0.16, { type: 'sine', gain: 0.2, slideTo: 60 });
  }

  footThud() {
    this.tone(72, 0.18, { type: 'sine', gain: 0.24, slideTo: 44 });
    this.noise(0.1, { gain: 0.16, freq: 300 });
  }

  // v4: 합격 팡파레 (아르페지오 + 3화음 + 반짝임) / 불합격 (내려가는 톤)
  finish(pass) {
    if (pass) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', gain: 0.15, when: i * 0.11 }));
      [523.25, 659.25, 783.99].forEach((f) => this.tone(f, 0.85, { type: 'sine', gain: 0.085, when: 0.5, attack: 0.02 }));
      this.tone(1046.5, 0.9, { type: 'sine', gain: 0.07, when: 0.5, attack: 0.02 });
      this.tone(1318.5, 0.30, { type: 'sine', gain: 0.11, when: 0.62 });
      this.tone(1568.0, 0.36, { type: 'sine', gain: 0.10, when: 0.74 });
      this.tone(2093.0, 0.5, { type: 'sine', gain: 0.07, when: 0.86 });
    } else {
      [392, 329.63, 261.63, 196].forEach((f, i) => this.tone(f, 0.32, { type: 'sawtooth', gain: 0.1, when: i * 0.17 }));
      this.tone(110, 0.5, { type: 'sine', gain: 0.1, when: 0.68, slideTo: 82 });
    }
  }

  disqualify() {
    this.tone(200, 0.28, { type: 'square', gain: 0.14, slideTo: 150 });
    this.tone(150, 0.5, { type: 'square', gain: 0.14, when: 0.3, slideTo: 70 });
    this.noise(0.16, { gain: 0.1, freq: 220, when: 0.3 });
  }

  // ---------- 음성(지원되는 브라우저에서만) ----------
  speak(text, when = 0) {
    if (!this._speechOn || this.muted) return;
    try {
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
      const go = () => {
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'ko-KR';
          u.rate = 1.05;
          u.pitch = 1.0;
          u.volume = 1.0;
          const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
          const ko = voices.find((v) => /ko/i.test(v.lang));
          if (ko) u.voice = ko;
          window.speechSynthesis.speak(u);
        } catch (e) { /* ignore */ }
      };
      if (when > 0) setTimeout(go, when * 1000);
      else go();
    } catch (e) { /* ignore */ }
  }

  stopSpeech() {
    try {
      if ('speechSynthesis' in window && window.speechSynthesis.cancel) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
  }
}
