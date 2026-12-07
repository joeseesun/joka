/**
 * [INPUT]: depends on FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports TextPresetGroup, TextPresetDef, TEXT_PRESET_GROUPS, TEXT_PRESETS, textPresetById, drawArtTextElement, buildArtTextThumbUrl
 * [POS]: 40 ready-made artistic text, short-video caption, pill badge, and journal emphasis presets ported from qiaomu-cover-design textstyles.ts & badge.ts, rendered natively on Canvas 2D inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { FALLBACK_SANS_STACK } from './fonts';

export type TextPresetGroup = 'basic' | 'caption' | 'art' | 'label' | 'note';

export interface TextPresetDef {
  id: string;
  zh: string;
  group: TextPresetGroup;
  sample: string;
  /** Default relative width on poster (0.14..0.52) */
  defaultSize: number;
  color?: string;
  weight?: 'bold' | 'normal';
  italic?: boolean;
  underline?: boolean;
  angle?: number;
  gradient?: { from: string; to: string; angle?: number };
  stroke?: { color: string; w: number };
  shadow?: { color: string; blur: number; x: number; y: number };
  mark?: string;
  pill?: { bg: string; ink: string; radius: number; padX: number; padY?: number };
  darkPreview?: boolean;
}

export const TEXT_PRESET_GROUPS: { id: TextPresetGroup; zh: string }[] = [
  { id: 'basic', zh: '基础标题' },
  { id: 'caption', zh: '短视频字幕' },
  { id: 'art', zh: '艺术字' },
  { id: 'label', zh: '标签与角标' },
  { id: 'note', zh: '手账与重点' },
];

const T = (
  id: string,
  zh: string,
  group: TextPresetGroup,
  sample: string,
  defaultSize: number,
  o: Partial<TextPresetDef> = {},
): TextPresetDef => ({ id, zh, group, sample, defaultSize, ...o });

