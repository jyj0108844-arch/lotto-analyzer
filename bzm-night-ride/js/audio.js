// Procedural Web Audio sound engine — zero audio files.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.nodes = null;
    this.noiseBuf = null;
    this.muted = false;
    this.scene = 'menu';
    this.rainSound = 0; // 0 = dry clear night, 1 = full storm (from weather preset)
    this.enginePitch = 1;
    this.rumble = 1;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try {
      ctx = new AC();
    } catch (e) {
      return;
    }
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.85;
    master.connect(ctx.destination);
    this.master = master;

    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    const makeNoise = () => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      return s;
    };

    // ---- engine ----
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 320;
    engFilter.Q.value = 1.2;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 48;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 96;
    osc2.detune.value = 6;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;
    osc1.connect(engFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(engFilter);
    const rumble = makeNoise();
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 160;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.6;
    rumble.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(engGain);
    engFilter.connect(engGain);
    engGain.connect(master);
    osc1.start();
    osc2.start();
    rumble.start();

    // ---- rain ----
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    const rainSrc = makeNoise();
    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 900;
    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass';
    rainBP.frequency.value = 2400;
    rainBP.Q.value = 0.35;
    const rainHPGain = ctx.createGain();
    rainHPGain.gain.value = 0.5;
    rainSrc.connect(rainHP);
    rainHP.connect(rainHPGain);
    rainHPGain.connect(rainBP);
    rainBP.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();
    const washSrc = makeNoise();
    const washFilter = ctx.createBiquadFilter();
    washFilter.type = 'lowpass';
    washFilter.frequency.value = 420;
    const washGain = ctx.createGain();
    washGain.gain.value = 0.35;
    washSrc.connect(washFilter);
    washFilter.connect(washGain);
    washGain.connect(rainGain);
    washSrc.start();

    // ---- nitro wind ----
    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0;
    const nitroSrc = makeNoise();
    const nitroBP = ctx.createBiquadFilter();
    nitroBP.type = 'bandpass';
    nitroBP.frequency.value = 900;
    nitroBP.Q.value = 1.1;
    nitroSrc.connect(nitroBP);
    nitroBP.connect(nitroGain);
    nitroGain.connect(master);
    nitroSrc.start();

    this.nodes = { engGain, engFilter, osc1, osc2, rumbleGain, rainGain, nitroGain, nitroBP };
    this.setScene(this.scene, true);
    this._applyBikeTone(true);
  }

  setWeather(id, rainSound) {
    this.weather = id;
    this.rainSound = typeof rainSound === 'number' ? rainSound : id === 'storm' ? 1 : id === 'drizzle' ? 0.4 : 0;
    if (this.ctx && this.nodes) this.setScene(this.scene);
  }

  setBike(pitch = 1, rumble = 1) {
    this.enginePitch = pitch;
    this.rumble = rumble;
    this._applyBikeTone(false);
  }

  _applyBikeTone(immediate) {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    const tc = immediate ? 0.001 : 0.05;
    this.nodes.rumbleGain.gain.setTargetAtTime(0.6 * this.rumble, t, tc);
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
  }

  setScene(scene, immediate = false) {
    this.scene = scene;
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    const tc = immediate ? 0.001 : 0.25;
    const sceneBase =
      scene === 'playing' ? 0.085 : scene === 'menu' ? 0.05 : scene === 'paused' ? 0.025 : 0.055;
    const rainTarget = sceneBase * this.rainSound;
    this.nodes.rainGain.gain.setTargetAtTime(rainTarget, t, tc);
  }

  updateEngine(speed01, boost01, active) {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    const n = this.nodes;
    const on = active > 0.5 && this.scene === 'playing';
    const pitch = this.enginePitch;
    const f = (44 + speed01 * 74 + boost01 * 22) * pitch;
    n.osc1.frequency.setTargetAtTime(f, t, 0.06);
    n.osc2.frequency.setTargetAtTime(f * 2.01, t, 0.06);
    n.engFilter.frequency.setTargetAtTime((280 + speed01 * 900 + boost01 * 650) * pitch, t, 0.08);
    n.engGain.gain.setTargetAtTime(on ? 0.075 + speed01 * 0.045 + boost01 * 0.02 : 0, t, 0.08);
    n.nitroGain.gain.setTargetAtTime(on ? boost01 * 0.085 : 0, t, 0.07);
    n.nitroBP.frequency.setTargetAtTime(800 + boost01 * 1900, t, 0.1);
  }

  chime(combo) {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = scale[(Math.max(1, combo) - 1) % scale.length];
    const f = 587.33 * Math.pow(2, semi / 12);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.25);

    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = 'triangle';
    o2.frequency.value = f * 2;
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(0.055, t + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o2.connect(g2);
    g2.connect(this.master);
    o2.start(t);
    o2.stop(t + 0.18);
  }

  crash() {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2400, t);
    f.frequency.exponentialRampToValueAtTime(320, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.6);

    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.5);
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    o.connect(og);
    og.connect(this.master);
    o.start(t);
    o.stop(t + 0.6);
  }

  thud() {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    og.gain.setValueAtTime(0.3, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(og);
    og.connect(this.master);
    o.start(t);
    o.stop(t + 0.25);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1400;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.2);
  }

  click() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(920, t);
    o.frequency.exponentialRampToValueAtTime(640, t + 0.05);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.09);
  }
}
