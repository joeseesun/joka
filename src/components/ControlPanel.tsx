/**
 * [INPUT]: depends on types from ../core/types, DEFAULT_TYPOGRAPHY/POSTER_RATIOS/POSTER_THEMES/THEME_CATEGORIES from ../core/themes, goldenSentence helpers, AuthorPanel, BackgroundPicker, CraftPanel, FontPicker, SavedLooksBar, TypographyTab
 * [OUTPUT]: exports ControlPanel floating prism inspector with progressive disclosure across 4 tabs (style, font, content, typography)
 * [POS]: right-hand floating studio inspector panel inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useRef, useState } from 'react';
import {
  Bold, BookmarkPlus, Check, ChevronDown, ClipboardPaste, Code, Download,
  Eraser, FileText, Heading1, Highlighter, Languages, Lightbulb, List,
  Palette, Quote, Scissors, Sliders, Sparkles, Type as TypeIcon, Wand2,
} from 'lucide-react';
import type {
  AuthorProfile,
  CardRadiusPreset,
  CardSurfaceStyle,
  PhotoMode,
  PosterBackground,
  PosterFont,
  PosterInput,
  PosterRatioId,
  PosterTheme,
  PosterThemeId,
  PosterTypography,
  SavedLook,
  ThemeCategory,
  UserPrefs,
} from '../core/types';
import {
  DEFAULT_TYPOGRAPHY,
  POSTER_RATIOS,
  POSTER_THEMES,
  THEME_CATEGORIES,
} from '../core/themes';
import {
  splitHighlightSentences,
  toggleSentenceHighlight,
} from '../core/goldenSentence';
import { AuthorPanel } from './AuthorPanel';
import { BackgroundPicker } from './BackgroundPicker';
import { CraftPanel } from './CraftPanel';
import { FontPicker } from './FontPicker';
import { SavedLooksBar } from './SavedLooksBar';
import { TypographyTab } from './TypographyTab';
import { DisclosureCard } from './ui/DisclosureCard';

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
  avatarDataUrl: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string | null;
  photoMode: PhotoMode;
  photoOpenSignal: number;
  onChangeInput: (updater: (prev: PosterInput) => PosterInput) => void;
  onChangePrefs: (updater: (prev: UserPrefs) => UserPrefs) => void;
  onSelectFont: (fontId: string) => void;
  onImportFont: (file: File) => Promise<void>;
  onDeleteCustomFont: (fontId: string) => Promise<void>;
  onSaveLook: (name: string) => Promise<void>;
  onImportLookCode: (code: string) => Promise<boolean>;
  onShareLook: (look: SavedLook) => void;
  onApplyLook: (look: SavedLook) => void;
  onDeleteLook: (id: string) => Promise<void>;
  onAutoHighlight: () => void;
  onPolishText: () => void;
  onResetCraft: () => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onClearPhoto: () => Promise<void>;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onExtractPaletteFromPhoto: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const TABS: { id: ControlTabId; label: string; icon: typeof Palette }[] = [
  { id: 'style', label: '版式', icon: Palette },
  { id: 'font', label: '字体', icon: TypeIcon },
  { id: 'content', label: '内容', icon: FileText },
  { id: 'typography', label: '排版', icon: Sliders },
];

const RATIO_BOX: Record<string, string> = {
  '3:4': 'h-3.5 w-2.5',
  '9:16': 'h-4 w-2',
  '1:1': 'h-3 w-3',
  '4:3': 'h-2.5 w-3.5',
  auto: 'h-4 w-2.5 border-dashed',
};

function getThemeSwatchBackground(th: PosterTheme): string {
  if (th.meshColors) {
    return `radial-gradient(circle at 20% 20%, ${th.meshColors[0]}, transparent 65%), radial-gradient(circle at 80% 80%, ${th.meshColors[1]}, ${th.bg})`;
  }
  if (th.bg2) {
    return `linear-gradient(150deg, ${th.bg}, ${th.bg2})`;
  }
  return th.bg;
}

export function ControlPanel({
  initialTab = 'style',
  input,
  prefs,
  fonts,
  activeTheme,
  loadingFontId,
  savedLooks,
  activeLookId,
  avatarDataUrl,
  photoDataUrl,
  qrDataUrl,
  photoMode,
  photoOpenSignal,
  onChangeInput,
  onChangePrefs,
  onSelectFont,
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
  onExtractPaletteFromPhoto,
  onUploadAvatar,
  onClearAvatar,
  onUploadQrImage,
  onClearQrImage,
  onNotify,
}: ControlPanelProps) {
  const [tab, setTab] = useState<ControlTabId>(initialTab);
  const [themeCat, setThemeCat] = useState<'all' | ThemeCategory>('all');
  const [savingLookOpen, setSavingLookOpen] = useState(false);
  const [importingLookOpen, setImportingLookOpen] = useState(false);
  const [moreSyntaxOpen, setMoreSyntaxOpen] = useState(false);
  const [sentencePickerOpen, setSentencePickerOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const highlightSentences = useMemo(
    () => (sentencePickerOpen ? splitHighlightSentences(input.text) : []),
    [sentencePickerOpen, input.text],
  );

  const visibleThemes =
    themeCat === 'all'
      ? POSTER_THEMES
      : POSTER_THEMES.filter((t) => t.category === themeCat);

  const updateTypo = <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => {
    onChangePrefs((prev) => ({
      ...prev,
      typography: { ...prev.typography, [key]: val },
    }));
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

  const wrapSelection = (marker: string, emptyHint: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const text = input.text;

    if (start === end) {
      onNotify(emptyHint);
      return;
    }

    const selected = text.slice(start, end);
    const len = marker.length;
    const isWrapped =
      selected.startsWith(marker) &&
      selected.endsWith(marker) &&
      selected.length > len * 2;
    const replacement = isWrapped
      ? selected.slice(len, -len)
      : `${marker}${selected}${marker}`;

    const nextText = text.slice(0, start) + replacement + text.slice(end);
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + replacement.length);
    });
  };

  const toggleLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? 0;
    const text = input.text;
    const lineStart = text.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    const lineEndIdx = text.indexOf('\n', pos);
    const lineEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
    const line = text.slice(lineStart, lineEnd);

    const updated = line.startsWith(prefix)
      ? line.slice(prefix.length)
      : `${prefix}${line.replace(/^(#{1,3}\s+|>\s?|::\s+|[-*•]\s+)/, '')}`;

    const nextText = text.slice(0, lineStart) + updated + text.slice(lineEnd);
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = lineStart + updated.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const insertSlideBreak = () => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? input.text.length;
    const before = input.text.slice(0, pos).trimEnd();
    const after = input.text.slice(pos).trimStart();
    const nextText = `${before}\n\n===\n\n${after}`.trim();
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => el.focus());
  };

  const insertCalloutBlock = () => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? input.text.length;
    const before = input.text.slice(0, pos).trimEnd();
    const after = input.text.slice(pos).trimStart();
    const snippet = '> [!TIP] 灵感提示\n> 在这里写下你的核心洞察';
    const nextText = [before, snippet, after].filter(Boolean).join('\n\n');
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => el?.focus());
  };

  const handlePasteText = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        onNotify('剪贴板里还没有文字');
        return;
      }
      onChangeInput((prev) => ({ ...prev, text: clip.trim() }));
      onNotify('已粘贴剪贴板文字并重新排版');
    } catch {
      onNotify('请直接在输入框按 Cmd/Ctrl + V 粘贴');
      textareaRef.current?.focus();
    }
  };

  const handleClearText = () => {
    onChangeInput((prev) => ({ ...prev, text: '' }));
    textareaRef.current?.focus();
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
              <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                画布比例
              </h3>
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
            </section>

            <section className="space-y-3">
              <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                版式（{POSTER_THEMES.length} 款）
              </h3>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setThemeCat('all')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    themeCat === 'all'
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
                    onClick={() => setThemeCat(c.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      themeCat === c.id
                        ? 'bg-[#181426] text-white shadow-2xs'
                        : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {visibleThemes.map((th) => {
                  const active = prefs.themeId === th.id;
                  const swatchBg = getThemeSwatchBackground(th);
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() =>
                        onChangePrefs((p) => ({
                          ...p,
                          themeId: th.id as PosterThemeId,
                          typography: {
                            ...p.typography,
                            ambientGradientId: 'theme',
                            background: {
                              ...p.typography.background,
                              mode: 'theme',
                              presetId: undefined,
                            },
                          },
                        }))
                      }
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
                      <span
                        className="relative flex h-11 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-black/10 shadow-[0_4px_10px_-4px_rgba(24,20,38,0.22)]"
                        style={{ background: swatchBg }}
                      >
                        {th.surface && (
                          <span
                            className="absolute inset-1 rounded-[3px] border border-black/5"
                            style={{ background: th.surface }}
                          />
                        )}
                        <span
                          className="relative z-10 text-[12px] font-semibold"
                          style={{ color: th.ink }}
                        >
                          {th.isVertical ? '文' : '字'}
                        </span>
                        <span
                          className="absolute bottom-1 left-1.5 right-1.5 z-10 h-[2.5px] rounded-full"
                          style={{ backgroundColor: th.accent }}
                        />
                      </span>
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
            </section>

            <div className="space-y-2.5 border-t border-[#ECE9F5] pt-4">
              <h3 className="text-[12px] font-semibold tracking-wide text-[#57506E]">
                高级设置
              </h3>
              <BackgroundPicker
                activeTheme={activeTheme}
                background={prefs.typography.background}
                cardSurface={prefs.typography.cardSurface}
                cardRadius={prefs.typography.cardRadius}
                onChangeBackground={handleBackgroundChange}
                onChangeCardSurface={(surface: CardSurfaceStyle) =>
                  updateTypo('cardSurface', surface)
                }
                onChangeCardRadius={(radius: CardRadiusPreset) =>
                  updateTypo('cardRadius', radius)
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

              <DisclosureCard
                title="我的配方"
                status={savedLooks.length ? `${savedLooks.length} 个` : '收藏当前风格'}
                defaultOpen={savedLooks.length > 0}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSavingLookOpen((prev) => !prev);
                      setImportingLookOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#181426]"
                  >
                    <BookmarkPlus size={11} />
                    <span>收藏当前</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportingLookOpen((prev) => !prev);
                      setSavingLookOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#181426]"
                  >
                    <Download size={11} />
                    <span>导入配方码</span>
                  </button>
                </div>
                <SavedLooksBar
                  looks={savedLooks}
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
              </DisclosureCard>
            </div>
          </>
        )}

        {tab === 'font' && (
          <FontPicker
            fonts={fonts}
            selectedFontId={prefs.fontId}
            loadingFontId={loadingFontId}
            onSelectFont={onSelectFont}
            onImportFont={onImportFont}
            onDeleteCustomFont={onDeleteCustomFont}
          />
        )}

        {tab === 'content' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-semibold text-[#181426]">
                  直接输入 / Markdown 排版
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onPolishText}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2 py-1 text-[11px] font-medium text-[#6D28D9] transition hover:bg-[#EDE9FE]"
                  >
                    <Wand2 size={11} />
                    <span>润色</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePasteText()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
                  >
                    <ClipboardPaste size={11} />
                    <span>粘贴</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearText}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#8C85A3] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
                  >
                    <Eraser size={11} />
                    <span>清空</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleLinePrefix('# ')}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
                  >
                    <Heading1 size={12} />
                    <span>标题</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => wrapSelection('**', '请先选中需要加粗的词句')}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
                  >
                    <Bold size={12} />
                    <span>加粗</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => wrapSelection('==', '请先选中需要荧光高亮的词句')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F4F0FF] px-2 py-1 text-[11px] font-semibold text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EAE2FF]"
                  >
                    <Highlighter size={12} />
                    <span>高亮</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLinePrefix('> ')}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
                  >
                    <Quote size={12} />
                    <span>引用</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLinePrefix('- ')}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
                  >
                    <List size={12} />
                    <span>列表</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMoreSyntaxOpen((v) => !v)}
                    className="ml-auto inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[#57506E] hover:bg-white hover:text-[#181426]"
                  >
                    <span>更多</span>
                    <ChevronDown
                      size={11}
                      className={`transition-transform ${moreSyntaxOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                {moreSyntaxOpen && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E3F0] pt-1.5">
                    <button
                      type="button"
                      onClick={() => setSentencePickerOpen((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ring-1 transition ${
                        sentencePickerOpen
                          ? 'bg-[#F5F0FF] text-[#6D28D9] ring-[#C4B5FD]'
                          : 'bg-white text-[#57506E] ring-[#E6E3F0] hover:bg-[#F9F8FD]'
                      }`}
                    >
                      <Sparkles size={12} />
                      <span>点句划重点</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLinePrefix(':: ')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
                    >
                      <Languages size={12} />
                      <span>双语原文 (::)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        wrapSelection('`', '请先选中需要标为代码的词句')
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
                    >
                      <Code size={12} />
                      <span>行内代码</span>
                    </button>
                    <button
                      type="button"
                      onClick={insertCalloutBlock}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
                    >
                      <Lightbulb size={12} />
                      <span>提示卡片</span>
                    </button>
                    <button
                      type="button"
                      onClick={insertSlideBreak}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
                    >
                      <Scissors size={12} />
                      <span>插入分页 (===)</span>
                    </button>
                  </div>
                )}
              </div>

              {sentencePickerOpen && highlightSentences.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#DDD6FE] bg-[#F7F4FF] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#6D28D9]">
                    <span className="font-semibold">点击句子切换 ==高亮==</span>
                    <button
                      type="button"
                      onClick={onAutoHighlight}
                      className="font-medium underline"
                    >
                      智能选一句
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {highlightSentences.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          onChangeInput((prev) => ({
                            ...prev,
                            text: toggleSentenceHighlight(prev.text, idx),
                          }))
                        }
                        className={`max-w-full truncate rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                          s.highlighted
                            ? 'border-[#7C3AED] bg-[#EDE9FE] font-semibold text-[#4C1D95]'
                            : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                        }`}
                      >
                        {s.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={9}
                value={input.text}
                onChange={(e) =>
                  onChangeInput((prev) => ({ ...prev, text: e.target.value }))
                }
                placeholder="直接输入或粘贴任意文字，支持 # 标题、**加粗**、==高亮==、> 引用、- 列表、--- 分割线…"
                className="w-full rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none transition focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/12"
              />
            </div>

            <AuthorPanel
              input={input}
              typography={prefs.typography}
              author={prefs.author}
              qrCode={prefs.qrCode}
              avatarDataUrl={avatarDataUrl}
              photoDataUrl={photoDataUrl}
              qrDataUrl={qrDataUrl}
              photoMode={photoMode}
              photoOpenSignal={photoOpenSignal}
              onChangeInput={onChangeInput}
              onChangeTypography={updateTypo}
              onChangeAuthor={(nextAuthor: AuthorProfile) =>
                onChangePrefs((prev) => ({ ...prev, author: nextAuthor }))
              }
              onChangeQrCode={(nextQr) =>
                onChangePrefs((prev) => ({ ...prev, qrCode: nextQr }))
              }
              onUploadPhoto={onUploadPhoto}
              onClearPhoto={onClearPhoto}
              onChangePhotoMode={onChangePhotoMode}
              onExtractPaletteFromPhoto={onExtractPaletteFromPhoto}
              onUploadAvatar={onUploadAvatar}
              onClearAvatar={onClearAvatar}
              onUploadQrImage={onUploadQrImage}
              onClearQrImage={onClearQrImage}
            />
          </div>
        )}

        {tab === 'typography' && (
          <TypographyTab
            activeTheme={activeTheme}
            typography={prefs.typography}
            onUpdateTypography={updateTypo}
            onResetTypography={() =>
              onChangePrefs((p) => ({ ...p, typography: DEFAULT_TYPOGRAPHY }))
            }
          />
        )}
      </div>
    </aside>
  );
}
