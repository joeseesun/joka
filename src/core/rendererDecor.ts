/**
 * [INPUT]: depends on AuthorProfile, HighlightStyle, PosterTheme from ./types, ContentFrame from ./backgrounds, CalloutKind/InlineRun from ./markdown, LayoutLine/StyledToken/getCjkPunctuationKerning from ./typography, drawEditorialQrWidget/ResolvedQrRenderState from ./qrcode, and FALLBACK_MONO_STACK/FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports DropCapMeta, getInlineCodeMetrics, fitSingleLine, drawRoundedRect, extractDropCap, drawEditorialDivider, drawCalloutBox, drawTokensLine, drawFooterBar
 * [POS]: contiguous highlight span brush engine, inline code/italic/strike/link styling, callout boxes, CJK punctuation kerning, hanging punctuation, theme-matched dividers, drop cap, and author/QR footer drawing helpers inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { AuthorProfile, HighlightStyle, PosterTheme } from './types';
import type { ContentFrame } from './backgrounds';
import type { CalloutKind, InlineRun } from './markdown';
import {
  getCjkPunctuationKerning,
  type LayoutLine,
  type StyledToken,
} from './typography';
import {
  drawEditorialQrWidget,
  type ResolvedQrRenderState,
} from './qrcode';
import { FALLBACK_MONO_STACK, FALLBACK_SANS_STACK } from './fonts';
import { resolvePosterDate } from './dateFormat';
import {
  roughEllipse,
  roughHighlightBand,
  roughLine,
  roughRoundedRect,
} from './roughDraw';
import {
  drawEditorialStampBadge,
  drawRedactedSpan,
  measureStampBadge,
} from './rendererMedia';

export interface DropCapMeta {
  char: string;
  size: number;
  width: number;
}

export function getInlineCodeMetrics(fontSize: number): {
  codeFontSize: number;
  padX: number;
} {
  return {
    codeFontSize: Math.max(15, Math.round(fontSize * 0.84)),
    padX: Math.max(7, Math.round(fontSize * 0.22)),
  };
}

export function fitSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 2 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

export function drawRoundedRect(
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

export function extractDropCap(
  runs: InlineRun[],
): { char: string; restRuns: InlineRun[] } | null {
  const plain = runs.map((r) => r.text).join('').trim();
  if ([...plain].length < 16) return null;

  let removed = false;
  let captured = '';
  const restRuns: InlineRun[] = [];

  for (const run of runs) {
    if (removed) {
      restRuns.push(run);
      continue;
    }
    const trimmed = run.text.replace(/^\s+/, '');
    if (!trimmed) continue;
    const chars = [...trimmed];
    captured = chars[0] ?? '';
    if (!captured || /^[「『《（(“‘]/.test(captured)) return null;
    removed = true;
    const remainder = chars.slice(1).join('');
    if (remainder) {
      restRuns.push({ ...run, text: remainder });
    }
  }

  if (!captured || restRuns.length === 0) return null;
  return { char: captured, restRuns };
}

const HANGING_PUNCT_RE = /^[“‘「『《（(]/;

function drawHighlightSpan(
  ctx: CanvasRenderingContext2D,
  style: HighlightStyle,
  startX: number,
  endX: number,
  baselineY: number,
  fontSize: number,
  theme: PosterTheme,
  sketchStyle = false,
): void {
  const width = Math.max(8, endX - startX);
  const padX = Math.max(4, fontSize * 0.12);
  ctx.save();

  if (sketchStyle) {
    const seed = Math.round(startX * 3 + baselineY * 5);
    if (style === 'circle') {
      roughEllipse(
        ctx,
        (startX + endX) / 2,
        baselineY - fontSize * 0.34,
        width / 2 + padX + 4,
        fontSize * 0.68,
        { color: theme.accent, lineWidth: Math.max(2, fontSize * 0.065), seed },
      );
    } else if (style === 'underline') {
      const uy = baselineY + fontSize * 0.16;
      roughLine(ctx, startX - 2, uy, endX + 2, uy, {
        color: theme.accent,
        lineWidth: Math.max(2.6, fontSize * 0.08),
        roughness: 1.5,
        seed,
      });
    } else {
      roughHighlightBand(
        ctx,
        startX - padX,
        baselineY - fontSize * 0.82,
        width + padX * 2,
        fontSize * 1.04,
        theme.highlightBg,
        seed,
      );
    }
    ctx.restore();
    return;
  }

  if (style === 'underline') {
    const uy = baselineY + fontSize * 0.17;
    const x0 = startX - 2;
    const x1 = endX + 2;
    const midX = (x0 + x1) / 2;
    ctx.strokeStyle = theme.accent;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.6, fontSize * 0.085);
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(x0, uy + 1.2);
    ctx.quadraticCurveTo(midX, uy - 2.2, x1, uy + 0.6);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.2, fontSize * 0.036);
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.moveTo(x0 + width * 0.08, uy + 4.5);
    ctx.quadraticCurveTo(midX, uy + 2.5, x1 - width * 0.04, uy + 4.2);
    ctx.stroke();
  } else if (style === 'circle') {
    const cx = (startX + endX) / 2;
    const cy = baselineY - fontSize * 0.34;
    const rx = width / 2 + padX * 1.4;
    const ry = fontSize * 0.66;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = Math.max(2.4, fontSize * 0.072);
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.02, -0.25, Math.PI * 1.92);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.4, fontSize * 0.042);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(cx + 1.5, cy - 1, rx * 0.98, ry * 1.03, 0.015, Math.PI * 0.15, Math.PI * 1.35);
    ctx.stroke();
  } else if (style === 'half-band') {
    ctx.fillStyle = theme.highlightBg;
    ctx.fillRect(
      startX - padX * 0.5,
      baselineY - fontSize * 0.24,
      width + padX,
      fontSize * 0.42,
    );
  } else if (style === 'marker') {
    ctx.fillStyle = theme.highlightBg;
    const topY = baselineY - fontSize * 0.84;
    const botY = topY + fontSize * 1.08;
    const skew = fontSize * 0.22;
    ctx.beginPath();
    ctx.moveTo(startX - padX + skew, topY);
    ctx.lineTo(endX + padX + skew, topY);
    ctx.lineTo(endX + padX - skew, botY);
    ctx.lineTo(startX - padX - skew, botY);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = theme.highlightBg;
    drawRoundedRect(
      ctx,
      startX - padX,
      baselineY - fontSize * 0.85,
      width + padX * 2,
      fontSize * 1.1,
      Math.max(5, fontSize * 0.18),
    );
    ctx.fill();
  }
  ctx.restore();
}

export function drawEditorialDivider(
  ctx: CanvasRenderingContext2D,
  cx: number,
  midY: number,
  lineW: number,
  theme: PosterTheme,
  sketchStyle = false,
): void {
  ctx.save();
  if (sketchStyle) {
    roughLine(ctx, cx - lineW / 2, midY, cx + lineW / 2, midY, {
      color: theme.rule,
      lineWidth: 1.7,
      roughness: 1.5,
      seed: Math.round(cx + midY),
    });
  } else {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - lineW / 2, midY);
    ctx.lineTo(cx + lineW / 2, midY);
    ctx.stroke();
  }

  ctx.fillStyle = theme.accent;
  if (theme.category === 'literary' || theme.layout === 'calendar' || theme.layout === 'forest') {
    [-12, 0, 12].forEach((dx, i) => {
      ctx.beginPath();
      ctx.arc(cx + dx, midY + (i === 1 ? -4 : 2), 2.3, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (theme.category === 'minimal' || theme.layout === 'placard') {
    ctx.fillRect(cx - 12, midY - 1.5, 24, 3);
  } else {
    ctx.translate(cx, midY);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
  }
  ctx.restore();
}

export function drawCalloutBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  kind: CalloutKind,
  title: string,
  fontSize: number,
  theme: PosterTheme,
  sketchStyle = false,
): void {
  const isDark = Boolean(theme.dark);
  const accentColor =
    kind === 'warn'
      ? isDark
        ? '#FBBF24'
        : '#D97706'
      : kind === 'note'
        ? isDark
          ? '#93C5FD'
          : '#2563EB'
        : theme.accent;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.065)' : 'rgba(24, 24, 27, 0.038)';
  drawRoundedRect(ctx, x, y, width, height, 12);
  ctx.fill();

  if (sketchStyle) {
    roughRoundedRect(ctx, x, y, width, height, 12, {
      color: theme.rule,
      lineWidth: 1.4,
      seed: Math.round(x + y),
    });
  } else {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = accentColor;
  drawRoundedRect(ctx, x + 1, y + 10, 4.5, Math.max(24, height - 20), 2.25);
  ctx.fill();

  const headerSize = Math.max(17, Math.round(fontSize * 0.68));
  const dotY = y + 16 + headerSize * 0.52;
  ctx.beginPath();
  ctx.arc(x + 29, dotY, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `600 ${headerSize}px ${FALLBACK_SANS_STACK}`;
  ctx.fillStyle = accentColor;
  const fittedTitle = fitSingleLine(ctx, title, Math.max(80, width - 64));
  ctx.fillText(fittedTitle, x + 41, y + 16 + headerSize * 0.86);
  ctx.restore();
}

interface MeasuredToken {
  tok: StyledToken;
  x: number;
  width: number;
  rawWidth: number;
  advance: number;
}

export function drawTokensLine(
  ctx: CanvasRenderingContext2D,
  line: LayoutLine,
  startX: number,
  baselineY: number,
  fontSize: number,
  letterSpacing: number,
  theme: PosterTheme,
  highlightStyle: HighlightStyle,
  regularFontSpec: string,
  boldFontSpec: string,
  defaultColor: string,
  centerAlign = false,
  forceStrike = false,
  sketchStyle = false,
): void {
  const firstVisible = line.tokens.find((t) => !t.isSpace);
  const hangShift =
    !centerAlign && firstVisible && !firstVisible.code && HANGING_PUNCT_RE.test(firstVisible.text)
      ? Math.round(fontSize * 0.42)
      : 0;

  const { codeFontSize, padX } = getInlineCodeMetrics(fontSize);
  const codeFontSpec = `500 ${codeFontSize}px ${FALLBACK_MONO_STACK}`;
  const italicRegularSpec = regularFontSpec.startsWith('italic ')
    ? regularFontSpec
    : `italic ${regularFontSpec}`;
  const italicBoldSpec = boldFontSpec.startsWith('italic ')
    ? boldFontSpec
    : `italic ${boldFontSpec}`;

  const tokenFontSpec = (tok: StyledToken) => {
    if (tok.code) return codeFontSpec;
    if (tok.italic) return tok.bold ? italicBoldSpec : italicRegularSpec;
    return tok.bold ? boldFontSpec : regularFontSpec;
  };

  const rawWidths = line.tokens.map((tok) => {
    if (tok.badge) {
      return measureStampBadge(ctx, tok.badge, fontSize).width + 4;
    }
    ctx.font = tokenFontSpec(tok);
    const baseW = ctx.measureText(tok.text).width;
    if (tok.redact) return Math.max(Math.round(fontSize * 1.4), baseW);
    return tok.code && !tok.isSpace ? baseW + padX * 2 : baseW;
  });

  let cursorX = startX - hangShift;
  const measured: MeasuredToken[] = [];

  for (let i = 0; i < line.tokens.length; i++) {
    const tok = line.tokens[i]!;
    const tokenWidth = rawWidths[i]!;
    const extraCount = tok.isSpace ? 0 : Math.max(1, [...tok.text].length) * 0.45;
    let kern = 0;
    if (i < line.tokens.length - 1) {
      const next = line.tokens[i + 1]!;
      if (!tok.isSpace && !next.isSpace && !tok.code && !next.code) {
        kern = getCjkPunctuationKerning(tok.text, next.text, tokenWidth, rawWidths[i + 1]!);
      }
    }
    const advance =
      tokenWidth +
      (i < line.tokens.length - 1 ? letterSpacing * extraCount : 0) +
      kern;
    measured.push({ tok, x: cursorX, width: tokenWidth, rawWidth: tokenWidth, advance });
    cursorX += advance;
  }

  // Pass 1: Merge adjacent highlighted tokens into seamless contiguous spans
  const spans: { startX: number; endX: number }[] = [];
  for (let i = 0; i < measured.length; i++) {
    const item = measured[i]!;
    const isHighlighted = item.tok.highlight && !item.tok.isSpace && !item.tok.code;
    const isBridgeSpace =
      item.tok.isSpace &&
      item.tok.highlight &&
      i > 0 &&
      i + 1 < measured.length &&
      measured[i - 1]!.tok.highlight &&
      !measured[i - 1]!.tok.code &&
      measured[i + 1]!.tok.highlight &&
      !measured[i + 1]!.tok.code;

    if (isHighlighted || isBridgeSpace) {
      const prev = spans[spans.length - 1];
      if (prev && Math.abs(item.x - prev.endX) <= fontSize * 0.85) {
        prev.endX = item.x + item.width;
      } else if (isHighlighted) {
        spans.push({ startX: item.x, endX: item.x + item.width });
      }
    }
  }

  for (const span of spans) {
    drawHighlightSpan(
      ctx,
      highlightStyle,
      span.startX,
      span.endX,
      baselineY,
      fontSize,
      theme,
      sketchStyle,
    );
  }

  // Pass 1.5: Paint inline code badge backdrops
  const isDark = Boolean(theme.dark);
  for (const item of measured) {
    if (!item.tok.code || item.tok.isSpace) continue;
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(24, 24, 27, 0.068)';
    drawRoundedRect(
      ctx,
      item.x,
      baselineY - fontSize * 0.78,
      item.width,
      fontSize * 0.98,
      Math.max(5, Math.round(fontSize * 0.18)),
    );
    ctx.fill();
    ctx.strokeStyle = theme.rule;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Pass 2: Paint glyphs crisply above highlight strokes and code pills
  const useContrastText =
    highlightStyle !== 'underline' &&
    highlightStyle !== 'circle' &&
    Boolean(theme.highlightTextColor);
  for (const item of measured) {
    if (item.tok.redact) {
      drawRedactedSpan(ctx, item.tok.redact, item.x, baselineY, item.width, fontSize, theme);
      continue;
    }
    if (item.tok.badge) {
      drawEditorialStampBadge(
        ctx,
        item.tok.badge,
        item.x + 2,
        baselineY - fontSize * 0.32,
        fontSize,
        theme,
        true,
      );
      continue;
    }
    if (item.tok.code && !item.tok.isSpace) {
      ctx.font = codeFontSpec;
      ctx.fillStyle = defaultColor;
      ctx.fillText(item.tok.text, item.x + padX, baselineY - Math.round(fontSize * 0.02));
      continue;
    }
    ctx.font = tokenFontSpec(item.tok);
    const glyphColor =
      item.tok.highlight && useContrastText
        ? theme.highlightTextColor!
        : item.tok.link
          ? theme.accent
          : defaultColor;
    ctx.fillStyle = glyphColor;
    ctx.fillText(item.tok.text, item.x, baselineY);

    if (item.tok.link && !item.tok.isSpace) {
      ctx.save();
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(item.x, baselineY + Math.max(2, fontSize * 0.08), item.width, Math.max(1.2, fontSize * 0.035));
      ctx.restore();
    }
    if ((forceStrike || item.tok.strike) && !item.tok.isSpace) {
      ctx.save();
      ctx.fillStyle = glyphColor;
      ctx.globalAlpha = forceStrike ? 0.55 : 0.72;
      ctx.fillRect(
        item.x,
        baselineY - fontSize * 0.3,
        item.width,
        Math.max(1.5, fontSize * 0.045),
      );
      ctx.restore();
    }
  }
}

export function drawFooterBar(
  ctx: CanvasRenderingContext2D,
  frame: ContentFrame,
  W: number,
  theme: PosterTheme,
  fontStack: string,
  centerAlign: boolean,
  attrText: string,
  author: AuthorProfile | undefined,
  avatarImage: HTMLImageElement | null | undefined,
  charCount: number,
  qrState?: ResolvedQrRenderState,
): void {
  const authorActive = Boolean(
    author?.enabled &&
      (author.name.trim() ||
        author.handle.trim() ||
        author.showDate ||
        author.showReadingMeta ||
        avatarImage),
  );
  const qrActive = Boolean(qrState?.active);
  if (!attrText && !authorActive && !qrActive) return;

  ctx.save();
  const topRuleY = qrActive
    ? attrText && authorActive
      ? frame.bottom - 122
      : frame.bottom - 108
    : attrText && authorActive
      ? frame.bottom - 108
      : frame.bottom - frame.footerRuleYOffset - 42;
  ctx.fillStyle = theme.rule;
  ctx.fillRect(frame.left, topRuleY, frame.width, 1);

  const qrSize = qrActive ? 92 : 0;
  const qrX = frame.right - qrSize;
  const qrY = frame.bottom - qrSize - 2;
  const leftMaxW = qrActive
    ? Math.max(160, frame.width - qrSize - 24)
    : frame.width;

  if (attrText) {
    const attrY = qrActive
      ? authorActive
        ? topRuleY + 34
        : frame.bottom - 48
      : authorActive
        ? frame.bottom - 72
        : frame.bottom - 20;
    ctx.font = `500 23px ${fontStack}`;
    ctx.fillStyle = theme.soft;
    const formatted =
      attrText.startsWith('—') || attrText.startsWith('·')
        ? attrText
        : `—— ${attrText}`;
    const fitted = fitSingleLine(ctx, formatted, leftMaxW);
    const aw = ctx.measureText(fitted).width;
    ctx.fillText(fitted, centerAlign && !qrActive ? (W - aw) / 2 : frame.left, attrY);
  }

  if (authorActive && author) {
    const rowCenterY = qrActive ? frame.bottom - 26 : frame.bottom - 24;
    let cursorX = frame.left;

    if (avatarImage) {
      const avatarSize = 36;
      const ay = rowCenterY - avatarSize / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursorX + avatarSize / 2, rowCenterY, avatarSize / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImage, cursorX, ay, avatarSize, avatarSize);
      ctx.restore();
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cursorX + avatarSize / 2, rowCenterY, avatarSize / 2, 0, Math.PI * 2);
      ctx.stroke();
      cursorX += avatarSize + 12;
    }

    if (author.name.trim()) {
      ctx.font = `600 21px ${FALLBACK_SANS_STACK}`;
      ctx.fillStyle = theme.ink;
      const nameStr = fitSingleLine(ctx, author.name.trim(), leftMaxW * 0.44);
      ctx.fillText(nameStr, cursorX, rowCenterY + 7);
      cursorX += ctx.measureText(nameStr).width + 10;
    }

    if (author.handle.trim()) {
      ctx.font = `400 18px ${FALLBACK_SANS_STACK}`;
      ctx.fillStyle = theme.muted;
      const handleMaxW = qrActive
        ? Math.max(50, frame.left + leftMaxW - cursorX - 8)
        : Math.max(60, frame.right - cursorX - 150);
      const handleStr = fitSingleLine(ctx, author.handle.trim(), handleMaxW);
      ctx.fillText(handleStr, cursorX, rowCenterY + 6);
    }

    const metaParts: string[] = [];
    if (author.showDate) {
      const now = resolvePosterDate(author.customDate);
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      metaParts.push(`${y}.${m}.${d}`);
    }
    if (author.showReadingMeta) {
      metaParts.push(`${charCount} 字`);
    }
    if (metaParts.length > 0 && !qrActive) {
      ctx.font = `500 17px ${FALLBACK_SANS_STACK}`;
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(metaParts.join(' · '), frame.right, rowCenterY + 6);
    } else if (metaParts.length > 0 && qrActive && !qrState?.caption) {
      ctx.font = `500 15px ${FALLBACK_SANS_STACK}`;
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(metaParts.join(' · '), qrX - 14, rowCenterY + 6);
    }
  }

  if (qrActive && qrState) {
    drawEditorialQrWidget(ctx, qrX, qrY, qrSize, qrState, theme);
    if (qrState.caption) {
      ctx.textAlign = 'right';
      if (!attrText && !authorActive) {
        ctx.font = `500 18px ${FALLBACK_SANS_STACK}`;
        ctx.fillStyle = theme.soft;
        const cap = fitSingleLine(ctx, qrState.caption, leftMaxW);
        ctx.fillText(cap, qrX - 16, qrY + qrSize / 2 + 6);
      } else {
        ctx.font = `500 15px ${FALLBACK_SANS_STACK}`;
        ctx.fillStyle = theme.muted;
        const cap = fitSingleLine(ctx, qrState.caption, 160);
        const capY = authorActive ? topRuleY + 34 : frame.bottom - 12;
        ctx.fillText(cap, qrX - 14, capY);
      }
    }
  }

  ctx.restore();
}
