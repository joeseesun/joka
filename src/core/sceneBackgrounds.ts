/**
 * [INPUT]: depends on SceneBackgroundId from ./types and createPaperNoisePattern from ./textures
 * [OUTPUT]: exports drawSceneBackground painting 10 curated procedural designer backdrops (silk-wave, swiss-grid, topography, sun-halo, risograph-duo, botanical-shadow, cyber-horizon, ceramic-terrazzo, ink-mountain, prism-glass)
 * [POS]: curated architectural/artistic backdrop engine inside core/, called by paintStageBackdrop when ResolvedBackground.kind === 'scene'
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { SceneBackgroundId } from './types';

function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** 1. 丝绸流体：温润象牙底配柔光半透明丝绸波纹。 */
function paintSilkWave(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#F5F2F8';
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.25, h * 0.18, 0, w * 0.25, h * 0.18, w * 0.85);
  glow.addColorStop(0, 'rgba(221, 214, 254, 0.55)');
  glow.addColorStop(0.55, 'rgba(251, 207, 232, 0.25)');
  glow.addColorStop(1, 'rgba(245, 242, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const ribbons: [number, number, string][] = [
    [0.24, 0.08, 'rgba(167, 139, 250, 0.16)'],
    [0.52, 0.12, 'rgba(244, 114, 182, 0.12)'],
    [0.78, 0.09, 'rgba(96, 165, 250, 0.13)'],
  ];
  for (const [yRatio, amp, color] of ribbons) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * yRatio);
    ctx.bezierCurveTo(
      w * 0.32,
      h * (yRatio - amp),
      w * 0.68,
      h * (yRatio + amp * 1.15),
      w,
      h * (yRatio - 0.04),
    );
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** 2. 建筑蓝图：包豪斯级精密比例坐标线与十字定位标。 */
function paintSwissGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#F6F5F0';
  ctx.fillRect(0, 0, w, h);

  const step = Math.max(54, Math.round(w / 18));
  ctx.strokeStyle = 'rgba(24, 24, 32, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Registration crosshairs at major intersections
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = step * 3; x < w - step; x += step * 4) {
    for (let y = step * 3; y < h - step; y += step * 4) {
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + 6, y);
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x, y + 6);
    }
  }
  ctx.stroke();
}

