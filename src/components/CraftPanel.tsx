/**
 * [INPUT]: depends on DecorMarkStyle, FramePresentation, HighlightStyle, LightOverlayKind, PaperTextureKind, PosterTheme, PosterTypography from ../core/types, ACCENT_PRESETS/INK_PRESETS from ../core/themes, hasHighlightMarkers from ../core/goldenSentence, ColorPickerPopover and DisclosureCard from ./ui/
 * [OUTPUT]: exports CraftPanel progressive-disclosure panel for highlight brushes, 7 light overlays, preset + custom color pickers for accent & body ink, 8 decor mark styles, 6 paper textures, frame presentations, paper stack, silk ribbon, and ghost watermark
 * [POS]: collapsed-by-default visual craft refinement panel inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import { Ban, Highlighter, Pipette, RotateCcw } from 'lucide-react';
import type {
  DecorMarkStyle,
  FramePresentation,
  HighlightStyle,
  LightOverlayKind,
  PaperTextureKind,
  PosterTheme,
  PosterTypography,
} from '../core/types';
import { ACCENT_PRESETS, INK_PRESETS } from '../core/themes';
import { hasHighlightMarkers } from '../core/goldenSentence';
import { ColorPickerPopover } from './ui/ColorPickerPopover';
import { DisclosureCard } from './ui/DisclosureCard';

const LIGHT_OVERLAYS: { id: LightOverlayKind; label: string }[] = [
  { id: 'none', label: '无' },
  { id: 'blinds', label: '百叶窗' },
  { id: 'dappled', label: '树影' },
  { id: 'leak', label: '漏光' },
  { id: 'paper-fold', label: '折痕' },
  { id: 'prism', label: '棱镜虹光' },
  { id: 'film-date', label: '胶片日期' },
];

const HIGHLIGHT_STYLES: { id: HighlightStyle; label: string }[] = [
  { id: 'pill', label: '胶囊' },
  { id: 'marker', label: '马克笔' },
  { id: 'half-band', label: '半高带' },
  { id: 'underline', label: '手绘底线' },
  { id: 'circle', label: '墨圈' },
];

const PAPER_TEXTURES: { id: PaperTextureKind; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'none', label: '纯净' },
  { id: 'cotton', label: '棉纸' },
  { id: 'linen', label: '亚麻' },
  { id: 'grid', label: '网格' },
  { id: 'halftone', label: '网点' },
];

const FRAME_PRESENTATIONS: { id: FramePresentation; label: string }[] = [
  { id: 'flat', label: '标准平铺' },
  { id: 'tilt', label: '微倾展示' },
  { id: 'mat', label: '博物馆装裱' },
];

const DECOR_MARK_OPTIONS: { id: DecorMarkStyle; label: string }[] = [
  { id: 'theme', label: '跟随版式' },
  { id: 'none', label: '不显示' },
  { id: 'quote', label: '引号' },
  { id: 'bar', label: '短杠' },
  { id: 'dot', label: '圆点' },
  { id: 'mac-dots', label: '三色窗点' },
  { id: 'sparkle', label: '星芒' },
  { id: 'bracket', label: '角标' },
];

function renderDecorGlyph(id: DecorMarkStyle, active: boolean) {
  const accentColor = active ? '#7C3AED' : '#57506E';
  if (id === 'theme') {
    return (
      <span
        className="font-mono text-[10px] font-semibold"
        style={{ color: accentColor }}
      >
        AUTO
      </span>
    );
  }
  if (id === 'none') {
    return <Ban size={12} style={{ color: accentColor }} />;
  }
  if (id === 'quote') {
    return (
      <span
        className="font-serif text-[14px] leading-none font-bold"
        style={{ color: accentColor }}
      >
        “
      </span>
    );
  }
  if (id === 'bar') {
    return (
      <span
        className="h-[3px] w-3.5 rounded-full"
        style={{ backgroundColor: accentColor }}
      />
    );
  }
  if (id === 'dot') {
    return (
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: accentColor }}
      />
    );
  }
  if (id === 'mac-dots') {
    return (
      <span className="inline-flex items-center gap-[3px]">
        <span className="h-[5px] w-[5px] rounded-full bg-[#F87171]" />
        <span className="h-[5px] w-[5px] rounded-full bg-[#FBBF24]" />
        <span className="h-[5px] w-[5px] rounded-full bg-[#34D399]" />
      </span>
    );
  }
  if (id === 'sparkle') {
    return (
      <span className="text-[12px] leading-none" style={{ color: accentColor }}>
        ✦
      </span>
    );
  }
  return (
    <span
      className="h-2.5 w-2.5 border-t-2 border-l-2"
      style={{ borderColor: accentColor }}
    />
  );
}

interface CraftPanelProps {
  activeTheme: PosterTheme;
  typography: PosterTypography;
  bodyText: string;
  onUpdateTypography: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onResetCraft: () => void;
  onAutoHighlight: () => void;
}

export function CraftPanel({
  activeTheme,
  typography,
  bodyText,
  onUpdateTypography,
  onResetCraft,
  onAutoHighlight,
}: CraftPanelProps) {
  const [openColorPicker, setOpenColorPicker] = useState<'accent' | 'ink' | null>(
    null,
  );
  const hasMarks = hasHighlightMarkers(bodyText);
  const lightLabel =
    LIGHT_OVERLAYS.find((l) => l.id === typography.lightOverlay)?.label ?? '无';
  const brushLabel =
    HIGHLIGHT_STYLES.find((h) => h.id === typography.highlightStyle)?.label ?? '胶囊';
  const textureLabel =
    PAPER_TEXTURES.find((t) => t.id === typography.paperTexture)?.label ?? '自动';
  const decorLabel =
    DECOR_MARK_OPTIONS.find((d) => d.id === typography.decorMarkStyle)?.label ??
    '跟随版式';

  const statusParts: string[] = [];
  if (typography.lightOverlay !== 'none') statusParts.push(lightLabel);
  if (typography.highlightStyle !== 'pill') statusParts.push(brushLabel);
  if (typography.paperTexture !== 'auto') statusParts.push(textureLabel);
  if (typography.framePresentation !== 'flat') {
    statusParts.push(typography.framePresentation === 'tilt' ? '微倾' : '装裱');
  }
  if (typography.accentOverride) statusParts.push('点睛色');
  if (typography.inkOverride) statusParts.push('文字色');
  if (typography.decorMarkStyle !== 'theme') statusParts.push(decorLabel);
  if (typography.paperStack || typography.bookmarkRibbon || typography.watermarkGlyph) {
    statusParts.push('装饰物');
  }
  const hasCustomCraft = statusParts.length > 0;
  const statusText = hasCustomCraft ? statusParts.slice(0, 3).join(' · ') : '默认';

  const isCustomAccent =
    Boolean(typography.accentOverride) &&
    !ACCENT_PRESETS.some(
      (ac) => ac.color.toUpperCase() === typography.accentOverride.toUpperCase(),
    );
  const isCustomInk =
    Boolean(typography.inkOverride) &&
    !INK_PRESETS.some(
      (ik) => ik.color.toUpperCase() === typography.inkOverride.toUpperCase(),
    );

  const pillClass = (active: boolean) =>
    active
      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]';

  return (
    <DisclosureCard title="光影与质感精修" status={statusText}>
      {hasCustomCraft && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onResetCraft}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[#8C85A3] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
          >
            <RotateCcw size={10} />
            <span>重置质感</span>
          </button>
        </div>
      )}

      {/* 1. Highlight Brushes + Smart Golden Sentence Helper */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#57506E]">
            ==高亮== 笔触风格
          </span>
          {!hasMarks && (
            <button
              type="button"
              onClick={onAutoHighlight}
              className="inline-flex items-center gap-1 rounded-full bg-[#F5F0FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EDE9FE]"
            >
              <Highlighter size={10} />
              <span>智能划出金句</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-5 gap-1">
          {HIGHLIGHT_STYLES.map((hs) => {
            const active = typography.highlightStyle === hs.id;
            return (
              <button
                key={hs.id}
                type="button"
                onClick={() => onUpdateTypography('highlightStyle', hs.id)}
                className={`rounded-lg border py-1 text-[11px] font-medium transition ${pillClass(active)}`}
              >
                {hs.label}
              </button>
            );
          })}
        </div>
        {!hasMarks && (
          <p className="text-[10px] text-[#8C85A3]">
            提示：正文含 ==高亮== 文本时生效，可点右上角智能划句或在「内容」里点句划重点
          </p>
        )}
      </div>

      {/* 2. 7 Light Overlays */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#57506E]">
          光影叠层（自然氛围光）
        </span>
        <div className="flex flex-wrap gap-1.5">
          {LIGHT_OVERLAYS.map((ov) => {
            const active = typography.lightOverlay === ov.id;
            return (
              <button
                key={ov.id}
                type="button"
                onClick={() => onUpdateTypography('lightOverlay', ov.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${pillClass(active)}`}
              >
                {ov.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Accent Ink Override (Presets + Custom Color Picker) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#57506E]">
            点睛强调色（引号 / 笔触 / 书签）
          </span>
          {typography.accentOverride && (
            <span className="font-mono text-[10px] text-[#6D28D9]">
              {typography.accentOverride}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setOpenColorPicker(null);
              onUpdateTypography('accentOverride', '');
            }}
            className={`h-6 rounded-full border px-2 text-[10px] font-medium transition ${
              !typography.accentOverride
                ? 'border-[#181426] bg-[#181426] text-white'
                : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
            }`}
          >
            默认
          </button>
          {ACCENT_PRESETS.map((ac) => {
            const active =
              typography.accentOverride.toUpperCase() === ac.color.toUpperCase();
            return (
              <button
                key={ac.id}
                type="button"
                aria-label={ac.name}
                onClick={() => {
                  setOpenColorPicker(null);
                  onUpdateTypography('accentOverride', ac.color);
                }}
                style={{ backgroundColor: ac.color }}
                className={`h-6 w-6 rounded-full border transition ${
                  active
                    ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/35'
                    : 'border-black/15 hover:border-[#7C3AED]/60 hover:ring-2 hover:ring-[#7C3AED]/20'
                }`}
              />
            );
          })}
          <button
            type="button"
            aria-label="自定义点睛强调色"
            aria-expanded={openColorPicker === 'accent'}
            onClick={() =>
              setOpenColorPicker((prev) => (prev === 'accent' ? null : 'accent'))
            }
            style={
              isCustomAccent
                ? { backgroundColor: typography.accentOverride }
                : undefined
            }
            className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${
              isCustomAccent || openColorPicker === 'accent'
                ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/35'
                : 'border-[#D4CEE6] bg-white text-[#57506E] hover:border-[#7C3AED] hover:text-[#7C3AED]'
            }`}
          >
            {!isCustomAccent && <Pipette size={11} />}
          </button>
        </div>

        {openColorPicker === 'accent' && (
          <ColorPickerPopover
            color={typography.accentOverride || activeTheme.accent}
            label="自定义点睛强调色"
            onChange={(hex) => onUpdateTypography('accentOverride', hex)}
            onClose={() => setOpenColorPicker(null)}
          />
        )}
      </div>

      {/* 3b. Body Ink Color Override (Presets + Custom Color Picker) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#57506E]">
            正文文字色（自动协调次级灰度）
          </span>
          {typography.inkOverride && (
            <span className="font-mono text-[10px] text-[#6D28D9]">
              {typography.inkOverride}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setOpenColorPicker(null);
              onUpdateTypography('inkOverride', '');
            }}
            className={`h-6 rounded-full border px-2 text-[10px] font-medium transition ${
              !typography.inkOverride
                ? 'border-[#181426] bg-[#181426] text-white'
                : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
            }`}
          >
            默认
          </button>
          {INK_PRESETS.map((ik) => {
            const active =
              typography.inkOverride.toUpperCase() === ik.color.toUpperCase();
            return (
              <button
                key={ik.id}
                type="button"
                aria-label={ik.name}
                onClick={() => {
                  setOpenColorPicker(null);
                  onUpdateTypography('inkOverride', ik.color);
                }}
                style={{ backgroundColor: ik.color }}
                className={`h-6 w-6 rounded-full border transition ${
                  active
                    ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/35'
                    : 'border-black/15 hover:border-[#7C3AED]/60 hover:ring-2 hover:ring-[#7C3AED]/20'
                }`}
              />
            );
          })}
          <button
            type="button"
            aria-label="自定义正文文字色"
            aria-expanded={openColorPicker === 'ink'}
            onClick={() =>
              setOpenColorPicker((prev) => (prev === 'ink' ? null : 'ink'))
            }
            style={
              isCustomInk ? { backgroundColor: typography.inkOverride } : undefined
            }
            className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${
              isCustomInk || openColorPicker === 'ink'
                ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/35'
                : 'border-[#D4CEE6] bg-white text-[#57506E] hover:border-[#7C3AED] hover:text-[#7C3AED]'
            }`}
          >
            {!isCustomInk && <Pipette size={11} />}
          </button>
        </div>

        {openColorPicker === 'ink' && (
          <ColorPickerPopover
            color={typography.inkOverride || activeTheme.ink}
            label="自定义正文文字色"
            onChange={(hex) => onUpdateTypography('inkOverride', hex)}
            onClose={() => setOpenColorPicker(null)}
          />
        )}
      </div>

      {/* 3c. Decor Mark Style (Top-left / Opening) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#57506E]">
          装饰标样式（左上角 / 开篇）
        </span>
        <div className="grid grid-cols-4 gap-1">
          {DECOR_MARK_OPTIONS.map((opt) => {
            const active = typography.decorMarkStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateTypography('decorMarkStyle', opt.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-[10px] font-medium transition ${pillClass(active)}`}
              >
                <span className="flex h-3.5 items-center justify-center">
                  {renderDecorGlyph(opt.id, active)}
                </span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Paper Texture & Showcase Framing */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#57506E]">纸张肌理</span>
        <div className="grid grid-cols-6 gap-1">
          {PAPER_TEXTURES.map((tx) => {
            const active = typography.paperTexture === tx.id;
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onUpdateTypography('paperTexture', tx.id)}
                className={`rounded-lg border py-1 text-[10px] font-medium transition ${pillClass(active)}`}
              >
                {tx.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#57506E]">装裱展示</span>
        <div className="grid grid-cols-3 gap-1">
          {FRAME_PRESENTATIONS.map((fp) => {
            const disabled = fp.id === 'tilt' && !activeTheme.surface;
            const active = typography.framePresentation === fp.id;
            return (
              <button
                key={fp.id}
                type="button"
                disabled={disabled}
                onClick={() => onUpdateTypography('framePresentation', fp.id)}
                className={`rounded-lg border py-1 text-[11px] font-medium transition disabled:opacity-40 ${pillClass(active)}`}
              >
                {fp.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Tactile Physical Props */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-[#57506E]">物理质感与手绘笔触</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateTypography('sketchStyle', !typography.sketchStyle)
            }
            className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${pillClass(Boolean(typography.sketchStyle))}`}
          >
            手绘纸感笔触
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateTypography('watermarkGlyph', !typography.watermarkGlyph)
            }
            className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${pillClass(typography.watermarkGlyph)}`}
          >
            巨字淡影
          </button>
          {activeTheme.surface && (
            <>
              <button
                type="button"
                onClick={() =>
                  onUpdateTypography('paperStack', !typography.paperStack)
                }
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${pillClass(typography.paperStack)}`}
              >
                纸页叠层
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateTypography('bookmarkRibbon', !typography.bookmarkRibbon)
                }
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${pillClass(typography.bookmarkRibbon)}`}
              >
                丝带书签
              </button>
            </>
          )}
        </div>
      </div>
    </DisclosureCard>
  );
}