export const TEXT_PRESETS: TextPresetDef[] = [
  // Basic
  T('title', '大标题', 'basic', '大标题', 0.36, { color: '#181426', weight: 'bold' }),
  T('subtitle', '副标题', 'basic', '副标题文案', 0.28, { color: '#57506E', weight: 'normal' }),
  T('body', '正文条', 'basic', '补充说明文字', 0.28, { color: '#3F3A52', weight: 'normal' }),
  T('caption', '注释小字', 'basic', 'NOTE · 注释', 0.24, { color: '#78718C', weight: 'normal' }),
  T('quote', '引言', 'basic', '“一句金句”', 0.34, { color: '#181426', italic: true }),

  // Short-video captions
  T('cap-classic', '经典白字黑边', 'caption', '白字黑边', 0.34, { color: '#ffffff', stroke: { color: '#111111', w: 0.14 }, darkPreview: true }),
  T('cap-yellow', '黄色字幕', 'caption', '黄字黑边', 0.34, { color: '#ffe14a', stroke: { color: '#111111', w: 0.14 } }),
  T('cap-box', '黑底字幕', 'caption', '黑底白字', 0.32, { color: '#ffffff', mark: 'rgba(17,17,17,0.86)', weight: 'bold' }),
  T('cap-green', '荧光绿字幕', 'caption', '荧光绿', 0.32, { color: '#8bff3d', stroke: { color: '#0b2a00', w: 0.14 } }),
  T('cap-red', '红字白边', 'caption', '红字白边', 0.34, { color: '#ff2d55', stroke: { color: '#ffffff', w: 0.15 }, darkPreview: true }),
  T('cap-pink', '粉字黑边', 'caption', '粉字黑边', 0.34, { color: '#ff5fa2', stroke: { color: '#1a1a1a', w: 0.14 } }),

  // Display art typography
  T('art-outline', '描边大字', 'art', '描边大字', 0.38, { color: '#ffffff', stroke: { color: '#111111', w: 0.09 }, darkPreview: true }),
  T('art-hollow', '镂空字', 'art', '镂空大字', 0.38, { color: 'rgba(0,0,0,0)', stroke: { color: '#181426', w: 0.045 } }),
  T('art-shadow', '硬投影字', 'art', '投影字', 0.34, { color: '#ffe04b', shadow: { color: '#111111', blur: 0, x: 0.07, y: 0.07 } }),
  T('art-3d-yellow', '立体黄', 'art', '立体字', 0.36, { color: '#ffe14a', stroke: { color: '#111111', w: 0.07 }, shadow: { color: '#111111', blur: 0, x: 0.09, y: 0.09 } }),
  T('art-3d-pink', '立体粉', 'art', '立体粉', 0.36, { color: '#ff5fa2', stroke: { color: '#ffffff', w: 0.07 }, shadow: { color: '#5b21b6', blur: 0, x: 0.09, y: 0.09 } }),
  T('art-neon-cyan', '霓虹青', 'art', '霓虹灯', 0.34, { color: '#e6ffff', shadow: { color: '#22d3ee', blur: 0.38, x: 0, y: 0 }, darkPreview: true }),
  T('art-neon-pink', '霓虹粉', 'art', '霓虹粉', 0.34, { color: '#ffe3f1', shadow: { color: '#ff3d8b', blur: 0.38, x: 0, y: 0 }, darkPreview: true }),
  T('art-grad-purple', '渐变紫粉', 'art', '渐变字', 0.36, { gradient: { from: '#7c3aed', to: '#ec4899' } }),
  T('art-grad-sunset', '渐变日落', 'art', '日落橙', 0.36, { gradient: { from: '#ff512f', to: '#f9b61a' } }),
  T('art-grad-aqua', '渐变海岸', 'art', '海岸蓝', 0.36, { gradient: { from: '#06b6d4', to: '#6366f1' } }),
  T('art-gold', '烫金字', 'art', '烫金典藏', 0.38, { gradient: { from: '#fff1a8', to: '#c99200', angle: 90 }, stroke: { color: '#4a3200', w: 0.03 }, darkPreview: true }),
  T('art-retro', '复古红', 'art', '复古刊物', 0.38, { color: '#d9381e', stroke: { color: '#f6e8c8', w: 0.06 }, shadow: { color: '#2b1b12', blur: 0, x: 0.06, y: 0.06 } }),
  T('art-glitch', '故障风', 'art', 'GLITCH', 0.36, { color: '#ffffff', shadow: { color: '#ff2d55', blur: 0, x: 0.05, y: 0 }, darkPreview: true }),

  // Pill labels & badges
  T('tag-red', '红色胶囊', 'label', '干货', 0.18, { pill: { bg: '#e11d2e', ink: '#ffffff', radius: 0.5, padX: 0.65, padY: 0.34 } }),
  T('tag-yellow', '黄色标签', 'label', '推荐', 0.18, { pill: { bg: '#ffe04b', ink: '#171717', radius: 0.16, padX: 0.55, padY: 0.32 } }),
  T('tag-black', '黑色胶囊', 'label', '精选', 0.18, { pill: { bg: '#111111', ink: '#ffffff', radius: 0.5, padX: 0.65, padY: 0.34 } }),
  T('tag-purple', '紫色胶囊', 'label', 'AI 工具', 0.22, { pill: { bg: '#7c3aed', ink: '#ffffff', radius: 0.5, padX: 0.65, padY: 0.34 } }),
  T('tag-new', 'NEW', 'label', 'NEW', 0.17, { pill: { bg: '#ff3b30', ink: '#ffffff', radius: 0.22, padX: 0.52, padY: 0.3 } }),
  T('tag-hot', 'HOT', 'label', 'HOT', 0.17, { pill: { bg: '#ff7a00', ink: '#ffffff', radius: 0.22, padX: 0.52, padY: 0.3 } }),
  T('tag-hit', '爆款', 'label', '爆款', 0.19, { pill: { bg: '#ffd23f', ink: '#111111', radius: 0.14, padX: 0.52, padY: 0.32 }, angle: -4 }),
  T('tag-square', '方形角标', 'label', '深度', 0.18, { pill: { bg: '#111111', ink: '#ffffff', radius: 0.08, padX: 0.58, padY: 0.32 } }),
  T('tag-price', '价格签', 'label', '¥99', 0.2, { pill: { bg: '#ff2d2d', ink: '#ffffff', radius: 0.2, padX: 0.5, padY: 0.3 } }),
  T('tag-circle', '序号圆', 'label', '01', 0.14, { pill: { bg: '#181426', ink: '#ffffff', radius: 0.5, padX: 0.42, padY: 0.34 } }),

  // Journal & emphasis
  T('note-marker', '黄荧光笔', 'note', '划重点', 0.28, { color: '#171717', mark: '#ffe04b' }),
  T('note-marker-pink', '粉荧光笔', 'note', '核心观点', 0.3, { color: '#171717', mark: '#ffb8da' }),
  T('note-underline', '强调下划线', 'note', '重点内容', 0.3, { color: '#171717', underline: true }),
  T('note-tape', '胶带标题', 'note', '手账标题', 0.28, { pill: { bg: '#efe3c2', ink: '#4a3b22', radius: 0.1, padX: 0.65, padY: 0.32 }, angle: -3 }),
  T('note-sticky', '便签贴', 'note', 'NOTE', 0.22, { pill: { bg: '#fff176', ink: '#333333', radius: 0.08, padX: 0.65, padY: 0.45 }, angle: 2 }),
  T('note-number', '大数字', 'note', '01', 0.22, { color: '#e11d2e' }),
  T('note-number-outline', '描边数字', 'note', '02', 0.22, { color: 'rgba(0,0,0,0)', stroke: { color: '#181426', w: 0.04 } }),
];

export const textPresetById = (id: string): TextPresetDef | undefined =>
  TEXT_PRESETS.find((p) => p.id === id);

