/**
 * [INPUT]: depends on SilkBackgroundPreset from ./types and hexToRgb/rgbToHex from ./color
 * [OUTPUT]: exports SILK_BACKGROUNDS, deriveSilkPaletteFromHex, drawSilkFlowBackground
 * [POS]: Rockshot-inspired double domain-warped fbm silk flow field backdrop renderer & complementary hue palette generator with LRU canvas cache inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { SilkBackgroundPreset } from './types';
import { hexToRgb, rgbToHex } from './color';

export const SILK_BACKGROUNDS: SilkBackgroundPreset[] = [
  {
    id: 'silk-aurora',
    name: '流光彩缎',
    tag: '摄影丝绸',
    colorA: '#1E1B4B',
    colorB: '#6D28D9',
    colorC: '#EC4899',
    dark: true,
    seed: 17,
  },
  {
    id: 'silk-gold',
    name: '金箔和纸',
    tag: '温润暖金',
    colorA: '#F5EFE0',
    colorB: '#E7CBA0',
    colorC: '#D69F6A',
    dark: false,
    seed: 42,
  },
  {
    id: 'silk-mist',
    name: '极光柔雾',
    tag: '淡彩浅丝',
    colorA: '#EFF3FA',
    colorB: '#C7D2FE',
    colorC: '#FBCFE8',
    dark: false,
    seed: 73,
  },
  {
    id: 'silk-abyss',
    name: '深海丝绒',
    tag: '暗调高级',
    colorA: '#0B132B',
    colorB: '#1C4E80',
    colorC: '#0F766E',
    dark: true,
    seed: 91,
  },
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360 / 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return rgbToHex(
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  );
}

/**
 * Rockshot AnnotateBackdropPalette port:
 * Takes the vivid anchor hue of a photo, derives a secondary hue 70° away and a crest hue 40°
 * away, and pairs light photos with deep luminous silk & dark photos with soft bright silk.
 */
export function deriveSilkPaletteFromHex(anchorHex: string, imageIsLight: boolean): {
  colorA: string;
  colorB: string;
  colorC: string;
  dark: boolean;
} {
  const { r, g, b } = hexToRgb(anchorHex);
  const [h, s] = rgbToHsl(r, g, b);
  const sat = Math.max(0.32, Math.min(0.76, s));

  if (imageIsLight) {
    // Light photo → deep editorial silk backdrop
    return {
      colorA: hslToHex(h - 20, sat * 0.72, 0.14),
      colorB: hslToHex(h, sat * 0.85, 0.34),
      colorC: hslToHex(h + 70, sat * 0.78, 0.46),
      dark: true,
    };
  }
  // Dark photo → soft radiant pastel silk backdrop
  return {
    colorA: hslToHex(h - 15, sat * 0.36, 0.92),
    colorB: hslToHex(h, sat * 0.52, 0.80),
    colorC: hslToHex(h + 70, sat * 0.56, 0.74),
    dark: false,
  };
}

// ============================================================
// Double Domain-Warped Value-Noise fBm (1/4-res cached field)
// ============================================================

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number): number {
  let v = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    v += amp * valueNoise(x * freq, y * freq, seed + i * 19);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

const silkCache = new Map<string, HTMLCanvasElement>();
const MAX_SILK_CACHE = 12;

function renderSilkFieldCanvas(
  fw: number,
  fh: number,
  colorA: string,
  colorB: string,
  colorC: string,
  dark: boolean,
  seed: number,
): HTMLCanvasElement {
  const key = `${fw}x${fh}:${colorA}:${colorB}:${colorC}:${dark ? 1 : 0}:${seed}`;
  const cached = silkCache.get(key);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = fw;
  off.height = fh;
  const octx = off.getContext('2d')!;
  const imgData = octx.createImageData(fw, fh);
  const data = imgData.data;

  const cA = hexToRgb(colorA);
  const cB = hexToRgb(colorB);
  const cC = hexToRgb(colorC);

  for (let py = 0; py < fh; py++) {
    const ny = py / fh;
    for (let px = 0; px < fw; px++) {
      const nx = px / fw;
      // Domain warp pass 1 + pass 2 (Rockshot AnnotateBackdropFlowField spirit)
      const qx = fbm(nx * 2.1 + 0.4, ny * 2.1 + 0.2, seed);
      const qy = fbm(nx * 2.1 + 5.2, ny * 2.1 + 1.3, seed + 7);
      const warp = fbm(nx * 2.2 + qx * 2.4, ny * 2.2 + qy * 2.4, seed + 31);

      // Folded silk ribbon wave
      const diag = nx * 0.55 + ny * 0.45;
      const t1 = Math.max(0, Math.min(1, warp * 1.15));
      const t2 = Math.max(0, Math.min(1, Math.sin((diag + warp * 1.35) * Math.PI) * 0.5 + 0.5));
      // Crest sheen on bright fold peaks
      const crest = Math.pow(Math.max(0, warp - 0.52) / 0.48, 2.2) * (dark ? 38 : 24);

      const abR = cA.r + (cB.r - cA.r) * t1;
      const abG = cA.g + (cB.g - cA.g) * t1;
      const abB = cA.b + (cB.b - cA.b) * t1;

      const r = Math.max(0, Math.min(255, abR + (cC.r - abR) * (t2 * 0.62) + crest));
      const g = Math.max(0, Math.min(255, abG + (cC.g - abG) * (t2 * 0.62) + crest));
      const b = Math.max(0, Math.min(255, abB + (cC.b - abB) * (t2 * 0.62) + crest));

      const idx = (py * fw + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  octx.putImageData(imgData, 0, 0);

  if (silkCache.size >= MAX_SILK_CACHE) {
    const oldest = silkCache.keys().next().value;
    if (oldest) silkCache.delete(oldest);
  }
  silkCache.set(key, off);
  return off;
}

export function drawSilkFlowBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spec: { colorA: string; colorB: string; colorC: string; dark: boolean; seed: number },
): void {
  const longSide = 160;
  const aspect = h / Math.max(1, w);
  const fw = aspect >= 1 ? Math.max(64, Math.round(longSide / aspect)) : longSide;
  const fh = aspect >= 1 ? longSide : Math.max(64, Math.round(longSide * aspect));

  const field = renderSilkFieldCanvas(
    fw,
    fh,
    spec.colorA,
    spec.colorB,
    spec.colorC,
    spec.dark,
    spec.seed,
  );

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Scale low-res field up smoothly (overscan slightly to avoid edge bleed when blurred)
  if ('filter' in ctx) {
    ctx.filter = 'blur(26px)';
  }
  ctx.drawImage(field, -36, -36, w + 72, h + 72);
  ctx.filter = 'none';

  // Subtle editorial vignette for optical depth
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.45,
    Math.min(w, h) * 0.25,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.78,
  );
  vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vig.addColorStop(1, spec.dark ? 'rgba(0, 0, 0, 0.26)' : 'rgba(20, 16, 32, 0.08)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
