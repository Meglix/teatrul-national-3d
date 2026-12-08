import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { mulberry32 } from '../util/random.ts';

/**
 * Procedural textures, drawn once on canvases at start-up. No photographs:
 * every pattern (parquet, damask, gilded ornaments, the painted ceiling and
 * the stage backdrop) is generated here, so nothing with third-party rights
 * ships with the app.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, repeat = true): Texture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const GOLD = '#c9a24a';
const GOLD_LIGHT = '#f0d68a';
const GOLD_DARK = '#7d5a1e';
const IVORY = '#efe4cc';
const IVORY_SHADE = '#d9c9a6';

function goldStroke(ctx: CanvasRenderingContext2D, width: number) {
  ctx.lineWidth = width;
  ctx.strokeStyle = GOLD;
  ctx.lineCap = 'round';
}

/** Horizontal gilded moulding band with a highlight. */
function band(ctx: CanvasRenderingContext2D, y: number, h: number, w: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, GOLD_DARK);
  g.addColorStop(0.35, GOLD_LIGHT);
  g.addColorStop(0.6, GOLD);
  g.addColorStop(1, GOLD_DARK);
  ctx.fillStyle = g;
  ctx.fillRect(0, y, w, h);
}

/** Dark varnished parquet (planks along the hall). 1 tile ≈ 2 m. */
export function parquetTexture(): Texture {
  const [c, ctx] = canvas(512, 512);
  const rnd = mulberry32(11);
  const plankW = 32;
  for (let x = 0; x < 512; x += plankW) {
    let y = -Math.floor(rnd() * 200);
    while (y < 512) {
      const len = 140 + rnd() * 160;
      const l = 22 + rnd() * 10;
      ctx.fillStyle = `hsl(${20 + rnd() * 8}, ${45 + rnd() * 15}%, ${l}%)`;
      ctx.fillRect(x, y, plankW, len);
      // grain
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const gx = x + 4 + rnd() * (plankW - 8);
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.bezierCurveTo(gx + 3, y + len * 0.3, gx - 3, y + len * 0.7, gx, y + len);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x, y + len - 1, plankW, 2);
      y += len;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, 0, 1.5, 512);
  }
  return toTexture(c);
}

/** Deep red damask wall covering. 1 tile ≈ 0.8 m. */
export function damaskTexture(base = '#5e1218', motif = 'rgba(140, 40, 40, 0.55)'): Texture {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = motif;
  const drawMotif = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 46 * s);
    ctx.bezierCurveTo(cx + 34 * s, cy - 30 * s, cx + 30 * s, cy + 8 * s, cx, cy + 46 * s);
    ctx.bezierCurveTo(cx - 30 * s, cy + 8 * s, cx - 34 * s, cy - 30 * s, cx, cy - 46 * s);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy - 4 * s, 9 * s, 0, Math.PI * 2);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.fillStyle = motif;
  };
  drawMotif(64, 64, 1);
  drawMotif(192, 192, 1);
  drawMotif(192, -64, 1);
  drawMotif(64, 320, 1);
  drawMotif(-64, 192, 1);
  drawMotif(320, 64, 1);
  return toTexture(c);
}

/** Parapet front of the first tier: ivory balustrade with gilded rails. 1 tile ≈ 1.3 m wide. */
export function balustradeTexture(): Texture {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = IVORY_SHADE;
  ctx.fillRect(0, 0, 512, 256);
  band(ctx, 0, 34, 512);
  band(ctx, 222, 34, 512);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * (512 / n);
    const g = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
    g.addColorStop(0, '#b9a881');
    g.addColorStop(0.45, '#fbf3df');
    g.addColorStop(1, '#a89670');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 14, 40);
    ctx.lineTo(cx + 14, 40);
    ctx.bezierCurveTo(cx + 8, 80, cx + 28, 150, cx + 16, 214);
    ctx.lineTo(cx - 16, 214);
    ctx.bezierCurveTo(cx - 28, 150, cx - 8, 80, cx - 14, 40);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - 18, 118, 36, 6);
  }
  return toTexture(c);
}

