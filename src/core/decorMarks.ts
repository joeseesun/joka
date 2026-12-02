/**
 * [INPUT]: depends on CardElevation, DecorMarkStyle, PosterTheme, SlideNumberStyle from ./types and FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports DecorMarkPlan, drawCardElevationFill, resolveEffectiveDecorMark, drawStageTopDecor, drawOpeningDecorMark, drawSlideIndicator
 * [POS]: unified stage card elevation painter, customizable top-left/opening decor marks, and slide indicator renderer inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CardElevation,
  DecorMarkStyle,
  PosterTheme,
  SlideNumberStyle,
} from './types';
import { FALLBACK_SANS_STACK } from './fonts';

export type StageTopMarkKind = 'none' | 'mac-dots';
export type OpeningMarkKind = 'none' | 'quote' | 'bar' | 'dot' | 'sparkle' | 'bracket';

export interface DecorMarkPlan {
  stageTopMark: StageTopMarkKind;
  openingMark: OpeningMarkKind;
  reserveHeight: number;
  needsTopChrome: boolean;
}

function drawRoundedRectPath(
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

/**
 * 统一绘制卡片主表面填充与三档立体投影（纯平面 / 柔和浮影 / 立体深影），
 * 消除 gallery、aurora、calendar、ticket、vinyl 等多套舞台中的重复阴影逻辑。
 */
