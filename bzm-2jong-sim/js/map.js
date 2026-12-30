// v4: 결과 화면 미니 탑뷰 맵 + 감점 지점 이름표
//   - 코스 경계선(노란 검지선)·주행 궤적·감점 핀을 한 장의 캔버스에 그린다(위에서 내려다본 지도).
//   - 진행 거리 d → 가로(오른쪽), 좌우 x → 세로.
import { COURSES, ORDER, courseBoundaryLines } from './course.js?v=35';

// 감점이 난 자리를 사람이 읽는 이름으로: "굴절코스 1번 코너"
export function locatePenalty(p) {
  const cid = p.course;
  const c = COURSES[cid];
  if (!c) return '시험장';
  const name = c.name;
  const x = p.x ?? 0;
  const d = p.d ?? 0;
  if (cid === 'guljeol') {
    if (d < 5.0) return `${name} 출입구 레인`;
    if (x <= -7.0 && d >= 5.5 && d <= 10.0) return `${name} 2번 코너 (오른쪽 90°)`;
    if (d <= 8.4) return `${name} 1번 코너 (왼쪽 90°)`;
    return `${name} 출구 레인`;
  }
  if (cid === 'gokseon') {
    if (d < 24.5) return `${name} 진입 호`;
    if (d < 31.0) return `${name} S자 중간`;
    return `${name} 출구 호`;
  }
  if (cid === 'jopbeun') {
    if (d < 40.0) return `${name} 진입 램프`;
    if (d <= 55.0) return `${name} 좁은길 판 위`;
    return `${name} 출구부`;
  }
  if (cid === 'slalom') {
    const cones = c.cones || [];
    let bi = -1, bd = 1e9;
    cones.forEach((cn, i) => { const dd = Math.abs(cn.d - d); if (dd < bd) { bd = dd; bi = i; } });
    if (bi >= 0 && bd <= 2.4) return `${name} ${bi + 1}번 콘`;
    if (d < 58.0) return `${name} 입구`;
    return `${name} 출구`;
  }
  return name;
}

export function locatePenaltyShort(p) {
  // 코스 이름을 뺀 짧은 이름 (핀 카드용)
  const full = locatePenalty(p);
  const c = COURSES[p.course];
  if (c && full.startsWith(c.name)) return full.slice(c.name.length).trim() || c.name;
  return full;
}

function collectGeom(mode) {
  const ids = mode === 'full' ? ORDER : [mode];
  const segs = [];
  const extras = [];
  for (const id of ids) {
    const c = COURSES[id];
    if (!c) continue;
    for (const s of courseBoundaryLines(c)) segs.push(s);
    if (id === 'jopbeun' && c.plank) {
      const pl = c.plank;
      const x0 = pl.x - pl.halfW, x1 = pl.x + pl.halfW;
      segs.push([x0, pl.d0, x1, pl.d0], [x1, pl.d0, x1, pl.d1], [x1, pl.d1, x0, pl.d1], [x0, pl.d1, x0, pl.d0]);
    }
    if (id === 'slalom' && c.cones) {
      for (const cn of c.cones) {
        // v4.6: 지점마다 콘 3개 가로 묶음 — 지도에도 세 콘을 찍는다
        if (cn.parts) for (const pt of cn.parts) extras.push({ type: 'cone', x: pt.x, d: pt.d });
        else extras.push({ type: 'cone', x: cn.x, d: cn.d });
      }
    }
    if (c.geo && c.geo.mid) extras.push({ type: 'label', text: c.icon, x: c.geo.mid.x, d: c.geo.mid.d - 1.4 });
  }
  return { ids, segs, extras };
}

export function drawRunMap(canvas, result) {
  if (!canvas) return;
  const W = 640, H = 300;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // 배경
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#14233a');
  bg.addColorStop(1, '#0d1828');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // 옅은 격자
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy <= H; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

  const mode = result.mode || 'full';
  const { ids, segs, extras } = collectGeom(mode);
  const trace = result.trace || null;
  const penalties = (result.penalties || []).filter((p) => typeof p.x === 'number' && typeof p.d === 'number');

  // 경계 계산
  let dmin = 1e9, dmax = -1e9, xmin = 1e9, xmax = -1e9;
  const add = (x, d) => { if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (d < dmin) dmin = d; if (d > dmax) dmax = d; };
  for (const s of segs) { add(s[0], s[1]); add(s[2], s[3]); }
  for (const e of extras) add(e.x, e.d);
  if (trace) for (let i = 0; i < trace.d.length; i++) add(trace.x[i], trace.d[i]);
  for (const p of penalties) add(p.x, p.d);
  if (!isFinite(dmin)) { add(0, 0); add(1, 1); }

  const padL = 20, padR = 20, padT = 26, padB = 20;
  const dw = Math.max(1, dmax - dmin), dh = Math.max(1, xmax - xmin);
  const s = Math.min((W - padL - padR) / dw, (H - padT - padB) / dh);
  const ox = padL + ((W - padL - padR) - dw * s) / 2;
  const oy = padT + ((H - padT - padB) - dh * s) / 2;
  const PX = (x, d) => [ox + (d - dmin) * s, oy + (x - xmin) * s];

  // 코스 이름표 (① ② ③ ④)
  if (ids.length > 1) {
    const zoneCenters = { guljeol: [1.0, 11.0], gokseon: [-13.5, 29.5], jopbeun: [-17.4, 47.5], slalom: [-17.4, 70.0] };
    ctx.font = '800 13px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const id of ids) {
      const zc = zoneCenters[id];
      if (!zc) continue;
      const [px, py] = PX(zc[0], zc[1]);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(COURSES[id].icon, px, Math.max(12, py - 28));
    }
  }

  // 코스 경계선 (노란 검지선)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffc41f';
  ctx.lineWidth = Math.max(1.4, Math.min(3, 0.10 * s));
  for (const g of segs) {
    const [x1, y1] = PX(g[0], g[1]);
    const [x2, y2] = PX(g[2], g[3]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  // 콘
  for (const e of extras) {
    if (e.type !== 'cone') continue;
    const [px, py] = PX(e.x, e.d);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // 주행 궤적 (이번 도전)
  if (trace && trace.d && trace.d.length > 1) {
    ctx.strokeStyle = 'rgba(53,224,255,0.9)';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < trace.d.length; i++) {
      const [px, py] = PX(trace.x[i], trace.d[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // 출발/현재 위치 점
    const [sx, sy] = PX(trace.x[0], trace.d[0]);
    ctx.fillStyle = '#39d353'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
  }
  // 감점 핀 (빨간 번호 원)
  penalties.forEach((p, i) => {
    const [px, py] = PX(p.x, p.d);
    ctx.fillStyle = 'rgba(255,59,48,0.25)';
    ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), px, py + 0.5);
  });
  // 범례
  ctx.font = '700 10.5px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillText('노란 선 = 검지선 · 파란 선 = 내 주행 · 빨간 핀 = 감점', 12, 13);
}
