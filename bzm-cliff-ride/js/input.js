// 키보드 + 멀티터치 버튼 + 화면 드래그 입력
export const input = { left: false, right: false, jump: false, boost: false, drag: 0, jumpEdge: false };

export function initInput(h) {
  const key = (e, down) => {
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') input.left = down;
    else if (c === 'ArrowRight' || c === 'KeyD') input.right = down;
    else if (c === 'ArrowUp' || c === 'KeyW' || c === 'ShiftLeft' || c === 'ShiftRight') input.boost = down;
    else if (c === 'Space') { if (down && !input.jump) input.jumpEdge = true; input.jump = down; }
    else if (down && (c === 'KeyP' || c === 'Escape')) h.pause();
    else if (down && c === 'KeyM') h.mute();
    else if (down && c === 'KeyR') h.restart();
    else if (down && c === 'KeyV') h.view();
    else if (down && c === 'Enter') h.enter();
    else return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault();
  };
  window.addEventListener('keydown', (e) => { h.unlock(); key(e, true); });
  window.addEventListener('keyup', (e) => key(e, false));
  window.addEventListener('blur', () => { input.left = input.right = input.jump = input.boost = false; input.drag = 0; });

  // 터치 버튼 (멀티터치: 포인터별로 독립)
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k;
    const set = (v) => {
      if (k === 'jump') { if (v && !input.jump) input.jumpEdge = true; input.jump = v; } else input[k] = v;
      el.classList.toggle('on', v);
    };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); h.unlock(); try { el.setPointerCapture(e.pointerId); } catch (_) {} set(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, () => set(false)));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // 화면 드래그 조향
  const cv = document.getElementById('c');
  let dragId = null, x0 = 0;
  cv.addEventListener('pointerdown', (e) => { h.unlock(); if (dragId === null) { dragId = e.pointerId; x0 = e.clientX; } });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId === dragId) input.drag = Math.max(-1, Math.min(1, (e.clientX - x0) / 55)); });
  const end = (e) => { if (e.pointerId === dragId) { dragId = null; input.drag = 0; } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}

export function steerValue() {
  const k = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.drag;
  return Math.max(-1, Math.min(1, k));
}


