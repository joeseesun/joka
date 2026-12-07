/**
 * [INPUT]: none (pure normalized 0..1 geometry helper)
 * [OUTPUT]: exports NormalizedBox, AlignmentGuideLine, SpacingGapGuide, SmartSnapResult, AlignOp, DistributeOp, computeSmartSnap (with Keynote equal-spacing gap detection), alignNormalizedBoxes, distributeNormalizedBoxes, and boxesIntersect
 * [POS]: pure 120FPS magnetic snap, equal-spacing, marquee intersection, and multi-select layout engine inside src/core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export interface NormalizedBox {
  id: string;
  /** Normalized center X (0..1) */
  cx: number;
  /** Normalized center Y (0..1) */
  cy: number;
  /** Normalized width (0..1) */
  w: number;
  /** Normalized height (0..1) */
  h: number;
}

export interface AlignmentGuideLine {
  orientation: 'v' | 'h';
  /** Normalized position (0..1) along X (for 'v') or Y (for 'h') */
  pos: number;
  /** Start and end along the perpendicular axis (0..1) */
  from: number;
  to: number;
  /** 'canvas' snaps to poster center/margin; 'object' snaps to another element */
  source: 'canvas' | 'object';
}

export interface SpacingGapGuide {
  orientation: 'h' | 'v';
  /** Start and end of the gap along the primary axis (0..1) */
  from: number;
  to: number;
  /** Position along the perpendicular axis where the indicator bar is drawn (0..1) */
  crossPos: number;
}

export interface SmartSnapResult {
  x: number;
  y: number;
  guides: AlignmentGuideLine[];
  spacingGuides: SpacingGapGuide[];
}

export type AlignOp = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';
export type DistributeOp = 'horizontal' | 'vertical';

const DEFAULT_THRESHOLD = 0.013;
const MIN_MEANINGFUL_GAP = 0.004;

function clamp01(v: number): number {
  return Number(Math.max(0.02, Math.min(0.98, v)).toFixed(4));
}

function overlapRange(a1: number, a2: number, b1: number, b2: number): boolean {
  return Math.min(a2, b2) > Math.max(a1, b1) - 0.04;
}

/**
 * Detects Keynote-style equal horizontal spacing gaps:
 * 1) Moving box centered in the gap between two siblings (`leftGap === rightGap`)
 * 2) Moving box extending an adjacent sibling pair with the same gap (`gap(A,B) === gap(B,moving)`)
 */
function findHorizontalEqualSpacing(
  moving: { cx: number; cy: number; w: number; h: number },
  siblings: NormalizedBox[],
  threshold: number,
): { snappedX: number; dist: number; guides: SpacingGapGuide[] } | null {
  if (siblings.length < 2) return null;
  const mTop = moving.cy - moving.h / 2;
  const mBot = moving.cy + moving.h / 2;
  const mLeft = moving.cx - moving.w / 2;
  const mRight = moving.cx + moving.w / 2;

  const band = siblings
    .filter((s) => overlapRange(mTop, mBot, s.cy - s.h / 2, s.cy + s.h / 2))
    .sort((a, b) => a.cx - b.cx);
  if (band.length < 2) return null;

  let best: { snappedX: number; dist: number; guides: SpacingGapGuide[] } | null = null;
  const consider = (targetCx: number, g1: [number, number], g2: [number, number], crossY: number) => {
    const dist = Math.abs(moving.cx - targetCx);
    if (dist <= threshold && (!best || dist < best.dist)) {
      if (g1[1] - g1[0] >= MIN_MEANINGFUL_GAP && g2[1] - g2[0] >= MIN_MEANINGFUL_GAP) {
        best = {
          snappedX: targetCx,
          dist,
          guides: [
            { orientation: 'h', from: g1[0], to: g1[1], crossPos: crossY },
            { orientation: 'h', from: g2[0], to: g2[1], crossPos: crossY },
          ],
        };
      }
    }
  };

  for (let i = 0; i < band.length - 1; i++) {
    const a = band[i]!;
    const b = band[i + 1]!;
    const aLeft = a.cx - a.w / 2;
    const aRight = a.cx + a.w / 2;
    const bLeft = b.cx - b.w / 2;
    const bRight = b.cx + b.w / 2;
    const crossY = (moving.cy + a.cy + b.cy) / 3;

    // Case 1: moving is between a and b
    if (mLeft >= aRight - threshold && mRight <= bLeft + threshold && bLeft - aRight > moving.w) {
      const targetCx = (aRight + bLeft) / 2;
      const newLeft = targetCx - moving.w / 2;
      const newRight = targetCx + moving.w / 2;
      consider(targetCx, [aRight, newLeft], [newRight, bLeft], crossY);
    }

    // Case 2: a -> b -> moving (same gap)
    const abGap = bLeft - aRight;
    if (abGap >= MIN_MEANINGFUL_GAP) {
      const targetRightCx = bRight + abGap + moving.w / 2;
      consider(targetRightCx, [aRight, bLeft], [bRight, bRight + abGap], crossY);

      // Case 3: moving -> a -> b (same gap)
      const targetLeftCx = aLeft - abGap - moving.w / 2;
      consider(targetLeftCx, [aLeft - abGap, aLeft], [aRight, bLeft], crossY);
    }
  }

  return best;
}

