import * as THREE from 'three';
import { COURT, WIMBLEDON_COLORS } from './constants';

/**
 * Generates high-resolution Wimbledon Centre Court ryegrass texture with exact ITF chalk lines,
 * authentic mowed stripes, and subtle baseline serving wear patches.
 */
export function createCourtTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const totalW = COURT.doublesWidth + COURT.runoffSide * 2;
  const totalL = COURT.length + COURT.runoffBack * 2;
  const canvasW = 1024;
  const canvasH = 2048;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;

  const toX = (mX: number) => ((mX + totalW / 2) / totalW) * canvasW;
  const toY = (mZ: number) => ((mZ + totalL / 2) / totalL) * canvasH;

  // Base darker surround grass
  ctx.fillStyle = WIMBLEDON_COLORS.surroundGrass;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Inner court apron stripe pattern (subtle alternating bands running length-wise)
  const numStripes = 18;
  const stripeStartX = -COURT.halfDoublesWidth - 0.6;
  const stripeEndX = COURT.halfDoublesWidth + 0.6;
  const stripeW = (stripeEndX - stripeStartX) / numStripes;

  for (let i = 0; i < numStripes; i++) {
    const x0 = toX(stripeStartX + i * stripeW);
    const x1 = toX(stripeStartX + (i + 1) * stripeW);
    ctx.fillStyle =
      i % 2 === 0 ? WIMBLEDON_COLORS.grassLightStripe : WIMBLEDON_COLORS.grassDarkStripe;
    ctx.fillRect(x0, toY(-COURT.halfLength - 1.2), x1 - x0 + 1, toY(COURT.halfLength + 1.2) - toY(-COURT.halfLength - 1.2));
  }

  // Subtle organic turf grain
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * canvasW;
    const gy = Math.random() * canvasH;
    const alpha = Math.random() * 0.06;
    ctx.fillStyle = i % 2 === 0 ? `rgba(180,220,120,${alpha})` : `rgba(8,32,14,${alpha})`;
    ctx.fillRect(gx, gy, 2, 3);
  }

  // Authentic subtle Week-2 Wimbledon baseline wear marks
  const drawWear = (mz: number, rx: number, ry: number, alpha: number) => {
    const cx = toX(0);
    const cy = toY(mz);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    grad.addColorStop(0, `rgba(162, 138, 92, ${alpha})`);
    grad.addColorStop(0.55, `rgba(130, 122, 74, ${alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(46, 111, 53, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(COURT.halfLength + 0.1, 140, 48, 0.34);
  drawWear(-COURT.halfLength - 0.1, 140, 48, 0.34);

  // Subtle crisp chalk white ITF lines
  ctx.fillStyle = '#f8f8f2';
  const drawRectLine = (xMin: number, xMax: number, zMin: number, zMax: number) => {
    const px = toX(xMin);
    const py = toY(zMin);
    const pw = Math.max(2, toX(xMax) - px);
    const ph = Math.max(2, toY(zMax) - py);
    ctx.fillRect(px, py, pw, ph);
  };

  const lw = COURT.lineWidth / 2;
  const bw = COURT.baselineWidth / 2;

  // Baselines (100mm slightly thicker for clarity)
  drawRectLine(-COURT.halfDoublesWidth - lw, COURT.halfDoublesWidth + lw, -COURT.halfLength - bw, -COURT.halfLength + bw);
  drawRectLine(-COURT.halfDoublesWidth - lw, COURT.halfDoublesWidth + lw, COURT.halfLength - bw, COURT.halfLength + bw);

  // Doubles sidelines
  drawRectLine(-COURT.halfDoublesWidth - lw, -COURT.halfDoublesWidth + lw, -COURT.halfLength - bw, COURT.halfLength + bw);
  drawRectLine(COURT.halfDoublesWidth - lw, COURT.halfDoublesWidth + lw, -COURT.halfLength - bw, COURT.halfLength + bw);

  // Singles sidelines
  drawRectLine(-COURT.halfSinglesWidth - lw, -COURT.halfSinglesWidth + lw, -COURT.halfLength, COURT.halfLength);
  drawRectLine(COURT.halfSinglesWidth - lw, COURT.halfSinglesWidth + lw, -COURT.halfLength, COURT.halfLength);

  // Service lines
  drawRectLine(-COURT.halfSinglesWidth, COURT.halfSinglesWidth, -COURT.serviceLineDist - lw, -COURT.serviceLineDist + lw);
  drawRectLine(-COURT.halfSinglesWidth, COURT.halfSinglesWidth, COURT.serviceLineDist - lw, COURT.serviceLineDist + lw);

  // Center service line
  drawRectLine(-lw, lw, -COURT.serviceLineDist, COURT.serviceLineDist);

  // Baseline center marks (10 cm inward ticks)
  drawRectLine(-lw, lw, COURT.halfLength - 0.14, COURT.halfLength);
  drawRectLine(-lw, lw, -COURT.halfLength, -COURT.halfLength + 0.14);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  // Subtle bump map for grass micro-texture
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    const v = 105 + Math.floor(Math.random() * 48);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 16);

  return { map, bumpMap };
}

/**
 * Generates crisp braided tennis net mesh with white cord top tape.
 */
export function createNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Mesh cords
  ctx.strokeStyle = 'rgba(28, 32, 30, 0.88)';
  ctx.lineWidth = 2.4;
  const step = 12;
  for (let x = 0; x <= 256; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Thick white canvas top tape band
  ctx.fillStyle = '#f8f8f3';
  ctx.fillRect(0, 0, 256, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft radial contact shadow disc for grounding players and tennis ball.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 18, 10, 0.52)');
  grad.addColorStop(0.55, 'rgba(6, 18, 10, 0.22)');
  grad.addColorStop(1, 'rgba(6, 18, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Wimbledon backstop banner texture with classic royal green/purple branding.
 */
export function createBackstopBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e3c23';
  ctx.fillRect(0, 0, 1024, 160);

  // Subtle purple horizontal trim ribbon
  ctx.fillStyle = '#3b1a5a';
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillStyle = '#c9a227';
  ctx.fillRect(0, 24, 1024, 3);
  ctx.fillRect(0, 152, 1024, 3);

  ctx.fillStyle = 'rgba(248, 248, 242, 0.9)';
  ctx.font = '600 38px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WIMBLEDON   ·   CENTRE COURT   ·   SW19', 512, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Far-end Centre Court emerald scoreboard facade with analog Wimbledon clock and subtle typography.
 */
export function createScoreboardFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0b2d1c';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle inner purple framing stripe
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 1000, 232);
  ctx.fillStyle = '#3b1a5a';
  ctx.fillRect(14, 14, 996, 44);

  // Top Header
  ctx.fillStyle = '#f4ebd0';
  ctx.font = '600 24px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THE CHAMPIONSHIPS  ·  WIMBLEDON', 512, 37);

  // Left Court Metadata
  ctx.fillStyle = '#dbe7de';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CENTRE COURT', 48, 118);
  ctx.fillStyle = '#9db7a6';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText('23.77m × 8.23m · RYEGRASS', 48, 154);
  ctx.fillText('EST. 1877 · SW19 LONDON', 48, 186);

  // Right Classic Analog Clock
  const cx = 900;
  const cy = 148;
  const r = 64;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f8f8f3';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#c9a227';
  ctx.stroke();

  // Clock ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (r - 12), cy - Math.cos(a) * (r - 12));
    ctx.lineTo(cx + Math.sin(a) * (r - 5), cy - Math.cos(a) * (r - 5));
    ctx.strokeStyle = '#0b2619';
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.stroke();
  }
  // Hands (2:00 PM classic Wimbledon afternoon)
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 28, cy - 16);
  ctx.strokeStyle = '#0b2619';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - 42);
  ctx.strokeStyle = '#006633';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#c9a227';
  ctx.fill();

  // Center subtle score motif
  ctx.fillStyle = 'rgba(201,162,39,0.22)';
  ctx.fillRect(420, 96, 184, 110);
  ctx.strokeStyle = 'rgba(201,162,39,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(420, 96, 184, 110);
  ctx.fillStyle = '#f8f8f3';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SW19', 512, 146);
  ctx.fillStyle = '#e7dec0';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ALL ENGLAND CLUB', 512, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
