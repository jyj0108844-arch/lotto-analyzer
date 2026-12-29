// 절차적 캔버스 텍스처 (외부 이미지 없음) — v3 고품질 기능시험장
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

// ---------- v4: 고해상도 아스팔트 PBR (1024² color + bump + roughness) ----------
//   골재 입자·모래알·보수 이음매·타르 균열·타이어 자국·기름 얼룩·배수 그레이팅 자국까지 절차적으로 그린다.
export function makeAsphaltTextures(aniso = 8) {
  const S = 1024;
  const r = rng(1234);
  const { c, ctx } = canvas2d(S, S);
  const { c: bc, ctx: bctx } = canvas2d(S, S);
  const { c: rc, ctx: rctx } = canvas2d(S, S);

  // 바탕 (따뜻한 회색 아스팔트)
  const baseG = ctx.createLinearGradient(0, 0, S, S);
  baseG.addColorStop(0, '#63676c');
  baseG.addColorStop(0.5, '#5c6065');
  baseG.addColorStop(1, '#64686d');
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#e2e2e2'; // roughness ≈ 0.886
  rctx.fillRect(0, 0, S, S);

  // 보수 이음매 (직선 시임 2개 — 아스팔트 패치 경계)
  for (const sy of [S * 0.31, S * 0.78]) {
    ctx.fillStyle = 'rgba(40,43,48,0.20)';
    ctx.fillRect(0, sy, S, 3);
    ctx.fillStyle = 'rgba(170,174,180,0.10)';
    ctx.fillRect(0, sy + 3, S, 2);
  }
  ctx.fillStyle = 'rgba(40,43,48,0.16)';
  ctx.fillRect(S * 0.63, 0, 3, S);

  // 큰 얼룩 (보수 자국 / 기름때)
  for (let i = 0; i < 52; i++) {
    const x = r() * S, y = r() * S, rad = 60 + r() * 230;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.58;
    g.addColorStop(0, dark ? 'rgba(42,46,52,0.16)' : 'rgba(156,160,166,0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gr = rctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, dark ? 'rgba(155,155,155,0.4)' : 'rgba(245,245,245,0.32)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = gr;
    rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // 기름 방울 (작고 진한 점 — 아스팔트의 자연스러운 얼룩)
  for (let i = 0; i < 12; i++) {
    const x = r() * S, y = r() * S, rad = 6 + r() * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(20,22,26,0.35)');
    g.addColorStop(0.7, 'rgba(25,27,32,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gr = rctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(90,90,90,0.5)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = gr;
    rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // v4(전융제 님 지시): 타이어 자국·타이어 스침 마모 자국은 그리지 않는다 — 깨끗한 아스팔트 골재만

  // 자갈 골재 (color + bump — 밝고 어두운 입자 섞어 입체감)
  for (let i = 0; i < 52000; i++) {
    const x = r() * S, y = r() * S;
    const w = 1 + r() * 2.8;
    const h = w * (0.65 + r() * 0.65);
    const bright = r();
    const v = bright < 0.62 ? 64 + Math.floor(r() * 96) : 120 + Math.floor(r() * 105);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 4},${0.24 + r() * 0.42})`;
    ctx.fillRect(x, y, w, h);
    const bv = bright < 0.62 ? 70 + Math.floor(r() * 70) : 140 + Math.floor(r() * 110);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.58)`;
    bctx.fillRect(x, y, w, h);
  }
  // 미세 모래알
  for (let i = 0; i < 34000; i++) {
    const x = r() * S, y = r() * S;
    const v = 48 + Math.floor(r() * 165);
    ctx.fillStyle = `rgba(${v},${v},${v},0.24)`;
    ctx.fillRect(x, y, 1.2, 1.2);
  }

  // 가는 균열 (color + bump) — 이어지고 갈라지는 선
  const drawCrack = (g2d, stroke, lw) => {
    g2d.strokeStyle = stroke;
    g2d.lineWidth = lw;
    for (let i = 0; i < 20; i++) {
      let x = r() * S, y = r() * S;
      g2d.beginPath();
      g2d.moveTo(x, y);
      const steps = 5 + Math.floor(r() * 8);
      for (let k = 0; k < steps; k++) {
        x += (r() - 0.5) * 50;
        y += (r() - 0.2) * 26;
        g2d.lineTo(x, y);
        if (r() < 0.28) {
          const bx = x, by = y;
          g2d.lineTo(bx + (r() - 0.5) * 30, by + (r() - 0.5) * 30);
          g2d.moveTo(bx, by);
        }
      }
      g2d.stroke();
    }
  };
  drawCrack(ctx, 'rgba(30,33,38,0.6)', 1.4);
  drawCrack(bctx, 'rgba(28,28,28,0.95)', 2.2);
  drawCrack(rctx, 'rgba(255,255,255,0.6)', 1.7);
  // 타르 봉합선 (검고 반짝이는 굵은 실선)
  ctx.strokeStyle = 'rgba(22,24,28,0.72)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    let x = r() * S, y = r() * S;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.35) * 70; y += (r() - 0.5) * 36; ctx.lineTo(x, y); }
    ctx.stroke();
  }

  // 작은 움푹 파인 자국
  for (let i = 0; i < 24; i++) {
    const x = r() * S, y = r() * S, rad = 3 + r() * 9;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(24,26,30,0.6)');
    g.addColorStop(1, 'rgba(24,26,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gb = bctx.createRadialGradient(x, y, 0, x, y, rad);
    gb.addColorStop(0, 'rgba(36,36,36,0.95)');
    gb.addColorStop(1, 'rgba(36,36,36,0)');
    bctx.fillStyle = gb;
    bctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  const map = tex(c, { aniso, repeat: [1, 1] });
  const bump = tex(bc, { aniso, repeat: [1, 1], srgb: false });
  const rough = tex(rc, { aniso, repeat: [1, 1], srgb: false });
  return { map, rough, bump };
}

// ---------- v4: 선명하고 진한 노란 실선 페인트 (UV 단위 = 미터) ----------
//   전융제 님 지시: 타이어 스침·마모 자국 없이 깨끗하고 진한 황색 페인트만. 미세한 도장 입자감만 살짝.
export function makeYellowPaintTextures(aniso = 8) {
  const S = 256;
  const r = rng(9091);
  const { c, ctx } = canvas2d(S, S);
  const { c: rc, ctx: rctx } = canvas2d(S, S);
  const base = ctx.createLinearGradient(0, 0, S, 0);
  base.addColorStop(0, '#ffc30a');
  base.addColorStop(0.5, '#ffb800');
  base.addColorStop(1, '#ffc30a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#8c8c8c'; // 페인트 반광 (roughness ≈ 0.55)
  rctx.fillRect(0, 0, S, S);
  // 미세한 도장 입자 (아주 은은하게)
  for (let i = 0; i < 6000; i++) {
    const x = r() * S, y = r() * S;
    const bright = r() < 0.55;
    ctx.fillStyle = bright ? `rgba(255,228,90,${0.05 + r() * 0.10})` : `rgba(210,140,0,${0.04 + r() * 0.08})`;
    ctx.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  const map = tex(c, { aniso, repeat: [1, 1] });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const rough = tex(rc, { aniso, repeat: [1, 1], srgb: false });
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { map, rough };
}

// ---------- v4: 배수 그레이팅 (철창살) ----------
export function makeGrateTexture(aniso = 8) {
  const S = 256;
  const { c, ctx } = canvas2d(S, S);
  ctx.fillStyle = '#1e2329';
  ctx.fillRect(0, 0, S, S);
  // 창살
  for (let i = 0; i < 8; i++) {
    const x = i * (S / 8);
    ctx.fillStyle = '#4a525c';
    ctx.fillRect(x + 4, 0, S / 16, S);
    ctx.fillStyle = 'rgba(160,172,186,0.55)';
    ctx.fillRect(x + 5, 0, 2.5, S);
  }
  // 가로 연결대
  for (const y of [S * 0.16, S * 0.5, S * 0.84]) {
    ctx.fillStyle = '#3d444d';
    ctx.fillRect(0, y, S, S / 18);
    ctx.fillStyle = 'rgba(170,180,192,0.4)';
    ctx.fillRect(0, y, S, 2);
  }
  // 테두리
  ctx.strokeStyle = '#5a6470';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, S - 8, S - 8);
  const t = tex(c, { aniso });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- v4: 먼 아파트 단지 (창문 그리드 + 밤 불빛 emissive) ----------
export function makeApartmentTextures(seed = 1, tint = '#cfd4d9') {
  const W = 256, H = 512;
  const r = rng(seed * 7919 + 13);
  const { c, ctx } = canvas2d(W, H);
  const { c: ec, ctx: ectx } = canvas2d(W, H);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);
  // 세로 벽면 줄눈
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(120,128,138,0.22)';
    ctx.fillRect((i + 0.5) * (W / 3) - 2, 0, 4, H);
  }
  const cols = 5, rows = 16;
  const cw = W / cols, rh = H / rows;
  for (let j = 0; j < rows; j++) {
    // 층별 거실 창 + 발코니 라인
    ctx.fillStyle = 'rgba(110,118,128,0.28)';
    ctx.fillRect(4, j * rh + rh * 0.86, W - 8, 2.5);
    for (let i = 0; i < cols; i++) {
      const x = i * cw + cw * 0.18, y = j * rh + rh * 0.18;
      const w = cw * 0.64, h = rh * 0.55;
      const glass = r() < 0.5 ? '#41546b' : '#556b84';
      ctx.fillStyle = glass;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y, w, h * 0.35);
      ctx.fillStyle = 'rgba(40,48,60,0.6)';
      ctx.fillRect(x + w / 2 - 1, y, 2, h);
      if (r() < 0.42) {
        const warm = r() < 0.72 ? '#ffd98a' : '#bfe0ff';
        ectx.fillStyle = warm;
        const ins = 2;
        ectx.fillRect(x + ins, y + ins, w - ins * 2, h - ins * 2);
      }
    }
  }
  // 옥탑
  ctx.fillStyle = 'rgba(90,98,108,0.5)';
  ctx.fillRect(W * 0.3, 6, W * 0.4, 16);
  const map = tex(c, { aniso: 4 });
  const emissive = tex(ec, { aniso: 4 });
  return { map, emissive };
}

// ---------- v4: 인천운전면허시험장 감성 — 베이지 타일 통제실 외벽 ----------
export function makeBeigeTileTexture(aniso = 8) {
  const S = 256;
  const r = rng(8181);
  const { c, ctx } = canvas2d(S, S);
  ctx.fillStyle = '#cfc3a5';
  ctx.fillRect(0, 0, S, S);
  const n = 8; // 8×8 작은 타일
  const cell = S / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = 205 + Math.floor((r() - 0.5) * 26);
      ctx.fillStyle = `rgb(${v + 11},${v + 2},${v - 22})`;
      ctx.fillRect(i * cell + 1.5, j * cell + 1.5, cell - 3, cell - 3);
      // 타일 광택 하이라이트
      const g = ctx.createLinearGradient(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell);
      g.addColorStop(0, 'rgba(255,255,255,0.20)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(60,50,30,0.10)');
      ctx.fillStyle = g;
      ctx.fillRect(i * cell + 2, j * cell + 2, cell - 4, cell - 4);
    }
  }
  // 줄눈
  ctx.strokeStyle = 'rgba(120,108,84,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
  }
  const t = tex(c, { aniso });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- v4: 커스텀 바버 노란 타이어 사이드월 레터링 (BAJEULMO / MAGAZINE 원호 글씨) ----------