/**
 * Draws an artistic text / caption / pill badge preset centered at (0, 0) inside a box of width `drawW`.
 * Returns actual rendered height so Canvas 2D and selection overlay stay aligned.
 */
export function drawArtTextCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  preset: TextPresetDef,
  drawW: number,
  fontStack = FALLBACK_SANS_STACK,
  overrideColor?: string,
): { width: number; height: number } {
  const cleanText = text.trim() || preset.sample;
  const weight = preset.weight === 'normal' ? '500' : '800';
  const italic = preset.italic ? 'italic ' : '';

  // Measure at reference 100px size, then scale to fit drawW accurately
  const refSize = 100;
  ctx.save();
  ctx.font = `${italic}${weight} ${refSize}px ${fontStack}`;
  const measuredW = Math.max(refSize * 0.6, ctx.measureText(cleanText).width);

  let fontSize: number;
  if (preset.pill) {
    const padXRatio = preset.pill.padX;
    fontSize = (drawW / (measuredW / refSize + padXRatio * 2));
  } else {
    fontSize = (drawW * 0.94) / (measuredW / refSize);
  }
  fontSize = Math.max(14, Math.min(260, fontSize));

  ctx.font = `${italic}${weight} ${fontSize}px ${fontStack}`;
  const tw = ctx.measureText(cleanText).width;
  const ref = ctx.measureText('H国');
  const ascent = ref.actualBoundingBoxAscent || fontSize * 0.78;
  const descent = Math.max(0, ref.actualBoundingBoxDescent || fontSize * 0.12);
  const glyphH = ascent + descent;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (preset.pill) {
    const px = preset.pill.padX * fontSize;
    const py = (preset.pill.padY ?? 0.34) * fontSize;
    const boxW = tw + px * 2;
    const boxH = glyphH + py * 2;
    const r = Math.min(boxH / 2, preset.pill.radius * boxH);

    ctx.fillStyle = overrideColor ?? preset.pill.bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, r);
    else ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.fill();

    ctx.fillStyle = preset.pill.ink;
    ctx.fillText(cleanText, 0, (ascent - descent) / 2);
    ctx.restore();
    return { width: boxW, height: boxH };
  }

  const totalH = Math.max(glyphH * 1.25, fontSize * 1.18);
  const baselineY = (ascent - descent) / 2;

  if (preset.mark) {
    const padX = fontSize * 0.22;
    const padY = fontSize * 0.14;
    ctx.fillStyle = preset.mark;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(-tw / 2 - padX, -glyphH / 2 - padY, tw + padX * 2, glyphH + padY * 2, fontSize * 0.14);
    } else {
      ctx.rect(-tw / 2 - padX, -glyphH / 2 - padY, tw + padX * 2, glyphH + padY * 2);
    }
    ctx.fill();
  }

  if (preset.shadow) {
    ctx.shadowColor = preset.shadow.color;
    ctx.shadowBlur = preset.shadow.blur * fontSize;
    ctx.shadowOffsetX = preset.shadow.x * fontSize;
    ctx.shadowOffsetY = preset.shadow.y * fontSize;
  }

  if (preset.stroke) {
    ctx.strokeStyle = preset.stroke.color;
    ctx.lineWidth = Math.max(2, fontSize * preset.stroke.w);
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeText(cleanText, 0, baselineY);
  }

  if (preset.gradient && !overrideColor) {
    const rad = ((preset.gradient.angle ?? 0) * Math.PI) / 180;
    const dx = (Math.cos(rad) * tw) / 2;
    const dy = (Math.sin(rad) * glyphH) / 2;
    const grad = ctx.createLinearGradient(-dx, -dy, dx, dy);
    grad.addColorStop(0, preset.gradient.from);
    grad.addColorStop(1, preset.gradient.to);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = overrideColor ?? preset.color ?? '#181426';
  }

  // Clear shadow before final fill if stroke already cast shadow, to keep edges crisp
  if (preset.stroke && preset.shadow) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  ctx.fillText(cleanText, 0, baselineY);

  if (preset.underline) {
    ctx.fillStyle = overrideColor ?? preset.color ?? '#181426';
    ctx.fillRect(-tw / 2, baselineY + descent + fontSize * 0.06, tw, Math.max(3, fontSize * 0.08));
  }

  ctx.restore();
  return { width: tw, height: totalH };
}

const thumbCache = new Map<string, string>();

export function buildArtTextThumbUrl(preset: TextPresetDef): string {
  const hit = thumbCache.get(preset.id);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = preset.darkPreview ? '#1B172A' : '#F6F5FB';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (preset.angle) ctx.rotate((preset.angle * Math.PI) / 180);
  const targetW = preset.pill ? 120 : 156;
  drawArtTextCentered(ctx, preset.sample, preset, targetW, FALLBACK_SANS_STACK);
  ctx.restore();
  const url = canvas.toDataURL('image/png');
  thumbCache.set(preset.id, url);
  return url;
}
