/* 아라의 기타 연습 - 1차 코드 분석: FFT -> 12음 크로마 -> 코드 템플릿 매칭 -> 스무딩 -> BPM/비트 (브라우저 안에서만) */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var C = Ara.Chords || (typeof require !== 'undefined' ? require('./chords.js').Chords : null);

  /* ---------- FFT (radix-2) ---------- */
  var fftCache = {};
  function getFFT(n) {
    if (fftCache[n]) return fftCache[n];
    var levels = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), i;
    for (i = 0; i < n; i++) { var r = 0, x = i; for (var b = 0; b < levels; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
    for (i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    var f = function (re, im) {
      var i, j, k, size, half, step, tr, ti, a, b2;
      for (i = 0; i < n; i++) { j = rev[i]; if (j > i) { tr = re[i]; re[i] = re[j]; re[j] = tr; ti = im[i]; im[i] = im[j]; im[j] = ti; } }
      for (size = 2; size <= n; size <<= 1) {
        half = size >> 1; step = n / size;
        for (i = 0; i < n; i += size) {
          for (j = i, k = 0; j < i + half; j++, k += step) {
            a = j + half;
            tr = re[a] * cos[k] + im[a] * sin[k];
            ti = -re[a] * sin[k] + im[a] * cos[k];
            re[a] = re[j] - tr; im[a] = im[j] - ti;
            re[j] += tr; im[j] += ti;
          }
        }
      }
    };
    fftCache[n] = f;
    return f;
  }
  function hann(n) { var w = new Float64Array(n); for (var i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); return w; }

  /* ---------- 코드 템플릿 ---------- */
  var QUAL_PRIOR = { '': 1.0, 'm': 1.0, '7': 0.92, 'maj7': 0.88, 'm7': 0.92, 'sus4': 0.9, 'sus2': 0.9, 'dim': 0.88, 'add9': 0.88 };
  var QUAL_WEIGHT = { '': [1, 0.85, 0.8], 'm': [1, 0.85, 0.8], '7': [1, 0.85, 0.8, 0.6], 'maj7': [1, 0.85, 0.8, 0.6], 'm7': [1, 0.85, 0.8, 0.6],
    'sus4': [1, 0.8, 0.8], 'sus2': [1, 0.8, 0.8], 'dim': [1, 0.85, 0.8], 'add9': [1, 0.7, 0.85, 0.6] };
  var STATES = [];
  (function () {
    for (var r = 0; r < 12; r++) C.QUALS.forEach(function (q) {
      var v = new Float64Array(12), iv = C.INTERVALS[q], w = QUAL_WEIGHT[q];
      // add9 / sus2 는 인터벌 순서가 (0,2,4,7)처럼 w 순서와 다르므로 따로 지정
      iv.forEach(function (x, k) { v[C.mod12(r + x)] += w[k] || 0.7; });
      var s = 0; for (var i = 0; i < 12; i++) s += v[i] * v[i];
      s = Math.sqrt(s); for (i = 0; i < 12; i++) v[i] /= s;
      STATES.push({ root: r, q: q, name: C.chordName(r, q), tpl: v, prior: QUAL_PRIOR[q] });
    });
  })();
  function cosine(a, b) {
    var s = 0, na = 0, nb = 0;
    for (var i = 0; i < 12; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    return (na > 0 && nb > 0) ? s / Math.sqrt(na * nb) : 0;
  }
  function bestChord(chroma) {
    var best = null, bs = -1;
    for (var i = 0; i < STATES.length; i++) { var s = cosine(chroma, STATES[i].tpl) * STATES[i].prior; if (s > bs) { bs = s; best = STATES[i]; } }
    return { name: best.name, score: bs };
  }
  function similarityTo(chroma, name) {
    var pcs = C.pitchClasses(name), t = new Float64Array(12);
    pcs.forEach(function (p, k) { t[p] += k === 0 ? 1 : 0.85; });
    return cosine(chroma, t);
  }

  /* ---------- 크로마 매퍼 (스펙트럼 bin -> 12음) ---------- */
  function makeChromaMapper(sr, N, fmin, fmax) {
    fmin = fmin || 65; fmax = fmax || 2000;
    var bins = [], pcs = [], wts = [];
    for (var k = 1; k < N / 2; k++) {
      var f = k * sr / N;
      if (f < fmin || f > fmax) continue;
      var midi = 69 + 12 * Math.log2(f / 440), near = Math.round(midi);
      if (Math.abs(midi - near) > 0.42) continue; // 반음 사이 애매한 bin 제외
      bins.push(k); pcs.push(C.mod12(near));
      wts.push(f < 100 ? 0.5 : (f <= 600 ? 1 : (f <= 1500 ? 1 - 0.8 * (f - 600) / 900 : 0.2)));
    }
    return { bins: Int32Array.from(bins), pcs: Uint8Array.from(pcs), wts: Float64Array.from(wts), N: N };
  }
  function chromaFromMag(mag, mapper, out) {
    out = out || new Float64Array(12);
    for (var i = 0; i < 12; i++) out[i] = 0;
    var mx = 0, j;
    for (j = 0; j < mapper.bins.length; j++) { var m = mag[mapper.bins[j]]; if (m > mx) mx = m; }
    if (mx <= 0) return out;
    var thr = mx * 0.06;
    for (j = 0; j < mapper.bins.length; j++) {
      var k = mapper.bins[j], v = mag[k];
      if (v < thr) continue;
      if (v < mag[k - 1] || v < mag[k + 1]) continue; // 피크만
      out[mapper.pcs[j]] += Math.sqrt(v) * mapper.wts[j];
    }
    var s = 0; for (i = 0; i < 12; i++) s += out[i] * out[i];
    s = Math.sqrt(s);
    if (s > 0) for (i = 0; i < 12; i++) out[i] /= s;
    return out;
  }

  /* ---------- 키 추정 (Krumhansl) ---------- */
  var KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  var KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function corr(a, b) {
    var ma = 0, mb = 0, i; for (i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12;
    var s = 0, sa = 0, sb = 0; for (i = 0; i < 12; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) * (a[i] - ma); sb += (b[i] - mb) * (b[i] - mb); }
    return (sa > 0 && sb > 0) ? s / Math.sqrt(sa * sb) : 0;
  }
  function estimateKey(chroma) {
    var best = { s: -2, name: 'C' };
    for (var r = 0; r < 12; r++) {
      var maj = [], min = [];
      for (var i = 0; i < 12; i++) { maj.push(KMAJ[C.mod12(i - r)]); min.push(KMIN[C.mod12(i - r)]); }
      var a = corr(chroma, maj), b = corr(chroma, min);
      if (a > best.s) best = { s: a, name: C.NAMES[r] };
      if (b > best.s) best = { s: b, name: C.NAMES[r] + 'm' };
    }
    return best.name;
  }

  /* ---------- 보조 ---------- */
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function decimate(x, factor) {
    // 앨리어싱 방지: 윈도우드 싱크 저역통과(FIR) 후 factor 간격으로 뽑기
    if (factor <= 1) return Float32Array.from(x);
    var taps = factor * 16 + 1, half = (taps - 1) / 2, h = new Float64Array(taps), fc = 0.45 / factor, sum = 0, k;
    for (k = 0; k < taps; k++) {
      var m = k - half, sinc = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m);
      h[k] = sinc * (0.54 - 0.46 * Math.cos(2 * Math.PI * k / (taps - 1)));
      sum += h[k];
    }
    for (k = 0; k < taps; k++) h[k] /= sum;
    var n = Math.floor((x.length - taps) / factor), y = new Float32Array(Math.max(0, n));
    for (var i = 0; i < n; i++) {
      var o = i * factor, s = 0;
      for (k = 0; k < taps; k++) s += x[o + k] * h[k];
      y[i] = s;
    }
    return y;
  }
  /* ---------- BPM / 비트 ---------- */
  function estimateTempo(y, sr) {
    var N = 1024, hop = 256, fft = getFFT(N), w = hann(N), re = new Float64Array(N), im = new Float64Array(N);
    var frames = Math.floor((y.length - N) / hop);
    if (frames < 50) return { bpm: 90, conf: 0, phase: 0, certain: false };
    var kLo = Math.max(1, Math.floor(80 * N / sr)), kHi = Math.min(N / 2 - 1, Math.floor(3000 * N / sr));
    var prev = new Float64Array(kHi + 1), env = new Float64Array(frames), t, k;
    for (t = 0; t < frames; t++) {
      var o = t * hop;
      for (k = 0; k < N; k++) { re[k] = y[o + k] * w[k]; im[k] = 0; }
      fft(re, im);
      var flux = 0;
      for (k = kLo; k <= kHi; k++) {
        var m = Math.log(1 + 40 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
        var d = m - prev[k]; if (d > 0) flux += d; prev[k] = m;
      }
      env[t] = flux;
    }
    // 지역 평균 빼기
    var sm = new Float64Array(frames), W = Math.round(0.5 * sr / hop), acc = 0;
    for (t = 0; t < frames; t++) {
      var a = Math.max(0, t - W), b = Math.min(frames - 1, t + W), s = 0;
      for (k = a; k <= b; k++) s += env[k];
      sm[t] = Math.max(0, env[t] - s / (b - a + 1));
    }
    var hopSec = hop / sr, energy = 0; for (t = 0; t < frames; t++) energy += sm[t] * sm[t];
    if (energy <= 1e-9) return { bpm: 90, conf: 0, phase: 0, certain: false };
    var lagMin = Math.floor(60 / 190 / hopSec), lagMax = Math.ceil(60 / 55 / hopSec), acf = new Float64Array(lagMax * 2 + 3), lag;
    for (lag = lagMin; lag <= lagMax * 2 + 2; lag++) {
      var s2 = 0, cnt = 0;
      for (t = 0; t + lag < frames; t++) { s2 += sm[t] * sm[t + lag]; cnt++; }
      acf[lag] = cnt > 0 ? s2 / cnt : 0;
    }
    var acf0 = energy / frames, best = -1, bl = 0;
    for (lag = lagMin; lag <= lagMax; lag++) {
      var bpmv = 60 / (lag * hopSec);
      var prior = Math.exp(-0.5 * Math.pow(Math.log2(bpmv / 100) / 0.75, 2));
      var sc = (acf[lag] + 0.5 * acf[lag * 2]) * prior;
      if (sc > best) { best = sc; bl = lag; }
    }
    // 포물선 보간
    var l0 = bl, frac = 0;
    if (bl > lagMin && bl < lagMax) {
      var y1 = acf[bl - 1], y2 = acf[bl], y3 = acf[bl + 1], den = (y1 - 2 * y2 + y3);
      if (Math.abs(den) > 1e-12) frac = 0.5 * (y1 - y3) / den;
    }
    var period = (l0 + frac) * hopSec, bpm = 60 / period;
    var conf = acf[bl] / (acf0 || 1);
    // 위상(첫 박 시각)
    var bestPh = 0, bestV = -1, steps = Math.max(8, Math.round(period / hopSec));
    for (var p = 0; p < steps; p++) {
      var ph = p * period / steps, v = 0, cn = 0;
      for (var tt = ph; tt < frames * hopSec - 0.1; tt += period) { var fi = tt / hopSec, i0 = Math.floor(fi), fr = fi - i0; if (i0 + 1 < frames) { v += sm[i0] * (1 - fr) + sm[i0 + 1] * fr; cn++; } }
      v = cn ? v / cn : 0;
      if (v > bestV) { bestV = v; bestPh = ph; }
    }
    var certain = conf > 0.12;
    if (!certain) return { bpm: 90, conf: conf, phase: 0, certain: false, rawBpm: bpm };
    while (bpm < 70) bpm *= 2; while (bpm > 160) bpm /= 2;
    return { bpm: bpm, conf: conf, phase: bestPh, certain: true, period: 60 / bpm };
  }

  /* ---------- 메인: 샘플 -> 곡 JSON ---------- */
  async function analyzeSamples(x, sr, opts) {
    opts = opts || {};
    var onProgress = opts.onProgress || function () {}, isCancelled = opts.isCancelled || function () { return false; };
    var duration = x.length / sr;
    if (duration < 3) throw new Error('소리가 너무 짧아요 (3초 이상 필요해요).');
    var factor = Math.max(1, Math.round(sr / 11025)), y = decimate(x, factor), sr2 = sr / factor;
    onProgress(0.04);
    await tick();

    var N = 4096, hop = 512, fft = getFFT(N), w = hann(N), re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2 + 1);
    var mapper = makeChromaMapper(sr2, N), T = Math.max(0, Math.floor((y.length - N) / hop) + 1), t, k, i;
    if (T < 10) throw new Error('소리가 너무 짧아요.');
    var chroma = new Array(T), active = new Uint8Array(T), peakE = 0, energies = new Float64Array(T);
    for (t = 0; t < T; t++) {
      var o = t * hop, e = 0;
      for (k = 0; k < N; k++) { var v = y[o + k]; re[k] = v * w[k]; im[k] = 0; e += v * v; }
      energies[t] = Math.sqrt(e / N); if (energies[t] > peakE) peakE = energies[t];
      fft(re, im);
      for (k = 0; k <= N / 2; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      chroma[t] = chromaFromMag(mag, mapper);
      if (t % 40 === 0) {
        onProgress(0.04 + 0.5 * t / T);
        await tick();
        if (isCancelled()) throw new Error('cancelled');
      }
    }
    if (peakE < 0.0015) throw new Error('소리가 거의 안 들려요. 볼륨을 키우거나 다른 파일로 해 보세요.');
    for (t = 0; t < T; t++) active[t] = energies[t] > peakE * 0.04 ? 1 : 0;

    // 프레임별 점수 + 비터비(코드 바뀜 벌점 = 히스테리시스)
    var S = STATES.length, SW = 1.7, V = new Float64Array(S), V2 = new Float64Array(S), back = new Uint8Array(T * S), bestPrev = new Int16Array(T), sc = new Float64Array(S);
    for (t = 0; t < T; t++) {
      var bi = 0, bv = -1e18, j;
      for (j = 0; j < S; j++) sc[j] = active[t] ? cosine(chroma[t], STATES[j].tpl) * STATES[j].prior : 0.2;
      if (t === 0) { for (j = 0; j < S; j++) V2[j] = sc[j]; }
      else {
        for (j = 0; j < S; j++) if (V[j] > bv) { bv = V[j]; bi = j; }
        bestPrev[t] = bi;
        for (j = 0; j < S; j++) {
          var stay = V[j], sw = bv - SW;
          if (stay >= sw) { V2[j] = stay + sc[j]; back[t * S + j] = 0; } else { V2[j] = sw + sc[j]; back[t * S + j] = 1; }
        }
      }
      var tmp = V; V = V2; V2 = tmp;
      if (t % 400 === 0) await tick();
    }
    var cur = 0, cv = -1e18; for (i = 0; i < S; i++) if (V[i] > cv) { cv = V[i]; cur = i; }
    var path = new Int16Array(T);
    for (t = T - 1; t >= 0; t--) { path[t] = cur; if (t > 0 && back[t * S + cur] === 1) cur = bestPrev[t]; }
    onProgress(0.62);
    await tick();
    if (isCancelled()) throw new Error('cancelled');

    // 박자
    var tempo = estimateTempo(y, sr2);
    onProgress(0.9);
    await tick();

    // 구간화
    var frameTime = function (idx) { return (idx * hop + N / 2) / sr2; };
    var segs = [], s0 = 0;
    for (t = 1; t <= T; t++) {
      if (t === T || path[t] !== path[s0]) { segs.push({ st: s0, en: t, state: path[s0] }); s0 = t; }
    }
    // 경계 다듬기: 비터비가 늦게 바꾸는 경향이 있어, 주변 프레임의 유사도 합이 가장 큰 경계로 이동
    for (i = 1; i < segs.length; i++) {
      var sa = STATES[segs[i - 1].state].tpl, sb = STATES[segs[i].state].tpl, f0 = segs[i].st;
      var lo = Math.max(segs[i - 1].st + 1, f0 - 14), hiB = Math.min(segs[i].en - 1, f0 + 6), hiT = Math.min(T - 1, f0 + 10);
      var bestF = f0, bestS = -1e18;
      for (var fb = lo; fb <= hiB; fb++) {
        var ss = 0;
        for (t = lo; t <= hiT; t++) ss += cosine(chroma[t], t < fb ? sa : sb);
        if (ss > bestS + 1e-9) { bestS = ss; bestF = fb; }
      }
      segs[i - 1].en = bestF; segs[i].st = bestF;
    }
    // 시각화(초) 로 변환
    var list = segs.map(function (s, n) {
      return { time: n === 0 ? 0 : (frameTime(s.st) - 0.5 * hop / sr2), end: s.en === T ? duration : (frameTime(s.en) - 0.5 * hop / sr2), name: STATES[s.state].name, st: s.st, en: s.en };
    });
    // 박 격자에 맞추기
    var beat = tempo.certain ? 60 / tempo.bpm : 60 / 90, ph = tempo.certain ? tempo.phase : 0;
    function snap(tt) { var kk = Math.round((tt - ph) / beat); return Math.max(0, ph + kk * beat); }
    list.forEach(function (s, n) { if (n > 0) s.time = snap(s.time); });
    // 너무 짧은 구간 합치기 (최소 지속 시간)
    var minDur = Math.max(1.3, beat * 2);
    function dur(a) { return a.end - a.time; }
    var changed = true, guard = 0;
    while (changed && guard++ < 500) {
      changed = false;
      for (i = 0; i < list.length; i++) {
        list[i].end = i + 1 < list.length ? list[i + 1].time : duration;
      }
      for (i = 0; i < list.length; i++) {
        if (list.length > 1 && dur(list[i]) < minDur) {
          var L = list[i - 1], R = list[i + 1], into;
          if (!L) into = R; else if (!R) into = L; else into = (dur(L) >= dur(R)) ? L : R;
          if (into === L) { /* 이전 코드가 이 구간을 흡수 */ list.splice(i, 1); }
          else { R.time = list[i].time; list.splice(i, 1); }
          changed = true; break;
        }
      }
      // 같은 코드 이어붙이기
      for (i = list.length - 1; i > 0; i--) if (list[i].name === list[i - 1].name) { list.splice(i, 1); changed = true; }
    }
    list[0].time = 0;
    for (i = 0; i < list.length; i++) list[i].end = i + 1 < list.length ? list[i + 1].time : duration;
    // 키 추정
    var kc = new Float64Array(12), total = 0;
    list.forEach(function (s) { C.pitchClasses(s.name).forEach(function (p, q) { kc[p] += (q === 0 ? 1.2 : 1) * (s.end - s.time); }); });
    var key = estimateKey(kc);
    var chords = list.map(function (s) { return { time: Ara.Audio ? Ara.Audio.round3(s.time) : Math.round(s.time * 1000) / 1000, duration: Math.round((s.end - s.time) * 1000) / 1000, chord: s.name, strum: 'DDUUDU' }; });
    var rec = C.recommendCapo(chords, 0, false);
    onProgress(1);
    return {
      title: opts.title || '내 노래', bpm: Math.round(tempo.bpm), key: key, capo: rec.capo, duration: Math.round(duration * 100) / 100, chords: chords,
      _info: { bpmCertain: tempo.certain, bpmConf: tempo.conf, frames: T }
    };
  }

  async function analyzeAudioBuffer(buf, opts) {
    var mono = Ara.Audio.toMono(buf);
    return await analyzeSamples(mono, buf.sampleRate, opts);
  }

  Ara.Analyzer = {
    analyzeSamples: analyzeSamples, analyzeAudioBuffer: analyzeAudioBuffer, estimateTempo: estimateTempo,
    makeChromaMapper: makeChromaMapper, chromaFromMag: chromaFromMag, bestChord: bestChord, similarityTo: similarityTo, estimateKey: estimateKey,
    getFFT: getFFT, cosine: cosine
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Ara;
})(typeof self !== 'undefined' ? self : globalThis);




