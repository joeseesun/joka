/**
 * [INPUT]: depends on InlineImageLayout, OrderedListStyle, PosterTheme, RedactStyle, StampBadgeColor, StampBadgeSpec from ./types, TableAlign from ./markdown, FALLBACK_MONO_STACK/FALLBACK_SANS_STACK from ./fonts, detectCodeLanguage/getCodePalette/tokenizeCodeLine from ./syntaxHighlight, drawCoverImage from ./textures, drawRoundedRect/fitSingleLine from ./rendererDecor
 * [OUTPUT]: exports formatOrderedBadgeLabel, getOrderedBadgeFontSpec, measureOrderedBadgeSlot, measureStampBadge, drawOrderedBadge, drawUnorderedBullet, drawTaskCheckbox, drawRedactedSpan, drawEditorialStampBadge, drawCodeBlockBox, drawTableBlock, drawInlineImageBlock, drawInlineImageRow
 * [POS]: modular Canvas 2D painter for list markers (4 ordered styles + nested bullets + checkboxes), syntax-highlighted code blocks, editorial tables, privacy redactions, flat vector stamp badges, and inline single/2-column images inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  InlineImageLayout,
  OrderedListStyle,
  PhotoFilterKind,
  PosterTheme,
  RedactStyle,
  StampBadgeColor,
  StampBadgeSpec,
} from './types';
import type { TableAlign } from './markdown';
import { FALLBACK_MONO_STACK, FALLBACK_SANS_STACK } from './fonts';
import { getFilteredPhotoSource } from './ditherFilter';
import { roughLine, roughRoundedRect } from './roughDraw';
import {
  detectCodeLanguage,
  getCodePalette,
  tokenizeCodeLine,
} from './syntaxHighlight';
import { drawCoverImage } from './textures';
import { drawRoundedRect, fitSingleLine } from './rendererDecor';

const STAMP_COLORS: Record<StampBadgeColor, string> = {
  red: '#E11D48',
  green: '#059669',
  blue: '#2563EB',
  orange: '#EA580C',
  purple: '#7C3AED',
  ink: '#181426',
};

function deterministicBadgeTiltDeg(label: string): number {
  let h = 2166136261;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const norm = ((h >>> 0) % 1000) / 1000; // 0..1
  return -3.2 + norm * 6.4; // -3.2° .. +3.2°
}

export function measureStampBadge(
  ctx: CanvasRenderingContext2D,
  badge: StampBadgeSpec,
  fontSize: number,
): { width: number; height: number; badgeFontSize: number } {
  const badgeFontSize = Math.max(13, Math.round(fontSize * 0.56));
  ctx.font = `700 ${badgeFontSize}px ${FALLBACK_SANS_STACK}`;
  const textW = ctx.measureText(badge.label).width;
  const padX = Math.max(10, Math.round(badgeFontSize * 0.62));
  const height = Math.max(24, Math.round(badgeFontSize * 1.56));
  return {
    width: Math.ceil(textW) + padX * 2,
    height,
    badgeFontSize,
  };
}

/**
 * Rockshot AnnotateStamp flat vector die-cut sticker badge:
 * solid fill + white die-cut outline (subtle gray inner hairline on light cards)
 * + crisp hard drop shadow + deterministic hash tilt.
 */