//   타월 링(RingGeometry) UV에 그대로 매핑되도록 512² 정사각 캔버스에 원호 글씨를 그린다.
export function makeTireSidewallTexture() {
  const S = 512;
  const { c, ctx } = canvas2d(S, S);
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  // 링 밖으로 글씨가 살짝 넘치지 않게 — 링 밴드의 중앙 반지름 (UV 0.943)
  const R = 241;
  const drawArcText = (text, centerAngle, dir, spread, font, color) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...text];
    const step = spread / Math.max(1, chars.length - 1);
    chars.forEach((ch, i) => {
      const a = centerAngle + dir * (i - (chars.length - 1) / 2) * step;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  };
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 2;
  // 위쪽 원호: BAJEULMO / 아래쪽 원호: MAGAZINE (대칭 배치 — 전융제 님 최종 확정: 영문!)
  drawArcText('BAJEULMO', -Math.PI / 2, +1, 1.28, `900 40px ${KFONT}`, '#ffd21f');
  drawArcText('MAGAZINE', Math.PI / 2, -1, 1.28, `900 40px ${KFONT}`, '#ffd21f');
  // 좌우 별 포인트
  ctx.fillStyle = '#ffd21f';
  for (const a of [0, Math.PI]) {
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 11 : 4.5;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) ctx.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
      else ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    }
    ctx.closePath(); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- v4: 가로등 글로우 (Sprite) ----------
