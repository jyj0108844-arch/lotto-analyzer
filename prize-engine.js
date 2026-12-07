/* 1등 분석 엔진: 당첨자 수 / 당첨금 통계 (의존성 없음, 브라우저·Node 공용) */
(function (g) {
  'use strict';
  const L = g.Lotto, D = g.LOTTO_PRIZES;
  if (D.length !== L.draws.length) throw new Error('당첨금 데이터 개수가 회차 데이터와 다릅니다.');
  const R = D.map((r, i) => {
    if (r[0] !== L.draws[i].no) throw new Error('회차 순서 불일치: ' + r[0]);
    return { no: r[0], w: [r[1], r[3], r[5]], p: [r[2], r[4], r[6]], sales: r[7], nums: L.draws[i].nums, bonus: L.draws[i].bonus, date: L.draws[i].date };
  });
  const sum = a => a.reduce((x, y) => x + y, 0);
  const avg = a => a.length ? sum(a) / a.length : 0;

  function analyze() {
    const n = R.length;
    // 1) 추이용 시리즈
    const series = { no: R.map(r => r.no), winners: R.map(r => r.w[0]), prize: R.map(r => r.w[0] > 0 ? r.p[0] : null) };
    // 2) 1등 당첨자 수 분포 (0 ~ 9, 10명 이상)
    const dist = Array(11).fill(0);
    R.forEach(r => dist[Math.min(10, r.w[0])]++);
    const maxCount = Math.max(...dist), commonIdx = dist.indexOf(maxCount);
    // 3) 1인당 금액 TOP 10 (1등 당첨자가 있는 회차만)
    const win = R.filter(r => r.w[0] > 0);
    const high = win.slice().sort((a, b) => b.p[0] - a.p[0] || a.no - b.no).slice(0, 10);
    const low = win.slice().sort((a, b) => a.p[0] - b.p[0] || a.no - b.no).slice(0, 10);
    // 4) 이월(1등 0명) 회차와 다음 회차
    const carry = R.filter(r => r.w[0] === 0).map(r => ({ round: r, next: R[r.no] || null })); // R[r.no] = 다음 회차
    const nextOnes = carry.filter(c => c.next);
    const nextWinCount = nextOnes.map(c => c.next.w[0]);
    const nextPrize = nextOnes.filter(c => c.next.w[0] > 0).map(c => c.next.p[0]);
    const afterNormal = R.filter((r, i) => i > 0 && R[i - 1].w[0] > 0);
    const carryStat = {
      count: carry.length, withNext: nextOnes.length,
      avgNextWinners: avg(nextWinCount), avgOverallWinners: avg(series.winners),
      avgNormalNextWinners: avg(afterNormal.map(r => r.w[0])),
      avgNextPrize: avg(nextPrize), avgOverallPrize: avg(win.map(r => r.p[0])),
      nextZeroAgain: nextOnes.filter(c => c.next.w[0] === 0).length
    };
    // 5) 순위별 총액 / 평균
    const ranks = [0, 1, 2].map(k => {
      const totalPrize = sum(R.map(r => r.w[k] * r.p[k]));
      const totalWinners = sum(R.map(r => r.w[k]));
      return { rank: k + 1, totalPrize, totalWinners, perPerson: totalWinners ? totalPrize / totalWinners : 0, winnersPerRound: totalWinners / n, prizePerRound: totalPrize / n };
    });
    const grand = sum(ranks.map(r => r.totalPrize));
    ranks.forEach(r => r.share = grand ? r.totalPrize / grand : 0);
    return { n, series, dist, commonIdx, maxCount, high, low, carry, carryStat, ranks, grand, avgWinners: avg(series.winners) };
  }
  g.Lotto.Prize = { R, analyze, A: analyze() };
})(typeof window !== 'undefined' ? window : globalThis);
