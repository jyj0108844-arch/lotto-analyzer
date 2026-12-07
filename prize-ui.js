/* 1등 분석 탭 화면 (canvas 직접 그리기, 외부 라이브러리 없음) */
(function () {
  'use strict';
  const L = window.Lotto, P = L.Prize, A = P.A, $ = id => document.getElementById(id);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const ball = (n, cls) => `<span class="ball ${L.colorOf(n)} sm ${cls || ''}">${n}</span>`;
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
  const eok = n => (n / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억원';
  function big(n) {
    const jo = Math.floor(n / 1e12), e = Math.round((n % 1e12) / 1e8);
    return (jo ? jo.toLocaleString('ko-KR') + '조 ' : '') + e.toLocaleString('ko-KR') + '억원';
  }
  const pct = (a, b) => (a / b * 100).toFixed(1) + '%';

  /* ---------- canvas 꺾은선 ---------- */
  function setup(cv, h) {
    const w = Math.max(240, cv.parentElement.clientWidth), dpr = window.devicePixelRatio || 1;
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = w * dpr; cv.height = h * dpr;
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  const niceMax = v => { if (v <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(v))); const m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };

  function lineChart(cv, o) { // o:{xs, ys(null=끊김), color, fmtY, fmtTip, dots}
    const H = 230, { c, w, h } = setup(cv, H);
    const padL = 44, padR = 10, padT = 12, padB = 26, iw = w - padL - padR, ih = h - padT - padB;
    const vals = o.ys.filter(v => v !== null), maxV = niceMax(Math.max(...vals, 1));
    const n = o.xs.length, X = i => padL + (n === 1 ? iw / 2 : i / (n - 1) * iw), Y = v => padT + ih - v / maxV * ih;
    const grid = css('--line'), sub = css('--sub');
    c.font = '11px sans-serif'; c.fillStyle = sub; c.strokeStyle = grid; c.lineWidth = 1; c.textAlign = 'right';
    for (let k = 0; k <= 4; k++) { const v = maxV * k / 4, y = Y(v); c.beginPath(); c.moveTo(padL, y); c.lineTo(w - padR, y); c.stroke(); c.fillText(o.fmtY(v), padL - 5, y + 4); }
    c.textAlign = 'center';
    const ticks = Math.min(5, n);
    for (let k = 0; k < ticks; k++) { const i = ticks === 1 ? 0 : Math.round(k * (n - 1) / (ticks - 1)); c.fillText(o.xs[i] + '회', Math.min(w - 20, Math.max(padL, X(i))), h - 8); }
    c.strokeStyle = o.color; c.lineWidth = n > 300 ? 1.2 : 2; c.lineJoin = 'round'; c.beginPath();
    let pen = false;
    o.ys.forEach((v, i) => { if (v === null) { pen = false; return; } if (!pen) { c.moveTo(X(i), Y(v)); pen = true; } else c.lineTo(X(i), Y(v)); });
    c.stroke();
    if (n <= 120) { c.fillStyle = o.color; o.ys.forEach((v, i) => { if (v !== null) { c.beginPath(); c.arc(X(i), Y(v), 2.2, 0, 7); c.fill(); } }); }
    if (o.dots) { c.fillStyle = '#e0301e'; o.ys.forEach((v, i) => { if (o.dots(i, v)) { c.beginPath(); c.arc(X(i), Y(v === null ? 0 : v), 4, 0, 7); c.fill(); } }); }
    cv._chart = { o, X, Y, padL, padR, padT, padB, n, w, h, c, redraw: () => lineChart(cv, o) };
    bindTip(cv);
  }
  function bindTip(cv) {
    if (cv._bound) return; cv._bound = true;
    const tip = $('ptip');
    const move = e => {
      const ch = cv._chart; if (!ch) return;
      const r = cv.getBoundingClientRect(), x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      let i = Math.round((x - ch.padL) / (ch.w - ch.padL - ch.padR) * (ch.n - 1)); i = Math.max(0, Math.min(ch.n - 1, i));
      ch.redraw(); const c2 = cv._chart, c = c2.c, v = c2.o.ys[i];
      c.strokeStyle = css('--sub'); c.setLineDash([4, 3]); c.beginPath(); c.moveTo(c2.X(i), c2.padT); c.lineTo(c2.X(i), c2.h - c2.padB); c.stroke(); c.setLineDash([]);
      tip.textContent = `${c2.o.xs[i]}회 · ${c2.o.fmtTip(v, i)}`;
    };
    cv.addEventListener('pointermove', move); cv.addEventListener('pointerdown', move);
  }

  /* ---------- canvas 막대 ---------- */
  function barChart(cv, labels, vals, hi) {
    const { c, w, h } = setup(cv, 220);
    const padL = 34, padR = 8, padT = 18, padB = 28, iw = w - padL - padR, ih = h - padT - padB;
    const maxV = niceMax(Math.max(...vals)), bw = iw / vals.length;
    c.font = '11px sans-serif'; c.fillStyle = css('--sub'); c.strokeStyle = css('--line'); c.textAlign = 'right';
    for (let k = 0; k <= 4; k++) { const v = maxV * k / 4, y = padT + ih - v / maxV * ih; c.beginPath(); c.moveTo(padL, y); c.lineTo(w - padR, y); c.stroke(); c.fillText(Math.round(v), padL - 4, y + 4); }
    vals.forEach((v, i) => {
      const bh = v / maxV * ih, x = padL + i * bw + bw * .15, y = padT + ih - bh;
      c.fillStyle = i === hi ? '#ff3d71' : css('--accent'); c.fillRect(x, y, bw * .7, bh);
      c.fillStyle = css('--text'); c.textAlign = 'center'; c.fillText(v, x + bw * .35, y - 4);
      c.fillStyle = css('--sub'); c.fillText(labels[i], x + bw * .35, h - 10);
    });
  }

  /* ---------- 표 ---------- */
  const rowTable = (list, cols) => `<div class="tscroll"><table><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr>` + list.join('') + '</table></div>';
  const topRow = (r, i) => `<tr><td>${i + 1}</td><td>${r.no}회<br><small>${r.date}</small></td><td class="nums">${r.nums.map(n => ball(n)).join('')}<span class="plus">+</span>${ball(r.bonus)}</td><td>${r.w[0]}명</td><td><b>${eok(r.p[0])}</b><br><small>${won(r.p[0])}</small></td></tr>`;

  let range = 100;
  function drawLines() {
    const n = A.n, from = range === 0 ? 0 : Math.max(0, n - range);
    const xs = A.series.no.slice(from), w1 = A.series.winners.slice(from), pz = A.series.prize.slice(from);
    lineChart($('cWin'), { xs, ys: w1, color: '#4f46e5', fmtY: v => Math.round(v) + '명', fmtTip: v => `1등 ${v}명${v === 0 ? ' (이월)' : ''}`, dots: (i, v) => v === 0 });
    lineChart($('cPrize'), { xs, ys: pz, color: '#e0301e', fmtY: v => Math.round(v / 1e8) + '억', fmtTip: v => v === null ? '1등 없음(이월)' : `1인당 ${eok(v)}` });
    $('ptip').textContent = '그래프를 누르거나 손가락으로 훑으면 값이 표시됩니다.';
    document.querySelectorAll('#rangeBtns button').forEach(b => b.classList.toggle('on', +b.dataset.r === range));
  }
  function drawBars() {
    const labels = A.dist.map((_, i) => i === 10 ? '10+' : String(i));
    barChart($('cDist'), labels, A.dist, A.commonIdx);
  }
  function render() { drawLines(); drawBars(); }

  /* ---------- 정적 영역 ---------- */
  const ci = A.commonIdx, lab = ci === 10 ? '10명 이상' : ci + '명';
  $('distNote').textContent = `1등 당첨자는 ${lab}인 회차가 ${A.maxCount}회(${pct(A.maxCount, A.n)})로 가장 흔합니다. 전체 평균은 회차당 ${A.avgWinners.toFixed(2)}명이고, 1등이 아예 없었던 회차는 ${A.dist[0]}회입니다.`;
  const cols = ['순위', '회차', '당첨번호', '1등 당첨자', '1인당 금액'];
  $('tHigh').innerHTML = rowTable(A.high.map(topRow), cols);
  $('tLow').innerHTML = rowTable(A.low.map(topRow), cols);

  const cs = A.carryStat;
  $('carryList').innerHTML = rowTable(A.carry.map(c => {
    const nx = c.next;
    return `<tr><td>${c.round.no}회<br><small>${c.round.date}</small></td><td class="nums">${c.round.nums.map(n => ball(n)).join('')}</td>` +
      (nx ? `<td>${nx.no}회</td><td>${nx.w[0]}명${nx.w[0] === 0 ? ' (또 이월)' : ''}</td><td>${nx.w[0] ? eok(nx.p[0]) : '-'}</td>` : '<td colspan="3">다음 회차 없음</td>') + '</tr>';
  }), ['이월 회차', '당첨번호(1등 0명)', '다음 회차', '다음 1등 당첨자', '다음 1인당 금액']);
  $('carryNote').innerHTML =
    `1등이 0명이어서 이월된 회차는 <b>${cs.count}회</b>입니다. 이월 바로 다음 회차의 1등 당첨자는 평균 <b>${cs.avgNextWinners.toFixed(2)}명</b>이고, ` +
    `이월이 아닌 회차의 다음 회차 평균은 ${cs.avgNormalNextWinners.toFixed(2)}명, 전체 평균은 ${cs.avgOverallWinners.toFixed(2)}명입니다. ` +
    `당첨자가 있었던 이월 다음 회차의 1인당 평균 금액은 ${eok(cs.avgNextPrize)}이며, 전체 평균 ${eok(cs.avgOverallPrize)}의 ${(cs.avgNextPrize / cs.avgOverallPrize).toFixed(2)}배입니다. ` +
    (cs.nextZeroAgain ? `이월이 이어진(다음 회차도 0명) 경우는 ${cs.nextZeroAgain}번입니다. ` : '이월이 이어진 경우는 없었습니다. ') +
    `이월은 ${A.carry[0].round.no}회~${A.carry[A.carry.length - 1].round.no}회 사이에만 있었고 판매량이 적던 초기 회차에 몰려 있으니, 당첨자 수 비교는 참고용으로만 보세요.`;

  $('rankTable').innerHTML = rowTable(A.ranks.map(r => `<tr><td>${r.rank}등</td><td><b>${big(r.totalPrize)}</b><br><small>전체의 ${(r.share * 100).toFixed(1)}%</small></td><td>${r.totalWinners.toLocaleString('ko-KR')}명</td><td>${r.rank === 1 ? eok(r.perPerson) : won(r.perPerson)}</td><td>${r.winnersPerRound.toFixed(2)}명</td><td>${big(r.prizePerRound)}</td></tr>`),
    ['순위', '당첨금 총액', '총 당첨자', '1인당 평균', '회차당 당첨자', '회차당 지급액']);
  $('rankNote').textContent = `1~3등 당첨금을 모두 합치면 ${big(A.grand)}입니다. 당첨금 총액은 당첨자 수 × 1인당 금액을 회차마다 더한 값이고, 1인당 평균은 총액 ÷ 총 당첨자입니다.`;

  /* ---------- 이벤트 ---------- */
  document.querySelectorAll('#rangeBtns button').forEach(b => b.onclick = () => { range = +b.dataset.r; drawLines(); });
  document.querySelector('#tabs button[data-t=prize]').addEventListener('click', () => setTimeout(render, 0));
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if ($('prize').classList.contains('on')) render(); }, 150); });
  new MutationObserver(() => { if ($('prize').classList.contains('on')) render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.Lotto.renderPrize = render;
})();
