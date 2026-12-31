// Web Audio 절차적 사운드 — 외부 음원 없음. 첫 사용자 입력 이후 시작(모바일 자동재생 정책 대응).
export class Sound {
  constructor() {
    this.ctx = null; this.muted = localStorage.getItem('bzm_cliff_mute') === '1';
    this.engineOn = false;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC();
        this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.55; this.master.connect(c.destination);
        // 엔진
        this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
        this.o2 = c.createOscillator(); this.o2.type = 'square';
        this.eLP = c.createBiquadFilter(); this.eLP.type = 'lowpass'; this.eLP.frequency.value = 500;
        this.eG = c.createGain(); this.eG.gain.value = 0;
        const g1 = c.createGain(); g1.gain.value = 0.5; const g2 = c.createGain(); g2.gain.value = 0.22;
        this.o1.connect(g1).connect(this.eLP); this.o2.connect(g2).connect(this.eLP); this.eLP.connect(this.eG).connect(this.master);
        this.o1.start(); this.o2.start();
        // 바람(노이즈)
        const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.wind = c.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
        this.wBP = c.createBiquadFilter(); this.wBP.type = 'bandpass'; this.wBP.frequency.value = 500; this.wBP.Q.value = 0.7;
        this.wG = c.createGain(); this.wG.gain.value = 0;
        this.wind.connect(this.wBP).connect(this.wG).connect(this.master); this.wind.start();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* 오디오 불가 환경은 조용히 무시 */ }
  }
  setMuted(m) {
    this.muted = m; localStorage.setItem('bzm_cliff_mute', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }
  // v: 속도(m/s), boost 0..1, active: 주행 중
  drive(v, boost, active, airborne) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const kmh = v * 3.6, gear = Math.min(6, 1 + Math.floor(kmh / 42)), frac = (kmh % 42) / 42;
    if (this._gear !== undefined && gear !== this._gear && active) this._dipUntil = t + 0.15;   // 변속 시 회전수 dip
    this._gear = gear;
    let f = 44 + gear * 5 + frac * 62 + boost * 20;
    if (airborne) f *= 1.22;
    if (t < (this._dipUntil || 0)) f *= 0.78;
    this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.eLP.frequency.setTargetAtTime(380 + v * 16 + boost * 300, t, 0.08);
    this.eG.gain.setTargetAtTime(active ? (airborne ? 0.06 : 0.1) + boost * 0.05 : 0.0, t, 0.08);
    this.wBP.frequency.setTargetAtTime(320 + v * 14, t, 0.1);
    this.wG.gain.setTargetAtTime(active ? Math.min(0.32, v / 190) : 0.02, t, 0.15);
  }
  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, freq, vol = 0.3, delay = 0) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  }
  sfx(name) {
    switch (name) {
      case 'jump': this.tone(280, 0.18, 'triangle', 0.22, 620); this.tone(110, 0.1, 'sine', 0.25, 60); break;
      case 'land': this.noise(0.14, 400, 0.4); this.tone(90, 0.12, 'sine', 0.3, 50); this.tone(70, 0.24, 'sine', 0.42, 36); break;
      case 'boost': this.tone(120, 0.6, 'sawtooth', 0.16, 1100); this.noise(0.5, 1400, 0.2); this.tone(70, 0.3, 'sine', 0.3, 40); this.tone(420, 0.25, 'square', 0.05, 1800, 0.05); break;
      case 'backfire': this.noise(0.08, 1800, 0.5); this.tone(140, 0.09, 'square', 0.18, 60); this.noise(0.12, 700, 0.35, 0.05); break;
      case 'gate': this.tone(659, 0.12, 'sine', 0.22); this.tone(988, 0.2, 'sine', 0.22, null, 0.07); this.tone(1319, 0.28, 'sine', 0.16, null, 0.14); break;
      case 'near': this.tone(1200, 0.08, 'square', 0.07); break;
      case 'hit': this.noise(0.35, 900, 0.7); this.tone(120, 0.3, 'sawtooth', 0.25, 40); break;
      case 'fall': this.tone(700, 1.2, 'sine', 0.22, 60); break;
      case 'start': this.tone(440, 0.1, 'square', 0.1); this.tone(660, 0.1, 'square', 0.1, null, 0.1); this.tone(880, 0.22, 'square', 0.12, null, 0.2); break;
      case 'record': this.tone(784, 0.14, 'triangle', 0.2); this.tone(1047, 0.14, 'triangle', 0.2, null, 0.12); this.tone(1319, 0.3, 'triangle', 0.22, null, 0.24); break;
      default: break;
    }
  }
}