/** Parapet front of the second tier: ivory panels with gilded cartouches and scrolls. */
export function reliefTexture(): Texture {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, 0, 512, 256);
  band(ctx, 0, 26, 512);
  band(ctx, 230, 26, 512);
  goldStroke(ctx, 5);
  for (let i = 0; i < 2; i++) {
    const x0 = i * 256;
    ctx.strokeRect(x0 + 18, 46, 220, 164);
    // cartouche
    ctx.beginPath();
    ctx.ellipse(x0 + 128, 128, 34, 44, 0, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.fillStyle = GOLD_LIGHT;
    ctx.beginPath();
    ctx.ellipse(x0 + 122, 118, 14, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // scrolls
    goldStroke(ctx, 6);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x0 + 128 + dir * 40, 128);
      ctx.bezierCurveTo(x0 + 128 + dir * 70, 80, x0 + 128 + dir * 100, 170, x0 + 128 + dir * 86, 120);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x0 + 128 + dir * 86, 112, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return toTexture(c);
}

/** Parapet front of the third tier: ivory with gilded festoons (garlands). */
export function festoonTexture(): Texture {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, 0, 512, 256);
  band(ctx, 0, 24, 512);
  band(ctx, 232, 24, 512);
  goldStroke(ctx, 9);
  for (let i = 0; i < 2; i++) {
    const x0 = i * 256;
    ctx.beginPath();
    ctx.moveTo(x0 + 10, 60);
    ctx.quadraticCurveTo(x0 + 128, 210, x0 + 246, 60);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(x0 + 10, 60, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GOLD_LIGHT;
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const x = x0 + 10 + 236 * t;
      const y = 60 + (1 - (2 * t - 1) ** 2) * 75;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(c);
}

/** Underside of the tiers and box ceilings: ivory coffers with gilded edges. */
export function sofitTexture(): Texture {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = IVORY_SHADE;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = IVORY;
  ctx.fillRect(16, 16, 224, 224);
  goldStroke(ctx, 4);
  ctx.strokeRect(16, 16, 224, 224);
  ctx.beginPath();
  ctx.arc(128, 128, 40, 0, Math.PI * 2);
  ctx.stroke();
  return toTexture(c);
}

/** Wall above the boxes and the cove: ivory with gilded pilasters and lunettes. */
export function friezeTexture(): Texture {
  const [c, ctx] = canvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#f3ead6');
  g.addColorStop(1, IVORY_SHADE);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  goldStroke(ctx, 6);
  for (let i = 0; i < 2; i++) {
    const x0 = i * 256;
    ctx.beginPath();
    ctx.arc(x0 + 128, 200, 80, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(201,162,74,0.35)';
    ctx.beginPath();
    ctx.arc(x0 + 128, 200, 70, Math.PI, 0);
    ctx.fill();
    band(ctx, 0, 240, 512);
    ctx.fillStyle = GOLD;
    ctx.fillRect(x0 + 2, 0, 12, 256);
  }
  band(ctx, 0, 0, 512);
  ctx.clearRect(0, 0, 0, 0);
  return toTexture(c);
}

/**
 * The painted ceiling: a radial composition in ivory and gold with painted
 * panels (sky and clouds) between gilded ribs, and a rosette in the middle
 * where the chandelier hangs. Mapped by plan position (x, z).
 */
export function ceilingTexture(): Texture {
  const S = 1024;
  const [c, ctx] = canvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.fillStyle = '#efe5cf';
  ctx.fillRect(0, 0, S, S);
  const ribs = 12;
  const rnd = mulberry32(5);
  // Painted panels
  for (let i = 0; i < ribs; i++) {
    const a0 = (i / ribs) * Math.PI * 2;
    const a1 = ((i + 1) / ribs) * Math.PI * 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 130, cy + Math.sin(a0) * 130);
    ctx.arc(cx, cy, 470, a0 + 0.04, a1 - 0.04);
    ctx.arc(cx, cy, 130, a1 - 0.04, a0 + 0.04, true);
    ctx.closePath();
    ctx.clip();
    const g = ctx.createRadialGradient(cx, cy, 120, cx, cy, 480);
    g.addColorStop(0, '#f7e8c4');
    g.addColorStop(0.45, i % 2 ? '#c9d6dc' : '#e3c9b4');
    g.addColorStop(1, '#a9b9c0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // soft clouds
    for (let k = 0; k < 9; k++) {
      const a = a0 + (a1 - a0) * rnd();
      const r = 180 + rnd() * 260;
      ctx.fillStyle = `rgba(255,250,240,${0.25 + rnd() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 30 + rnd() * 40, 16 + rnd() * 20, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Gilded ribs and rings
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 14;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 125, cy + Math.sin(a) * 125);
    ctx.lineTo(cx + Math.cos(a) * 500, cy + Math.sin(a) * 500);
    ctx.stroke();
  }
  for (const [r, w] of [
    [130, 18],
    [300, 6],
    [475, 22],
  ] as const) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Rosette
  const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
  rg.addColorStop(0, GOLD_LIGHT);
  rg.addColorStop(0.5, GOLD);
  rg.addColorStop(1, GOLD_DARK);
  ctx.fillStyle = rg;
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const r = i % 2 ? 80 : 118;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  // Outer ivory frame with gold scrolls
  ctx.fillStyle = '#eadfc6';
  ctx.beginPath();
  ctx.rect(0, 0, S, S);
  ctx.arc(cx, cy, 486, 0, Math.PI * 2, true);
  ctx.fill();
  goldStroke(ctx, 5);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 505, cy + Math.sin(a) * 505, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  return toTexture(c, false);
}

/**
 * Stage backdrop: an evocative, generic painted scene (dusk sky, a moon and a
 * row of classical arches) — invented for the demo, not any production.
 */
export function backdropTexture(): Texture {
  const [c, ctx] = canvas(1024, 512);
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#0f1b3d');
  sky.addColorStop(0.55, '#3a4f8a');
  sky.addColorStop(0.8, '#c98a6a');
  sky.addColorStop(1, '#e9b57a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);
  const rnd = mulberry32(3);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) ctx.fillRect(rnd() * 1024, rnd() * 220, 1.5, 1.5);
  const moon = ctx.createRadialGradient(760, 120, 10, 760, 120, 90);
  moon.addColorStop(0, 'rgba(255,248,225,1)');
  moon.addColorStop(0.4, 'rgba(255,240,200,0.9)');
  moon.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(760, 120, 90, 0, Math.PI * 2);
  ctx.fill();
  // distant hills
  ctx.fillStyle = '#24284a';
  ctx.beginPath();
  ctx.moveTo(0, 420);
  for (let x = 0; x <= 1024; x += 32) ctx.lineTo(x, 390 + Math.sin(x * 0.012) * 18 + rnd() * 6);
  ctx.lineTo(1024, 512);
  ctx.lineTo(0, 512);
  ctx.fill();
  // arcade silhouette
  ctx.fillStyle = '#151630';
  ctx.fillRect(0, 300, 1024, 212);
  ctx.fillStyle = sky;
  for (let i = 0; i < 7; i++) {
    const x = 40 + i * 140;
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x, 380);
    ctx.arc(x + 45, 380, 45, Math.PI, 0);
    ctx.lineTo(x + 90, 512);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 200, 120, 0.25)';
  ctx.fillRect(0, 490, 1024, 22);
  return toTexture(c, false);
}
