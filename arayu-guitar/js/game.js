/* 아라의 기타 연습 - 리듬 게임 모드: 점수/콤보/판정 + 마이크 실시간 크로마 판정 */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};
  var C = Ara.Chords, AN = Ara.Analyzer;

  var G = {
    on: false, micOn: false, micError: '',
    score: 0, combo: 0, maxCombo: 0, counts: { PERFECT: 0, GOOD: 0, MISS: 0 },
    notes: [], rate: 1, lastT: 0,
    last: null, effects: [], onJudge: null, onChange: null,
    PERFECT_SEC: 0.10, GOOD_SEC: 0.22
  };

  /* 노트: 보이는(약식·전조·카포 반영된) 코드의 다운 스트로크. soundName = 실제 나는 소리 코드 */
  G.setNotes = function (events, segs) {
    var hasD = events.some(function (e) { return e.kind === 'D'; });
    G.notes = events.filter(function (e) { return hasD ? e.kind === 'D' : true; }).map(function (e) {
      return { t: e.t, seg: e.seg, sound: segs[e.seg] ? segs[e.seg].sound : '', judged: null, at: 0 };
    });
    G.resetPointer();
  };
  G.resetPointer = function () { G.pointer = 0; };
  G.reset = function () {
    G.score = 0; G.combo = 0; G.maxCombo = 0; G.counts = { PERFECT: 0, GOOD: 0, MISS: 0 }; G.last = null; G.effects = [];
    G.notes.forEach(function (n) { n.judged = null; });
    G.pointer = 0;
    if (G.onChange) G.onChange();
  };
  G.syncTo = function (t) { // 시크/반복 점프 시: 이후 노트만 대기 상태
    G.notes.forEach(function (n) { if (n.t >= t - 0.05) n.judged = null; });
    G.pointer = 0;
    while (G.pointer < G.notes.length && G.notes[G.pointer].t < t - 0.05) G.pointer++;
  };

  function register(res, note, t) {
    note.judged = res; note.at = t;
    G.counts[res]++;
    if (res === 'MISS') G.combo = 0;
    else {
      G.combo++;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.score += (res === 'PERFECT' ? 300 : 100) + Math.floor(G.combo / 10) * 10;
    }
    G.last = { res: res, at: Date.now(), combo: G.combo, t: note.t };
    if (res !== 'MISS') G.effects.push({ t: note.t, res: res, born: Date.now() });
    if (G.onJudge) G.onJudge(G.last);
    if (G.onChange) G.onChange();
  }

  /* 매 프레임: 지나간 노트는 MISS */
  G.update = function (t, rate) {
    if (!G.on) return;
    G.rate = rate || 1;
    var late = (G.GOOD_SEC * G.rate) + 0.02;
    while (G.pointer < G.notes.length && G.notes[G.pointer].t < t - late) {
      var n = G.notes[G.pointer];
      if (!n.judged) register('MISS', n, t);
      G.pointer++;
    }
    var now = Date.now();
    G.effects = G.effects.filter(function (e) { return now - e.born < 700; });
  };

  /* 탭(키보드/버튼) 또는 마이크 온셋: t = 지금 노래 시간, sim = 코드 일치도(마이크일 때만, 없으면 null) */
  G.hit = function (t, sim) {
    if (!G.on) return null;
    var best = null, bd = 1e9, i;
    var from = Math.max(0, G.pointer - 3);
    for (i = from; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (n.t > t + G.GOOD_SEC * G.rate + 0.05) break;
      if (n.judged) continue;
      var d = Math.abs(n.t - t);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) return null;
    var dr = bd / (G.rate || 1), res;
    if (dr <= G.PERFECT_SEC) res = 'PERFECT';
    else if (dr <= G.GOOD_SEC) res = 'GOOD';
    else return null;
    if (sim !== null && sim !== undefined) {
      if (sim < 0.3) { G.last = { res: 'WRONG', at: Date.now(), combo: G.combo, t: best.t }; if (G.onJudge) G.onJudge(G.last); return 'WRONG'; }
      if (sim < 0.5 && res === 'PERFECT') res = 'GOOD';
    }
    register(res, best, t);
    return res;
  };

  G.accuracy = function () {
    var tot = G.counts.PERFECT + G.counts.GOOD + G.counts.MISS;
    return tot ? (G.counts.PERFECT + 0.6 * G.counts.GOOD) / tot : 0;
  };
  G.grade = function () {
    var a = G.accuracy();
    return a >= 0.92 ? 'S' : a >= 0.8 ? 'A' : a >= 0.6 ? 'B' : 'C';
  };

  /* ---------- 마이크 실시간 판정 ---------- */
  var mic = { stream: null, ctx: null, an: null, td: null, fd: null, mapper: null, avg: 0, lastOnset: 0, raf: 0, getTime: null };
  G.micLatency = 0.07;
  G.lastSim = null;

  G.enableMic = async function (getTime) {
    G.micError = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      G.micError = '이 브라우저에서는 마이크를 쓸 수 없어요. 키보드(Enter 또는 J)나 큰 "치기" 버튼으로 박자 게임을 해요.';
      return false;
    }
    if (root.location && root.location.protocol === 'file:') {
      G.micError = '마이크는 "실행하기.bat"으로 열어야 쓸 수 있어요. 지금은 키보드(Enter 또는 J)·"치기" 버튼으로 해요.';
      return false;
    }
    try {
      mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      G.micError = (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'))
        ? '마이크 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠에서 마이크를 "허용"으로 바꾸면 기타 소리로 판정할 수 있어요. 지금은 박자 타이밍(Enter/J 키·치기 버튼)으로 해요.'
        : '마이크를 찾을 수 없어요. 연결을 확인해 주세요. 지금은 박자 타이밍(Enter/J 키·치기 버튼)으로 해요.';
      return false;
    }
    var Ctx = root.AudioContext || root.webkitAudioContext;
    mic.ctx = new Ctx();
    var src = mic.ctx.createMediaStreamSource(mic.stream);
    mic.an = mic.ctx.createAnalyser(); mic.an.fftSize = 8192; mic.an.smoothingTimeConstant = 0;
    src.connect(mic.an);
    mic.td = new Float32Array(2048); mic.fd = new Float32Array(mic.an.frequencyBinCount); mic.mag = new Float64Array(mic.an.frequencyBinCount);
    mic.mapper = AN.makeChromaMapper(mic.ctx.sampleRate, mic.an.fftSize);
    mic.getTime = getTime; mic.avg = 0; mic.lastOnset = 0;
    G.micOn = true;
    var loop = function () {
      if (!G.micOn) return;
      mic.raf = requestAnimationFrame(loop);
      mic.an.getFloatTimeDomainData(mic.td);
      var s = 0, i;
      for (i = 0; i < mic.td.length; i++) s += mic.td[i] * mic.td[i];
      var rms = Math.sqrt(s / mic.td.length);
      G.level = rms;
      var now = performance.now();
      if (G.on && rms > 0.02 && rms > mic.avg * 1.9 + 0.01 && now - mic.lastOnset > 120) {
        mic.lastOnset = now;
        mic.an.getFloatFrequencyData(mic.fd);
        for (i = 0; i < mic.fd.length; i++) mic.mag[i] = Math.pow(10, mic.fd[i] / 20);
        var ch = AN.chromaFromMag(mic.mag, mic.mapper);
        var t = mic.getTime() - G.micLatency * (G.rate || 1);
        var nearest = null, bd = 1e9;
        for (i = Math.max(0, G.pointer - 3); i < G.notes.length; i++) {
          var n = G.notes[i];
          if (n.t > t + 0.5) break;
          if (n.judged) continue;
          var d = Math.abs(n.t - t); if (d < bd) { bd = d; nearest = n; }
        }
        var sim = nearest ? AN.similarityTo(ch, nearest.sound) : null;
        G.lastSim = sim;
        G.hit(t, sim);
      }
      mic.avg = mic.avg * 0.92 + rms * 0.08;
    };
    loop();
    return true;
  };
  G.disableMic = function () {
    G.micOn = false;
    if (mic.raf) cancelAnimationFrame(mic.raf);
    if (mic.stream) mic.stream.getTracks().forEach(function (t) { t.stop(); });
    if (mic.ctx) { try { mic.ctx.close(); } catch (e) { } }
    mic.stream = null; mic.ctx = null;
  };

  Ara.Game = G;
  if (typeof module !== 'undefined' && module.exports) module.exports = Ara;
})(typeof self !== 'undefined' ? self : globalThis);
