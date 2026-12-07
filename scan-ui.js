/* 용지 사진으로 확인: 사진 -> QR 인식 -> 확인/수정 -> 기존 판정 로직 */
(function () {
  'use strict';
  const L = window.Lotto, SC = window.LottoScan, $ = id => document.getElementById(id);
  const ball = (n, cls) => `<span class="ball ${L.colorOf(n)} ${cls || ''}">${n}</span>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FAIL = 'QR이 잘 안 보여요. 밝은 곳에서 다시 찍어 주세요';
  const sheets = []; // {round, games:[{kind, nums, valid}], src}
  let seq = 0;

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => res({ img, url }); img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('이미지를 열 수 없습니다')); };
      img.src = url;
    });
  }
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  function tryJsQR(img, sx, sy, sw, sh, maxSide, inv) {
    const k = Math.min(1, maxSide / Math.max(sw, sh)), w = Math.max(40, Math.round(sw * k)), h = Math.max(40, Math.round(sh * k));
    cv.width = w; cv.height = h; ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    return window.jsQR(d.data, w, h, { inversionAttempts: inv ? 'attemptBoth' : 'dontInvert' });
  }
  async function decodeQR(img) {
    const W = img.naturalWidth, H = img.naturalHeight; let r;
    for (const side of [1600, 1000, 2400, 700]) { r = tryJsQR(img, 0, 0, W, H, side, false); if (r && SC.parseLottoQR(r.data)) return r.data; await new Promise(f => setTimeout(f)); }
    // 사진이 크고 QR이 작을 때: 겹치는 조각으로 나눠서 시도
    const tw = Math.round(W * 0.6), th = Math.round(H * 0.6);
    for (const [x, y] of [[0, 0], [W - tw, 0], [0, H - th], [W - tw, H - th], [Math.round((W - tw) / 2), Math.round((H - th) / 2)]]) {
      r = tryJsQR(img, x, y, tw, th, 1600, false); if (r && SC.parseLottoQR(r.data)) return r.data; await new Promise(f => setTimeout(f));
    }
    r = tryJsQR(img, 0, 0, W, H, 1200, true); if (r) return r.data;
    return r ? r.data : null;
  }

  async function handleFiles(files) {
    const list = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|bmp|gif)$/i.test(f.name));
    $('scanMsg').textContent = '';
    if (!list.length) { $('scanMsg').textContent = '이미지 파일을 선택하세요.'; return; }
    let added = 0, failed = 0;
    for (const f of list) {
      const id = ++seq, item = document.createElement('div'); item.className = 'thumb';
      item.innerHTML = `<div class="ph"></div><div class="st">인식 중…</div>`; $('scanPrev').appendChild(item);
      try {
        const { img, url } = await loadImage(f);
        item.querySelector('.ph').style.backgroundImage = `url("${url}")`;
        const text = await decodeQR(img);
        const parsed = text && SC.parseLottoQR(text);
        if (!parsed) {
          failed++; item.classList.add('bad');
          item.querySelector('.st').textContent = text ? '로또 용지 QR이 아니에요' : FAIL;
        } else if (sheets.some(s => s.text === text)) {
          item.querySelector('.st').textContent = '이미 읽은 용지예요';
        } else {
          sheets.push({ id, text, round: parsed.round, games: parsed.games }); added++;
          item.classList.add('good'); item.querySelector('.st').textContent = `${parsed.round}회 · ${parsed.games.length}게임 인식`;
        }
      } catch (e) { failed++; item.classList.add('bad'); item.querySelector('.st').textContent = e.message || FAIL; }
    }
    if (failed && !added) $('scanMsg').textContent = FAIL;
    else if (failed) $('scanMsg').textContent = `${failed}장은 인식하지 못했어요. 그 용지는 ${FAIL.replace('QR이 잘 안 보여요. ', '')}`;
    if (added) renderConfirm();
    $('scanCam').value = ''; $('scanPick').value = '';
  }

  function renderConfirm() {
    const box = $('scanConfirm'); $('scanOut').innerHTML = '';
    if (!sheets.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<h3>이 번호가 맞나요?</h3><div class="warn">틀린 곳이 있으면 고친 뒤 확인하세요. (사진 흐림 등으로 잘못 읽힐 수 있어요)</div>` +
      sheets.map((s, si) => `<div class="sheet" data-si="${si}"><div class="pickrow"><b>${si + 1}번째 용지</b><label>회차 <input type="number" class="rd" min="1" max="${L.latest.no}" value="${s.round}"></label>` +
        `<button class="btn ghost rm" type="button" data-si="${si}">용지 삭제</button></div>` +
        s.games.map((g, gi) => `<div class="gm" data-gi="${gi}"><span class="L">${String.fromCharCode(65 + gi)}</span>` +
          g.nums.map(n => `<input type="number" class="nn" min="1" max="45" value="${n}" aria-label="번호">`).join('') +
          `<small>${esc(g.kind)}${g.valid ? '' : ' · 읽기 오류, 고쳐 주세요'}</small></div>`).join('') + '</div>').join('') +
      `<div class="actions"><button class="btn" id="scanOk" type="button">이 번호가 맞아요 · 판정하기</button><button class="btn ghost" id="scanClear" type="button">모두 지우기</button></div><div class="warn" id="scanErr" style="color:#e0301e"></div>`;
    box.querySelectorAll('.rm').forEach(b => b.onclick = () => { sheets.splice(+b.dataset.si, 1); renderConfirm(); });
    $('scanClear').onclick = () => { sheets.length = 0; $('scanPrev').innerHTML = ''; renderConfirm(); };
    $('scanOk').onclick = judgeSheets;
  }

  function judgeSheets() {
    const out = []; $('scanErr').textContent = '';
    for (const [si, el] of [...document.querySelectorAll('#scanConfirm .sheet')].entries()) {
      const round = parseInt(el.querySelector('.rd').value, 10);
      const games = [...el.querySelectorAll('.gm')].map(r => [...r.querySelectorAll('.nn')].map(i => i.value === '' ? NaN : +i.value));
      const err = SC.validateSheet(round, games, L.latest.no);
      if (err) { $('scanErr').textContent = `${si + 1}번째 용지: ${err}`; return; }
      out.push({ round, games: games.map(a => a.slice().sort((x, y) => x - y)) });
    }
    $('scanOut').innerHTML = out.map((s, i) => {
      const d = L.drawByNo(s.round);
      return `<div class="card inner"><b>${i + 1}번째 용지 · ${d.no}회</b> (${d.date})<div class="result">${d.nums.map(n => ball(n, 'sm')).join('')}<span class="plus">+</span>${ball(d.bonus, 'sm')}</div>` +
        s.games.map((g, gi) => {
          const r = L.judge(g, d);
          const bs = g.map(n => ball(n, d.nums.includes(n) ? 'hit' : n === d.bonus ? 'bonushit' : 'dim')).join('');
          return `<div class="result"><span class="L">${String.fromCharCode(65 + gi)}</span><span class="rk ${r.rank ? 'win' : ''}">${r.rank ? r.rank + '등 당첨' : '낙첨'}</span>${bs}<span class="val">${r.count}개 일치${r.bonusHit ? ' + 보너스' : ''}</span></div>`;
        }).join('') + '</div>';
    }).join('');
    $('scanOut').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('scanCamBtn').onclick = () => $('scanCam').click();
  $('scanPickBtn').onclick = () => $('scanPick').click();
  $('scanCam').onchange = e => handleFiles(e.target.files);
  $('scanPick').onchange = e => handleFiles(e.target.files);
  window.LottoScanUI = { handleFiles, sheets };
})();
