/**
 * [INPUT]: depends on FramePresentation, HighlightStyle, LightOverlayKind, PaperTextureKind, PosterTheme, PosterTypography from ../core/types, ACCENT_PRESETS from ../core/themes, hasHighlightMarkers from ../core/goldenSentence, DisclosureCard from ./ui/DisclosureCard
 * [OUTPUT]: exports CraftPanel progressive-disclosure panel for highlight brushes, 7 light overlays, 6 paper textures, frame presentations, accent ink override, paper stack, silk ribbon, and ghost watermark
 * [POS]: collapsed-by-default visual craft refinement panel inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { RotateCcw, Sparkles } from 'lucide-react';
import type {
  FramePresentation,
  HighlightStyle,
  LightOverlayKind,
  PaperTextureKind,
  PosterTheme,
  PosterTypography,
} from '../core/types';
import { ACCENT_PRESETS } from '../core/themes';
import { hasHighlightMarkers } from '../core/goldenSentence';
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
  const hasMarks = hasHighlightMarkers(bodyText);
  const lightLabel =
    LIGHT_OVERLAYS.find((l) => l.id === typography.lightOverlay)?.label ?? '无';
  const brushLabel =
    HIGHLIGHT_STYLES.find((h) => h.id === typography.highlightStyle)?.label ?? '胶囊';
  const textureLabel =
    PAPER_TEXTURES.find((t) => t.id === typography.paperTexture)?.label ?? '自动';

  const statusParts: string[] = [];
  if (typography.lightOverlay !== 'none') statusParts.push(lightLabel);
  if (typography.highlightStyle !== 'pill') statusParts.push(brushLabel);
  if (typography.paperTexture !== 'auto') statusParts.push(textureLabel);
  if (typography.framePresentation !== 'flat') {
    statusParts.push(typography.framePresentation === 'tilt' ? '微倾' : '装裱');
  }
  if (typography.accentOverride) statusParts.push('点睛色');
  if (typography.paperStack || typography.bookmarkRibbon || typography.watermarkGlyph) {
    statusParts.push('装饰物');
  }
  const hasCustomCraft = statusParts.length > 0;
  const statusText = hasCustomCraft ? statusParts.slice(0, 3).join(' · ') : '默认';

  return (
    <DisclosureCard title="光影与质感精修" status={statusText}>
      {hasCustomCraft && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onResetCraft}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-900"
          >
            <RotateCcw size={10} />
            <span>重置质感</span>
          </button>
        </div>
      )}
      {/* 1. Highlight Brushes + Smart Golden Sentence Helper */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-stone-600">
            ==高亮== 笔触风格
          </span>
          {!hasMarks && (
            <button
              type="button"
              onClick={onAutoHighlight}
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 transition hover:bg-amber-200"
            >
              <Sparkles size={10} />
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
                className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {hs.label}
              </button>
            );
          })}
        </div>
        {!hasMarks && (
          <p className="text-[10px] text-stone-400">
            提示：正文含 ==高亮== 文本时生效，可点右上角智能划句或在「内容」里点句划重点
          </p>
        )}
      </div>

      {/* 2. 7 Light Overlays */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600">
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
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {ov.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Accent Ink Override */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600">
          点睛强调色（引号 / 笔触 / 书签）
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTypography('accentOverride', '')}
            className={`h-6 rounded-full border px-2 text-[10px] font-medium transition ${
              !typography.accentOverride
                ? 'border-stone-900 bg-stone-900 text-white'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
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
                onClick={() => onUpdateTypography('accentOverride', ac.color)}
                style={{ backgroundColor: ac.color }}
                className={`h-6 w-6 rounded-full border transition ${
                  active
                    ? 'scale-110 border-orange-600 ring-2 ring-orange-500/35'
                    : 'border-black/15 hover:scale-105'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* 4. Paper Texture & Showcase Framing */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600">纸张肌理</span>
        <div className="grid grid-cols-6 gap-1">
          {PAPER_TEXTURES.map((tx) => {
            const active = typography.paperTexture === tx.id;
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onUpdateTypography('paperTexture', tx.id)}
                className={`rounded-lg border py-1 text-[10px] font-medium transition ${
                  active
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {tx.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600">装裱展示</span>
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
                className={`rounded-lg border py-1 text-[11px] font-medium transition disabled:opacity-40 ${
                  active
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {fp.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Tactile Physical Props */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600">物理质感细节</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateTypography('watermarkGlyph', !typography.watermarkGlyph)
            }
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              typography.watermarkGlyph
                ? 'border-orange-600 bg-orange-50 text-orange-700'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
            }`}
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
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  typography.paperStack
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                纸页叠层
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateTypography('bookmarkRibbon', !typography.bookmarkRibbon)
                }
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  typography.bookmarkRibbon
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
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