export function drawEditorialStampBadge(
  ctx: CanvasRenderingContext2D,
  badge: StampBadgeSpec,
  x: number,
  centerY: number,
  fontSize: number,
  theme: PosterTheme,
  tilt = true,
): void {
  const { width, height, badgeFontSize } = measureStampBadge(ctx, badge, fontSize);
  const fill = STAMP_COLORS[badge.color] ?? theme.accent;
  const radius = Math.max(5, Math.round(height * 0.24));
  const cx = x + width / 2;
  const deg = tilt ? deterministicBadgeTiltDeg(badge.label) : 0;

  ctx.save();
  ctx.translate(cx, centerY);
  if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);

  // Hard die-cut sticker drop shadow + white outer stroke
  ctx.save();
  ctx.shadowColor = theme.dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(24, 20, 38, 0.24)';
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = theme.dark ? '#FFFFFF' : 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 4.5;
  drawRoundedRect(ctx, -width / 2, -height / 2, width, height, radius);
  ctx.stroke();
  ctx.restore();

  // Solid flat fill
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, -width / 2, -height / 2, width, height, radius);
  ctx.fill();

  // Subtle contrast hairline on light themes so white die-cut stroke pops cleanly
  if (!theme.dark) {
    ctx.strokeStyle = 'rgba(24, 20, 38, 0.14)';
    ctx.lineWidth = 0.75;
    drawRoundedRect(ctx, -width / 2 - 2.25, -height / 2 - 2.25, width + 4.5, height + 4.5, radius + 2);
    ctx.stroke();
  }

  ctx.font = `700 ${badgeFontSize}px ${FALLBACK_SANS_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.label, 0, 0.5);
  ctx.restore();
}

/**
 * Rockshot privacy redaction renderer (`||...||`) — NEVER draws original plaintext underneath.
 */
export function drawRedactedSpan(
  ctx: CanvasRenderingContext2D,
  style: RedactStyle,
  x: number,
  baselineY: number,
  width: number,
  fontSize: number,
  theme: PosterTheme,
): void {
  const w = Math.max(Math.round(fontSize * 1.4), Math.ceil(width));
  const h = Math.round(fontSize * 0.88);
  const topY = baselineY - fontSize * 0.74;
  const isDark = Boolean(theme.dark);

  ctx.save();
  if (style === 'secure') {
    ctx.fillStyle = isDark ? '#0B0F1A' : '#1A1A2E';
    drawRoundedRect(ctx, x, topY, w, h, 4);
    ctx.fill();
    if (isDark) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Tiny minimalist padlock icon on right edge
    if (w >= fontSize * 1.2) {
      const lx = x + w - Math.max(10, fontSize * 0.34);
      const ly = topY + h * 0.5;
      const s = Math.max(4, fontSize * 0.16);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(lx, ly - s * 0.55, s * 0.48, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(lx - s * 0.65, ly - s * 0.35, s * 1.3, s * 1.0);
    }
  } else if (style === 'washi') {
    const tapeColor = isDark ? 'rgba(235, 224, 198, 0.82)' : 'rgba(243, 232, 206, 0.92)';
    const notch = Math.max(2.5, fontSize * 0.08);
    ctx.fillStyle = tapeColor;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x + w, topY);
    // Torn right edge
    const steps = 4;
    for (let s = 1; s <= steps; s++) {
      const py = topY + (h * s) / steps;
      const px = x + w + (s % 2 === 1 ? -notch : notch * 0.6);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(x, topY + h);
    // Torn left edge
    for (let s = steps - 1; s >= 0; s--) {
      const py = topY + (h * s) / steps;
      const px = x + (s % 2 === 1 ? notch : -notch * 0.5);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(180, 160, 120, 0.35)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
  } else if (style === 'mosaic') {
    const cell = Math.max(5, Math.round(h / 3));
    const cols = Math.max(2, Math.ceil(w / cell));
    const rows = Math.max(2, Math.ceil(h / cell));
    ctx.save();
    drawRoundedRect(ctx, x, topY, w, h, 3);
    ctx.clip();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = ((r * 31 + c * 17 + Math.round(x)) % 5) / 5;
        const alpha = isDark ? 0.16 + hash * 0.28 : 0.14 + hash * 0.26;
        ctx.fillStyle = isDark
          ? `rgba(226, 232, 240, ${alpha.toFixed(2)})`
          : `rgba(30, 27, 46, ${alpha.toFixed(2)})`;
        ctx.fillRect(x + c * cell, topY + r * cell, cell, cell);
      }
    }
    ctx.restore();
  } else {
    // Default Rockshot Skeleton frosted bar
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(130, 130, 145, 0.30)';
    drawRoundedRect(ctx, x, topY, w, h, Math.max(4, Math.round(h * 0.22)));
    ctx.fill();
  }
  ctx.restore();
}

export function formatOrderedBadgeLabel(
  marker: string,
  depth = 0,
  style: OrderedListStyle = 'underline',
): string {
  const num = parseInt(marker, 10);
  if (!Number.isFinite(num)) return marker;
  if (depth >= 1) return `${num}.`;
  if (style === 'editorial') return `${num}.`;
  if (style === 'outline') return String(num);
  return num >= 0 && num < 100 ? String(num).padStart(2, '0') : String(num);
}

export function getOrderedBadgeFontSpec(
  bSize: number,
  depth = 0,
  style: OrderedListStyle = 'underline',
  bodyFontStack = FALLBACK_SANS_STACK,
): string {
  if (depth >= 1) {
    return `600 ${Math.max(15, Math.round(bSize * 0.68))}px ${FALLBACK_SANS_STACK}`;
  }
  if (style === 'editorial') {
    return `600 ${Math.max(18, Math.round(bSize * 0.92))}px ${bodyFontStack}`;
  }
  if (style === 'pill') {
    return `700 ${Math.max(14, Math.round(bSize * 0.56))}px ${FALLBACK_SANS_STACK}`;
  }
  if (style === 'outline') {
    return `700 ${Math.max(14, Math.round(bSize * 0.54))}px ${FALLBACK_SANS_STACK}`;
  }
  return `700 ${Math.max(15, Math.round(bSize * 0.72))}px ${FALLBACK_SANS_STACK}`;
}

export function measureOrderedBadgeSlot(
  ctx: CanvasRenderingContext2D,
  marker: string,
  bSize: number,
  depth = 0,
  style: OrderedListStyle = 'underline',
  bodyFontStack = FALLBACK_SANS_STACK,
): { slotW: number; gutter: number } {
  const label = formatOrderedBadgeLabel(marker, depth, style);
  ctx.font = getOrderedBadgeFontSpec(bSize, depth, style, bodyFontStack);
  const textW = Math.ceil(ctx.measureText(label).width);

  if (depth >= 1) {
    return {
      slotW: Math.max(Math.round(bSize * 0.65), textW),
      gutter: Math.max(12, Math.round(bSize * 0.34)),
    };
  }
  if (style === 'pill') {
    const padX = Math.max(8, Math.round(bSize * 0.22));
    const minPillW = Math.max(28, Math.round(bSize * 0.92));
    return {
      slotW: Math.max(minPillW, textW + padX * 2),
      gutter: Math.max(14, Math.round(bSize * 0.38)),
    };
  }
  if (style === 'outline') {
    const diameter = Math.max(24, Math.round(bSize * 0.86));
    return {
      slotW: Math.max(diameter, textW + Math.round(bSize * 0.34)),
      gutter: Math.max(14, Math.round(bSize * 0.38)),
    };
  }
  if (style === 'editorial') {
    return {
      slotW: Math.max(Math.round(bSize * 0.78), textW),
      gutter: Math.max(12, Math.round(bSize * 0.32)),
    };
  }
  return {
    slotW: Math.max(Math.round(bSize * 0.85), textW),
    gutter: Math.max(16, Math.round(bSize * 0.42)),
  };
}

export function drawOrderedBadge(
  ctx: CanvasRenderingContext2D,
  marker: string,
  x: number,
  y: number,
  bSize: number,
  lineH: number,
  theme: PosterTheme,
  depth = 0,
  slotWidth = 0,
  style: OrderedListStyle = 'underline',
  bodyFontStack = FALLBACK_SANS_STACK,
): void {
  const label = formatOrderedBadgeLabel(marker, depth, style);
  const baselineY = y + lineH - lineH * 0.28;
  const centerY = baselineY - bSize * 0.34;
  ctx.save();
  ctx.font = getOrderedBadgeFontSpec(bSize, depth, style, bodyFontStack);

  if (depth >= 1 || style === 'editorial') {
    ctx.fillStyle = depth >= 1 ? theme.soft : theme.accent;
    const w = ctx.measureText(label).width;
    const drawX = slotWidth > w ? x + (slotWidth - w) : x;
    ctx.fillText(label, drawX, baselineY);
    ctx.restore();
    return;
  }

  if (style === 'pill') {
    const pillH = Math.max(22, Math.round(bSize * 0.76));
    const pillW = Math.max(slotWidth || pillH, Math.ceil(ctx.measureText(label).width) + Math.round(bSize * 0.36));
    const py = centerY - pillH / 2;
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, x, py, pillW, pillH, Math.round(pillH * 0.34));
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + pillW / 2, centerY + 0.5);
    ctx.restore();
    return;
  }

  if (style === 'outline') {
    const ringH = Math.max(24, Math.round(bSize * 0.82));
    const ringW = Math.max(slotWidth || ringH, ringH);
    const ry = centerY - ringH / 2;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = Math.max(1.8, bSize * 0.052);
    drawRoundedRect(ctx, x + 0.5, ry + 0.5, ringW - 1, ringH - 1, ringH / 2);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + ringW / 2, centerY + 0.5);
    ctx.restore();
    return;
  }

  // Default: magazine underline badge (`01` with accent hairline)
  ctx.fillStyle = theme.accent;
  const w = ctx.measureText(label).width;
  const drawX = slotWidth > w ? x + (slotWidth - w) : x;
  ctx.fillText(label, drawX, baselineY - 1);
  ctx.globalAlpha = 0.45;
  ctx.fillRect(drawX, baselineY + 4, w, Math.max(2, Math.round(bSize * 0.055)));
  ctx.restore();
}

export function drawUnorderedBullet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bSize: number,
  lineH: number,
  theme: PosterTheme,
  depth = 0,
  slotWidth = 0,
): void {
  const baselineY = y + lineH - lineH * 0.28;
  const centerY = baselineY - bSize * 0.34;
  const cx = x + (slotWidth > 0 ? slotWidth * 0.5 : Math.max(6, bSize * 0.16));
  ctx.save();
  if (depth === 0) {
    const r = Math.max(3.4, Math.min(6.5, bSize * 0.105));
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx, centerY, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (depth === 1) {
    const r = Math.max(3.2, Math.min(5.8, bSize * 0.095));
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = Math.max(1.6, bSize * 0.045);
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(cx, centerY, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const dashW = Math.max(9, Math.round(bSize * 0.26));
    const dashH = Math.max(2, Math.round(bSize * 0.055));
    ctx.fillStyle = theme.muted;
    drawRoundedRect(ctx, cx - dashW / 2, centerY - dashH / 2, dashW, dashH, dashH / 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawTaskCheckbox(
  ctx: CanvasRenderingContext2D,
  checked: boolean,
  x: number,
  y: number,
  bSize: number,
  lineH: number,
  theme: PosterTheme,
  slotWidth = 0,
): void {
  const boxSize = Math.max(17, Math.round(bSize * 0.58));
  const baselineY = y + lineH - lineH * 0.28;
  const centerY = baselineY - bSize * 0.34;
  const bx = x + Math.max(0, (slotWidth - boxSize) / 2);
  const by = centerY - boxSize / 2;
  const radius = Math.max(4, Math.round(boxSize * 0.24));

  ctx.save();
  if (checked) {
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, bx, by, boxSize, boxSize, radius);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, boxSize * 0.12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + boxSize * 0.24, by + boxSize * 0.52);
    ctx.lineTo(bx + boxSize * 0.43, by + boxSize * 0.71);
    ctx.lineTo(bx + boxSize * 0.77, by + boxSize * 0.31);
    ctx.stroke();
  } else {
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = Math.max(1.8, boxSize * 0.09);
    drawRoundedRect(ctx, bx, by, boxSize, boxSize, radius);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCodeBlockBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  lang: string,
  codeLines: string[],
  codeFontSize: number,
  codeLineH: number,
  padX: number,
  padY: number,
  headerH: number,
  theme: PosterTheme,
  gutterW = 0,
): void {
  const isDark = Boolean(theme.dark);
  const palette = getCodePalette(isDark);
  const resolvedLang = detectCodeLanguage(codeLines, lang);

  ctx.save();
  ctx.fillStyle = palette.bg;
  drawRoundedRect(ctx, x, y, width, height, 12);
  ctx.fill();

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.stroke();

  if (resolvedLang) {
    const tagSize = Math.max(12, Math.round(codeFontSize * 0.72));
    ctx.font = `600 ${tagSize}px ${FALLBACK_MONO_STACK}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText(resolvedLang.toUpperCase(), x + padX, y + padY + tagSize * 0.85);

    ctx.fillStyle = theme.rule;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(x + padX, y + padY + headerH - 6, width - padX * 2, 1);
    ctx.globalAlpha = 1;
  }

  const codeStartX = x + padX + gutterW;
  if (gutterW > 0) {
    ctx.fillStyle = palette.gutterRule;
    ctx.fillRect(
      x + padX + gutterW - 10,
      y + padY + headerH + 2,
      1,
      Math.max(0, height - padY * 2 - headerH - 4),
    );
  }

  ctx.font = `500 ${codeFontSize}px ${FALLBACK_MONO_STACK}`;
  let cy = y + padY + headerH;
  for (let i = 0; i < codeLines.length; i++) {
    const ln = codeLines[i]!;
    const rowTop = cy;
    cy += codeLineH;
    const baselineY = cy - codeLineH * 0.28;
    const { spans, diffKind } = tokenizeCodeLine(ln, resolvedLang);

    if (diffKind) {
      ctx.fillStyle = diffKind === 'add' ? palette.diffAddBg : palette.diffDelBg;
      ctx.fillRect(x + 2, rowTop + 1, width - 4, codeLineH - 2);
    }

    if (gutterW > 0) {
      ctx.save();
      ctx.font = `500 ${Math.max(12, Math.round(codeFontSize * 0.82))}px ${FALLBACK_MONO_STACK}`;
      ctx.fillStyle = palette.gutterText;
      ctx.textAlign = 'right';
      ctx.fillText(String(i + 1), x + padX + gutterW - 18, baselineY);
      ctx.restore();
    }

    let cursorX = codeStartX;
    for (const span of spans) {
      let color = palette.plain;
      if (span.kind === 'keyword') color = palette.keyword;
      else if (span.kind === 'string') color = palette.string;
      else if (span.kind === 'number') color = palette.number;
      else if (span.kind === 'comment') color = palette.comment;
      else if (span.kind === 'type') color = palette.type;
      else if (span.kind === 'fn') color = palette.fn;
      else if (span.kind === 'operator') color = palette.operator;
      else if (span.kind === 'diff-add') color = palette.diffAddText;
      else if (span.kind === 'diff-del') color = palette.diffDelText;

      ctx.fillStyle = color;
      ctx.fillText(span.text, cursorX, baselineY);
      cursorX += ctx.measureText(span.text).width;
    }
  }
  ctx.restore();
}