/** 3. 等高地形：矿物石膏底上的流畅有机等高线。 */
function paintTopography(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#ECECE7';
  ctx.fillRect(0, 0, w, h);

  const centers: [number, number, number][] = [
    [w * 0.18, h * 0.22, 8],
    [w * 0.86, h * 0.78, 9],
  ];
  ctx.strokeStyle = 'rgba(30, 41, 35, 0.08)';
  ctx.lineWidth = 1.25;
  for (const [cx, cy, rings] of centers) {
    for (let r = 1; r <= rings; r++) {
      const rx = r * (w * 0.085);
      const ry = r * (w * 0.068);
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.08; a += 0.12) {
        const wobble = 1 + 0.09 * Math.sin(a * 3 + r * 0.6) + 0.05 * Math.cos(a * 5 - r * 0.4);
        const px = cx + Math.cos(a) * rx * wobble;
        const py = cy + Math.sin(a) * ry * wobble;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
}

/** 4. 日蚀光环：深夜曜石底上的鎏金日珥光晕。 */
function paintSunHalo(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#0D0E12';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.24;
  const R = Math.min(w, h) * 0.42;

  const corona = ctx.createRadialGradient(cx, cy, R * 0.38, cx, cy, R * 1.4);
  corona.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
  corona.addColorStop(0.35, 'rgba(217, 119, 6, 0.14)');
  corona.addColorStop(0.7, 'rgba(180, 83, 9, 0.05)');
  corona.addColorStop(1, 'rgba(13, 14, 18, 0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.52, 0, Math.PI * 2);
  ctx.stroke();
}

/** 5. 孔版双色（Risograph）：克莱因蓝与珊瑚红的干净几何叠印。 */
function paintRisographDuo(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#F7F4EC';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  ctx.fillStyle = 'rgba(37, 99, 235, 0.16)';
  ctx.beginPath();
  ctx.arc(w * 0.12, h * 0.14, w * 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(234, 88, 12, 0.16)';
  ctx.beginPath();
  ctx.arc(w * 0.26, h * 0.22, w * 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
  ctx.fillRect(w * 0.72, h * 0.78, w * 0.34, h * 0.26);

  ctx.fillStyle = 'rgba(234, 88, 12, 0.14)';
  ctx.beginPath();
  ctx.arc(w * 0.84, h * 0.86, w * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 6. 窗畔柔光：极净暖白灰泥配角落温润日光散斑（克制通透，不脏画布）。 */
function paintBotanicalShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#F4F1EA';
  ctx.fillRect(0, 0, w, h);

  const sun = ctx.createRadialGradient(w * 0.9, h * 0.08, 0, w * 0.86, h * 0.14, Math.max(w, h) * 0.65);
  sun.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
  sun.addColorStop(0.5, 'rgba(253, 230, 138, 0.18)');
  sun.addColorStop(1, 'rgba(244, 241, 234, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Soft leaf silhouettes in upper-left margin only
  ctx.save();
  ctx.fillStyle = 'rgba(65, 72, 60, 0.045)';
  const leaves: [number, number, number, number, number][] = [
    [w * 0.08, h * 0.1, w * 0.13, h * 0.036, -0.5],
    [w * 0.14, h * 0.16, w * 0.11, h * 0.032, -0.2],
    [w * 0.04, h * 0.2, w * 0.1, h * 0.028, -0.75],
  ];
  for (const [lx, ly, rx, ry, rot] of leaves) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 7. 星际地平：深空靛蓝上的霓虹微光曲率地平线。 */
function paintCyberHorizon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#090D18');
  sky.addColorStop(0.7, '#11182D');
  sky.addColorStop(1, '#1A173B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const arcY = h * 1.48;
  const arcR = h * 0.68;
  const glow = ctx.createRadialGradient(w * 0.5, arcY, arcR * 0.88, w * 0.5, arcY, arcR * 1.18);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0)');
  glow.addColorStop(0.5, 'rgba(139, 92, 246, 0.26)');
  glow.addColorStop(0.78, 'rgba(56, 189, 248, 0.16)');
  glow.addColorStop(1, 'rgba(9, 13, 24, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.5, arcY, arcR, Math.PI * 1.2, Math.PI * 1.8);
  ctx.stroke();
}

/** 8. 美术馆水磨：干净雪花石膏底配克制低饱和矿物碎石斑点。 */
function paintCeramicTerrazzo(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#F3F1EC';
  ctx.fillRect(0, 0, w, h);

  const chipPalette = [
    'rgba(180, 142, 114, 0.32)',
    'rgba(116, 136, 128, 0.28)',
    'rgba(130, 125, 118, 0.22)',
    'rgba(198, 120, 92, 0.24)',
    'rgba(60, 62, 68, 0.18)',
  ];
  for (let i = 0; i < 68; i++) {
    const px = hash01(i * 3 + 1) * w;
    const py = hash01(i * 3 + 2) * h;
    const size = 5 + hash01(i * 3 + 3) * 11;
    const rot = hash01(i * 5) * Math.PI;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = chipPalette[i % chipPalette.length]!;
    ctx.beginPath();
    ctx.moveTo(-size * 0.5, -size * 0.3);
    ctx.lineTo(size * 0.45, -size * 0.42);
    ctx.lineTo(size * 0.52, size * 0.34);
    ctx.lineTo(-size * 0.32, size * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** 9. 远山墨韵：宋代青绿水墨层叠远山云烟。 */
function paintInkMountain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#F5F3EB');
  sky.addColorStop(1, '#E6EBE6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const layers: [number, number, string][] = [
    [0.64, 0.08, 'rgba(100, 122, 114, 0.12)'],
    [0.74, 0.06, 'rgba(72, 95, 88, 0.15)'],
    [0.85, 0.05, 'rgba(48, 66, 60, 0.19)'],
  ];
  for (let i = 0; i < layers.length; i++) {
    const [baseY, amp, col] = layers[i]!;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const t = x / w;
      const ridge =
        Math.sin(t * Math.PI * 2.2 + i * 1.4) * amp * 0.65 +
        Math.cos(t * Math.PI * 4.5 + i * 2.1) * amp * 0.35;
      ctx.lineTo(x, h * (baseY + ridge));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
}

/** 10. 玻璃折光：纵向长虹压纹玻璃柔和光学折射柱。 */
function paintPrismGlass(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#EEF2FA');
  base.addColorStop(0.5, '#F6EFF7');
  base.addColorStop(1, '#E8F4F4');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const fluteW = Math.max(28, Math.round(w / 28));
  for (let x = 0; x < w; x += fluteW) {
    const grad = ctx.createLinearGradient(x, 0, x + fluteW, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.5, 'rgba(148, 163, 184, 0.07)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, fluteW, h);
  }
}

const PAINTERS: Record<
  SceneBackgroundId,
  (ctx: CanvasRenderingContext2D, w: number, h: number) => void
> = {
  'silk-wave': paintSilkWave,
  'swiss-grid': paintSwissGrid,
  topography: paintTopography,
  'sun-halo': paintSunHalo,
  'risograph-duo': paintRisographDuo,
  'botanical-shadow': paintBotanicalShadow,
  'cyber-horizon': paintCyberHorizon,
  'ceramic-terrazzo': paintCeramicTerrazzo,
  'ink-mountain': paintInkMountain,
  'prism-glass': paintPrismGlass,
};

export function drawSceneBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  presetId: SceneBackgroundId,
): void {
  const painter = PAINTERS[presetId] ?? paintSilkWave;
  ctx.save();
  painter(ctx, w, h);
  ctx.restore();
}
