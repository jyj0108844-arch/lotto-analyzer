/* 아라의 기타 연습 - 코드 사전 / 전조 / 카포 추천 / 난이도 / 스트럼 계산 (순수 JS, 외부 의존 0) */
(function (root) {
  'use strict';
  var Ara = root.Ara = root.Ara || {};

  var NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var QUALS = ['', 'm', '7', 'maj7', 'm7', 'sus4', 'sus2', 'dim', 'add9'];
  var QUAL_LABEL = { '': '메이저', 'm': '마이너', '7': '7th', 'maj7': 'maj7', 'm7': 'm7', 'sus4': 'sus4', 'sus2': 'sus2', 'dim': 'dim', 'add9': 'add9' };
  var QALIAS = { 'maj': '', 'M': '', 'min': 'm', '-': 'm', 'M7': 'maj7', 'Maj7': 'maj7', 'maj9': 'maj7', 'Δ': 'maj7', '9': '7', '11': '7', '13': '7',
    'm9': 'm7', 'm11': 'm7', '6': '', 'm6': 'm', 'dim7': 'dim', '°': 'dim', 'aug': '', '+': '', '7sus4': 'sus4', 'sus': 'sus4', '5': '', 'add2': 'add9', '2': 'sus2', '4': 'sus4' };
  var INTERVALS = {
    '': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10],
    'sus4': [0, 5, 7], 'sus2': [0, 2, 7], 'dim': [0, 3, 6], 'add9': [0, 2, 4, 7]
  };
  var OPEN_MIDI = [40, 45, 50, 55, 59, 64]; // 6번줄 ~ 1번줄 (E2 A2 D3 G3 B3 E4)

  function mod12(n) { return ((n % 12) + 12) % 12; }

  function parseChord(name) {
    if (!name) return null;
    var s = String(name).trim().split('/')[0];
    var m = /^([A-G])([#b♯♭]?)(.*)$/.exec(s);
    if (!m) return null;
    var r = NATURAL[m[1]];
    if (m[2] === '#' || m[2] === '♯') r += 1; else if (m[2] === 'b' || m[2] === '♭') r -= 1;
    var q = m[3];
    if (Object.prototype.hasOwnProperty.call(QALIAS, q)) q = QALIAS[q];
    return { root: mod12(r), quality: q, known: QUALS.indexOf(q) >= 0 };
  }
  function chordName(root, q) { return NAMES[mod12(root)] + q; }
  var SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var SHARP_MAJ = { 7: 1, 2: 1, 9: 1, 4: 1, 11: 1, 6: 1, 1: 1 }, SHARP_MIN = { 4: 1, 11: 1, 6: 1, 1: 1, 8: 1, 3: 1, 10: 1 };
  function keyPrefersSharp(key) {
    var p = parseChord(key);
    if (!p) return false;
    return p.quality === 'm' ? !!SHARP_MIN[p.root] : !!SHARP_MAJ[p.root];
  }
  function respell(name, sharp) {
    var p = parseChord(name);
    if (!p) return name;
    return (sharp ? SHARP_NAMES : NAMES)[p.root] + p.quality;
  }
  function canonical(name) {
    var p = parseChord(name);
    if (!p) return name;
    return chordName(p.root, p.known ? p.quality : '');
  }
  function transpose(name, n) {
    var p = parseChord(name);
    if (!p) return name;
    return chordName(p.root + n, p.known ? p.quality : p.quality);
  }

  /* ---------- 운지 만들기 ---------- */
  var X = -1;
  // 이동 가능한 모양(오프셋). root = 근음이 놓인 개방현의 음이름
  var SHAPES = {
    E: { root: 4, i0: 0, t: {
      '': [0, 2, 2, 1, 0, 0], 'm': [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], 'maj7': [0, 2, 1, 1, 0, 0],
      'm7': [0, 2, 0, 0, 0, 0], 'sus4': [0, 2, 2, 2, 0, 0], 'add9': [0, 2, 2, 1, 0, 2] } },
    A: { root: 9, i0: 1, t: {
      '': [X, 0, 2, 2, 2, 0], 'm': [X, 0, 2, 2, 1, 0], '7': [X, 0, 2, 0, 2, 0], 'maj7': [X, 0, 2, 1, 2, 0],
      'm7': [X, 0, 2, 0, 1, 0], 'sus4': [X, 0, 2, 2, 3, 0], 'sus2': [X, 0, 2, 2, 0, 0], 'dim': [X, 0, 1, 2, 1, X],
      'add9': [X, 0, 2, 4, 2, 0] } },
    D: { root: 2, i0: 2, t: {
      '': [X, X, 0, 2, 3, 2], 'm': [X, X, 0, 2, 3, 1], '7': [X, X, 0, 2, 1, 2], 'maj7': [X, X, 0, 2, 2, 2],
      'm7': [X, X, 0, 2, 1, 1], 'sus4': [X, X, 0, 2, 3, 3], 'sus2': [X, X, 0, 2, 3, 0], 'dim': [X, X, 0, 1, 0, 1] } }
  };
  // 손으로 정한 개방 코드 (프렛 문자열, 손가락 문자열). x = 뮤트
  var EXPLICIT = {
    'C': ['x32010', '032010'], 'Cmaj7': ['x32000', '032000'], 'C7': ['x32310', '032410'],
    'Cadd9': ['x32030', '021030'], 'Csus4': ['x33011', '034011'],
    'G': ['320003', '210003'], 'G7': ['320001', '320001'], 'Gmaj7': ['320002', '210003'],
    'Gadd9': ['300203', '200103'], 'Gsus4': ['330013', '230014'],
    'B7': ['x21202', '021304'], 'Fmaj7': ['xx3210', '003210']
  };
  var EASY_OVERRIDE = { 'B7': 'x2120x' };

  function parseFrets(str) {
    var a = [];
    for (var i = 0; i < 6; i++) { var ch = str.charAt(i); a.push(ch === 'x' ? X : parseInt(ch, 10)); }
    return a;
  }
  function detectBarre(frets) {
    var mn = 99, i;
    for (i = 0; i < 6; i++) if (frets[i] > 0 && frets[i] < mn) mn = frets[i];
    if (mn === 99) return null;
    var idx = [];
    for (i = 0; i < 6; i++) if (frets[i] === mn) idx.push(i);
    if (idx.length < 2) return null;
    return { fret: mn, i0: idx[0], i1: idx[idx.length - 1] };
  }
  function autoFingers(frets, barre) {
    var f = [0, 0, 0, 0, 0, 0], items = [], i;
    for (i = 0; i < 6; i++) {
      if (frets[i] <= 0) continue;
      if (barre && frets[i] === barre.fret && i >= barre.i0 && i <= barre.i1) { f[i] = 1; continue; }
      items.push({ i: i, fr: frets[i] });
    }
    items.sort(function (a, b) { return a.fr - b.fr || a.i - b.i; });
    var next = barre ? 2 : 1;
    items.forEach(function (it) { f[it.i] = Math.min(next++, 4); });
    return f;
  }
  function baseFret(frets) {
    var mn = 99, mx = 0;
    frets.forEach(function (v) { if (v > 0) { if (v < mn) mn = v; if (v > mx) mx = v; } });
    if (mn === 99) return 1;
    return mx <= 5 ? 1 : mn;
  }
  function makeEntry(name, root, q, frets, fingers, barre) {
    if (!barre) barre = null;
    return { name: name, root: root, quality: q, frets: frets, fingers: fingers || autoFingers(frets, barre), barre: barre, base: baseFret(frets), easy: null, maxFret: Math.max.apply(null, frets) };
  }
  function easyOf(e) {
    var key = e.name;
    if (EASY_OVERRIDE[key]) {
      var fr = parseFrets(EASY_OVERRIDE[key]);
      var m = makeEntry(e.name, e.root, e.quality, fr, null, null);
      m.isEasy = true; return m;
    }
    if (!e.barre) return null;
    var fr2 = e.frets.slice(), sounded = fr2.filter(function (v) { return v >= 0; }).length;
    for (var i = 0; i < 6 && sounded > 4; i++) { if (fr2[i] >= 0) { fr2[i] = X; sounded--; } }
    var same = fr2.every(function (v, k) { return v === e.frets[k]; });
    if (same) return null;
    var b = detectBarre(fr2);
    var m2 = makeEntry(e.name, e.root, e.quality, fr2, null, b);
    m2.isEasy = true; return m2;
  }
  function buildEntry(root, q) {
    var key = NAMES[root] + q, e;
    if (EXPLICIT[key]) {
      var fr = parseFrets(EXPLICIT[key][0]);
      var fg = EXPLICIT[key][1].split('').map(function (c) { return parseInt(c, 10); });
      e = makeEntry(key, root, q, fr, fg, null);
    } else {
      var cands = [];
      ['E', 'A', 'D'].forEach(function (sk, order) {
        var tpl = SHAPES[sk].t[q];
        if (!tpl) return;
        var f = mod12(root - SHAPES[sk].root);
        var mx = f + Math.max.apply(null, tpl);
        cands.push({ sk: sk, tpl: tpl, f: f, mx: mx, order: order });
      });
      var ok = cands.filter(function (c) { return c.mx <= 12; });
      if (ok.length) ok.sort(function (a, b) { return a.f - b.f || a.order - b.order; });
      else cands.sort(function (a, b) { return a.mx - b.mx; });
      var pick = (ok.length ? ok : cands)[0];
      var frets = pick.tpl.map(function (o) { return o < 0 ? X : o + pick.f; });
      var barre = null;
      if (pick.f > 0) {
        if (pick.sk === 'D') barre = detectBarre(frets);
        else barre = { fret: pick.f, i0: SHAPES[pick.sk].i0, i1: 5 };
      }
      e = makeEntry(key, root, q, frets, null, barre);
      e.shape = pick.sk;
    }
    e.easy = easyOf(e);
    return e;
  }

  var DICT = {}, LIST = [];
  for (var r = 0; r < 12; r++) QUALS.forEach(function (q) {
    var e = buildEntry(r, q);
    DICT[e.name] = e; LIST.push(e);
  });

  function getChord(name, easy) {
    var p = parseChord(name);
    if (!p) return null;
    var e = DICT[chordName(p.root, p.known ? p.quality : '')];
    if (!e) return null;
    return (easy && e.easy) ? e.easy : e;
  }
  function allNames() { return LIST.map(function (e) { return e.name; }); }

  function midiNotes(entry) {
    var out = [];
    for (var i = 0; i < 6; i++) if (entry.frets[i] >= 0) out.push({ str: i, midi: OPEN_MIDI[i] + entry.frets[i] });
    return out;
  }
  function pitchClasses(name) {
    var p = parseChord(name);
    if (!p) return [];
    return INTERVALS[p.known ? p.quality : ''].map(function (iv) { return mod12(p.root + iv); });
  }

  /* ---------- 바레 / 난이도 / 카포 ---------- */
  function barreWeight(entry) {
    if (!entry || !entry.barre) return 0;
    var n = entry.barre.i1 - entry.barre.i0 + 1;
    return n >= 4 ? 1 : (n === 3 ? 0.5 : 0.3);
  }
  var COMMON = { 'C': 1, 'G': 1, 'D': 1, 'Em': 1, 'Am': 1 };
  var COMMON2 = { 'A': 1, 'E': 1, 'Dm': 1 };
  function chordCost(name, easy) {
    var e = getChord(name, easy);
    if (!e) return 1.5;
    var bw = barreWeight(e);
    if (bw > 0) return bw >= 1 ? 1.1 : 0.7;
    var n = canonical(name);
    if (COMMON[n]) return 0;
    if (COMMON2[n]) return 0.15;
    if (n === 'B7') return 0.7;
    return 0.4;
  }
  function recommendCapo(chords, shift, easy) {
    var total = 0;
    chords.forEach(function (c) { total += (c.duration || 1); });
    if (!total) total = 1;
    var best = null, costs = [];
    for (var c = 0; c <= 7; c++) {
      var cost = 0;
      chords.forEach(function (ch) {
        var shape = transpose(transpose(ch.chord, shift || 0), -c);
        cost += chordCost(shape, easy) * ((ch.duration || 1) / total);
      });
      cost += 0.03 * c;
      costs.push(cost);
      if (!best || cost < best.cost - 1e-9) best = { capo: c, cost: cost };
    }
    if (best.capo > 0 && costs[0] - best.cost < 0.05) best = { capo: 0, cost: costs[0] };
    best.costs = costs;
    return best;
  }
  function capoMessage(capo, key, shift) {
    if (!capo) return '카포 없이 그대로 쳐요!';
    var k = key ? transpose(transpose(key, shift || 0), -capo) : '';
    return '카포 ' + capo + '프렛에 끼우고 ' + (k ? k + ' 모양으로 ' : '') + '잡아요!';
  }
  var LEVEL_TEXT = ['', '아주 쉬움', '쉬움', '보통', '어려움', '아주 어려움'];
  function difficulty(chords, shift, capo, easy) {
    var total = 0, i;
    chords.forEach(function (c) { total += (c.duration || 1); });
    if (!total) total = 1;
    var seen = {}, barreEff = 0, barreTime = 0, hardTime = 0, hard = {}, hardCount = 0, barreNames = {}, barreCount = 0, changes = 0, prev = null;
    chords.forEach(function (c) {
      var shape = canonical(transpose(transpose(c.chord, shift || 0), -(capo || 0)));
      if (prev !== null && shape !== prev) changes++;
      prev = shape;
      var e = getChord(shape, easy), bw = barreWeight(e);
      if (bw > 0) {
        barreTime += bw * (c.duration || 1);
        if (!barreNames[shape]) { barreNames[shape] = bw; barreEff += bw; barreCount++; }
      } else if (!COMMON[shape] && !COMMON2[shape]) { hardTime += (c.duration || 1); if (!hard[shape]) { hard[shape] = 1; hardCount++; } }
    });
    var tpm = changes / total * 60;
    var raw = 0.8 * Math.min(barreEff, 4) + 1.6 * (barreTime / total) + 0.9 * Math.max(0, Math.min(2.5, (tpm - 12) / 10)) + 0.5 * Math.min(hardCount, 4) + 1.0 * (hardTime / total);
    var level = Math.max(1, Math.min(5, 1 + Math.floor(raw / 1.0)));
    return {
      level: level, raw: raw, barreCount: barreCount, changes: changes, tpm: tpm, hardCount: hardCount,
      label: LEVEL_TEXT[level],
      dots: '●●●●●'.slice(0, level) + '○○○○○'.slice(0, 5 - level),
      text: '난이도 ' + '●●●●●'.slice(0, level) + '○○○○○'.slice(0, 5 - level) + ' · ' + LEVEL_TEXT[level] + ' · 바레코드 ' + barreCount + '곳 · 코드 전환 ' + changes + '번'
    };
  }

  /* ---------- 스트럼 / 주법(스트로크 · 쉬운 주법 · 아르페지오) ---------- */
  function expandStrum(p) {
    p = String(p || 'DDUUDU').toUpperCase().replace(/[^DU\-]/g, '');
    if (!p || p === 'DDUUDU') return 'D-DU-UDU';
    return p;
  }
  /* 아라유 v3: 주법별 스트로크 패턴. strum=곡의 원곡 패턴, easy4=∏∏∏∏(4분), easy8=∏V∏V∏V∏V(8분), basic=∏∏V∏(4분) */
  var STYLE_PATTERN = { easy4: 'DDDD', easy8: 'DUDUDUDU', basic: 'DDUD' };
  function strumPattern(chord, style) {
    if (style && STYLE_PATTERN[style]) return STYLE_PATTERN[style];
    return expandStrum(chord && chord.strum);
  }
  function strumEvents(chords, bpm, style) {
    var bar = 240 / (bpm || 90), ev = [];
    chords.forEach(function (c, i) {
      var pat = strumPattern(c, style), n = pat.length, slot = bar / n;
      var nSlots = Math.max(1, Math.round(c.duration / slot)); /* 반올림 오차로 코드 끝에 슬롯이 하나 더 생기지 않게 */
      for (var k = 0; k < nSlots; k++) {
        var t = c.time + k * slot;
        var ch = pat.charAt(k % n);
        if (ch !== '-') ev.push({ t: t, kind: ch, seg: i, first: k === 0, onBeat: (k % n) === 0, slotInBar: k % n, slotN: n });
      }
    });
    return ev;
  }
  /* 아르페지오(8분음표): 근음(6/5/4번줄) → 3번줄 → 2번줄 → 3번줄 → 1번줄 → 3번줄 → 2번줄 → 3번줄 */
  /* 줄 번호 인덱스: 0=6번줄 … 5=1번줄 (TAB 맨 위가 1번줄) */
  function arpPattern(entry) {
    if (!entry || !entry.frets) return null;
    var fr = entry.frets, bass = -1, i;
    for (i = 0; i < 6; i++) if (fr[i] >= 0) { bass = i; break; }
    if (bass < 0) return null;
    function nearest(idx) {
      if (fr[idx] >= 0) return idx;
      for (var d = 1; d <= 3; d++) {
        if (idx - d >= 2 && fr[idx - d] >= 0) return idx - d;
        if (idx + d <= 5 && fr[idx + d] >= 0) return idx + d;
      }
      return bass;
    }
    var order = [bass, nearest(3), nearest(4), nearest(3), nearest(5), nearest(3), nearest(4), nearest(3)];
    return order.map(function (s) { return { str: s, fret: fr[s] }; });
  }
  function arpEvents(segs, bpm) {
    var bar = 240 / (bpm || 90), ev = [];
    segs.forEach(function (sg, i) {
      var pat = arpPattern(sg.entry); if (!pat) return;
      var slot = bar / 8, nSlots = Math.max(1, Math.round(sg.d / slot));
      for (var k = 0; k < nSlots; k++) {
        var t = sg.t + k * slot;
        var n0 = pat[k % 8];
        ev.push({ t: t, kind: 'D', arp: true, str: n0.str, fret: n0.fret, seg: i, first: k === 0, onBeat: (k % 8) % 2 === 0, slotInBar: k % 8, slotN: 8 });
      }
    });
    return ev;
  }

  Ara.Chords = {
    NAMES: NAMES, QUALS: QUALS, QUAL_LABEL: QUAL_LABEL, INTERVALS: INTERVALS, OPEN_MIDI: OPEN_MIDI,
    parseChord: parseChord, transpose: transpose, respell: respell, keyPrefersSharp: keyPrefersSharp, canonical: canonical, chordName: chordName,
    getChord: getChord, allNames: allNames, list: LIST, count: LIST.length, midiNotes: midiNotes, pitchClasses: pitchClasses,
    barreWeight: barreWeight, chordCost: chordCost, recommendCapo: recommendCapo, capoMessage: capoMessage,
    difficulty: difficulty, expandStrum: expandStrum, strumPattern: strumPattern, strumEvents: strumEvents,
    arpPattern: arpPattern, arpEvents: arpEvents, STYLE_PATTERN: STYLE_PATTERN, LEVEL_TEXT: LEVEL_TEXT, mod12: mod12
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Ara;
})(typeof self !== 'undefined' ? self : globalThis);