export function drawTableBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  headers: string[],
  rows: string[][],
  alignments: TableAlign[],
  colWidths: number[],
  rowH: number,
  fontSize: number,
  theme: PosterTheme,
  fontStack: string,
  regularWeight: number,
  boldWeight: number,
  sketchStyle = false,
): void {
  const isDark = Boolean(theme.dark);
  const padX = 12;
  const radius = 10;

  ctx.save();
  // Outer rounded table frame
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(24, 24, 27, 0.02)';
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.clip();

  // Header tint band
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 27, 0.055)';
  ctx.fillRect(x, y, width, rowH);

  // Zebra row tint
  for (let r = 0; r < rows.length; r++) {
    if (r % 2 === 1) {
      ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(24, 24, 27, 0.035)';
      ctx.fillRect(x, y + (r + 1) * rowH, width, rowH);
    }
  }

  // Horizontal 0.5px dividers
  ctx.fillStyle = theme.rule;
  ctx.fillRect(x, y + rowH - 1, width, 1);
  for (let r = 0; r < rows.length - 1; r++) {
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + (r + 2) * rowH - 0.5, width, 0.5);
  }
  ctx.globalAlpha = 1;

  // Draw cells (header + body)
  const drawRowCells = (cells: string[], rowIndex: number, isHeader: boolean) => {
    const baselineY = y + (rowIndex + 1) * rowH - rowH * 0.31;
    ctx.font = `${isHeader ? boldWeight : regularWeight} ${fontSize}px ${fontStack}`;
    ctx.fillStyle = isHeader ? theme.ink : theme.soft;
    let cx = x;
    for (let c = 0; c < colWidths.length; c++) {
      const cw = colWidths[c]!;
      const raw = cells[c] ?? '';
      const fitted = fitSingleLine(ctx, raw, Math.max(24, cw - padX * 2));
      const align = alignments[c] ?? 'left';
      if (align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(fitted, cx + cw / 2, baselineY);
      } else if (align === 'right') {
        ctx.textAlign = 'right';
        ctx.fillText(fitted, cx + cw - padX, baselineY);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(fitted, cx + padX, baselineY);
      }
      cx += cw;
    }
  };

  drawRowCells(headers, 0, true);
  rows.forEach((row, idx) => drawRowCells(row, idx + 1, false));
  ctx.restore();

  // Outer crisp hairline border (or hand-drawn Rough border in sketch mode)
  if (sketchStyle) {
    roughRoundedRect(ctx, x, y, width, height, radius, {
      color: theme.rule,
      lineWidth: 1.4,
      seed: Math.round(x + y),
    });
    roughLine(ctx, x, y + rowH - 1, x + width, y + rowH - 1, {
      color: theme.rule,
      lineWidth: 1.3,
      seed: Math.round(y + rowH),
    });
  } else {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x, y, width, height, radius);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawInlineImageBlock(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  drawW: number,
  drawH: number,
  caption: string,
  captionFontSize: number,
  theme: PosterTheme,
  fontStack: string,
  layout: InlineImageLayout = 'contain',
  photoFilter: PhotoFilterKind = 'none',
): void {
  const radius = 12;
  const isDark = Boolean(theme.dark);
  ctx.save();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const paintSrc = getFilteredPhotoSource(
      img,
      photoFilter,
      theme.ink,
      theme.surface ?? theme.bg,
      theme.accent,
    ) as HTMLImageElement | HTMLCanvasElement;
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(24, 20, 38, 0.10)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF';
    drawRoundedRect(ctx, x, y, drawW, drawH, radius);
    ctx.fill();
    ctx.restore();

    if (layout === 'wide' || layout === 'card' || layout === 'grid') {
      drawCoverImage(ctx, paintSrc, x, y, drawW, drawH, radius);
    } else {
      ctx.save();
      drawRoundedRect(ctx, x, y, drawW, drawH, radius);
      ctx.clip();
      ctx.drawImage(paintSrc, x, y, drawW, drawH);
      ctx.restore();
    }

    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x, y, drawW, drawH, radius);
    ctx.stroke();
  } else {
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(24, 24, 27, 0.045)';
    drawRoundedRect(ctx, x, y, drawW, drawH, radius);
    ctx.fill();
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `500 ${Math.max(16, captionFontSize)}px ${FALLBACK_SANS_STACK}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.fillText('图片加载中…', x + drawW / 2, y + drawH / 2 + 6);
  }

  if (caption) {
    ctx.font = `400 ${captionFontSize}px ${fontStack}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    const fitted = fitSingleLine(ctx, caption, drawW);
    ctx.fillText(fitted, x + drawW / 2, y + drawH + captionFontSize + 10);
  }

  ctx.restore();
}

export function drawInlineImageRow(
  ctx: CanvasRenderingContext2D,
  leftImg: HTMLImageElement | null | undefined,
  rightImg: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  totalWidth: number,
  cellH: number,
  gap: number,
  captions: [string, string],
  captionFontSize: number,
  theme: PosterTheme,
  fontStack: string,
  photoFilter: PhotoFilterKind = 'none',
): void {
  const cellW = Math.floor((totalWidth - gap) / 2);
  drawInlineImageBlock(
    ctx,
    leftImg,
    x,
    y,
    cellW,
    cellH,
    captions[0],
    captionFontSize,
    theme,
    fontStack,
    'grid',
    photoFilter,
  );
  drawInlineImageBlock(
    ctx,
    rightImg,
    x + cellW + gap,
    y,
    cellW,
    cellH,
    captions[1],
    captionFontSize,
    theme,
    fontStack,
    'grid',
    photoFilter,
  );
}
