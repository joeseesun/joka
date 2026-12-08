/**
 * [INPUT]: depends on types from ../core/types, DEFAULT_TYPOGRAPHY/POSTER_RATIOS/POSTER_THEMES/THEME_CATEGORIES from ../core/themes, goldenSentence helpers, AuthorPanel, BackgroundPicker, CraftPanel, FontPicker, SavedLooksBar, TypographyTab
 * [OUTPUT]: exports ControlPanel floating prism inspector with progressive disclosure across 4 tabs (style, font, content, typography)
 * [POS]: right-hand floating studio inspector panel inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  CalendarDays,
  Check,
  Download,
  FileText,
  Palette,
  Sliders,
  SlidersHorizontal,
  Sun,
  Type as TypeIcon,
} from 'lucide-react';
import type {
  AtmospherePreset,
  CardElevation,
  CardRadiusPreset,
  CardSurfaceStyle,
  PhotoFilterKind,
  PhotoMode,
  PosterBackground,
  PosterFont,
  PosterInput,
  PosterRatioId,
  PosterTheme,
  PosterThemeId,
  PosterTypography,
  SavedLook,
  SlideTypographyOverride,
  ThemeCategory,
  UserPrefs,
} from '../core/types';
import { clearSlideOverrideKeys } from '../core/slideState';
import {
  ATMOSPHERE_PRESETS,
  CUSTOM_RATIO_PRESETS,
  clampCustomCanvasSize,
  DEFAULT_CUSTOM_CANVAS_SIZE,
  DEFAULT_TYPOGRAPHY,
  FEATURED_THEME_IDS,
  POSTER_RATIOS,
  POSTER_THEMES,
  THEME_CATEGORIES,
} from '../core/themes';
import { formatTodayIso } from '../core/dateFormat';
import { BackgroundPicker } from './BackgroundPicker';
import { ContentTab } from './ContentTab';
import { CraftPanel } from './CraftPanel';
import { FontPicker } from './FontPicker';
import { SavedLooksBar } from './SavedLooksBar';
import { ThemeThumbnail } from './ThemeThumbnail';
import { TypographyTab } from './TypographyTab';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';

export type ControlTabId = 'style' | 'font' | 'content' | 'typography';

interface ControlPanelProps {
  initialTab?: ControlTabId;
  input: PosterInput;
  prefs: UserPrefs;
  fonts: PosterFont[];
  activeTheme: PosterTheme;
  loadingFontId: string | null;
  savedLooks: SavedLook[];
  activeLookId: string | null;
  slideIndex?: number;
  slideTotal?: number;
  activeSlideText?: string;
  activeSlideFontId?: string;
  activeSlideTypography?: PosterTypography;
  hasActiveSlideOverride?: boolean;
  avatarDataUrl: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string | null;
  photoMode: PhotoMode;
  photoOpenSignal: number;
  inlineImageUrls: Record<string, string>;
  onChangeInput: (updater: (prev: PosterInput) => PosterInput) => void;
  onEditSlideText?: (slideIndex: number, nextText: string) => void;
  onChangePrefs: (updater: (prev: UserPrefs) => UserPrefs) => void;
  onSelectFont: (fontId: string) => void;
  onSelectSlideFont?: (slideIndex: number, fontId: string) => void;
  onPatchSlideOverride?: (slideIndex: number, patch: Partial<SlideTypographyOverride>) => void;
  onResetSlideOverrides?: (slideIndex: number) => void;
  onApplySlideTypographyToAll?: () => void;
  onChangeFontScale?: (scale: number, scope?: 'single' | 'all') => void;
  onImportFont: (file: File) => Promise<void>;
  onDeleteCustomFont: (fontId: string) => Promise<void>;
  onSaveLook: (name: string) => Promise<void>;
  onImportLookCode: (code: string) => Promise<boolean>;
  onShareLook: (look: SavedLook) => void;
  onApplyLook: (look: SavedLook) => void;
  onDeleteLook: (id: string) => Promise<void>;
  onAutoHighlight: (slideOnly?: boolean) => void;
  onPolishText: (slideOnly?: boolean) => void;
  onResetCraft: () => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onClearPhoto: () => Promise<void>;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onChangePhotoAspectRatio?: (ratio: number | undefined) => void;
  onChangePhotoFilter?: (filter: PhotoFilterKind) => void;
  onSyncPhotoToAllSlides?: () => void;
  onExtractPaletteFromPhoto: () => void;
  onExtractSilkFromPhoto?: () => void;
  onTriggerAreaOCR?: () => void;
  onTriggerAreaScreenshot?: () => void;
  onRegisterInlineImageFile: (file: File) => Promise<string | null>;
  onPromoteInlineImageToPhoto: (ref: string) => Promise<void>;
  onRemoveInlineImage: (ref: string) => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
  onNotify: (msg: string) => void;
  draftHistory: DraftSnapshot[];
  exportDirLabel: string;
  autoSaveToDefault: boolean;
  onToggleAutoSaveToDefault: (enabled: boolean) => void;
  onOpenExportSettings: () => void;
  onOpenAiStudio: (mode: AiTaskMode) => void;
  onRestoreDraft: (snap: DraftSnapshot) => void;
  onDeleteDraft: (id: string) => void;
}

const TABS: { id: ControlTabId; label: string; icon: typeof Palette }[] = [
  { id: 'style', label: '版式', icon: Palette },
  { id: 'font', label: '字体', icon: TypeIcon },
  { id: 'content', label: '内容', icon: FileText },
  { id: 'typography', label: '排版', icon: Sliders },
];

export type StyleFilterTab = 'featured' | 'recent' | 'saved' | 'all' | ThemeCategory;

const RATIO_BOX: Record<string, string> = {
  '3:4': 'h-3.5 w-2.5',
  '9:16': 'h-4 w-2',
  '1:1': 'h-3 w-3',
  '4:3': 'h-2.5 w-3.5',
  auto: 'h-4 w-2.5 border-dashed',
};

export function ControlPanel({
  initialTab = 'style',
  input,
  prefs,
  fonts,
  activeTheme,
  loadingFontId,
  savedLooks,
  activeLookId,
  slideIndex = 0,
  slideTotal = 1,
  activeSlideText,
  activeSlideFontId,
  activeSlideTypography,
  hasActiveSlideOverride = false,
  avatarDataUrl,
  photoDataUrl,
  qrDataUrl,
  photoMode,
  photoOpenSignal,
  inlineImageUrls,
  onChangeInput,
  onEditSlideText,
  onChangePrefs,
  onSelectFont,
  onSelectSlideFont,
  onPatchSlideOverride,
  onResetSlideOverrides,
  onApplySlideTypographyToAll,
  onChangeFontScale,
  onImportFont,
  onDeleteCustomFont,
  onSaveLook,
  onImportLookCode,
  onShareLook,
  onApplyLook,
  onDeleteLook,
  onAutoHighlight,
  onPolishText,
  onResetCraft,
  onUploadPhoto,
  onClearPhoto,
  onChangePhotoMode,
  onChangePhotoAspectRatio,
  onChangePhotoFilter,
  onSyncPhotoToAllSlides,
  onExtractPaletteFromPhoto,
  onExtractSilkFromPhoto,
  onTriggerAreaOCR,
  onTriggerAreaScreenshot,
  onRegisterInlineImageFile,
  onPromoteInlineImageToPhoto,
  onRemoveInlineImage,
  onUploadAvatar,
  onClearAvatar,
  onUploadQrImage,
  onClearQrImage,
  onNotify,
  draftHistory,
  exportDirLabel,
  autoSaveToDefault,
  onToggleAutoSaveToDefault,
  onOpenExportSettings,
  onOpenAiStudio,
  onRestoreDraft,
  onDeleteDraft,
}: ControlPanelProps) {
  const [tab, setTab] = useState<ControlTabId>(initialTab);
  const [styleTab, setStyleTab] = useState<StyleFilterTab>('featured');
  const [savingLookOpen, setSavingLookOpen] = useState(false);
  const [importingLookOpen, setImportingLookOpen] = useState(false);
  const resolvedCustomSize = clampCustomCanvasSize(prefs.typography.customSize);
  const [customWText, setCustomWText] = useState(String(resolvedCustomSize.width));
  const [customHText, setCustomHText] = useState(String(resolvedCustomSize.height));

  useEffect(() => {
    setCustomWText(String(resolvedCustomSize.width));
    setCustomHText(String(resolvedCustomSize.height));
  }, [resolvedCustomSize.width, resolvedCustomSize.height]);

  const featuredThemes = useMemo(
    () =>
      FEATURED_THEME_IDS.map((id) => POSTER_THEMES.find((t) => t.id === id)).filter(
        (t): t is PosterTheme => Boolean(t),
      ),
    [],
  );

  const recentThemes = useMemo(
    () =>
      (prefs.recentThemes ?? [])
        .map((id) => POSTER_THEMES.find((t) => t.id === id))
        .filter((t): t is PosterTheme => Boolean(t)),
    [prefs.recentThemes],
  );

  const visibleThemes = useMemo(() => {
    if (styleTab === 'featured') return featuredThemes;
    if (styleTab === 'recent') return recentThemes;
    if (styleTab === 'all') return POSTER_THEMES;
    if (styleTab === 'saved') return [];
    return POSTER_THEMES.filter((t) => t.category === styleTab);
  }, [styleTab, featuredThemes, recentThemes]);

  const handleSelectTheme = (themeId: PosterThemeId) => {
    onChangePrefs((p) => {
      const nextRecent = [themeId, ...(p.recentThemes ?? []).filter((id) => id !== themeId)].slice(
        0,
        8,
      );
      return {
        ...p,
        themeId,
        recentThemes: nextRecent,
        typography: {
          ...p.typography,
          ambientGradientId: 'theme',
          background: {
            ...p.typography.background,
            mode: 'theme',
            presetId: undefined,
          },
        },
      };
    });
  };

  const applyAtmospherePreset = (preset: AtmospherePreset) => {
    onChangePrefs((p) => ({
      ...p,
      typography: {
        ...p.typography,
        lightOverlay: preset.lightOverlay,
        paperTexture: preset.paperTexture,
        cardSurface: preset.cardSurface,
        highlightStyle: preset.highlightStyle,
        cardElevation: preset.cardElevation,
      },
    }));
  };

  const updateTypo = <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => {
    onChangePrefs((prev) => {
      const nextTypo: PosterTypography = { ...prev.typography, [key]: val };
      if (key === 'decorMarkStyle') {
        nextTypo.showDecorMark = val !== 'none';
      } else if (key === 'showDecorMark') {
        if (val === false) {
          nextTypo.decorMarkStyle = 'none';
        } else if (prev.typography.decorMarkStyle === 'none') {
          nextTypo.decorMarkStyle = 'theme';
        }
      }
      const slideOverrideKey =
        key === 'fontScale' ||
        key === 'lineHeight' ||
        key === 'letterSpacing' ||
        key === 'align' ||
        key === 'verticalAlign' ||
        key === 'paddingPreset' ||
        key === 'dropCap'
          ? (key as keyof SlideTypographyOverride)
          : null;
      return {
        ...prev,
        typography: nextTypo,
        ...(slideOverrideKey
          ? { slideOverrides: clearSlideOverrideKeys(prev.slideOverrides, [slideOverrideKey]) }
          : {}),
      };
    });
  };

  const handleBackgroundChange = (nextBg: PosterBackground) => {
    const syncedAmbientId =
      nextBg.mode === 'mesh' && nextBg.presetId ? nextBg.presetId : 'theme';
    onChangePrefs((prev) => ({
      ...prev,
      typography: {
        ...prev.typography,
        background: nextBg,
        ambientGradientId: syncedAmbientId,
      },
    }));
  };

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl border border-white/85 bg-white/92 shadow-[0_12px_36px_-12px_rgba(45,29,88,0.10)] backdrop-blur-xl md:h-full md:w-[400px] md:flex-none lg:w-[424px]">
      <div className="border-b border-[#ECE9F5] px-3 py-2.5">
        <nav className="grid grid-cols-4 gap-1 rounded-xl bg-[#F2F0F9] p-1">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition ${
                  active
                    ? 'bg-white font-semibold text-[#181426] shadow-[0_2px_8px_-2px_rgba(45,29,88,0.14)] ring-1 ring-[#E6E3F0]/80'
                    : 'text-[#57506E] hover:text-[#181426]'
                }`}
              >
                <Icon size={13} className={active ? 'text-[#7C3AED]' : ''} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {tab === 'style' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                  画布比例
                </h3>
                <button
                  type="button"
                  aria-pressed={prefs.ratioId === 'custom'}
                  onClick={() =>
                    onChangePrefs((p) => ({
                      ...p,
                      ratioId: 'custom',
                      typography: {
                        ...p.typography,
                        customSize: clampCustomCanvasSize(
                          p.typography.customSize ?? DEFAULT_CUSTOM_CANVAS_SIZE,
                        ),
                      },
                    }))
                  }
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    prefs.ratioId === 'custom'
                      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC] hover:text-[#181426]'
                  }`}
                >
                  <SlidersHorizontal size={10} />
                  <span>
                    {prefs.ratioId === 'custom'
                      ? `自定义 ${clampCustomCanvasSize(prefs.typography.customSize).width}×${clampCustomCanvasSize(prefs.typography.customSize).height}`
                      : '自定义尺寸'}
                  </span>
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {POSTER_RATIOS.map((r) => {
                  const active = prefs.ratioId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${r.name}（${r.platformHint}）`}
                      onClick={() =>
                        onChangePrefs((p) => ({ ...p, ratioId: r.id as PosterRatioId }))
                      }
                      className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center transition ${
                        active
                          ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/20'
                          : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6] hover:bg-[#F9F8FD]'
                      }`}
                    >
                      <span className="flex h-4 items-center justify-center">
                        <span
                          aria-hidden="true"
                          className={`rounded-[3px] border-[1.5px] ${RATIO_BOX[r.id] ?? 'h-3 w-3'} ${
                            active ? 'border-[#7C3AED] bg-[#7C3AED]/12' : 'border-[#A39BB9]'
                          }`}
                        />
                      </span>
                      <span
                        className={`block text-[11.5px] font-semibold tabular-nums ${
                          active ? 'text-[#6D28D9]' : 'text-[#181426]'
                        }`}
                      >
                        {r.id === 'auto' ? '长图' : r.id}
                      </span>
                      <span className="block w-full truncate text-[9.5px] text-[#8C85A3]">
                        {r.id === 'auto' ? '自适应' : r.platformHint.split('/')[0]?.trim()}
                      </span>
                    </button>
                  );
                })}
              </div>

              {prefs.ratioId === 'custom' &&
                (() => {
                  const curSize = clampCustomCanvasSize(prefs.typography.customSize);
                  const applyCustomSize = (nextW: number, nextH: number) => {
                    const safe = clampCustomCanvasSize({ width: nextW, height: nextH });
                    onChangePrefs((p) => ({
                      ...p,
                      ratioId: 'custom',
                      typography: { ...p.typography, customSize: safe },
                    }));
                  };
                  const ratioFloat = curSize.width / Math.max(1, curSize.height);
                  const ratioDisplay =
                    ratioFloat >= 1
                      ? `${Number(ratioFloat.toFixed(2))}:1`
                      : `1:${Number((1 / ratioFloat).toFixed(2))}`;

                  return (
                    <div className="space-y-2 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] p-2.5">
                      <div className="grid grid-cols-3 gap-1">
                        {CUSTOM_RATIO_PRESETS.map((preset) => {
                          const matched =
                            curSize.width === preset.width && curSize.height === preset.height;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyCustomSize(preset.width, preset.height)}
                              className={`flex flex-col items-center rounded-lg border px-1.5 py-1 text-center transition-colors ${
                                matched
                                  ? 'border-[#7C3AED] bg-white text-[#6D28D9]'
                                  : 'border-[#ECE9F5] bg-white/80 text-[#57506E] hover:bg-white hover:text-[#181426]'
                              }`}
                            >
                              <span className="whitespace-nowrap font-mono text-[10.5px] font-semibold">
                                {preset.label}
                              </span>
                              <span className="whitespace-nowrap text-[9.5px] text-[#8C85A3]">
                                {preset.hint}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <label className="flex flex-1 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] text-[#57506E] focus-within:border-[#7C3AED]">
                          <span className="shrink-0 font-medium text-[#8C85A3]">宽</span>
                          <input
                            type="number"
                            min={480}
                            max={2400}
                            step={20}
                            value={customWText}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setCustomWText(raw);
                              const n = Number(raw);
                              if (Number.isFinite(n) && n >= 480 && n <= 2400) {
                                applyCustomSize(n, curSize.height);
                              }
                            }}
                            onBlur={() => {
                              const n = Number(customWText);
                              const safe = clampCustomCanvasSize({
                                width: Number.isFinite(n) ? n : curSize.width,
                                height: curSize.height,
                              });
                              applyCustomSize(safe.width, safe.height);
                              setCustomWText(String(safe.width));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-full min-w-0 bg-transparent font-mono text-[11.5px] font-semibold text-[#181426] outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          aria-label="互换宽高方向"
                          onClick={() => applyCustomSize(curSize.height, curSize.width)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition-colors hover:border-[#C4B5FD] hover:text-[#6D28D9]"
                        >
                          <ArrowLeftRight size={12} />
                        </button>
                        <label className="flex flex-1 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] text-[#57506E] focus-within:border-[#7C3AED]">
                          <span className="shrink-0 font-medium text-[#8C85A3]">高</span>
                          <input
                            type="number"
                            min={320}
                            max={2400}
                            step={20}
                            value={customHText}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setCustomHText(raw);
                              const n = Number(raw);
                              if (Number.isFinite(n) && n >= 320 && n <= 2400) {
                                applyCustomSize(curSize.width, n);
                              }
                            }}
                            onBlur={() => {
                              const n = Number(customHText);
                              const safe = clampCustomCanvasSize({
                                width: curSize.width,
                                height: Number.isFinite(n) ? n : curSize.height,
                              });
                              applyCustomSize(safe.width, safe.height);
                              setCustomHText(String(safe.height));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-full min-w-0 bg-transparent font-mono text-[11.5px] font-semibold text-[#181426] outline-none"
                          />
                        </label>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#8C85A3]">
                        <span>比例 {ratioDisplay}</span>
                        <span className="font-mono">
                          导出 {curSize.width * prefs.typography.exportScale} ×{' '}
                          {curSize.height * prefs.typography.exportScale} px
                        </span>
                      </div>
                    </div>
                  );
                })()}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                  版式风格（共 {POSTER_THEMES.length} 款）
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setStyleTab('saved');
                    setSavingLookOpen(true);
                    setImportingLookOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline"
                >
                  <BookmarkPlus size={11} />
                  <span>收藏当前配方</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStyleTab('featured')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    styleTab === 'featured'
                      ? 'bg-[#181426] text-white shadow-2xs'
                      : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
                  }`}
                >
                  精选 ({featuredThemes.length})
                </button>
                {recentThemes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStyleTab('recent')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      styleTab === 'recent'
                        ? 'bg-[#181426] text-white shadow-2xs'
                        : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
                    }`}
                  >
                    近期 ({recentThemes.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStyleTab('saved')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    styleTab === 'saved'
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'bg-[#F5F0FF] text-[#6D28D9] hover:bg-[#EDE9FE]'
                  }`}
                >
                  我的配方 ({savedLooks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStyleTab('all')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    styleTab === 'all'
                      ? 'bg-[#181426] text-white shadow-2xs'
                      : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
                  }`}
                >
                  全部 ({POSTER_THEMES.length})
                </button>
                {THEME_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setStyleTab(c.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      styleTab === c.id
                        ? 'bg-[#181426] text-white shadow-2xs'
                        : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {styleTab === 'saved' ? (
                <div className="space-y-2.5 rounded-2xl border border-[#ECE9F5] bg-[#FAF9FE] p-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSavingLookOpen((prev) => !prev);
                        setImportingLookOpen(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] transition hover:bg-[#F5F0FF]"
                    >
                      <BookmarkPlus size={11} />
                      <span>收藏当前风格</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportingLookOpen((prev) => !prev);
                        setSavingLookOpen(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:text-[#181426]"
                    >
                      <Download size={11} />
                      <span>导入配方码</span>
                    </button>
                  </div>
                  <SavedLooksBar
                    looks={savedLooks}
                    fonts={fonts}
                    activeLookId={activeLookId}
                    savingOpen={savingLookOpen}
                    importingOpen={importingLookOpen}
                    defaultName={activeTheme.name}
                    onCloseSave={() => setSavingLookOpen(false)}
                    onCloseImport={() => setImportingLookOpen(false)}
                    onSaveCurrent={onSaveLook}
                    onImportCode={onImportLookCode}
                    onShareLook={onShareLook}
                    onApplyLook={onApplyLook}
                    onDeleteLook={onDeleteLook}
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {visibleThemes.map((th) => {
                      const active = prefs.themeId === th.id;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => handleSelectTheme(th.id)}
                          className={`relative flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                            active
                              ? 'border-[#7C3AED] bg-[#F6F2FF] shadow-[0_6px_16px_-8px_rgba(124,58,237,0.32)] ring-1 ring-[#7C3AED]/20'
                              : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6] hover:bg-[#F9F8FD]'
                          }`}
                        >
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#7C3AED] text-white"
                            >
                              <Check size={9} strokeWidth={3} />
                            </span>
                          )}
                          <ThemeThumbnail theme={th} />
                          <div className="min-w-0 pr-3">
                            <p className="truncate text-[13px] font-semibold text-[#181426]">
                              {th.name}
                            </p>
                            <p className="truncate text-[11px] text-[#8C85A3]">
                              {th.styleTag}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {styleTab === 'featured' && (
                    <button
                      type="button"
                      onClick={() => setStyleTab('all')}
                      className="w-full rounded-xl border border-dashed border-[#DFD5FA] bg-[#FAF9FE] py-2 text-[11.5px] font-medium text-[#6D28D9] transition hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
                    >
                      展开全部 {POSTER_THEMES.length} 款版式 →
                    </button>
                  )}
                </>
              )}

              {activeTheme.layout === 'calendar' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECE9F5] bg-[#FAF9FE] px-3 py-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#57506E]">
                    <CalendarDays size={13} className="text-[#7C3AED]" />
                    <span>单向历刊头日期</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={prefs.author.customDate ?? formatTodayIso()}
                      onChange={(e) =>
                        onChangePrefs((p) => ({
                          ...p,
                          author: { ...p.author, customDate: e.target.value || undefined },
                        }))
                      }
                      className="rounded-lg border border-[#E6E3F0] bg-white px-2 py-0.5 text-[11px] text-[#181426] outline-none focus:border-[#7C3AED]"
                    />
                    {prefs.author.customDate && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangePrefs((p) => ({
                            ...p,
                            author: { ...p.author, customDate: undefined },
                          }))
                        }
                        className="rounded-md border border-[#E6E3F0] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#6D28D9] hover:border-[#C4B5FD]"
                      >
                        今天
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-2 border-t border-[#ECE9F5] pt-3.5">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#57506E]">
                  <Sun size={12} className="text-[#7C3AED]" />
                  <span>一键质感氛围（自由叠加任意版式）</span>
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ATMOSPHERE_PRESETS.map((preset) => {
                  const active =
                    prefs.typography.lightOverlay === preset.lightOverlay &&
                    prefs.typography.paperTexture === preset.paperTexture &&
                    prefs.typography.cardSurface === preset.cardSurface &&
                    prefs.typography.highlightStyle === preset.highlightStyle &&
                    prefs.typography.cardElevation === preset.cardElevation;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyAtmospherePreset(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? 'border-[#7C3AED] bg-[#F5F0FF] font-semibold text-[#6D28D9]'
                          : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#D4CEE6] hover:text-[#181426]'
                      }`}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="space-y-2.5 border-t border-[#ECE9F5] pt-4">
              <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                高级细节微调
              </h3>
              <BackgroundPicker
                activeTheme={activeTheme}
                background={prefs.typography.background}
                cardSurface={prefs.typography.cardSurface}
                cardRadius={prefs.typography.cardRadius}
                cardElevation={prefs.typography.cardElevation}
                onChangeBackground={handleBackgroundChange}
                onChangeCardSurface={(surface: CardSurfaceStyle) =>
                  updateTypo('cardSurface', surface)
                }
                onChangeCardRadius={(radius: CardRadiusPreset) =>
                  updateTypo('cardRadius', radius)
                }
                onChangeCardElevation={(elevation: CardElevation) =>
                  updateTypo('cardElevation', elevation)
                }
              />

              <CraftPanel
                activeTheme={activeTheme}
                typography={prefs.typography}
                bodyText={input.text}
                onUpdateTypography={updateTypo}
                onResetCraft={onResetCraft}
                onAutoHighlight={onAutoHighlight}
              />
            </div>
          </>
        )}

        {tab === 'font' && (
          <FontPicker
            fonts={fonts}
            selectedFontId={prefs.fontId}
            activeSlideFontId={activeSlideFontId ?? prefs.fontId}
            slideIndex={slideIndex}
            slideTotal={slideTotal}
            loadingFontId={loadingFontId}
            fontScale={(activeSlideTypography ?? prefs.typography).fontScale}
            globalFontScale={prefs.typography.fontScale}
            latinFontId={prefs.typography.latinFontId ?? 'auto'}
            seriesDnaLock={prefs.typography.seriesDnaLock ?? true}
            onChangeFontScale={(s, scope) => {
              if (onChangeFontScale) {
                onChangeFontScale(s, scope);
              } else {
                updateTypo('fontScale', s);
              }
            }}
            onChangeLatinFont={(id) => updateTypo('latinFontId', id)}
            onChangeSeriesDnaLock={(locked) => updateTypo('seriesDnaLock', locked)}
            onSelectFont={onSelectFont}
            onSelectSlideFont={onSelectSlideFont}
            onImportFont={onImportFont}
            onDeleteCustomFont={onDeleteCustomFont}
          />
        )}

        {tab === 'content' && (
          <ContentTab
            input={input}
            prefs={prefs}
            slideIndex={slideIndex}
            slideTotal={slideTotal}
            activeSlideText={activeSlideText}
            activeSlideTypography={activeSlideTypography}
            avatarDataUrl={avatarDataUrl}
            photoDataUrl={photoDataUrl}
            qrDataUrl={qrDataUrl}
            photoMode={photoMode}
            photoOpenSignal={photoOpenSignal}
            inlineImageUrls={inlineImageUrls}
            draftHistory={draftHistory}
            onChangeInput={onChangeInput}
            onEditSlideText={onEditSlideText}
            onChangePrefs={onChangePrefs}
            onUpdateTypo={updateTypo}
            onAutoHighlight={onAutoHighlight}
            onPolishText={onPolishText}
            onUploadPhoto={onUploadPhoto}
            onClearPhoto={onClearPhoto}
            onChangePhotoMode={onChangePhotoMode}
            onChangePhotoAspectRatio={onChangePhotoAspectRatio}
            onChangePhotoFilter={onChangePhotoFilter}
            onSyncPhotoToAllSlides={onSyncPhotoToAllSlides}
            onExtractPaletteFromPhoto={onExtractPaletteFromPhoto}
            onExtractSilkFromPhoto={onExtractSilkFromPhoto}
            onTriggerAreaOCR={onTriggerAreaOCR}
            onTriggerAreaScreenshot={onTriggerAreaScreenshot}
            onRegisterInlineImageFile={onRegisterInlineImageFile}
            onPromoteInlineImageToPhoto={onPromoteInlineImageToPhoto}
            onRemoveInlineImage={onRemoveInlineImage}
            onUploadAvatar={onUploadAvatar}
            onClearAvatar={onClearAvatar}
            onUploadQrImage={onUploadQrImage}
            onClearQrImage={onClearQrImage}
            onNotify={onNotify}
            onOpenAiStudio={onOpenAiStudio}
            onRestoreDraft={onRestoreDraft}
            onDeleteDraft={onDeleteDraft}
          />
        )}

        {tab === 'typography' && (
          <TypographyTab
            activeTheme={activeTheme}
            typography={activeSlideTypography ?? prefs.typography}
            globalTypography={prefs.typography}
            slideIndex={slideIndex}
            slideTotal={slideTotal}
            hasSlideOverride={hasActiveSlideOverride}
            exportDirLabel={exportDirLabel}
            autoSaveToDefault={autoSaveToDefault}
            onToggleAutoSaveToDefault={onToggleAutoSaveToDefault}
            onOpenExportSettings={onOpenExportSettings}
            onUpdateTypography={updateTypo}
            onPatchSlideOverride={onPatchSlideOverride}
            onResetSlideOverrides={onResetSlideOverrides}
            onApplySlideTypographyToAll={onApplySlideTypographyToAll}
            onResetTypography={() =>
              onChangePrefs((p) => ({
                ...p,
                typography: DEFAULT_TYPOGRAPHY,
                slideOverrides: {},
              }))
            }
          />
        )}
      </div>
    </aside>
  );
}