/**
 * Detects Keynote-style equal vertical spacing gaps.
 */
function findVerticalEqualSpacing(
  moving: { cx: number; cy: number; w: number; h: number },
  siblings: NormalizedBox[],
  threshold: number,
): { snappedY: number; dist: number; guides: SpacingGapGuide[] } | null {
  if (siblings.length < 2) return null;
  const mLeft = moving.cx - moving.w / 2;
  const mRight = moving.cx + moving.w / 2;
  const mTop = moving.cy - moving.h / 2;
  const mBot = moving.cy + moving.h / 2;

  const band = siblings
    .filter((s) => overlapRange(mLeft, mRight, s.cx - s.w / 2, s.cx + s.w / 2))
    .sort((a, b) => a.cy - b.cy);
  if (band.length < 2) return null;

  let best: { snappedY: number; dist: number; guides: SpacingGapGuide[] } | null = null;
  const consider = (targetCy: number, g1: [number, number], g2: [number, number], crossX: number) => {
    const dist = Math.abs(moving.cy - targetCy);
    if (dist <= threshold && (!best || dist < best.dist)) {
      if (g1[1] - g1[0] >= MIN_MEANINGFUL_GAP && g2[1] - g2[0] >= MIN_MEANINGFUL_GAP) {
        best = {
          snappedY: targetCy,
          dist,
          guides: [
            { orientation: 'v', from: g1[0], to: g1[1], crossPos: crossX },
            { orientation: 'v', from: g2[0], to: g2[1], crossPos: crossX },
          ],
        };
      }
    }
  };

  for (let i = 0; i < band.length - 1; i++) {
    const a = band[i]!;
    const b = band[i + 1]!;
    const aTop = a.cy - a.h / 2;
    const aBot = a.cy + a.h / 2;
    const bTop = b.cy - b.h / 2;
    const bBot = b.cy + b.h / 2;
    const crossX = (moving.cx + a.cx + b.cx) / 3;

    if (mTop >= aBot - threshold && mBot <= bTop + threshold && bTop - aBot > moving.h) {
      const targetCy = (aBot + bTop) / 2;
      const newTop = targetCy - moving.h / 2;
      const newBot = targetCy + moving.h / 2;
      consider(targetCy, [aBot, newTop], [newBot, bTop], crossX);
    }

    const abGap = bTop - aBot;
    if (abGap >= MIN_MEANINGFUL_GAP) {
      const targetBotCy = bBot + abGap + moving.h / 2;
      consider(targetBotCy, [aBot, bTop], [bBot, bBot + abGap], crossX);

      const targetTopCy = aTop - abGap - moving.h / 2;
      consider(targetTopCy, [aTop - abGap, aTop], [aBot, bTop], crossX);
    }
  }

  return best;
}

