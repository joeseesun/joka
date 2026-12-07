/**
 * [INPUT]: pure Canvas 2D geometry helpers with zero external dependencies
 * [OUTPUT]: exports roughLine, roughRoundedRect, roughEllipse, roughHighlightBand
 * [POS]: zero-dependency deterministic Rough.js-inspired hand-drawn sketchbook stroke engine inside core/ (O02)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

/** Deterministic mulberry32-style hash in [0, 1) so preview never jitters between repaints. */
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

function jitter(seed: number, amount: number): number {
  return (seededUnit(seed) - 0.5) * 2 * amount;
}

/** Draws a single hand-drawn organic line using double-pass bowed quadratic Bezier strokes. */
export function roughLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: {
    color: string;
    lineWidth?: number;
    roughness?: number;
    seed?: number;
    dash?: number[];
  },
): void {
  const lw = opts.lineWidth ?? 1.5;
  const roughness = opts.roughness ?? 1.3;
  const baseSeed = opts.seed ?? Math.round(x1 * 3 + y1 * 7 + x2 * 11 + y2 * 13);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const nx = -dy / len;
  const ny = dx / len;
  const maxBow = Math.min(4.2, len * 0.016) * roughness;

  ctx.save();
  ctx.strokeStyle = opts.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (opts.dash?.length) ctx.setLineDash(opts.dash);

  for (let pass = 0; pass < 2; pass++) {
    const s = baseSeed + pass * 101;
    const j = roughness * (pass === 0 ? 1.1 : 1.55);
    const sx = x1 + jitter(s + 1, j);
    const sy = y1 + jitter(s + 2, j);
    const ex = x2 + jitter(s + 3, j);
    const ey = y2 + jitter(s + 4, j);
    const midRatio = 0.48 + jitter(s + 5, 0.06);
    const bow = jitter(s + 6, maxBow);
    const cx = sx + (ex - sx) * midRatio + nx * bow;
    const cy = sy + (ey - sy) * midRatio + ny * bow;

    ctx.lineWidth = pass === 0 ? lw : Math.max(0.75, lw * 0.72);
    ctx.globalAlpha = pass === 0 ? ctx.globalAlpha : ctx.globalAlpha * 0.68;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws a hand-drawn rounded rectangle (double sketchy perimeter stroke). */
export function roughRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  opts: {
    color: string;
    lineWidth?: number;
    roughness?: number;
    seed?: number;
  },
): void {
  const r = Math.min(radius, w / 2, h / 2);
  const roughness = opts.roughness ?? 1.25;
  const seed = opts.seed ?? Math.round(x * 5 + y * 9 + w * 3 + h * 11);
  const lw = opts.lineWidth ?? 1.6;

  // Four straight edges with hand-drawn bow
  roughLine(ctx, x + r, y, x + w - r, y, { color: opts.color, lineWidth: lw, roughness, seed: seed + 1 });
  roughLine(ctx, x + w, y + r, x + w, y + h - r, { color: opts.color, lineWidth: lw, roughness, seed: seed + 23 });
  roughLine(ctx, x + w - r, y + h, x + r, y + h, { color: opts.color, lineWidth: lw, roughness, seed: seed + 47 });
  roughLine(ctx, x, y + h - r, x, y + r, { color: opts.color, lineWidth: lw, roughness, seed: seed + 71 });

  if (r <= 1) return;

  // Sketchy corner arcs (2 subtle passes)
  const corners: [number, number, number, number][] = [
    [x + r, y + r, Math.PI, Math.PI * 1.5],
    [x + w - r, y + r, Math.PI * 1.5, Math.PI * 2],
    [x + w - r, y + h - r, 0, Math.PI * 0.5],
    [x + r, y + h - r, Math.PI * 0.5, Math.PI],
  ];

  ctx.save();
  ctx.strokeStyle = opts.color;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? lw : Math.max(0.75, lw * 0.7);
    ctx.globalAlpha = pass === 0 ? ctx.globalAlpha : ctx.globalAlpha * 0.65;
    for (let c = 0; c < corners.length; c++) {
      const [cx, cy, a0, a1] = corners[c]!;
      const s = seed + 200 + pass * 41 + c * 13;
      const rr = Math.max(1, r + jitter(s, roughness * 0.65));
      ctx.beginPath();
      ctx.arc(
        cx + jitter(s + 1, roughness * 0.45),
        cy + jitter(s + 2, roughness * 0.45),
        rr,
        a0 - 0.04,
        a1 + 0.04,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Draws a hand-drawn double-loop ink ellipse (ideal for rough highlight circles & circle diagram nodes). */
export function roughEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: {
    color: string;
    lineWidth?: number;
    roughness?: number;
    seed?: number;
  },
): void {
  const lw = opts.lineWidth ?? 1.8;
  const roughness = opts.roughness ?? 1.3;
  const seed = opts.seed ?? Math.round(cx * 3 + cy * 5 + rx * 7);
  const steps = 22;

  ctx.save();
  ctx.strokeStyle = opts.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 2; pass++) {
    const s = seed + pass * 131;
    const startAngle = pass === 0 ? -0.15 : 0.12;
    const endAngle = startAngle + Math.PI * 2 + (pass === 0 ? 0.22 : 0.08);
    ctx.lineWidth = pass === 0 ? lw : Math.max(0.8, lw * 0.72);
    ctx.globalAlpha = pass === 0 ? ctx.globalAlpha : ctx.globalAlpha * 0.68;

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = startAngle + (endAngle - startAngle) * t;
      const drx = rx + jitter(s + i * 3, roughness * 1.4);
      const dry = ry + jitter(s + i * 3 + 1, roughness * 1.2);
      const px = cx + Math.cos(angle) * drx;
      const py = cy + Math.sin(angle) * dry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a hand-drawn diagonal-hatched highlighter band behind emphasized text. */
export function roughHighlightBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seed: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(4, h * 0.22);
  ctx.globalAlpha = 0.52;

  const y1 = y + h * 0.34;
  const y2 = y + h * 0.66;
  roughLine(ctx, x, y1, x + w, y1 + jitter(seed + 1, 2.2), {
    color,
    lineWidth: Math.max(4, h * 0.24),
    roughness: 1.5,
    seed: seed + 3,
  });
  roughLine(ctx, x + 2, y2, x + w - 1, y2 + jitter(seed + 7, 2.2), {
    color,
    lineWidth: Math.max(3.5, h * 0.22),
    roughness: 1.6,
    seed: seed + 17,
  });
  ctx.restore();
}
