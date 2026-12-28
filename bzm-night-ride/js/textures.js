// Procedural canvas textures for BZM NIGHT RIDE (no external image assets).
import * as THREE from 'three';

const ROAD_W = 10.4;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function makeGlowTexture() {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeAsphaltTextures(maxAniso = 4) {
  const size = 512;
  // ---- colour map ----
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 0.6 + Math.random() * 1.6;
    const v = 20 + Math.random() * 55;
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 9},${0.2 + Math.random() * 0.4})`;
    ctx.fillRect(x, y, w, w);
  }
  ctx.strokeStyle = 'rgba(4,6,10,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 70;
      y += Math.random() * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  // ---- roughness map (dark = glossy wet, light = rougher) ----
  const rc = makeCanvas(size, size);
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#6a6a6a';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 64; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 30 + Math.random() * 90;
    const g = rctx.createRadialGradient(x, y, 0, x, y, rad);
    if (Math.random() < 0.58) {
      g.addColorStop(0, 'rgba(18,18,18,0.8)');
      g.addColorStop(1, 'rgba(18,18,18,0)');
    } else {
      g.addColorStop(0, 'rgba(135,135,135,0.45)');
      g.addColorStop(1, 'rgba(135,135,135,0)');
    }
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(x, y, rad, rad * (0.35 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }
  // wet tyre-track streaks running along the road (v axis)
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * size;
    const w = 8 + Math.random() * 28;
    const g = rctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(14,14,14,0)');
    g.addColorStop(0.5, 'rgba(14,14,14,0.6)');
    g.addColorStop(1, 'rgba(14,14,14,0)');
    rctx.fillStyle = g;
    rctx.fillRect(x - w, 0, w * 2, size);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, roughnessMap };
}

// One tile = ROAD_W (10.4m) wide x 16m long
export function makeMarkingTexture(aniso = 4) {
  const w = 256;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const px = w / ROAD_W;
  const toX = (x) => (x + ROAD_W / 2) * px;

  // dashed lane dividers at x = ±1.5
  ctx.shadowColor = '#bfeaff';
  ctx.shadowBlur = 7;
  ctx.fillStyle = 'rgba(240,248,255,1)';
  const lwDash = 0.2 * px;
  for (const lx of [-1.5, 1.5]) {
    const cx = toX(lx);
    for (const y0 of [0, 256]) {
      ctx.fillRect(cx - lwDash / 2, y0 + 14, lwDash, 100);
    }
  }
  // solid neon edge lines at x = ±4.45
  const lwEdge = 0.15 * px;
  for (const lx of [-4.45, 4.45]) {
    const cx = toX(lx);
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 9;
    ctx.fillStyle = 'rgba(110,232,255,0.95)';
    ctx.fillRect(cx - lwEdge / 2, 0, lwEdge, h);
  }
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

// One tile = 12m of guardrail with a cyan reflector dot
export function makeRailTexture(aniso = 4) {
  const w = 64;
  const h = 32;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#4a525e');
  g.addColorStop(0.35, '#262c34');
  g.addColorStop(1, '#10141a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(160,175,192,0.35)';
  ctx.fillRect(0, h * 0.42, w, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(0, h * 0.62, w, 2);
  ctx.shadowColor = '#7fe9ff';
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#c8f6ff';
  ctx.fillRect(w / 2 - 2, h * 0.36, 5, h * 0.3);
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

export function makeWindowTexture() {
  const w = 128;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, w, h);
  const cols = 5;
  const rows = 14;
  const cw = w / cols;
  const ch = h / rows;
  const colours = ['#ffd9a0', '#ffd9a0', '#ffe9c4', '#bfe4ff', '#bfe4ff', '#7fe9ff', '#ff7a92'];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (Math.random() < 0.42) {
        ctx.globalAlpha = 0.55 + Math.random() * 0.45;
        ctx.fillStyle = colours[Math.floor(Math.random() * colours.length)];
        const x = k * cw + 4;
        const y = r * ch + 4;
        ctx.fillRect(x, y, cw - 8, ch - 8);
      }
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function makeSignTexture() {
  const w = 700;
  const h = 250;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0e15';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = 'italic 900 122px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#e5e9ef';
  ctx.fillText('BZM', 34, 128);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#2c3645';
  ctx.fillRect(352, 46, 4, h - 92);

  ctx.font = 'italic 900 56px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#ff2d55';
  ctx.fillText('NIGHT RIDE', 378, 100);
  ctx.font = '600 26px Arial, sans-serif';
  ctx.fillStyle = '#7fe9ff';
  ctx.fillText('BAJEULMO · WET HIGHWAY 24', 380, 164);
  ctx.font = '700 34px Arial, sans-serif';
  ctx.fillStyle = '#e5e9ef';
  ctx.fillText('▲ 2 km', 380, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makePlateTexture() {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b0d11';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(225,232,242,0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2f5fa';
  ctx.font = 'italic 900 60px "Arial Black", Impact, sans-serif';
  ctx.fillText('BZM', w / 2, 50);
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('BAJEULMO', w / 2, 100);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeBackTexture() {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 98px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#dfe5ee';
  ctx.fillText('BZM', w / 2, h / 2 - 4);
  ctx.shadowBlur = 0;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeNeonTexture(text, color) {
  const w = 512;
  const h = 160;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const size = text.length > 6 ? 86 : text.length > 4 ? 104 : 128;
  ctx.font = `italic 900 ${size}px "Arial Black", Impact, "Malgun Gothic", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 34;
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + 4);
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(text, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Vertical gradient sky dome texture for each weather mode (top → horizon → below).
export function makeSkyTextures() {
  const build = (stops) => {
    const w = 16;
    const h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    for (const [p, col] of stops) g.addColorStop(p, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return {
    clear: build([
      [0.0, '#020614'],
      [0.3, '#06102a'],
      [0.43, '#102a5c'],
      [0.485, '#1b3a78'],
      [0.505, '#0c1a3a'],
      [0.55, '#050a16'],
      [1.0, '#02040a'],
    ]),
    drizzle: build([
      [0.0, '#01040d'],
      [0.3, '#040a18'],
      [0.44, '#0a182c'],
      [0.49, '#102138'],
      [0.51, '#081222'],
      [0.56, '#04070d'],
      [1.0, '#010204'],
    ]),
    storm: build([
      [0.0, '#010206'],
      [0.32, '#03060c'],
      [0.45, '#081422'],
      [0.495, '#0c1a29'],
      [0.515, '#060b13'],
      [0.56, '#030508'],
      [1.0, '#010203'],
    ]),
  };
}

// Small equirectangular night-city environment used for wet specular reflections.
export function makeEnvironmentTexture() {
  const w = 1024;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#010206');
  g.addColorStop(0.34, '#04070d');
  g.addColorStop(0.46, '#0a1826');
  g.addColorStop(0.5, '#16324a');
  g.addColorStop(0.56, '#05080e');
  g.addColorStop(1.0, '#010204');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'lighter';
  const palettes = ['#22d3ee', '#22d3ee', '#8fb8ff', '#ffd9a0', '#ffcc88', '#22d3ee', '#8fb8ff', '#7fd8e8'];
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w;
    const y = (0.445 + Math.random() * 0.085) * h;
    const rx = 30 + Math.random() * 110;
    const ry = 8 + Math.random() * 20;
    const col = palettes[Math.floor(Math.random() * palettes.length)];
    const rg = ctx.createRadialGradient(x, y, 0, x, y, rx);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.globalAlpha = 0.15 + Math.random() * 0.2;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // little sharp light dots along the horizon
  ctx.globalAlpha = 1;
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * w;
    const y = (0.47 + Math.random() * 0.06) * h;
    const cols = ['#fff2d8', '#8fe9ff', '#ffd9a0', '#bfe4ff'];
    ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
    ctx.fillRect(x, y, 3 + Math.random() * 12, 1.6);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
