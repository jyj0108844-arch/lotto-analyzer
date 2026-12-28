// Web Audio API 절차적 사운드 — 낮 기능시험장 (엔진 아이들/회전, 출발 차임, 감점 버저, 콘, 합격/불합격)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engine = null;
    this._speechOn = true;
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

  // ---------- 엔진 ----------
  startEngine() {
    if (!this.ready()) return;
    this.stopEngine();
    try {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const f = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.value = 58;
      o2.frequency.value = 29;
      f.type = 'lowpass';
      f.frequency.value = 420;
      f.Q.value = 2.2;
      g.gain.value = 0.0001;
      o1.connect(f);
      o2.connect(f);
      f.connect(g).connect(this.master);
      o1.start();
      o2.start();
      this.engine = { o1, o2, f, g };
      g.gain.linearRampToValueAtTime(0.05, this._now() + 0.25);
    } catch (e) {
      this.engine = null;
    }
  }

  updateEngine(speedKmh, throttle) {
    if (!this.engine || !this.ready()) return;
    const t = this._now();
    const k = Math.max(0, Math.min(1, speedKmh / 12));
    const base = 52 + k * 58 + (throttle ? 10 : 0);
    try {
      this.engine.o1.frequency.setTargetAtTime(base, t, 0.08);
      this.engine.o2.frequency.setTargetAtTime(base * 0.5, t, 0.08);
      this.engine.f.frequency.setTargetAtTime(360 + k * 520 + (throttle ? 180 : 0), t, 0.08);
      this.engine.g.gain.setTargetAtTime(this.muted ? 0.0001 : 0.045 + k * 0.035 + (throttle ? 0.02 : 0), t, 0.1);
    } catch (e) { /* ignore */ }
  }

  stopEngine() {
    if (!this.engine || !this.ready()) { this.engine = null; return; }
    try {
      const { o1, o2, g } = this.engine;
      const t = this._now();
      g.gain.setTargetAtTime(0.0001, t, 0.06);
      o1.stop(t + 0.3);
      o2.stop(t + 0.3);
    } catch (e) { /* ignore */ }
    this.engine = null;
  }

  // ---------- 효과음 ----------
  uiClick() {
    this.tone(660, 0.06, { type: 'triangle', gain: 0.08 });
  }

  chimeStart() {
    this.tone(659.25, 0.16, { type: 'sine', gain: 0.16 });
    this.tone(880, 0.30, { type: 'sine', gain: 0.16, when: 0.17 });
    this.speak('출발하세요.');
  }

  // v3: 시험장 안내방송 차임 (딩동)
  paChime() {
    this.tone(880, 0.18, { type: 'sine', gain: 0.14 });
    this.tone(659.25, 0.34, { type: 'sine', gain: 0.14, when: 0.20 });
  }

  // v3: 코스 진입 안내음
  paTick() {
    this.tone(988, 0.09, { type: 'triangle', gain: 0.10 });
    this.tone(1318.5, 0.14, { type: 'triangle', gain: 0.10, when: 0.11 });
  }

  horn() {
    this.tone(440, 0.22, { type: 'square', gain: 0.07 });
    this.tone(554, 0.22, { type: 'square', gain: 0.06 });
  }

  buzzer() {
    // "삐-" 감점음
    this.tone(233, 0.34, { type: 'square', gain: 0.13, slideTo: 165 });
    this.tone(116, 0.34, { type: 'sawtooth', gain: 0.08, slideTo: 82 });
  }

  coneHit() {
    this.noise(0.14, { gain: 0.22, freq: 700 });
    this.tone(94, 0.16, { type: 'sine', gain: 0.2, slideTo: 60 });
  }

  footThud() {
    this.tone(72, 0.18, { type: 'sine', gain: 0.24, slideTo: 44 });
    this.noise(0.1, { gain: 0.16, freq: 300 });
  }

  finish(pass) {
    if (pass) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.26, { type: 'triangle', gain: 0.15, when: i * 0.13 }));
      this.tone(1318.5, 0.5, { type: 'sine', gain: 0.12, when: 0.55 });
    } else {
      [392, 329.63, 261.63, 196].forEach((f, i) => this.tone(f, 0.32, { type: 'sawtooth', gain: 0.1, when: i * 0.17 }));
    }
  }

  disqualify() {
    this.tone(180, 0.5, { type: 'square', gain: 0.14, slideTo: 80 });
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
