/**
 * [INPUT]: depends on encode from uqr, PosterTheme, QrCodeConfig, QrCodeMode from ./types, and drawRoundedRect helper logic
 * [OUTPUT]: exports ResolvedQrRenderState, QrReadabilityStatus, cleanSourceUrl, getQrByteLength, getQrReadabilityStatus, generateQrMatrix, resolveQrRenderState, drawEditorialQrWidget
 * [POS]: pure local QR matrix encoder, URL tracker cleaner, readability checker, and adaptive Canvas 2D widget renderer inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { encode } from 'uqr';
import type { PosterTheme, QrCodeConfig, QrCodeMode } from './types';

export interface ResolvedQrRenderState {
  active: boolean;
  mode: QrCodeMode;
  matrix: boolean[][] | null;
  image: HTMLImageElement | null;
  caption: string;
}

export interface QrReadabilityStatus {
  bytes: number;
  level: 'ideal' | 'good' | 'dense';
  label: string;
}

const EXACT_TRACKING_PARAMS = new Set([
  'spm',
  'spm_id_from',
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'vd_source',
  'share_source',
  'share_medium',
  'from',
  'isappinstalled',
  'chksm',
  'scene',
  'mpshare',
  'srcid',
  'sharer_shareinfo',
  'sharer_shareinfo_first',
  'xsec_token',
  'xsec_source',
  'app_platform',
  'xhsshare',
]);

/**
 * Strips common tracking query parameters while keeping meaningful URL params
 * and rejecting non-HTTP(S) schemes such as chrome:// or file://.
 */
export function cleanSourceUrl(rawUrl?: string): string {
  if (!rawUrl || !rawUrl.trim()) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    const toDelete: string[] = [];
    parsed.searchParams.forEach((_val, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || EXACT_TRACKING_PARAMS.has(lower)) {
        toDelete.push(key);
      }
    });
    for (const key of toDelete) {
      parsed.searchParams.delete(key);
    }
    if (parsed.hash === '#') {
      parsed.hash = '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function getQrByteLength(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return new TextEncoder().encode(trimmed).length;
}

export function getQrReadabilityStatus(text: string): QrReadabilityStatus {
  const bytes = getQrByteLength(text);
  if (bytes <= 80) {
    return { bytes, level: 'ideal', label: '极易扫描' };
  }
  if (bytes <= 180) {
    return { bytes, level: 'good', label: '清晰可扫' };
  }
  return { bytes, level: 'dense', label: '内容较长，建议精简或用短链' };
}

export function generateQrMatrix(text: string): boolean[][] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const result = encode(trimmed, { ecc: 'M', border: 0 });
    return Array.isArray(result.data) && result.data.length > 0
      ? result.data
      : null;
  } catch {
    return null;
  }
}

export function resolveQrRenderState(
  qrCode?: QrCodeConfig,
  qrImage?: HTMLImageElement | null,
  slideMeta?: { index: number; total: number; isCover?: boolean },
): ResolvedQrRenderState {
  const inactive: ResolvedQrRenderState = {
    active: false,
    mode: qrCode?.mode ?? 'text',
    matrix: null,
    image: null,
    caption: '',
  };

  if (!qrCode?.enabled) return inactive;

  if (
    slideMeta &&
    slideMeta.total > 1 &&
    qrCode.placement === 'last-slide' &&
    slideMeta.index < slideMeta.total - 1
  ) {
    return inactive;
  }

  const caption = qrCode.caption.trim().slice(0, 20);
  if (qrCode.mode === 'image') {
    if (!qrImage) return inactive;
    return {
      active: true,
      mode: 'image',
      matrix: null,
      image: qrImage,
      caption,
    };
  }

  const matrix = generateQrMatrix(qrCode.content);
  if (!matrix) return inactive;
  return {
    active: true,
    mode: 'text',
    matrix,
    image: null,
    caption,
  };
}

function paintRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function isInFinderPattern(row: number, col: number, size: number): boolean {
  if (row < 7 && col < 7) return true;
  if (row < 7 && col >= size - 7) return true;
  if (row >= size - 7 && col < 7) return true;
  return false;
}

function drawFinderEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  moduleSize: number,
  darkColor: string,
  plateColor: string,
): void {
  const outer = moduleSize * 7;
  const innerGap = moduleSize * 5;
  const core = moduleSize * 3;

  ctx.fillStyle = darkColor;
  paintRoundedRectPath(ctx, x, y, outer, outer, moduleSize * 1.65);
  ctx.fill();

  ctx.fillStyle = plateColor;
  paintRoundedRectPath(
    ctx,
    x + moduleSize,
    y + moduleSize,
    innerGap,
    innerGap,
    moduleSize * 1.05,
  );
  ctx.fill();

  ctx.fillStyle = darkColor;
  paintRoundedRectPath(
    ctx,
    x + moduleSize * 2,
    y + moduleSize * 2,
    core,
    core,
    moduleSize * 0.68,
  );
  ctx.fill();
}

export function drawEditorialQrWidget(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  boxSize: number,
  state: ResolvedQrRenderState,
  theme: PosterTheme,
): void {
  if (!state.active) return;
  const isDark = Boolean(theme.dark);
  const plateColor = isDark ? '#FAF8F3' : 'rgba(255, 255, 255, 0.94)';
  const moduleColor = isDark ? '#18181B' : theme.ink;
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.24)' : theme.rule;

  ctx.save();
  if (isDark) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
  } else {
    ctx.shadowColor = 'rgba(24, 20, 16, 0.08)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillStyle = plateColor;
  paintRoundedRectPath(ctx, x, y, boxSize, boxSize, 10);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  paintRoundedRectPath(ctx, x, y, boxSize, boxSize, 10);
  ctx.stroke();

  if (state.mode === 'image' && state.image) {
    const pad = 6;
    const innerSize = boxSize - pad * 2;
    const img = state.image;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const crop = Math.min(iw, ih);
    const sx = (iw - crop) / 2;
    const sy = (ih - crop) / 2;
    paintRoundedRectPath(ctx, x + pad, y + pad, innerSize, innerSize, 5);
    ctx.clip();
    ctx.drawImage(img, sx, sy, crop, crop, x + pad, y + pad, innerSize, innerSize);
    ctx.restore();
    return;
  }

  if (state.matrix) {
    const matrix = state.matrix;
    const count = matrix.length;
    const quietPad = 8;
    const drawArea = boxSize - quietPad * 2;
    const moduleSize = drawArea / count;
    const startX = x + quietPad;
    const startY = y + quietPad;

    // 1. Finder patterns (top-left, top-right, bottom-left)
    const finderSolidPlate = isDark ? '#FAF8F3' : '#FFFFFF';
    drawFinderEye(ctx, startX, startY, moduleSize, moduleColor, finderSolidPlate);
    drawFinderEye(
      ctx,
      startX + (count - 7) * moduleSize,
      startY,
      moduleSize,
      moduleColor,
      finderSolidPlate,
    );
    drawFinderEye(
      ctx,
      startX,
      startY + (count - 7) * moduleSize,
      moduleSize,
      moduleColor,
      finderSolidPlate,
    );

    // 2. Data & timing modules with subtle rounded geometry
    ctx.fillStyle = moduleColor;
    const modRadius = Math.max(0.6, moduleSize * 0.28);
    const modDrawSize = moduleSize + 0.15;
    for (let r = 0; r < count; r++) {
      const row = matrix[r]!;
      for (let c = 0; c < count; c++) {
        if (!row[c] || isInFinderPattern(r, c, count)) continue;
        paintRoundedRectPath(
          ctx,
          startX + c * moduleSize,
          startY + r * moduleSize,
          modDrawSize,
          modDrawSize,
          modRadius,
        );
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
