/* 로또 6/45 통계 + 번호 생성 엔진 (의존성 없음) */
(function (g) {
  'use strict';
  const D = g.LOTTO_DRAWS; // [회차,n1..n6,보너스,날짜]
  const draws = D.map(r => ({ no: r[0], nums: r.slice(1, 7).sort((a, b) => a - b), bonus: r[7], date: r[8] }));
  const latest = draws[draws.length - 1];

  const rangeOf = n => Math.min(4, Math.floor((n - 1) / 10)); // 0:1~10 ... 4:41~45
  const RANGE_LABEL = ['1~10', '11~20', '21~30', '31~40', '41~45'];
  const RANGE_COLOR = ['yellow', 'blue', 'red', 'gray', 'green'];
  const colorOf = n => RANGE_COLOR[rangeOf(n)];

  function compute() {
    const freq = Array(46).fill(0), last = Array(46).fill(0);
    draws.forEach(d => d.nums.forEach(n => { freq[n]++; last[n] = d.no; }));
    const missing = n => latest.no - last[n]; // 0이면 최신 회차에 출현
    const all = Array.from({ length: 45 }, (_, i) => i + 1);
    const byFreq = all.slice().sort((a, b) => freq[b] - freq[a] || a - b);
    const top10 = byFreq.slice(0, 10), bottom10 = byFreq.slice(-10).reverse();
    const coldN = w => all.filter(n => !draws.slice(-w).some(d => d.nums.includes(n)))
      .sort((a, b) => missing(b) - missing(a));
    const oddEven = {}, rangeDist = [0, 0, 0, 0, 0], sums = [];
    draws.forEach(d => {
      const odd = d.nums.filter(n => n % 2).length;
      const k = odd + ':' + (6 - odd);
      oddEven[k] = (oddEven[k] || 0) + 1;
      d.nums.forEach(n => rangeDist[rangeOf(n)]++);
      sums.push(d.nums.reduce((a, b) => a + b, 0));
    });
    const sumBuckets = {};
    sums.forEach(s => { const b = Math.floor(s / 10) * 10; sumBuckets[b] = (sumBuckets[b] || 0) + 1; });
    // 가장 흔한 연속 구간(폭 70, 10단위)을 찾는다
    let best = null;
    const keys = Object.keys(sumBuckets).map(Number).sort((a, b) => a - b);
    for (let s = 21; s <= 255 - 70; s += 10) {
      const c = sums.filter(x => x >= s && x < s + 70 + 0).length;
      if (!best || c > best.c) best = { lo: s, hi: s + 69, c };
    }
    const sorted = sums.slice().sort((a, b) => a - b);
    const mean = sums.reduce((a, b) => a + b, 0) / sums.length;
    return {
      freq, missing, all, top10, bottom10, byFreq, cold10: coldN(10), cold20: coldN(20),
      oddEven, rangeDist, sumBuckets, bestSum: best, sumMean: mean,
      sumMin: sorted[0], sumMax: sorted[sorted.length - 1], total: draws.length,
      lastSeen: last
    };
  }
  const S = compute();

  /* ---------- 번호 생성 ---------- */
  function weightedPick(pool, w, count, rnd) {
    const items = pool.slice(), res = [];
    while (res.length < count && items.length) {
      let tot = 0; items.forEach(n => tot += w(n));
      let r = rnd() * tot, idx = 0;
      for (; idx < items.length; idx++) { r -= w(items[idx]); if (r <= 0) break; }
      if (idx >= items.length) idx = items.length - 1;
      res.push(items.splice(idx, 1)[0]);
    }
    return res;
  }
  function consecMax(a) { let m = 1, c = 1; for (let i = 1; i < a.length; i++) { c = a[i] === a[i - 1] + 1 ? c + 1 : 1; m = Math.max(m, c); } return m; }

  function balancedCheck(a) {
    const odd = a.filter(n => n % 2).length;
    if (odd < 2 || odd > 4) return false; // 홀짝 3:3, 4:2, 2:4
    const sum = a.reduce((x, y) => x + y, 0);
    if (sum < S.bestSum.lo || sum > S.bestSum.hi) return false;
    const rc = [0, 0, 0, 0, 0]; a.forEach(n => rc[rangeOf(n)]++);
    if (rc.filter(x => x > 0).length < 3 || Math.max(...rc) > 3) return false;
    if (consecMax(a) > 2) return false;
    return true;
  }

  /**
   * opts: {mode:'balance'|'cold'|'hot'|'random', fixed:[], excluded:[], games:5, rnd}
   */
  function generate(opts) {
    const rnd = opts.rnd || Math.random;
    const fixed = [...new Set(opts.fixed || [])], excl = new Set(opts.excluded || []);
    if (fixed.length > 3) throw new Error('고정수는 최대 3개입니다.');
    if (excl.size > 5) throw new Error('제외수는 최대 5개입니다.');
    if (fixed.some(n => excl.has(n))) throw new Error('고정수와 제외수에 같은 번호가 있습니다.');
    const pool = S.all.filter(n => !excl.has(n) && !fixed.includes(n));
    const need = 6 - fixed.length;
    const hotW = n => 1 + Math.pow((S.freq[n] - S.freq[S.byFreq[44]]) / (S.freq[S.byFreq[0]] - S.freq[S.byFreq[44]] + 1), 2) * 6;
    const coldW = n => 1 + Math.pow(Math.min(S.missing(n), 30), 1.5) / 6;
    const w = { balance: () => 1, random: () => 1, hot: hotW, cold: coldW }[opts.mode] || (() => 1);
    const games = [], seen = new Set();
    let guard = 0;
    while (games.length < (opts.games || 5) && guard++ < 200000) {
      const pick = weightedPick(pool, w, need, rnd);
      const a = fixed.concat(pick).sort((x, y) => x - y);
      if (opts.mode === 'balance' && !balancedCheck(a)) continue;
      const key = a.join(',');
      if (seen.has(key)) continue;
      seen.add(key); games.push(a);
    }
    if (games.length < (opts.games || 5)) throw new Error('조건에 맞는 조합을 만들지 못했습니다. 고정/제외수를 줄여 보세요.');
    return games;
  }

  /* ---------- 당첨 판정 ---------- */
  function judge(mine, draw) {
    const hit = mine.filter(n => draw.nums.includes(n));
    const bonusHit = mine.includes(draw.bonus);
    const c = hit.length;
    let rank = 0;
    if (c === 6) rank = 1; else if (c === 5 && bonusHit) rank = 2; else if (c === 5) rank = 3; else if (c === 4) rank = 4; else if (c === 3) rank = 5;
    return { rank, hit, bonusHit, count: c };
  }
  const drawByNo = no => draws[no - 1];

  g.Lotto = { draws, latest, S, RANGE_LABEL, RANGE_COLOR, colorOf, rangeOf, generate, judge, drawByNo, balancedCheck, consecMax };
})(typeof window !== 'undefined' ? window : globalThis);