export function drawCardElevationFill(
  ctx: CanvasRenderingContext2D,
  drawPath: () => void,
  fill: string,
  backdropIsDark: boolean,
  elevation: CardElevation = 'soft',
): void {
  if (elevation === 'flat') {
    ctx.save();
    ctx.fillStyle = fill;
    drawPath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const isDeep = elevation === 'deep';
  ctx.save();
  ctx.shadowColor = backdropIsDark
    ? `rgba(0, 0, 0, ${isDeep ? 0.68 : 0.52})`
    : `rgba(22, 20, 26, ${isDeep ? 0.22 : 0.12})`;
  ctx.shadowBlur = isDeep ? 80 : 54;
  ctx.shadowOffsetY = isDeep ? 34 : 22;
  ctx.fillStyle = fill;
  drawPath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = backdropIsDark
    ? `rgba(0, 0, 0, ${isDeep ? 0.45 : 0.34})`
    : `rgba(22, 20, 26, ${isDeep ? 0.11 : 0.06})`;
  ctx.shadowBlur = isDeep ? 18 : 12;
  ctx.shadowOffsetY = isDeep ? 7 : 4;
  ctx.fillStyle = fill;
  drawPath();
  ctx.fill();
  ctx.restore();
}

/**
 * 解析当前装饰标样式计划：
 * - 'none' 或关闭 showDecorMark：隐藏所有舞台左上角装饰与开篇装饰标
 * - 'theme'：保持主题默认行为（主题自身绘制左上角，仅在首块非标题时渲染开篇标）
 * - 'mac-dots'：在内容区左上角绘制三色窗口圆点并预留顶部眉标空间
 * - 其余显式开篇样式：即使首行为 # 标题也预留留白并呈现所选开篇标
 */
export function resolveEffectiveDecorMark(
  decorMarkStyle: DecorMarkStyle = 'theme',
  showDecorMark = true,
  frameQuoteStyle: 'serif' | 'bar' | 'dot' | 'rule' | 'none' = 'none',
  hasHeadingFirst = false,
): DecorMarkPlan {
  if (decorMarkStyle === 'none' || (decorMarkStyle === 'theme' && !showDecorMark)) {
    return {
      stageTopMark: 'none',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: false,
    };
  }

  if (decorMarkStyle === 'theme') {
    if (hasHeadingFirst) {
      return {
        stageTopMark: 'none',
        openingMark: 'none',
        reserveHeight: 0,
        needsTopChrome: false,
      };
    }
    const mapped: OpeningMarkKind =
      frameQuoteStyle === 'serif'
        ? 'quote'
        : frameQuoteStyle === 'bar'
          ? 'bar'
          : frameQuoteStyle === 'dot'
            ? 'dot'
            : 'none';
    const reserveHeight = mapped === 'quote' ? 64 : mapped === 'none' ? 0 : 36;
    return {
      stageTopMark: 'none',
      openingMark: mapped,
      reserveHeight,
      needsTopChrome: false,
    };
  }

  if (decorMarkStyle === 'mac-dots') {
    return {
      stageTopMark: 'mac-dots',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: true,
    };
  }

  const openingMark: OpeningMarkKind = decorMarkStyle;
  return {
    stageTopMark: 'none',
    openingMark,
    reserveHeight: openingMark === 'quote' ? 64 : 40,
    needsTopChrome: false,
  };
}

/** 在顶部预留区左侧绘制三色 macOS 风格窗口圆点。 */
export function drawStageTopDecor(
  ctx: CanvasRenderingContext2D,
  _theme: PosterTheme,
  x: number,
  y: number,
  dark: boolean,
): void {
  const dotColors = dark
    ? ['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0.14)']
    : ['#F87171', '#FBBF24', '#34D399'];

  ctx.save();
  dotColors.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 6 + idx * 19, y, 5.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** 绘制开篇装饰标（经典引号 / 极简短杠 / 单圆点 / 矢量四角星芒 / 印刷角标）。 */
export function drawOpeningDecorMark(
  ctx: CanvasRenderingContext2D,
  style: OpeningMarkKind,
  theme: PosterTheme,
  left: number,
  centerX: number,
  centerAlign: boolean,
  quoteStartY: number,
  isWide: boolean,
): void {
  if (style === 'none') return;

  if (style === 'quote') {
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.85;
    ctx.font = `700 ${isWide ? 92 : 112}px Georgia, serif`;
    const qMark = '“';
    const qw = ctx.measureText(qMark).width;
    ctx.fillText(qMark, centerAlign ? centerX - qw / 2 : left - 6, quoteStartY + 4);
    ctx.restore();
    return;
  }

  if (style === 'bar') {
    ctx.save();
    ctx.fillStyle = theme.accent;
    drawRoundedRectPath(ctx, centerAlign ? centerX - 28 : left, quoteStartY - 26, 56, 5, 2.5);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (style === 'dot') {
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(centerAlign ? centerX : left + 5, quoteStartY - 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (style === 'sparkle') {
    const cx = centerAlign ? centerX : left + 11;
    const cy = quoteStartY - 22;
    const r = 11.5;
    const inner = r * 0.28;
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + inner, cy - inner, cx + r, cy);
    ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + r);
    ctx.quadraticCurveTo(cx - inner, cy + inner, cx - r, cy);
    ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // 'bracket': 极简印刷角标 ┌
  const bx = centerAlign ? centerX - 10 : left;
  const by = quoteStartY - 30;
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + 18, by);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx, by + 18);
  ctx.stroke();
  ctx.restore();
}

/** 按用户选择的页码风格绘制多图序号（补零 / 紧凑 / 进度圆点胶囊 / 隐藏）。 */
export function drawSlideIndicator(
  ctx: CanvasRenderingContext2D,
  style: SlideNumberStyle,
  slideMeta: { index: number; total: number } | undefined,
  theme: PosterTheme,
  frameRight: number,
  pageY: number,
): void {
  if (!slideMeta || slideMeta.total <= 1 || style === 'none') return;

  const effectiveStyle: Exclude<SlideNumberStyle, 'none'> =
    style === 'dots' && slideMeta.total > 12 ? 'compact' : style;

  if (effectiveStyle === 'dots') {
    const activeW = 16;
    const dotSize = 6;
    const gap = 7;
    let totalW = 0;
    for (let i = 0; i < slideMeta.total; i++) {
      totalW += i === slideMeta.index ? activeW : dotSize;
      if (i < slideMeta.total - 1) totalW += gap;
    }

    let x = frameRight - totalW;
    const y = pageY - 9;
    ctx.save();
    for (let i = 0; i < slideMeta.total; i++) {
      const isActive = i === slideMeta.index;
      if (isActive) {
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = theme.accent;
        drawRoundedRectPath(ctx, x, y, activeW, dotSize, dotSize / 2);
        ctx.fill();
        x += activeW + gap;
      } else {
        ctx.globalAlpha = 0.36;
        ctx.fillStyle = theme.muted;
        ctx.beginPath();
        ctx.arc(x + dotSize / 2, y + dotSize / 2, dotSize / 2, 0, Math.PI * 2);
        ctx.fill();
        x += dotSize + gap;
      }
    }
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.font = `600 18px ${FALLBACK_SANS_STACK}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  const pageLabel =
    effectiveStyle === 'compact'
      ? `${slideMeta.index + 1}/${slideMeta.total}`
      : `${String(slideMeta.index + 1).padStart(2, '0')} / ${String(slideMeta.total).padStart(2, '0')}`;
  ctx.fillText(pageLabel, frameRight, pageY);
  ctx.restore();
}
