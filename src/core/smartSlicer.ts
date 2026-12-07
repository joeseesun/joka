/**
 * [INPUT]: depends on LayoutBlockRect, PosterTheme, ResolvedBackground from ./types, drawRoundedRect from ./rendererDecor, FALLBACK_MONO_STACK from ./fonts, paintStageBackdrop from ./stageShowcase
 * [OUTPUT]: exports SliceRatioId, computeSmartSliceCuts, renderSmartSlicedCanvases
 * [POS]: Rockshot SmartImageSlicerService adaptation — slices tall canvases cleanly along inter-block layout gaps (zero broken text lines) and frames each slice with concentric corners & `1 / N` frosted capsule badge inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { LayoutBlockRect, PosterTheme, ResolvedBackground } from './types';
import { FALLBACK_MONO_STACK } from './fonts';
import { drawRoundedRect } from './rendererDecor';
import { paintStageBackdrop } from './stageShowcase';

export type SliceRatioId = '3:4' | '4:5' | '1:1';

const SLICE_ASPECTS: Record<SliceRatioId, number> = {
  '3:4': 4 / 3,
  '4:5': 5 / 4,
  '1:1': 1,
};

/**
 * Computes optimal zero-line-break vertical cut positions (in logical px) using exact
 * block boundaries from RenderResult.layoutBlocks. Always picks the largest inter-block gap
 * inside the ±15% search band around each ideal cut height.
 */
export function computeSmartSliceCuts(
  totalHeight: number,
  targetPageContentHeight: number,
  layoutBlocks: LayoutBlockRect[],
): number[] {
  if (totalHeight <= targetPageContentHeight * 1.12) {
    return [0, totalHeight];
  }

  const pageCount = Math.max(2, Math.round(totalHeight / targetPageContentHeight));
  const idealStep = totalHeight / pageCount;
  const searchBand = Math.max(48, idealStep * 0.16);
  const minStep = idealStep * 0.45;

  // Candidate safe cut midpoints between adjacent blocks
  const sorted = [...layoutBlocks].sort((a, b) => a.y - b.y);
  const gaps: { midY: number; gapSize: number }[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i]!;
    const next = sorted[i + 1]!;
    const curBottom = cur.y + cur.height;
    const gapSize = Math.max(0, next.y - curBottom);
    gaps.push({
      midY: curBottom + gapSize / 2,
      gapSize,
    });
  }

  const cuts: number[] = [0];
  let prevCut = 0;

  for (let p = 1; p < pageCount; p++) {
    const idealY = idealStep * p;
    const lo = Math.max(prevCut + minStep, idealY - searchBand);
    const hi = Math.min(totalHeight - minStep * 0.6, idealY + searchBand);

    let bestY = idealY;
    let bestScore = -Infinity;

    for (const g of gaps) {
      if (g.midY < lo || g.midY > hi) continue;
      const distPenalty = Math.abs(g.midY - idealY) / searchBand;
      const gapBonus = Math.min(g.gapSize, 64) / 64;
      const score = gapBonus * 1.4 - distPenalty * 0.65;
      if (score > bestScore) {
        bestScore = score;
        bestY = g.midY;
      }
    }

    if (bestY > prevCut + 40 && bestY < totalHeight - 40) {
      cuts.push(Math.round(bestY));
      prevCut = bestY;
    }
  }

  cuts.push(totalHeight);
  return cuts;
}

/**
 * Slices a rendered tall poster canvas into N target-ratio pages (3:4 / 4:5 / 1:1) with
 * concentric rounded card frames and Rockshot-style `1 / N` frosted capsule badges.
 */
export function renderSmartSlicedCanvases(
  sourceCanvas: HTMLCanvasElement,
  logicalWidth: number,
  logicalHeight: number,
  layoutBlocks: LayoutBlockRect[],
  targetRatio: SliceRatioId,
  theme: PosterTheme,
  resolvedBg: ResolvedBackground | null,
): HTMLCanvasElement[] {
  const scale = sourceCanvas.width / Math.max(1, logicalWidth);
  const aspect = SLICE_ASPECTS[targetRatio];
  const pad = 44;
  const pageLogicalW = logicalWidth;
  const pageLogicalH = Math.round(pageLogicalW * aspect);
  const innerW = pageLogicalW - pad * 2;
  const innerH = pageLogicalH - pad * 2;
  // Source strip height that fits inside innerW × innerH at uniform scale
  const stripLogicalH = Math.round((innerH / innerW) * logicalWidth);

  const cuts = computeSmartSliceCuts(logicalHeight, stripLogicalH, layoutBlocks);
  const totalPages = Math.max(1, cuts.length - 1);
  const innerRadius = 16;

  const pages: HTMLCanvasElement[] = [];

  for (let i = 0; i < totalPages; i++) {
    const syLogical = cuts[i]!;
    const shLogical = Math.max(40, cuts[i + 1]! - syLogical);

    const out = document.createElement('canvas');
    out.width = Math.round(pageLogicalW * scale);
    out.height = Math.round(pageLogicalH * scale);
    const ctx = out.getContext('2d')!;
    ctx.scale(scale, scale);

    paintStageBackdrop(ctx, pageLogicalW, pageLogicalH, theme, resolvedBg, {
      isTransparentStage: false,
      isBackdropPhoto: false,
      photoImage: null,
      backdropIsDark: Boolean(theme.dark),
      paperTexture: 'none',
    });

    // Fit sliced strip proportionally centered inside innerW × innerH
    const fitScale = Math.min(innerW / logicalWidth, innerH / shLogical);
    const drawW = Math.round(logicalWidth * fitScale);
    const drawH = Math.round(shLogical * fitScale);
    const dx = Math.round((pageLogicalW - drawW) / 2);
    const dy = Math.round((pageLogicalH - drawH) / 2);

    ctx.save();
    ctx.shadowColor = theme.dark ? 'rgba(0,0,0,0.42)' : 'rgba(24,20,38,0.14)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = theme.surface ?? theme.bg;
    drawRoundedRect(ctx, dx, dy, drawW, drawH, innerRadius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, dx, dy, drawW, drawH, innerRadius);
    ctx.clip();
    ctx.drawImage(
      sourceCanvas,
      0,
      Math.round(syLogical * scale),
      sourceCanvas.width,
      Math.round(shLogical * scale),
      dx,
      dy,
      drawW,
      drawH,
    );
    ctx.restore();

    // Subtle concentric border
    ctx.save();
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, dx, dy, drawW, drawH, innerRadius);
    ctx.stroke();
    ctx.restore();

    // Rockshot-style frosted `1 / N` capsule badge in bottom-right
    if (totalPages > 1) {
      const label = `${i + 1} / ${totalPages}`;
      ctx.save();
      ctx.font = `600 18px ${FALLBACK_MONO_STACK}`;
      const tw = ctx.measureText(label).width;
      const bw = Math.ceil(tw) + 22;
      const bh = 32;
      const bx = dx + drawW - bw - 16;
      const by = dy + drawH - bh - 16;

      ctx.fillStyle = theme.dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(24, 20, 38, 0.56)';
      drawRoundedRect(ctx, bx, by, bw, bh, bh / 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
      ctx.restore();
    }

    pages.push(out);
  }

  return pages;
}