/**
 * Computes Keynote-style smart snapping for a moving box against canvas center/safe margins,
 * sibling element edges/centers, and equal-spacing gaps across 3+ elements.
 */
export function computeSmartSnap(
  moving: { cx: number; cy: number; w: number; h: number },
  siblings: NormalizedBox[],
  threshold = DEFAULT_THRESHOLD,
): SmartSnapResult {
  const halfW = moving.w / 2;
  const halfH = moving.h / 2;

  const movingXEdges = [
    { offset: -halfW, val: moving.cx - halfW },
    { offset: 0, val: moving.cx },
    { offset: halfW, val: moving.cx + halfW },
  ];
  const movingYEdges = [
    { offset: -halfH, val: moving.cy - halfH },
    { offset: 0, val: moving.cy },
    { offset: halfH, val: moving.cy + halfH },
  ];

  const xTargets: Array<{ pos: number; from: number; to: number; source: 'canvas' | 'object' }> = [
    { pos: 0.5, from: 0, to: 1, source: 'canvas' },
    { pos: 0.08, from: 0, to: 1, source: 'canvas' },
    { pos: 0.92, from: 0, to: 1, source: 'canvas' },
  ];
  const yTargets: Array<{ pos: number; from: number; to: number; source: 'canvas' | 'object' }> = [
    { pos: 0.5, from: 0, to: 1, source: 'canvas' },
    { pos: 0.08, from: 0, to: 1, source: 'canvas' },
    { pos: 0.92, from: 0, to: 1, source: 'canvas' },
  ];

  for (const sib of siblings) {
    const sw = sib.w / 2;
    const sh = sib.h / 2;
    const yMin = Math.max(0, Math.min(moving.cy - halfH, sib.cy - sh) - 0.02);
    const yMax = Math.min(1, Math.max(moving.cy + halfH, sib.cy + sh) + 0.02);
    xTargets.push(
      { pos: sib.cx - sw, from: yMin, to: yMax, source: 'object' },
      { pos: sib.cx, from: yMin, to: yMax, source: 'object' },
      { pos: sib.cx + sw, from: yMin, to: yMax, source: 'object' },
    );

    const xMin = Math.max(0, Math.min(moving.cx - halfW, sib.cx - sw) - 0.02);
    const xMax = Math.min(1, Math.max(moving.cx + halfW, sib.cx + sw) + 0.02);
    yTargets.push(
      { pos: sib.cy - sh, from: xMin, to: xMax, source: 'object' },
      { pos: sib.cy, from: xMin, to: xMax, source: 'object' },
      { pos: sib.cy + sh, from: xMin, to: xMax, source: 'object' },
    );
  }

  let bestDx = Infinity;
  let snappedX = moving.cx;
  let bestXGuide: AlignmentGuideLine | null = null;

  for (const edge of movingXEdges) {
    for (const tgt of xTargets) {
      const dist = Math.abs(edge.val - tgt.pos);
      if (dist <= threshold && dist < bestDx) {
        bestDx = dist;
        snappedX = tgt.pos - edge.offset;
        bestXGuide = {
          orientation: 'v',
          pos: tgt.pos,
          from: tgt.from,
          to: tgt.to,
          source: tgt.source,
        };
      }
    }
  }

  let bestDy = Infinity;
  let snappedY = moving.cy;
  let bestYGuide: AlignmentGuideLine | null = null;

  for (const edge of movingYEdges) {
    for (const tgt of yTargets) {
      const dist = Math.abs(edge.val - tgt.pos);
      if (dist <= threshold && dist < bestDy) {
        bestDy = dist;
        snappedY = tgt.pos - edge.offset;
        bestYGuide = {
          orientation: 'h',
          pos: tgt.pos,
          from: tgt.from,
          to: tgt.to,
          source: tgt.source,
        };
      }
    }
  }

  const spacingGuides: SpacingGapGuide[] = [];
  const hSpace = findHorizontalEqualSpacing(moving, siblings, threshold);
  if (hSpace && hSpace.dist < bestDx) {
    snappedX = hSpace.snappedX;
    bestXGuide = null;
    spacingGuides.push(...hSpace.guides);
  }

  const vSpace = findVerticalEqualSpacing(moving, siblings, threshold);
  if (vSpace && vSpace.dist < bestDy) {
    snappedY = vSpace.snappedY;
    bestYGuide = null;
    spacingGuides.push(...vSpace.guides);
  }

  const guides: AlignmentGuideLine[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    x: clamp01(snappedX),
    y: clamp01(snappedY),
    guides,
    spacingGuides,
  };
}

