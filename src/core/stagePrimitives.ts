/**
 * [INPUT]: depends on CardElevation, CardRadiusPreset, DecorMarkStyle, FramePresentation, PaddingPreset, PaperTextureKind, PhotoMode, SealStyle from ./types and drawCardElevationFill from ./decorMarks
 * [OUTPUT]: exports StagePaintOptions, ContentFrame, roundedRect, drawElevatedCard, and applyPaddingScale
 * [POS]: shared stage geometry & card primitive helpers inside src/core/, extracted from backgrounds.ts
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CardElevation,
  CardRadiusPreset,
  DecorMarkStyle,
  FramePresentation,
  PaddingPreset,
  PaperTextureKind,
  PhotoMode,
  SealStyle,
} from './types';
import { drawCardElevationFill } from './decorMarks';

export interface StagePaintOptions {
  transparentCard?: boolean;
  photoImage?: HTMLImageElement | HTMLCanvasElement | null;
  photoMode?: PhotoMode;
  photoAspectRatio?: number;
  photoFocalX?: number;
  photoFocalY?: number;
  emptyBody?: boolean;
  sealText?: string;
  sealStyle?: SealStyle;
  fontStack?: string;
  paperStack?: boolean;
  bookmarkRibbon?: boolean;
  paperTexture?: PaperTextureKind;
  cardRadius?: CardRadiusPreset;
  framePresentation?: FramePresentation;
  decorMarkStyle?: DecorMarkStyle;
  cardElevation?: CardElevation;
  customDate?: string;
}

export interface ContentFrame {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  defaultCenter: boolean;
  quoteStyle: 'serif' | 'bar' | 'dot' | 'rule' | 'none';
  kickerY: number;
  footerRuleYOffset: number;
  cardRect?: { x: number; y: number; w: number; h: number; radius: number };
  photoRect?: { x: number; y: number; w: number; h: number; radius: number };
}

export function roundedRect(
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

export function drawElevatedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  dark: boolean,
  elevation: CardElevation = 'soft',
): void {
  drawCardElevationFill(
    ctx,
    () => roundedRect(ctx, x, y, w, h, radius),
    fill,
    dark,
    elevation,
  );
}

const PADDING_MULTIPLIER: Record<PaddingPreset, number> = {
  compact: 0.84,
  normal: 1,
  airy: 1.18,
};

export function applyPaddingScale(
  frame: ContentFrame,
  W: number,
  H: number,
  preset: PaddingPreset,
): ContentFrame {
  const mult = PADDING_MULTIPLIER[preset];
  if (mult === 1) return frame;

  const extraX = Math.round((frame.left * (mult - 1)) * 0.48);
  const extraY = Math.round((frame.top * (mult - 1)) * 0.42);
  const left = Math.max(48, Math.min(W * 0.25, frame.left + extraX));
  const right = W - left;
  const top = Math.max(48, Math.min(H * 0.26, frame.top + extraY));
  const bottom = Math.min(H - 48, Math.max(top + 200, frame.bottom - extraY));

  return {
    ...frame,
    left,
    right,
    top,
    bottom,
    width: right - left,
  };
}
