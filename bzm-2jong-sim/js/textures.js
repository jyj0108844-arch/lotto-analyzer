// 절차적 캔버스 텍스처 (외부 이미지 없음) — 밝은 낮 기능시험장
import * as THREE from 'three';

export const KFONT = '"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo","Nanum Gothic","Noto Sans CJK KR",sans-serif';

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function tex(c, { aniso = 4, repeat = null, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- 아스팔트 ----------
export function makeAsphaltTextures(aniso = 8) {
  const size = 512;
  const r = rng(1234);
  const { c, ctx } = canvas2d(size, size);
  ctx.fillStyle = '#8d9094';
  ctx.fillRect(0, 0, size, size);
  // 큰 얼룩
  for (let i = 0; i < 26; i++) {
    const x = r() * size, y = r() * size, rad = 40 + r() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.5;
    g.addColorStop(0, dark ? 'rgba(96,100,105,0.11)' : 'rgba(170,173,176,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // 자갈 알갱이
  for (let i = 0; i < 14000; i++) {
    const x = r() * size, y = r() * size;
    const w = 0.7 + r() * 1.8;
    const v = 96 + Math.floor(r() * 110);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},${0.22 + r() * 0.35})`;
    ctx.fillRect(x, y, w, w);
  }
  // 미세 균열
  ctx.strokeStyle = 'rgba(70,73,78,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    let x = r() * size, y = r() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 60;
      y += (r() - 0.3) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const map = tex(c, { aniso, repeat: [1, 1] });

  // 거칠기 맵 (조금 더 밝고 매끄러운 패치 = 약간 반사)
  const rc = canvas2d(size, size);
  rc.ctx.fillStyle = '#c8c8c8';
  rc.ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const x = r() * size, y = r() * size, rad = 30 + r() * 90;
    const g = rc.ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() < 0.5 ? 'rgba(160,160,160,0.5)' : 'rgba(225,225,225,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    rc.ctx.fillStyle = g;
    rc.ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const rough = tex(rc.c, { aniso, repeat: [1, 1], srgb: false });
  return { map, rough };
}

// ---------- 풀밭 ----------
export function makeGrassTexture(aniso = 4) {
  const s = 256;
  const r = rng(777);
  const { c, ctx } = canvas2d(s, s);
  ctx.fillStyle = '#7fa25a';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 5200; i++) {
    const x = r() * s, y = r() * s;
    const g = 120 + Math.floor(r() * 70);
    ctx.fillStyle = `rgba(${60 + Math.floor(r() * 40)},${g},${52 + Math.floor(r() * 30)},0.45)`;
    ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 3);
  }
  return tex(c, { aniso, repeat: [1, 1] });
}

// ---------- 콘크리트(좁은길 판·건물) ----------
export function makeConcreteTexture(aniso = 4) {
  const s = 256;
  const r = rng(4242);
  const { c, ctx } = canvas2d(s, s);
  ctx.fillStyle = '#cfccc4';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 3800; i++) {
    const x = r() * s, y = r() * s;
    const v = 150 + Math.floor(r() * 80);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 8},0.35)`;
    ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
  }
  ctx.strokeStyle = 'rgba(120,116,108,0.35)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (s / 4) * i);
    ctx.lineTo(s, (s / 4) * i);
    ctx.stroke();
  }
  return tex(c, { aniso, repeat: [1, 1] });
}

// ---------- 기능시험장 건물 외벽 ----------
export function makeBuildingTexture() {
  const W = 1024, H = 288;
  const { c, ctx } = canvas2d(W, H);
  // 벽
  ctx.fillStyle = '#eeece6';
  ctx.fillRect(0, 0, W, H);
  // 패널 줄눈
  ctx.strokeStyle = 'rgba(150,150,148,0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  // 상단 파란 띠
  ctx.fillStyle = '#1f5aa6';
  ctx.fillRect(0, 0, W, 26);
  ctx.fillStyle = '#2f77c9';
  ctx.fillRect(0, 26, W, 6);
  // 창문 3줄 (2·3층)
  const glass = (x, y, w, h) => {
    ctx.fillStyle = '#f7f7f5';
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#9fc4e8');
    g.addColorStop(0.5, '#5c86b4');
    g.addColorStop(1, '#3f6591');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(240,244,248,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  };
  for (let row = 0; row < 2; row++) {
    const y = 48 + row * 52;
    for (let i = 0; i < 16; i++) {
      const x = 22 + i * 62;
      if (i >= 7 && i <= 8 && row === 0) continue; // 중앙 간판 자리
      glass(x, y, 44, 36);
    }
  }
  // 1층 창/문
  for (let i = 0; i < 6; i++) {
    glass(40 + i * 70, 190, 50, 70);
    glass(W - 100 - i * 70, 190, 50, 70);
  }
  // 중앙 출입구
  ctx.fillStyle = '#e2e0d8';
  ctx.fillRect(W / 2 - 70, 150, 140, 138);
  ctx.fillStyle = '#2c3c4e';
  ctx.fillRect(W / 2 - 58, 170, 116, 118);
  ctx.strokeStyle = '#cfd6de';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(W / 2, 170); ctx.lineTo(W / 2, 288); ctx.stroke();
  // 간판
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W / 2 - 150, 40, 300, 56);
  ctx.strokeStyle = '#1f5aa6';
  ctx.lineWidth = 4;
  ctx.strokeRect(W / 2 - 150, 40, 300, 56);
  ctx.fillStyle = '#13305c';
  ctx.font = `900 44px ${KFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('기 능 시 험 장', W / 2, 70);
  // 하단 띠
  ctx.fillStyle = '#b9bfc6';
  ctx.fillRect(0, H - 8, W, 8);
  const t = tex(c, { aniso: 8, srgb: true });
  return t;
}

export function makeBuildingSideTexture() {
  const W = 512, H = 288;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#e6e4de';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1f5aa6';
  ctx.fillRect(0, 0, W, 26);
  ctx.fillStyle = '#2f77c9';
  ctx.fillRect(0, 26, W, 6);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      const x = 30 + i * 78, y = 52 + row * 56;
      ctx.fillStyle = '#f7f7f5'; ctx.fillRect(x - 3, y - 3, 50, 40);
      const g = ctx.createLinearGradient(x, y, x + 44, y + 34);
      g.addColorStop(0, '#9fc4e8'); g.addColorStop(1, '#3f6591');
      ctx.fillStyle = g; ctx.fillRect(x, y, 44, 34);
    }
  }
  ctx.fillStyle = '#b9bfc6';
  ctx.fillRect(0, H - 8, W, 8);
  return tex(c, { aniso: 4 });
}

// ---------- 전광판(점수) ----------
const SEG = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd',
};
function drawSegDigit(ctx, x, y, w, h, t, digit, color) {
  const on = SEG[digit] || '';
  ctx.fillStyle = color;
  const seg = (name) => {
    ctx.beginPath();
    const g = 2.5;
    if (name === 'a') ctx.roundRect(x + g, y, w - g * 2, t, t / 2);
    if (name === 'g') ctx.roundRect(x + g, y + h / 2 - t / 2, w - g * 2, t, t / 2);
    if (name === 'd') ctx.roundRect(x + g, y + h - t, w - g * 2, t, t / 2);
    if (name === 'f') ctx.roundRect(x, y + g, t, h / 2 - g, t / 2);
    if (name === 'b') ctx.roundRect(x + w - t, y + g, t, h / 2 - g, t / 2);
    if (name === 'e') ctx.roundRect(x, y + h / 2, t, h / 2 - g, t / 2);
    if (name === 'c') ctx.roundRect(x + w - t, y + h / 2, t, h / 2 - g, t / 2);
    ctx.fill();
  };
  for (const s of on) seg(s);
}

export function makeScoreboardDisplay() {
  const W = 512, H = 192;
  const { c, ctx } = canvas2d(W, H);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let last = null;

  function draw(score, opts = {}) {
    const key = `${score}|${opts.pass}|${opts.dq || ''}`;
    if (key === last) return;
    last = key;
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2b3442';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    // 헤더
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd54a';
    ctx.font = `800 34px ${KFONT}`;
    ctx.fillText('점수', 30, 36);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe28a';
    ctx.font = `700 24px ${KFONT}`;
    ctx.fillText('합격 90 이상', W - 28, 36);
    // 숫자
    const str = String(Math.max(0, score)).padStart(3, ' ');
    const dw = 74, dh = 108, dt = 15, gap = 22;
    const totalW = dw * 3 + gap * 2;
    let x = (W - totalW) / 2;
    const y = 62;
    const amber = score >= 90 ? '#ff9e2c' : '#ff5a3c';
    ctx.save();
    ctx.shadowColor = amber;
    ctx.shadowBlur = 14;
    for (const ch of str) {
      if (ch !== ' ') drawSegDigit(ctx, x, y, dw, dh, dt, Number(ch), amber);
      x += dw + gap;
    }
    ctx.restore();
    // 실격 표시
    if (opts.dq) {
      ctx.fillStyle = 'rgba(8,10,14,0.86)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff5a3c';
      ctx.textAlign = 'center';
      ctx.font = `900 84px ${KFONT}`;
      ctx.fillText('실 격', W / 2, H / 2 + 6);
    } else if (opts.pass === false) {
      ctx.fillStyle = '#ff5a3c';
      ctx.textAlign = 'left';
      ctx.font = `800 22px ${KFONT}`;
      ctx.fillText('불합격', 30, 156);
    } else if (opts.pass === true) {
      ctx.fillStyle = '#39d353';
      ctx.textAlign = 'left';
      ctx.font = `800 22px ${KFONT}`;
      ctx.fillText('합격', 30, 156);
    }
    texture.needsUpdate = true;
  }
  draw(100);
  return { canvas: c, texture, draw };
}

// ---------- 바닥에 칠한 코스 이름 라벨 ----------
export function makeLabelTexture(text, { color = '#ffffff', bg = null, sub = '', w = 512, h = 128, border = null, font = 800, size = 64 } = {}) {
  const { c, ctx } = canvas2d(w, h);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 18);
    ctx.fill();
  }
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(7, 7, w - 14, h - 14, 16);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `${font} ${size}px ${KFONT}`;
  if (!bg) {
    ctx.lineWidth = Math.max(6, size * 0.14);
    ctx.strokeStyle = 'rgba(16,26,42,0.62)';
    ctx.strokeText(text, w / 2, sub ? h * 0.40 : h / 2 + 2);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, sub ? h * 0.40 : h / 2 + 2);
  if (sub) {
    ctx.font = `700 ${Math.round(size * 0.42)}px ${KFONT}`;
    if (!bg) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(16,26,42,0.6)';
      ctx.strokeText(sub, w / 2, h * 0.78);
    }
    ctx.fillStyle = color;
    ctx.fillText(sub, w / 2, h * 0.78);
  }
  return tex(c, { aniso: 8 });
}

// ---------- 철조망 울타리 ----------
export function makeChainLinkTexture(aniso = 4) {
  const s = 128;
  const { c, ctx } = canvas2d(s, s);
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(120,132,140,0.95)';
  ctx.lineWidth = 3;
  for (let i = -s; i < s * 2; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + s, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - s, s); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

// ---------- 응시자 조끼 등판 패치 ----------
export function makeVestBackTexture() {
  const W = 256, H = 192;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#ff8a00';
  ctx.fillRect(0, 0, W, H);
  // 반사띠
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(0, 22, W, 18);
  ctx.fillRect(0, H - 40, W, 18);
  // 흰 패치
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(34, 56, W - 68, 80, 14);
  ctx.fill();
  ctx.strokeStyle = '#16305e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(34, 56, W - 68, 80, 14);
  ctx.stroke();
  ctx.fillStyle = '#16305e';
  ctx.font = `900 52px ${KFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('응시자', W / 2, 98);
  return tex(c, { aniso: 4 });
}

// ---------- 연료탱크(검정+주황 스트라이프) ----------
export function makeTankTexture() {
  const W = 256, H = 128;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#1a1c21';
  ctx.fillRect(0, 0, W, H);
  // 적도(가로) 띠
  ctx.fillStyle = '#ffb400';
  ctx.fillRect(0, H * 0.44, W, H * 0.12);
  ctx.fillStyle = '#ff6a00';
  ctx.fillRect(0, H * 0.40, W, H * 0.035);
  ctx.fillRect(0, H * 0.565, W, H * 0.035);
  return tex(c, { aniso: 4 });
}

// ---------- 구름 ----------
export function makeCloudTexture() {
  const s = 256;
  const { c, ctx } = canvas2d(s, s);
  ctx.clearRect(0, 0, s, s);
  const r = rng(99);
  for (let i = 0; i < 16; i++) {
    const x = s * (0.22 + r() * 0.56);
    const y = s * (0.42 + (r() - 0.5) * 0.22);
    const rad = s * (0.10 + r() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.55, 'rgba(250,252,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 현수막 ----------
export function makeBannerTexture() {
  const W = 1024, H = 96;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#17427a';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffb400';
  ctx.fillRect(0, 0, 14, H);
  ctx.fillRect(W - 14, 0, 14, H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 46px ${KFONT}`;
  ctx.fillText('바즐모 BZM · 2종소형 기능시험 연습장', W / 2, H / 2 + 2);
  return tex(c, { aniso: 4 });
}

// ---------- v2: 시험장 펜스·건물 광고 현수막 (채널 홍보 배너) ----------
// 외부 이미지 없이 캔버스로 그리는 실내외 배너. 한국 야외 현수막 느낌으로 큰 제목 + 서브 문구 + 태그.
function fitFont(ctx, text, weight, size, maxW, minSize = 26) {
  let s = size;
  ctx.font = `${weight} ${s}px ${KFONT}`;
  while (ctx.measureText(text).width > maxW && s > minSize) {
    s -= 3;
    ctx.font = `${weight} ${s}px ${KFONT}`;
  }
  return s;
}

export function makeAdBannerTexture({ bg, bg2, accent, title, titleColor, subText, subColor, tag, tagBg, tagText, badge = true, width: W = 1024, height: H = 256 }) {
  const { c, ctx } = canvas2d(W, H);
  // 바탕(위에서 아래로 살짝 그라디언트)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, bg);
  g.addColorStop(1, bg2 || bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 대각선 광택
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(W * 0.56, 0); ctx.lineTo(W * 0.70, 0); ctx.lineTo(W * 0.58, H); ctx.lineTo(W * 0.44, H);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 좌우 포인트 바
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 16, H);
  ctx.fillRect(W - 16, 0, 16, H);
  // 태그(작은 캡슐)
  let tx = 52;
  ctx.textBaseline = 'middle';
  if (tag) {
    ctx.font = `800 27px ${KFONT}`;
    const tw = ctx.measureText(tag).width;
    ctx.fillStyle = tagBg || accent;
    ctx.beginPath();
    ctx.roundRect(tx, 24, tw + 36, 46, 23);
    ctx.fill();
    ctx.fillStyle = tagText || '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(tag, tx + 18, 48);
  }
  // 제목
  const rightReserve = badge ? 210 : 60;
  const maxW = W - 56 - rightReserve;
  const size = fitFont(ctx, title, 900, Math.round(H * 0.40), maxW, 34);
  ctx.fillStyle = titleColor || '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = `900 ${size}px ${KFONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillText(title, 54, H * 0.50);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // 서브 문구
  if (subText) {
    const s2 = fitFont(ctx, subText, 700, Math.round(H * 0.155), maxW, 20);
    ctx.fillStyle = subColor || titleColor || '#ffffff';
    ctx.font = `700 ${s2}px ${KFONT}`;
    ctx.fillText(subText, 56, H * 0.845);
  }
  // 오른쪽 재생 배지
  if (badge) {
    const cx = W - rightReserve / 2 - 8, cy = H / 2, r = Math.min(64, H * 0.27);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.30, cy - r * 0.46);
    ctx.lineTo(cx + r * 0.52, cy);
    ctx.lineTo(cx - r * 0.30, cy + r * 0.46);
    ctx.closePath();
    ctx.fill();
  }
  return tex(c, { aniso: 8 });
}
