(function () {
  'use strict';
  const L = window.Lotto, S = L.S, $ = id => document.getElementById(id);
  const ball = (n, cls) => `<span class="ball ${L.colorOf(n)} ${cls || ''}">${n}</span>`;
  const balls = (arr, cls) => arr.map(n => ball(n, cls)).join('');
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 1800); };
  const bar = (label, val, max, extra) => `<div class="row"><span class="lab">${label}</span><div class="bar" style="width:${Math.max(1, val / max * 100)}%"></div><span class="val">${extra || val}</span></div>`;

  /* 메타 / 테마 */
  $('meta').textContent = `1회 ~ ${L.latest.no}회 (${L.latest.date}) · 총 ${S.total}회 분석`;
  const saved = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  function setTheme(t) { document.documentElement.dataset.theme = t; $('themeBtn').textContent = t === 'dark' ? '라이트 모드' : '다크 모드'; localStorage.setItem('theme', t); }
  setTheme(saved);
  $('themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  /* 탭 */
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('main section').forEach(s => s.classList.toggle('on', s.id === b.dataset.t));
  });

  /* 통계 */
  const maxF = S.freq[S.top10[0]];
  $('allFreq').innerHTML = S.all.map(n => `<div class="row"><span class="lab">${ball(n, 'sm')}</span><div class="bar" style="width:${S.freq[n] / maxF * 100}%"></div><span class="val">${S.freq[n]}회</span></div>`).join('');
  const rankList = arr => arr.map((n, i) => `<div class="result">${i + 1}위 ${ball(n)} <span class="val">${S.freq[n]}회 · 미출현 ${S.missing(n)}회차</span></div>`).join('');
  $('top10').innerHTML = rankList(S.top10);
  $('bottom10').innerHTML = rankList(S.bottom10);
  const coldHtml = (arr, w) => arr.length ? arr.map(n => `<div class="result">${ball(n)} <span class="val">${S.missing(n)}회차째 미출현</span></div>`).join('') : `<div class="note">최근 ${w}주 동안 안 나온 번호가 없습니다.</div>`;
  $('cold10').innerHTML = coldHtml(S.cold10, 10);
  $('cold20').innerHTML = coldHtml(S.cold20, 20);
  const oe = Object.entries(S.oddEven).sort((a, b) => b[1] - a[1]);
  $('oddEven').innerHTML = oe.map(([k, v]) => bar(k, v, oe[0][1], `${v}회 (${(v / S.total * 100).toFixed(1)}%)`)).join('');
  const top2 = oe.slice(0, 2).map(x => x[0]).join(' 와 ');
  $('oddNote').textContent = `가장 흔한 비율은 ${oe[0][0]} (${(oe[0][1] / S.total * 100).toFixed(1)}%)이고, 다음은 ${oe[1][0]}입니다. 상위 두 비율(${top2})을 합치면 ${((oe[0][1] + oe[1][1]) / S.total * 100).toFixed(0)}%입니다.`;
  const rtot = S.rangeDist.reduce((a, b) => a + b, 0);
  $('rangeDist').innerHTML = S.rangeDist.map((v, i) => `<div class="row"><span class="lab">${ball(i * 10 + 5 > 45 ? 45 : i * 10 + 5, 'sm')}</span><div class="bar" style="width:${v / Math.max(...S.rangeDist) * 100}%"></div><span class="val">${L.RANGE_LABEL[i]} · ${v}개 (${(v / rtot * 100).toFixed(1)}%)</span></div>`).join('');
  const sk = Object.keys(S.sumBuckets).map(Number).sort((a, b) => a - b), smax = Math.max(...Object.values(S.sumBuckets));
  $('sumDist').innerHTML = sk.map(k => bar(`${k}대`, S.sumBuckets[k], smax, S.sumBuckets[k] + '회')).join('');
  $('sumNote').textContent = `평균 총합 ${S.sumMean.toFixed(1)}. 가장 많이 몰린 구간은 ${S.bestSum.lo}~${S.bestSum.hi} (전체의 ${(S.bestSum.c / S.total * 100).toFixed(0)}%)입니다.`;

  /* 고정/제외 선택 */
  const fixed = new Set(), excl = new Set();
  let pickMode = 'f';
  function renderPicker() {
    $('picker').innerHTML = S.all.map(n => `<button type="button" data-n="${n}" class="${fixed.has(n) ? 'fix' : excl.has(n) ? 'exc' : ''}">${n}</button>`).join('');
    $('picked').innerHTML = `<span class="tag f">고정 ${fixed.size}/3</span> ${[...fixed].sort((a, b) => a - b).join(', ') || '-'} &nbsp; <span class="tag e">제외 ${excl.size}/5</span> ${[...excl].sort((a, b) => a - b).join(', ') || '-'}`;
    $('pf').style.background = pickMode === 'f' ? 'rgba(46,158,60,.18)' : ''; $('pe').style.background = pickMode === 'e' ? 'rgba(224,48,30,.18)' : '';
  }
  $('pf').onclick = () => { pickMode = 'f'; renderPicker(); };
  $('pe').onclick = () => { pickMode = 'e'; renderPicker(); };
  $('pc').onclick = () => { fixed.clear(); excl.clear(); renderPicker(); };
  $('picker').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const n = +b.dataset.n;
    if (fixed.has(n)) { fixed.delete(n); }
    else if (excl.has(n)) { excl.delete(n); }
    else if (pickMode === 'f') { if (fixed.size >= 3) return toast('고정수는 최대 3개입니다'); fixed.add(n); }
    else { if (excl.size >= 5) return toast('제외수는 최대 5개입니다'); excl.add(n); }
    renderPicker();
  };
  renderPicker();

  /* 생성 + 추첨 애니메이션 */
  let current = [], busy = false;
  const LET = 'ABCDE';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  $('go').onclick = async () => {
    if (busy) return;
    $('err').textContent = '';
    const mode = document.querySelector('input[name=mode]:checked').value;
    let games;
    try { games = L.generate({ mode, fixed: [...fixed], excluded: [...excl], games: 5 }); }
    catch (e) { $('err').textContent = e.message; return; }
    busy = true; $('go').disabled = true; $('copy').disabled = true; $('toCheck').disabled = true;
    const t = $('ticket'); t.hidden = false;
    const mname = { balance: '황금 밸런스', cold: '미출현 반등', hot: '핫 넘버 다빈출', random: '완전 랜덤' }[mode];
    t.innerHTML = `<h3>LOTTO 6/45 · ${mname}</h3>` + games.map((g, i) => `<div class="game spin" data-i="${i}"><span class="L">${LET[i]}</span><span class="b"></span></div>`).join('') + `<div class="foot">${new Date().toLocaleString('ko-KR')} 생성 · 자동 5게임</div>`;
    for (let i = 0; i < games.length; i++) {
      const row = t.querySelector(`.game[data-i="${i}"] .b`);
      for (const n of games[i]) {
        const sp = document.createElement('span'); sp.className = 'ball gray'; row.appendChild(sp);
        for (let k = 0; k < 3; k++) { const r = 1 + Math.floor(Math.random() * 45); sp.className = `ball ${L.colorOf(r)}`; sp.textContent = r; await sleep(30); }
        sp.className = `ball ${L.colorOf(n)} pop`; sp.textContent = n + (fixed.has(n) ? '' : '');
        if (fixed.has(n)) sp.title = '고정수';
        await sleep(60);
      }
      t.querySelector(`.game[data-i="${i}"]`).classList.remove('spin');
    }
    current = games; busy = false; $('go').disabled = false; $('copy').disabled = false; $('toCheck').disabled = false;
  };
  const gamesText = () => current.map((g, i) => `${LET[i]}  ${g.map(n => String(n).padStart(2, '0')).join(' ')}`).join('\n');
  $('copy').onclick = async () => {
    const txt = gamesText();
    try { await navigator.clipboard.writeText(txt); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('5게임을 복사했습니다');
  };
  $('toCheck').onclick = () => {
    $('mine').value = current.map(g => g.join(' ')).join('\n');
    document.querySelector('#tabs button[data-t=check]').click();
    doJudge();
  };

  /* 당첨 확인 */
  $('drawNo').max = L.latest.no; $('drawNo').value = L.latest.no;
  function showWin() {
    const no = +$('drawNo').value, d = L.drawByNo(no);
    if (!d) { $('winBox').innerHTML = `<div class="note">1~${L.latest.no}회 범위의 회차를 입력하세요.</div>`; return null; }
    $('winBox').innerHTML = `<b>${d.no}회</b> (${d.date}) ${balls(d.nums)}<span class="plus">+</span>${ball(d.bonus)}`;
    return d;
  }
  $('drawNo').oninput = showWin;
  $('latestBtn').onclick = () => { $('drawNo').value = L.latest.no; showWin(); };
  showWin();
  function parseGames(text) {
    const out = [];
    for (const [i, line] of text.split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const nums = (line.match(/\d+/g) || []).map(Number);
      if (nums.length !== 6) throw new Error(`${i + 1}번째 줄: 번호가 6개여야 합니다 (현재 ${nums.length}개)`);
      if (nums.some(n => n < 1 || n > 45)) throw new Error(`${i + 1}번째 줄: 번호는 1~45 사이여야 합니다`);
      if (new Set(nums).size !== 6) throw new Error(`${i + 1}번째 줄: 중복된 번호가 있습니다`);
      out.push(nums.sort((a, b) => a - b));
    }
    if (!out.length) throw new Error('번호를 입력하세요');
    if (out.length > 10) throw new Error('한 번에 최대 10게임까지 판정합니다');
    return out;
  }
  function doJudge() {
    $('err2').textContent = ''; $('judgeOut').innerHTML = '';
    const d = showWin(); if (!d) return;
    let games; try { games = parseGames($('mine').value); } catch (e) { $('err2').textContent = e.message; return; }
    $('judgeOut').innerHTML = games.map((g, i) => {
      const r = L.judge(g, d);
      const bs = g.map(n => ball(n, d.nums.includes(n) ? 'hit' : n === d.bonus ? 'bonushit' : 'dim')).join('');
      const label = r.rank ? `${r.rank}등 당첨` : '낙첨';
      return `<div class="result"><span class="rk ${r.rank ? 'win' : ''}">${label}</span>${bs}<span class="val">${r.count}개 일치${r.bonusHit ? ' + 보너스' : ''}</span></div>`;
    }).join('');
  }
  $('judge').onclick = doJudge;
})();
