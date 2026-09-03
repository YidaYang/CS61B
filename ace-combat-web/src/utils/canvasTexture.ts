import * as THREE from 'three';

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}

/** Soft radial-gradient dot used for clouds, engine glow, explosion cores, flares. */
export function createGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.4, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Fluffy cloud puff made from several overlapping soft blobs. */
export function createCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const blobs = 7;
  for (let i = 0; i < blobs; i++) {
    const x = size * 0.5 + (Math.random() - 0.5) * size * 0.5;
    const y = size * 0.5 + (Math.random() - 0.5) * size * 0.3;
    const r = size * (0.22 + Math.random() * 0.18);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Runway asphalt with painted centerline + threshold stripes, generated at runtime. */
export function createRunwayTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  ctx.fillStyle = '#33383c';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const dashH = 36;
  const gapH = 26;
  for (let y = 40; y < h - 40; y += dashH + gapH) {
    ctx.fillRect(w / 2 - 6, y, 12, dashH);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const stripeCount = 8;
  const stripeW = 14;
  const stripeGap = 10;
  const totalW = stripeCount * (stripeW + stripeGap) - stripeGap;
  const startX = (w - totalW) / 2;
  for (let band = 0; band < 2; band++) {
    const y = band === 0 ? 20 : h - 20 - 60;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(startX + i * (stripeW + stripeGap), y, stripeW, 60);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
