/* 아라의 기타 연습 - 데모 곡 합성(Karplus-Strong 기타), WAV 변환, 재생 보조 (외부 오디오 파일 0개) */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var C = Ara.Chords || (typeof require !== 'undefined' ? require('./chords.js').Chords : null);

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- 데모 곡 데이터 (bpm, 코드 진행, 스트럼 패턴) ---------- */
  var DEMOS = [
    { id: 'demo1', title: '데모 1 · C - G - Am - F', short: 'C-G-Am-F', bpm: 76, prog: ['C', 'G', 'Am', 'F'], barsPerChord: 1, loops: 5, strum: 'DDUUDU', key: 'C' },
    { id: 'demo2', title: '데모 2 · G - D - Em - C', short: 'G-D-Em-C', bpm: 100, prog: ['G', 'D', 'Em', 'C'], barsPerChord: 1, loops: 7, strum: 'D-DU-UDU', key: 'G' },
    { id: 'demo3', title: '데모 3 · G - B7 - Em - C', short: 'G-B7-Em-C', bpm: 112, prog: ['G', 'B7', 'Em', 'C'], barsPerChord: 1, loops: 8, strum: 'D-DUDUDU', key: 'G' }
  ];
  function buildDemoSong(d) {
    var bar = 240 / d.bpm, chords = [], t = 0;
    for (var l = 0; l < d.loops; l++) d.prog.forEach(function (c) {
      var dur = bar * d.barsPerChord;
      chords.push({ time: round3(t), duration: round3(dur), chord: c, strum: d.strum });
      t += dur;
    });
    return { title: d.title, bpm: d.bpm, key: d.key, capo: 0, duration: round3(t), chords: chords, demo: d.id };
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  /* ---------- Karplus-Strong 기타 ---------- */
  function ksNote(out, start, freq, amp, sr, dur, rnd) {
    var N = Math.max(2, Math.round(sr / freq)), ring = new Float32Array(N), i, prev = 0;
    for (i = 0; i < N; i++) { var v = rnd() * 2 - 1; prev = prev * 0.45 + v * 0.55; ring[i] = prev; }
    var halfLife = 0.9 + 0.5 * Math.min(1, 200 / freq);
    var d = Math.pow(0.5, N / (sr * halfLife));
    var total = Math.min(out.length - start, Math.floor(dur * sr)), idx = 0;
    var fade = Math.floor(0.03 * sr);
    for (i = 0; i < total; i++) {
      var cur = ring[idx], nx = ring[idx + 1 === N ? 0 : idx + 1];
      ring[idx] = d * 0.5 * (cur + nx);
      var g = 1;
      if (i > total - fade) g = (total - i) / fade;
      out[start + i] += cur * amp * g;
      idx = idx + 1 === N ? 0 : idx + 1;
    }
  }
  function renderSong(song, sr) {
    sr = sr || 22050;
    var len = Math.ceil((song.duration + 1.6) * sr), out = new Float32Array(len), rnd = mulberry32(1234);
    var events = C.strumEvents(song.chords, song.bpm);
    events.forEach(function (ev) {
      var seg = song.chords[ev.seg];
      var entry = C.getChord(seg.chord, false);
      if (!entry) return;
      var notes = C.midiNotes(entry);
      if (ev.kind === 'U') notes = notes.filter(function (n) { return n.str >= 2; });
      var order = ev.kind === 'U' ? notes.slice().reverse() : notes;
      var accent = ev.onBeat ? 1.0 : 0.72;
      if (ev.kind === 'U') accent *= 0.8;
      order.forEach(function (n, k) {
        var f = 440 * Math.pow(2, (n.midi - 69) / 12);
        var st = Math.floor((ev.t + k * 0.011) * sr);
        var segEnd = seg.time + seg.duration;
        ksNote(out, st, f, 0.16 * accent, sr, Math.max(0.12, Math.min(1.5, segEnd - ev.t + 0.03)), rnd);
      });
    });
    var peak = 0, i;
    for (i = 0; i < len; i++) { var a = Math.abs(out[i]); if (a > peak) peak = a; }
    var g = peak > 0 ? 0.85 / peak : 1;
    for (i = 0; i < len; i++) out[i] = Math.tanh(out[i] * g * 1.1);
    return { samples: out, sampleRate: sr };
  }

  /* ---------- WAV 인코더 ---------- */
  function encodeWavBytes(samples, sr) {
    var n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), i;
    function str(o, s) { for (var k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) { var s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
    return new Uint8Array(buf);
  }
  function wavBlob(samples, sr) { return new Blob([encodeWavBytes(samples, sr)], { type: 'audio/wav' }); }

  /* 디코드된 AudioBuffer -> 모노 Float32Array */
  function toMono(audioBuffer) {
    var ch = audioBuffer.numberOfChannels, n = audioBuffer.length, out = new Float32Array(n), c, i;
    for (c = 0; c < ch; c++) {
      var d = audioBuffer.getChannelData(c);
      for (i = 0; i < n; i++) out[i] += d[i] / ch;
    }
    return out;
  }
  async function decodeArrayBuffer(ab) {
    var Ctx = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var ctx = new Ctx(1, 1, 44100);
    return await new Promise(function (res, rej) {
      var p = ctx.decodeAudioData(ab, res, rej);
      if (p && p.catch) p.catch(rej);
    });
  }

  Ara.Audio = { DEMOS: DEMOS, buildDemoSong: buildDemoSong, renderSong: renderSong, encodeWavBytes: encodeWavBytes, wavBlob: wavBlob, toMono: toMono, decodeArrayBuffer: decodeArrayBuffer, mulberry32: mulberry32, round3: round3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Ara;
})(typeof self !== 'undefined' ? self : globalThis);