export function makeLampGlowTexture() {
  const S = 128;
  const { c, ctx } = canvas2d(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,244,214,0.95)');
  g.addColorStop(0.25, 'rgba(255,226,170,0.55)');
  g.addColorStop(0.6, 'rgba(255,210,140,0.16)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- v4: 웅덩이 알파 마스크 ----------
export function makePuddleAlphaTexture() {
  const S = 128;
  const r = rng(5150);
  const { c, ctx } = canvas2d(S, S);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(S / 2, S / 2, S * 0.40, S * 0.30, 0.3, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(S / 2 + (r() - 0.5) * S * 0.45, S / 2 + (r() - 0.5) * S * 0.35, S * (0.10 + r() * 0.18), S * (0.08 + r() * 0.15), r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

// ---------- v4: 감점 핀 스프라이트 ("−10") ----------
export function makePinSpriteTexture() {
  const W = 128, H = 128;
  const { c, ctx } = canvas2d(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ff3b30';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(W / 2, 46, 36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2 - 12, 76); ctx.lineTo(W / 2, 112); ctx.lineTo(W / 2 + 12, 76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 36px ${KFONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('−10', W / 2, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 풀밭 ----------
export function makeGrassTexture(aniso = 4) {
  const s = 256;
  const r = rng(777);
  const { c, ctx } = canvas2d(s, s);
  ctx.fillStyle = '#6e9a4c';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 6200; i++) {
    const x = r() * s, y = r() * s;
    const g = 110 + Math.floor(r() * 80);
    ctx.fillStyle = `rgba(${50 + Math.floor(r() * 45)},${g},${44 + Math.floor(r() * 34)},0.5)`;
    ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 3.4);
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * s, y = r() * s, rad = 20 + r() * 50;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < 0.5 ? 'rgba(60,95,40,0.22)' : 'rgba(150,190,90,0.16)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return tex(c, { aniso, repeat: [1, 1] });
}

// ---------- 콘크리트(좁은길 판·건물) ----------
export function makeConcreteTexture(aniso = 4) {
  const s = 512;
  const r = rng(4242);
  const { c, ctx } = canvas2d(s, s);
  ctx.fillStyle = '#c9c6bd';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const x = r() * s, y = r() * s;
    const v = 140 + Math.floor(r() * 90);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 8},0.32)`;
    ctx.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  // 얼룩
  for (let i = 0; i < 16; i++) {
    const x = r() * s, y = r() * s, rad = 25 + r() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(90,88,82,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.strokeStyle = 'rgba(110,106,98,0.4)';
  ctx.lineWidth = 2.5;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (s / 4) * i);
    ctx.lineTo(s, (s / 4) * i);
    ctx.stroke();
  }
  // 미세 균열
  ctx.strokeStyle = 'rgba(90,88,82,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    let x = r() * s, y = r() * s;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 50; y += (r() - 0.4) * 30; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return tex(c, { aniso, repeat: [1, 1] });
}

// ---------- v3: 기능시험장 건물 (고해상도 + 실제 유리 패널 좌표 공유) ----------
// 건물 외벽 34m × 9.5m. 창문 사각형은 건물 로컬 좌표(x 중심: 좌우 -17..17, y: 지면 0..9.5)로 반환.
export function buildingWindowRects() {
  const rects = [];
  // 2층 창 (16개)
  for (let i = 0; i < 16; i++) {
    rects.push({ x: -15.3 + i * 2.04, y: 5.55, w: 1.72, h: 1.5, row: 'upper' });
  }
  // 1층 창 (중앙 출입구 좌우 5개씩)
  for (let i = 0; i < 5; i++) {
    rects.push({ x: -15.1 + i * 2.45, y: 2.15, w: 1.85, h: 2.15, row: 'ground' });
    rects.push({ x: 15.1 - i * 2.45, y: 2.15, w: 1.85, h: 2.15, row: 'ground' });
  }
  return rects;
}

export function makeBuildingTexture() {
  const W = 2048, H = 576;
  const BW = 34, BH = 9.5;
  const { c, ctx } = canvas2d(W, H);
  const px = (x) => (x + BW / 2) * (W / BW);
  const py = (y) => (BH - y) * (H / BH);
  const sx = W / BW, sy = H / BH;

  // 벽체 그라디언트 (위는 밝고 아래는 살짝 어둡게)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#e9e7e1');
  bg.addColorStop(0.72, '#dcd9d1');
  bg.addColorStop(1, '#c7c4bb');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 콘크리트 패널 줄눈 (2.125m 간격 = 8칸)
  ctx.strokeStyle = 'rgba(125,124,118,0.4)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= BW; x += 2.125) {
    const X = px(x - BW / 2);
    ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, H); ctx.stroke();
  }
  for (const y of [4.25, 8.9]) {
    ctx.beginPath(); ctx.moveTo(0, py(y)); ctx.lineTo(W, py(y)); ctx.stroke();
  }
  // 벽체 미세 세로 오염 자국
  const r = rng(31337);
  for (let i = 0; i < 90; i++) {
    const X = r() * W, len = 20 + r() * 120;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(120,120,115,0.14)');
    g.addColorStop(1, 'rgba(120,120,115,0)');
    ctx.fillStyle = g;
    ctx.fillRect(X, py(8.9), 2 + r() * 4, len);
  }

  // 하단 콘크리트 기단 (0..1.05m)
  const plinth = ctx.createLinearGradient(0, py(1.05), 0, H);
  plinth.addColorStop(0, '#a8a59c');
  plinth.addColorStop(1, '#8f8c84');
  ctx.fillStyle = plinth;
  ctx.fillRect(0, py(1.05), W, H - py(1.05));
  // 기단 이음매
  ctx.strokeStyle = 'rgba(70,68,64,0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= BW; x += 4.25) {
    const X = px(x - BW / 2);
    ctx.beginPath(); ctx.moveTo(X, py(1.05)); ctx.lineTo(X, H); ctx.stroke();
  }

  // 상단 파란 띠 + 트림
  ctx.fillStyle = '#1c4f96';
  ctx.fillRect(0, 0, W, py(9.0));
  ctx.fillStyle = '#2f76c8';
  ctx.fillRect(0, py(8.88), W, 4);
  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, py(8.74), W, 3);

  // 창문 (프레임 + 짙은 유리)
  const rects = buildingWindowRects();
  for (const w of rects) {
    const X = px(w.x - w.w / 2), Y = py(w.y + w.h / 2), WW = w.w * sx, HH = w.h * sy;
    // 흰 프레임(외곽)
    ctx.fillStyle = '#f4f5f6';
    ctx.fillRect(X - 5, Y - 5, WW + 10, HH + 10);
    // 어두운 알루미늄 안쪽 프레임
    ctx.fillStyle = '#3a4049';
    ctx.fillRect(X - 1, Y - 1, WW + 2, HH + 2);
    // 유리 (하늘 반사 그라디언트)
    const g = ctx.createLinearGradient(X, Y, X + WW * 0.6, Y + HH);
    g.addColorStop(0, '#bcd9f2');
    g.addColorStop(0.38, '#5f8fbf');
    g.addColorStop(0.62, '#2c4f79');
    g.addColorStop(1, '#1b3354');
    ctx.fillStyle = g;
    ctx.fillRect(X + 2, Y + 2, WW - 4, HH - 4);
    // 사선 하늘 반사 광택
    ctx.save();
    ctx.beginPath(); ctx.rect(X + 2, Y + 2, WW - 4, HH - 4); ctx.clip();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(X + WW * 0.1, Y); ctx.lineTo(X + WW * 0.42, Y); ctx.lineTo(X + WW * 0.18, Y + HH); ctx.lineTo(X - WW * 0.14, Y + HH);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // 창틀 칸막이
    ctx.strokeStyle = '#e9edf1';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(X + WW / 2, Y + 2); ctx.lineTo(X + WW / 2, Y + HH - 2); ctx.stroke();
    if (w.row === 'upper') {
      ctx.beginPath(); ctx.moveTo(X + 2, Y + HH * 0.32); ctx.lineTo(X + WW - 2, Y + HH * 0.32); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(X + 2, Y + HH * 0.28); ctx.lineTo(X + WW - 2, Y + HH * 0.28); ctx.stroke();
    }
    // 창 아래 물때 자국
    const sg = ctx.createLinearGradient(0, Y + HH + 5, 0, Y + HH + 28);
    sg.addColorStop(0, 'rgba(90,90,86,0.25)');
    sg.addColorStop(1, 'rgba(90,90,86,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(X - 4, Y + HH + 5, WW + 8, 24);
  }

  // 중앙 출입구
  const EX = px(-3.3), EW = 6.6 * sx, EY = py(4.1), EH = py(0) - EY;
  // 문 주변 콘크리트 포털
  ctx.fillStyle = '#c3c0b8';
  ctx.fillRect(EX - 18, EY - 14, EW + 36, EH + 14);
  ctx.strokeStyle = '#8c8a83';
  ctx.lineWidth = 4;
  ctx.strokeRect(EX - 18, EY - 14, EW + 36, EH + 14);
  // 문 프레임
  ctx.fillStyle = '#1e242c';
  ctx.fillRect(EX, EY, EW, EH);
  // 유리 문 2짝
  const doorW = EW / 2 - 10;
  for (let i = 0; i < 2; i++) {
    const dx = EX + 8 + i * (doorW + 4);
    const dy = EY + 10;
    const dh = EH - 10;
    const dg = ctx.createLinearGradient(dx, dy, dx + doorW, dy + dh);
    dg.addColorStop(0, '#a9cbe9');
    dg.addColorStop(0.45, '#3f6c9e');
    dg.addColorStop(1, '#16293f');
    ctx.fillStyle = '#d7dde4';
    ctx.fillRect(dx - 3, dy - 3, doorW + 6, dh + 3);
    ctx.fillStyle = dg;
    ctx.fillRect(dx, dy, doorW, dh);
    // 문 손잡이 (세로 크롬 바)
    const hx = i === 0 ? dx + doorW - 16 : dx + 8;
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(hx, dy + dh * 0.42, 7, dh * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(dx + doorW * 0.12, dy, doorW * 0.16, dh);
  }
  // 출입구 위 환영 스트립
  ctx.fillStyle = '#173a6e';
  ctx.fillRect(EX + 4, EY + 12, EW - 8, 30);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 21px ${KFONT}`;
  ctx.fillText('2종소형 기능시험장 · 입장', EX + EW / 2, EY + 28);

  // 간판 (중앙 상단)
  const SX = px(-7.2), SW = 14.4 * sx, SY = py(8.55), SH = 1.55 * sy;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(SX, SY, SW, SH, 16); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#1c4f96';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.roundRect(SX + 4, SY + 4, SW - 8, SH - 8, 13); ctx.stroke();
  // 파란 원형 엠블럼
  ctx.fillStyle = '#1c4f96';
  ctx.beginPath(); ctx.arc(SX + 78, SY + SH / 2, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 34px ${KFONT}`;
  ctx.fillText('2', SX + 78, SY + SH / 2 + 2);
  // 간판 글씨
  ctx.fillStyle = '#12305c';
  ctx.textAlign = 'center';
  ctx.font = `900 86px ${KFONT}`;
  ctx.fillText('기 능 시 험 장', SX + SW / 2 + 30, SY + SH / 2 + 4);
  ctx.fillStyle = '#1c4f96';
  ctx.font = `800 25px ${KFONT}`;
  ctx.fillText('BZM 2종소형 연습장', SX + SW - 150, SY + 30);
  ctx.fillStyle = '#5a7396';
  ctx.font = `700 20px ${KFONT}`;
  ctx.fillText('한국도로교통공단 기능시험 코스 재현', SX + SW - 175, SY + SH - 26);

  // 건물 좌우 끝 배수관
  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(px(-16.7), py(8.8), 10, py(0.2) - py(8.8));
  ctx.fillRect(px(16.7) - 10, py(8.8), 10, py(0.2) - py(8.8));

  return tex(c, { aniso: 8, srgb: true });
}

export function makeBuildingSideTexture() {
  const W = 1024, H = 576;
  const BW = 10, BH = 9.5;
  const { c, ctx } = canvas2d(W, H);
  const px = (x) => (x + BW / 2) * (W / BW);
  const py = (y) => (BH - y) * (H / BH);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#e6e4de');
  bg.addColorStop(1, '#c9c6be');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1c4f96';
  ctx.fillRect(0, 0, W, py(9.0));
  ctx.fillStyle = '#2f76c8';
  ctx.fillRect(0, py(8.88), W, 4);
  ctx.fillStyle = '#a8a59c';
  ctx.fillRect(0, py(1.05), W, H - py(1.05));
  // 측면 창 1줄
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 4; i++) {
      const x = px(-3.9 + i * 2.6), y = py(6.25 - row * 0.0), w = 1.7 * (W / BW), h = 1.4 * (H / BH) * (row === 0 ? 1 : 1);
      if (row === 1) continue;
      ctx.fillStyle = '#f4f5f6'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#a9cbe9'); g.addColorStop(0.5, '#4b77a8'); g.addColorStop(1, '#1e3a5c');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#e9edf1'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    }
  }
  ctx.fillStyle = '#8c8a83';
  ctx.fillRect(0, H - 6, W, 6);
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
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2b3442';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd54a';
    ctx.font = `800 34px ${KFONT}`;
    ctx.fillText('점수', 30, 36);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe28a';
    ctx.font = `700 24px ${KFONT}`;
    ctx.fillText('합격 90 이상', W - 28, 36);
    const str = String(Math.max(0, score)).padStart(3, ' ');
    const dw = 74, dh = 108, dt = 15, gap = 22;
    const totalW = dw * 3 + gap * 2;
    let x = (W - totalW) / 2;
    const y = 62;
    const amber = score >= 90 ? '#ff9e2c' : '#ff5a3c';
    ctx.save();
    ctx.shadowColor = amber;
    ctx.shadowBlur = 16;
    for (const ch of str) {
      if (ch !== ' ') drawSegDigit(ctx, x, y, dw, dh, dt, Number(ch), amber);
      x += dw + gap;
    }
    ctx.restore();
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

// ---------- 철조망 울타리 (v3: 더 촘촘하고 선명하게) ----------
export function makeChainLinkTexture(aniso = 4) {
  const s = 256;
  const { c, ctx } = canvas2d(s, s);
  ctx.clearRect(0, 0, s, s);
  ctx.lineCap = 'round';
  // 금속 와이어 (밝은 선 + 어두운 그림자)
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? 'rgba(70,80,90,0.9)' : 'rgba(205,216,226,0.95)';
    ctx.lineWidth = pass === 0 ? 7 : 3.4;
    for (let i = -s; i < s * 2; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + s, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - s, s); ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

// ---------- 응시자 조끼 등판 패치 (고해상도) ----------
export function makeVestBackTexture() {
  const W = 512, H = 384;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#ff7a00';
  ctx.fillRect(0, 0, W, H);
  // 어깨 그늘
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(120,40,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 반사띠 (은색 테두리)
  const stripe = (y, h) => {
    ctx.fillStyle = '#9fb0c0';
    ctx.fillRect(0, y - 3, W, h + 6);
    ctx.fillStyle = '#eef4fb';
    ctx.fillRect(0, y, W, h);
  };
  stripe(38, 40);
  stripe(H - 84, 40);
  // 흰 패치
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(70, 112, W - 140, 160, 24);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#16305e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(70, 112, W - 140, 160, 24);
  ctx.stroke();
  ctx.fillStyle = '#16305e';
  ctx.font = `900 104px ${KFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('응시자', W / 2, 197);
  return tex(c, { aniso: 8 });
}

// ---------- 응시자 조끼 앞판 (같은 색 + 반사띠 + 작은 번호) ----------
export function makeVestFrontTexture() {
  const W = 512, H = 384;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#ff7a00';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(120,40,0,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const y of [34, H - 80]) {
    ctx.fillStyle = '#9fb0c0'; ctx.fillRect(0, y - 3, W, 46);
    ctx.fillStyle = '#eef4fb'; ctx.fillRect(0, y, W, 40);
  }
  // 지퍼 라인
  ctx.fillStyle = 'rgba(40,40,45,0.5)';
  ctx.fillRect(W / 2 - 4, 0, 8, H);
  // 가슴 작은 로고
  ctx.fillStyle = '#16305e';
  ctx.beginPath(); ctx.roundRect(W / 2 - 110, 150, 220, 76, 16); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 44px ${KFONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BZM 응시', W / 2, 190);
  return tex(c, { aniso: 8 });
}

// ---------- v4: 연료탱크 사이드 데칼 (스타일별 컬러) ----------
export function makeTankDecalTexture(style = 'cruiser') {
  const W = 512, H = 128;
  const { c, ctx } = canvas2d(W, H);
  ctx.clearRect(0, 0, W, H);
  const accent = style === 'bobber' ? '#1c1f24'
    : style === 'naked' ? '#4fd8ff'
      : (style === 'classic' ? '#f2d488' : '#ff9e2c');
  const stripe = style === 'bobber' ? 'rgba(42,46,52,0.92)'
    : (style === 'classic' ? 'rgba(235,225,190,0.9)' : 'rgba(205,212,222,0.9)');
  ctx.strokeStyle = stripe;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(26, 26); ctx.lineTo(W - 26, 26);
  ctx.moveTo(26, H - 26); ctx.lineTo(W - 26, H - 26);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 38); ctx.lineTo(W - 60, 38);
  ctx.moveTo(60, H - 38); ctx.lineTo(W - 60, H - 38);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = style === 'bobber' ? '#1c1f24' : (style === 'classic' ? '#f3e6bd' : '#dfe5ee');
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.font = `800 42px ${KFONT}`;
  ctx.fillText(style === 'bobber' ? 'BOBBER' : (style === 'naked' ? 'STREET' : 'AQUILA'), W / 2 - 78, H / 2 + 2);
  ctx.fillStyle = accent;
  ctx.font = `900 54px ${KFONT}`;
  ctx.fillText(style === 'bobber' ? '48' : (style === 'classic' ? 'CLS' : '300'), W / 2 + 118, H / 2 + 2);
  ctx.shadowBlur = 0;
  return tex(c, { aniso: 8 });
}

// ---------- v3: 미러 글라스 (하늘 + 노면 반사) ----------
export function makeMirrorTexture() {
  const W = 256, H = 256;
  const { c, ctx } = canvas2d(W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.56);
  sky.addColorStop(0, '#3f7ecb');
  sky.addColorStop(0.7, '#8fc0ea');
  sky.addColorStop(1, '#dcecfb');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H * 0.56);
  // 구름 한 점
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(W * 0.32, H * 0.22, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(W * 0.42, H * 0.20, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
  // 지평선 + 노면
  const road = ctx.createLinearGradient(0, H * 0.56, 0, H);
  road.addColorStop(0, '#5c6066');
  road.addColorStop(1, '#3b3f45');
  ctx.fillStyle = road;
  ctx.fillRect(0, H * 0.56, W, H * 0.44);
  // 차선
  ctx.fillStyle = 'rgba(255,214,60,0.9)';
  ctx.fillRect(W * 0.49, H * 0.56, 5, H * 0.44);
  // 유리 광택
  const gl = ctx.createLinearGradient(0, 0, W, H);
  gl.addColorStop(0, 'rgba(255,255,255,0.28)');
  gl.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  gl.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, W, H);
  return tex(c, { aniso: 4 });
}

// ---------- v3: 시험용 번호판 ----------
export function makePlateTexture() {
  const W = 256, H = 128;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#f2f4f6';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#20242a';
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.fillStyle = '#15181d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 56px ${KFONT}`;
  ctx.fillText('바즐모 2종', W / 2, H / 2 + 2);
  return tex(c, { aniso: 4 });
}

// ---------- v3: 정비용 휠 타이어 트레드 노멀 느낌의 텍스처 (선택) ----------
export function makeTireTexture() {
  const W = 256, H = 64;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = '#16171a';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(70,74,82,0.85)';
  ctx.lineWidth = 4;
  for (let i = 0; i < W; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 4); ctx.lineTo(i + 10, H / 2); ctx.lineTo(i, H - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + 8, 4); ctx.lineTo(i + 18, H / 2); ctx.lineTo(i + 8, H - 4); ctx.stroke();
  }
  const t = tex(c, { aniso: 4 });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- 구름 ----------
export function makeCloudTexture() {
  const s = 512;
  const { c, ctx } = canvas2d(s, s);
  ctx.clearRect(0, 0, s, s);
  const r = rng(99);
  for (let i = 0; i < 26; i++) {
    const x = s * (0.18 + r() * 0.64);
    const y = s * (0.45 + (r() - 0.5) * 0.24);
    const rad = s * (0.08 + r() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(250,252,255,0.6)');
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
function fitFont(ctx, text, weight, size, maxW, minSize = 26) {
  let s = size;
  ctx.font = `${weight} ${s}px ${KFONT}`;
  while (ctx.measureText(text).width > maxW && s > minSize) {
    s -= 3;
    ctx.font = `${weight} ${s}px ${KFONT}`;
  }
  return s;
}

export function makeAdBannerTexture({ bg, bg2, accent, title, titleColor, subText, subColor, tag, tagBg, tagText, badge = true, width: W = 1280, height: H = 320 }) {
  const { c, ctx } = canvas2d(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, bg);
  g.addColorStop(1, bg2 || bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(W * 0.56, 0); ctx.lineTo(W * 0.70, 0); ctx.lineTo(W * 0.58, H); ctx.lineTo(W * 0.44, H);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 20, H);
  ctx.fillRect(W - 20, 0, 20, H);
  let tx = 64;
  ctx.textBaseline = 'middle';
  if (tag) {
    ctx.font = `800 34px ${KFONT}`;
    const tw = ctx.measureText(tag).width;
    ctx.fillStyle = tagBg || accent;
    ctx.beginPath();
    ctx.roundRect(tx, 30, tw + 44, 58, 29);
    ctx.fill();
    ctx.fillStyle = tagText || '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(tag, tx + 22, 60);
  }
  const rightReserve = badge ? 262 : 75;
  const maxW = W - 70 - rightReserve;
  const size = fitFont(ctx, title, 900, Math.round(H * 0.40), maxW, 42);
  ctx.fillStyle = titleColor || '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = `900 ${size}px ${KFONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillText(title, 68, H * 0.50);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  if (subText) {
    const s2 = fitFont(ctx, subText, 700, Math.round(H * 0.155), maxW, 24);
    ctx.fillStyle = subColor || titleColor || '#ffffff';
    ctx.font = `700 ${s2}px ${KFONT}`;
    ctx.fillText(subText, 70, H * 0.845);
  }
  if (badge) {
    const cx = W - rightReserve / 2 - 10, cy = H / 2, r = Math.min(80, H * 0.27);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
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