/**
 * Figma/Keynote multi-select alignment relative to the selection bounding box.
 */
export function alignNormalizedBoxes(
  boxes: NormalizedBox[],
  op: AlignOp,
): Record<string, { x?: number; y?: number }> {
  if (boxes.length < 2) return {};
  const minLeft = Math.min(...boxes.map((b) => b.cx - b.w / 2));
  const maxRight = Math.max(...boxes.map((b) => b.cx + b.w / 2));
  const minTop = Math.min(...boxes.map((b) => b.cy - b.h / 2));
  const maxBot = Math.max(...boxes.map((b) => b.cy + b.h / 2));
  const centerX = (minLeft + maxRight) / 2;
  const centerY = (minTop + maxBot) / 2;

  const out: Record<string, { x?: number; y?: number }> = {};
  for (const b of boxes) {
    switch (op) {
      case 'left':
        out[b.id] = { x: clamp01(minLeft + b.w / 2) };
        break;
      case 'center-x':
        out[b.id] = { x: clamp01(centerX) };
        break;
      case 'right':
        out[b.id] = { x: clamp01(maxRight - b.w / 2) };
        break;
      case 'top':
        out[b.id] = { y: clamp01(minTop + b.h / 2) };
        break;
      case 'center-y':
        out[b.id] = { y: clamp01(centerY) };
        break;
      case 'bottom':
        out[b.id] = { y: clamp01(maxBot - b.h / 2) };
        break;
    }
  }
  return out;
}

/**
 * Figma/Keynote equal-gap distribution across 3+ selected boxes.
 * Keeps the outermost two boxes fixed and evenly distributes interior gaps.
 */
export function distributeNormalizedBoxes(
  boxes: NormalizedBox[],
  op: DistributeOp,
): Record<string, { x?: number; y?: number }> {
  if (boxes.length < 3) return {};
  const out: Record<string, { x?: number; y?: number }> = {};

  if (op === 'horizontal') {
    const sorted = [...boxes].sort((a, b) => a.cx - b.cx);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const totalSpan = last.cx + last.w / 2 - (first.cx - first.w / 2);
    const sumWidths = sorted.reduce((acc, b) => acc + b.w, 0);
    const gap = (totalSpan - sumWidths) / (sorted.length - 1);
    let cursor = first.cx - first.w / 2;
    for (const b of sorted) {
      out[b.id] = { x: clamp01(cursor + b.w / 2) };
      cursor += b.w + gap;
    }
  } else {
    const sorted = [...boxes].sort((a, b) => a.cy - b.cy);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const totalSpan = last.cy + last.h / 2 - (first.cy - first.h / 2);
    const sumHeights = sorted.reduce((acc, b) => acc + b.h, 0);
    const gap = (totalSpan - sumHeights) / (sorted.length - 1);
    let cursor = first.cy - first.h / 2;
    for (const b of sorted) {
      out[b.id] = { y: clamp01(cursor + b.h / 2) };
      cursor += b.h + gap;
    }
  }

  return out;
}

/**
 * Axis-aligned bounding-box intersection for Figma-style marquee drag selection.
 */
export function boxesIntersect(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}
