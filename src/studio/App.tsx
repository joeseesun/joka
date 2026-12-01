/**
 * [INPUT]: depends on react, core renderer/fonts/themes/paginator/imagePalette/goldenSentence/smartPolish, lib storage/customFontsDb/export, native/bridge revealNative, hooks useStudioMedia/usePrefsHistory/useSavedLooks/useNativeCapture, and components ControlPanel/PosterPreview/LookbookModal/StudioHeader/AccessBanner/Toast
 * [OUTPUT]: exports App, the desktop studio orchestrator: shortcut captures, multi-slide carousel + ZIP export through the save panel, photo mood extraction, saved looks, and 8-card Lookbook gallery
 * [POS]: top-level studio coordinator inside src/studio/; renders system font preview while remote fonts load, encodes the preview off the main thread (toBlob), and yields the keyboard to LookbookModal while it is open
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundMode,
  PosterFont,
  PosterInput,
  UserPrefs,
} from '../core/types';
import { POSTER_FONTS, loadPosterFont } from '../core/fonts';
import {
  DEFAULT_TYPOGRAPHY,
  POSTER_RATIOS,
  POSTER_THEMES,
  SAMPLE_POSTER_INPUT,
  resolvePosterBackground,
} from '../core/themes';
import { splitTextIntoSlides } from '../core/paginator';
import { extractPaletteFromImage } from '../core/imagePalette';
import { autoHighlightGoldenSentence } from '../core/goldenSentence';
import { smartPolishPosterText } from '../core/smartPolish';
import { renderPosterCanvas } from '../core/renderer';
import {
  getPrefs,
  getSavedLooks,
  loadDraft,
  saveDraft,
  savePrefs,
} from '../lib/storage';
import {
  deleteCustomFont,
  hydrateCustomFonts,
  saveCustomFontFile,
} from '../lib/customFontsDb';
import {
  copyCanvasToClipboard,
  downloadCanvasAsFile,
  downloadCanvasesAsZip,
} from '../lib/export';
import { PosterPreview } from '../components/PosterPreview';
import {
  ControlPanel,
  type ControlTabId,
} from '../components/ControlPanel';
import {
  LookbookModal,
  type LookbookRecipe,
} from '../components/LookbookModal';
import { Toast, type ToastMessage } from '../components/ui/Toast';
import { CURATED_INSPIRATIONS } from './inspirations';
import { StudioHeader } from './StudioHeader';
import { useStudioMedia } from './useStudioMedia';
import { useNativeCapture } from './useNativeCapture';
import { AccessBanner } from './AccessBanner';
import { revealNative } from '../native/bridge';
import { usePrefsHistory } from './usePrefsHistory';
import { useSavedLooks } from './useSavedLooks';

const FONT_PREVIEW_DELAY_MS = 250;

export default function App() {
  const initialTab: ControlTabId = 'style';

  const [ready, setReady] = useState(false);
  const [input, setInput] = useState<PosterInput>(SAMPLE_POSTER_INPUT);
  const { prefs, setPrefs, hydratePrefs, canUndo, canRedo, undo, redo } =
    usePrefsHistory();
  const [customFonts, setCustomFonts] = useState<PosterFont[]>([]);
  const [lookbookOpen, setLookbookOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  const [loadingFontId, setLoadingFontId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFontName, setPreviewFontName] = useState('');
  const [exportReady, setExportReady] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [truncated, setTruncated] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedFontRef = useRef<PosterFont>(POSTER_FONTS[0]!);
  const toastTimerRef = useRef<number | null>(null);
  const inspirationIdxRef = useRef(0);
  const previewTokenRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  // 预览图异步编码：toBlob 不阻塞主线程；只采纳最新一次绘制，旧 URL 延迟回收
  const publishPreview = useCallback((canvas: HTMLCanvasElement) => {
    const token = ++previewTokenRef.current;
    canvas.toBlob((blob) => {
      if (!blob || token !== previewTokenRef.current) return;
      const url = URL.createObjectURL(blob);
      const stale = previewUrlRef.current;
      previewUrlRef.current = url;
      setPreviewUrl(url);
      if (stale) window.setTimeout(() => URL.revokeObjectURL(stale), 1000);
    }, 'image/png');
  }, []);

  const allFonts = useMemo(() => [...POSTER_FONTS, ...customFonts], [customFonts]);

  const activeTheme = useMemo(
    () => POSTER_THEMES.find((t) => t.id === prefs.themeId) ?? POSTER_THEMES[0]!,
    [prefs.themeId],
  );

  const activeRatio = useMemo(
    () => POSTER_RATIOS.find((r) => r.id === prefs.ratioId) ?? POSTER_RATIOS[0]!,
    [prefs.ratioId],
  );

  const activeFont = useMemo(
    () => allFonts.find((f) => f.id === prefs.fontId) ?? POSTER_FONTS[0]!,
    [allFonts, prefs.fontId],
  );

  const resolvedBackground = useMemo(
    () => resolvePosterBackground(prefs.typography),
    [prefs.typography],
  );

  const slides = useMemo(
    () => splitTextIntoSlides(input.text, prefs.ratioId, prefs.typography.carouselMode),
    [input.text, prefs.ratioId, prefs.typography.carouselMode],
  );

  const clampedSlideIndex = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const activeSlide = slides[clampedSlideIndex] ?? {
    index: 0,
    total: 1,
    text: input.text,
    isCover: false,
  };

  useEffect(() => {
    if (slideIndex !== clampedSlideIndex) {
      setSlideIndex(clampedSlideIndex);
    }
  }, [slideIndex, clampedSlideIndex]);

  const showToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'info',
      action?: { label: string; onAction: () => void },
    ) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({
        id: Date.now(),
        text,
        tone,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    [],
  );

  const {
    savedLooks,
    setSavedLooks,
    activeLookId,
    setActiveLookId,
    handleSaveLook,
    handleApplyLook,
    handleDeleteLook,
    handleShareLook,
    handleImportLookCode,
  } = useSavedLooks(prefs, setPrefs, (msg, tone) => showToast(msg, tone));

  const {
    avatarDataUrl,
    avatarImage,
    photoDataUrl,
    photoImage,
    qrDataUrl,
    qrImage,
    photoMode,
    photoOpenSignal,
    handleUploadPhoto,
    handleClearPhoto,
    handleChangePhotoMode,
    handleUploadAvatar,
    handleClearAvatar,
    handleUploadQrImage,
    handleClearQrImage,
  } = useStudioMedia(showToast);

  const { nativeStatus, refreshStatus } = useNativeCapture({
    ready,
    setInput,
    onCaptured: () => setSlideIndex(0),
    showToast,
  });

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedPrefs, loadedDraft, loadedCustomFonts, loadedLooks] =
        await Promise.all([
          getPrefs(),
          loadDraft(null),
          hydrateCustomFonts(),
          getSavedLooks(),
        ]);
      if (!active) return;
      setCustomFonts(loadedCustomFonts);
      hydratePrefs(loadedPrefs);
      setSavedLooks(loadedLooks);
      if (loadedDraft?.input?.text) {
        setInput(loadedDraft.input);
      }
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void savePrefs(prefs);
  }, [prefs, ready]);

  useEffect(() => {
    if (!ready || !input.text.trim()) return;
    const t = window.setTimeout(() => {
      void saveDraft(input, 'compose-autosave');
    }, 500);
    return () => window.clearTimeout(t);
  }, [input, ready]);

  // Allow Cmd/Ctrl+V image paste straight onto Studio when not typing in inputs
  useEffect(() => {
    if (!ready) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const imgItem = [...(e.clipboardData?.items ?? [])].find((it) =>
        it.type.startsWith('image/'),
      );
      const file = imgItem?.getAsFile();
      if (file) {
        e.preventDefault();
        void handleUploadPhoto(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [ready, handleUploadPhoto]);

  useEffect(() => {
    if (!ready) return;
    const request = new AbortController();
    let fallbackTimer: number | undefined;
    canvasRef.current = null;
    setExportReady(false);

    const draw = (font: PosterFont, fontName: string, final: boolean) => {
      const res = renderPosterCanvas(
        { ...input, text: activeSlide.text },
        activeTheme,
        font,
        activeRatio,
        prefs.typography,
        {
          backgroundOverride: resolvedBackground,
          author: prefs.author,
          qrCode: prefs.qrCode,
          qrImage,
          avatarImage,
          photoImage,
          photoMode,
          slideMeta:
            activeSlide.total > 1
              ? { index: activeSlide.index, total: activeSlide.total, isCover: activeSlide.isCover }
              : undefined,
        },
      );
      resolvedFontRef.current = font;
      setPreviewFontName(fontName);
      setDimensions({ width: res.pixelWidth, height: res.pixelHeight });
      setTruncated(res.truncated);
      publishPreview(res.canvas);
      if (final) {
        canvasRef.current = res.canvas;
        setExportReady(true);
      }
    };

    const render = async () => {
      if (!activeFont.sources?.length) {
        setLoadingFontId(null);
        draw(activeFont, activeFont.name, true);
        return;
      }
      const fallbackFont = { ...activeFont, family: activeFont.sans ? 'PingFang SC' : 'Songti SC' };
      setLoadingFontId(activeFont.id);
      fallbackTimer = window.setTimeout(() => {
        draw(fallbackFont, '系统字体', false);
      }, FONT_PREVIEW_DELAY_MS);
      const sampleText = [input.text, input.attribution, input.kicker].join(' ');
      const loadedFamily = await loadPosterFont(activeFont, sampleText, request.signal);
      if (request.signal.aborted) return;
      window.clearTimeout(fallbackTimer);
      setLoadingFontId(null);
      if (loadedFamily) {
        draw({ ...activeFont, family: loadedFamily }, activeFont.name, true);
      } else {
        draw(fallbackFont, '系统字体', true);
      }
    };

    const timer = window.setTimeout(() => {
      void render();
    }, 85);

    return () => {
      request.abort();
      window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
    };
  }, [
    ready,
    input,
    activeSlide,
    activeTheme,
    activeFont,
    activeRatio,
    prefs.typography,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    avatarImage,
    photoImage,
    qrImage,
    photoMode,
    publishPreview,
  ]);

  const handleRandomInspiration = useCallback(() => {
    inspirationIdxRef.current =
      (inspirationIdxRef.current + 1) % CURATED_INSPIRATIONS.length;
    const pick = CURATED_INSPIRATIONS[inspirationIdxRef.current]!;
    const bgMode: BackgroundMode = pick.bgMode ?? 'theme';
    const presetId = bgMode === 'theme' ? undefined : pick.presetId;
    setActiveLookId(null);
    setPrefs((prev) => ({
      ...prev,
      themeId: pick.themeId,
      fontId: pick.fontId,
      typography: {
        ...prev.typography,
        ambientGradientId: bgMode === 'mesh' && presetId ? presetId : 'theme',
        background: {
          ...prev.typography.background,
          mode: bgMode,
          presetId,
        },
      },
    }));
    const th = POSTER_THEMES.find((t) => t.id === pick.themeId);
    const ft = POSTER_FONTS.find((f) => f.id === pick.fontId);
    if (th && ft) {
      showToast(`已切换灵感搭配：${th.name} × ${ft.name}`, 'info');
    }
  }, [setActiveLookId, setPrefs, showToast]);

  const cycleTheme = useCallback(
    (delta: 1 | -1) => {
      const idx = POSTER_THEMES.findIndex((t) => t.id === prefs.themeId);
      const safeIdx = idx === -1 ? 0 : idx;
      const nextTheme =
        POSTER_THEMES[(safeIdx + delta + POSTER_THEMES.length) % POSTER_THEMES.length]!;
      setActiveLookId(null);
      setPrefs((prev) => ({
        ...prev,
        themeId: nextTheme.id,
        typography: {
          ...prev.typography,
          ambientGradientId: 'theme',
          background: {
            ...prev.typography.background,
            mode: 'theme',
            presetId: undefined,
          },
        },
      }));
      showToast(`已切换版式：${nextTheme.name}`, 'info');
    },
    [prefs.themeId, setActiveLookId, setPrefs, showToast],
  );

  const handleApplyRecipe = useCallback((recipe: LookbookRecipe) => {
    setActiveLookId(null);
    setPrefs((prev) => ({
      ...prev,
      themeId: recipe.themeId,
      fontId: recipe.fontId,
      typography: {
        ...prev.typography,
        background: recipe.background,
        ambientGradientId:
          recipe.background.mode === 'mesh' && recipe.background.presetId
            ? recipe.background.presetId
            : 'theme',
        lightOverlay: recipe.lightOverlay,
        highlightStyle: recipe.highlightStyle,
        dropCap: Boolean(recipe.dropCap),
        cardSurface: recipe.cardSurface ?? 'theme',
        paperStack: Boolean(recipe.paperStack),
        bookmarkRibbon: Boolean(recipe.bookmarkRibbon),
        watermarkGlyph: Boolean(recipe.watermarkGlyph),
        paperTexture: recipe.paperTexture ?? 'auto',
        cardRadius: recipe.cardRadius ?? 'theme',
        framePresentation: recipe.framePresentation ?? 'flat',
        accentOverride: '',
      },
    }));
    showToast(`已应用方案「${recipe.title}」`, 'success');
  }, [setActiveLookId, setPrefs, showToast]);

  const closeLookbook = useCallback(() => setLookbookOpen(false), []);

  // 画廊输入必须身份稳定：每次 App 渲染新建对象会让 8 张缩略图全部重画
  const lookbookInput = useMemo(
    () => ({ ...input, text: activeSlide.text }),
    [input, activeSlide.text],
  );

  const handleAutoHighlight = () => {
    const updated = autoHighlightGoldenSentence(input.text);
    if (updated === input.text) {
      showToast('正文中已有 ==高亮== 或暂无合适短句', 'info');
      return;
    }
    setInput((prev) => ({ ...prev, text: updated }));
    showToast('已为你智能划出金句，现在可切换 5 种笔触预览', 'success');
  };

  const handlePolishText = () => {
    const updated = smartPolishPosterText(input.text);
    if (updated === input.text) {
      showToast('当前文本排版已很工整，无需润色', 'info');
      return;
    }
    setInput((prev) => ({ ...prev, text: updated }));
    showToast('已完成断行合并、标点规整与金句高光提取', 'success');
  };

  const handleResetCraft = () => {
    setPrefs((prev) => ({
      ...prev,
      typography: {
        ...prev.typography,
        lightOverlay: DEFAULT_TYPOGRAPHY.lightOverlay,
        paperTexture: DEFAULT_TYPOGRAPHY.paperTexture,
        cardRadius: DEFAULT_TYPOGRAPHY.cardRadius,
        framePresentation: DEFAULT_TYPOGRAPHY.framePresentation,
        paperStack: DEFAULT_TYPOGRAPHY.paperStack,
        bookmarkRibbon: DEFAULT_TYPOGRAPHY.bookmarkRibbon,
        watermarkGlyph: DEFAULT_TYPOGRAPHY.watermarkGlyph,
      },
    }));
    showToast('已重置纸纹、光影与装饰质感', 'info');
  };

  const handleExtractPaletteFromPhoto = () => {
    if (!photoImage) return;
    const palette = extractPaletteFromImage(photoImage);
    setPrefs((prev) => ({
      ...prev,
      typography: {
        ...prev.typography,
        ambientGradientId: 'theme',
        background: {
          ...prev.typography.background,
          mode: 'gradient',
          presetId: undefined,
          gradientFrom: palette.dominantHex,
          gradientVia: palette.secondaryHex,
          gradientTo: palette.accentHex,
          gradientAngle: 135,
        },
      },
    }));
    showToast('已从配图提取氛围渐变配色', 'success');
  };

  const handleCopy = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = await copyCanvasToClipboard(canvas);
    if (result.ok) {
      showToast('已复制高清海报到剪贴板，可直接粘贴到小红书 / X / 微信', 'success');
    } else {
      showToast(`复制失败：${result.reason ?? '未知错误'}`, 'error');
    }
  }, [showToast]);

  const handleDownload = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const hint =
        input.attribution ||
        input.text.replace(/[#>*=\-\n]/g, '').trim().slice(0, 18) ||
        'poster';
      const path = await downloadCanvasAsFile(
        canvas,
        hint,
        prefs.typography.exportFormat,
      );
      if (!path) return;
      showToast(`已保存 ${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('导出失败，请重试', 'error');
    }
  }, [input.attribution, input.text, prefs.typography.exportFormat, showToast]);

  const handleDownloadZip = useCallback(async () => {
    if (slides.length <= 1) return;
    try {
      const font = resolvedFontRef.current;
      const canvases = slides.map(
        (sl) =>
          renderPosterCanvas(
            { ...input, text: sl.text },
            activeTheme,
            font,
            activeRatio,
            prefs.typography,
            {
              backgroundOverride: resolvedBackground,
              author: prefs.author,
              qrCode: prefs.qrCode,
              qrImage,
              avatarImage,
              photoImage,
              photoMode,
              slideMeta: { index: sl.index, total: sl.total, isCover: sl.isCover },
            },
          ).canvas,
      );
      const hint =
        input.attribution ||
        input.text.replace(/[#>*=\-\n]/g, '').trim().slice(0, 18) ||
        'poster';
      const path = await downloadCanvasesAsZip(
        canvases,
        hint,
        prefs.typography.exportFormat,
      );
      if (!path) return;
      showToast(`已打包导出 ${slides.length} 张组图：${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('批量导出失败，请重试', 'error');
    }
  }, [
    slides,
    input,
    activeTheme,
    activeRatio,
    prefs.typography,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    avatarImage,
    photoImage,
    qrImage,
    photoMode,
    showToast,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      // 画廊打开时由 LookbookModal 独占键盘（Esc / 左右翻页）
      if (lookbookOpen) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleDownload();
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'c'
      ) {
        e.preventDefault();
        void handleCopy();
      } else if (
        !isEditable &&
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        e.preventDefault();
        redo();
      } else if (
        !isEditable &&
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        e.preventDefault();
        undo();
      } else if (!isEditable && slides.length > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIndex((i) => Math.max(0, i - 1));
      } else if (!isEditable && slides.length > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        setSlideIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (
        !isEditable &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const lower = e.key.toLowerCase();
        if (lower === 'g') {
          e.preventDefault();
          setLookbookOpen(true);
        } else if (lower === 'r') {
          e.preventDefault();
          handleRandomInspiration();
        } else if (e.key === '[') {
          e.preventDefault();
          cycleTheme(-1);
        } else if (e.key === ']') {
          e.preventDefault();
          cycleTheme(1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    lookbookOpen,
    handleDownload,
    handleCopy,
    handleRandomInspiration,
    cycleTheme,
    undo,
    redo,
    slides.length,
  ]);

  const handleImportFont = async (file: File) => {
    try {
      const font = await saveCustomFontFile(file);
      setCustomFonts((prev) => [font, ...prev]);
      setPrefs((prev) => ({ ...prev, fontId: font.id }));
      showToast(`已导入本地字体「${font.name}」`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入字体失败', 'error');
    }
  };

  const handleDeleteCustomFont = async (fontId: string) => {
    await deleteCustomFont(fontId);
    setCustomFonts((prev) => prev.filter((f) => f.id !== fontId));
    if (prefs.fontId === fontId) {
      setPrefs((prev) => ({ ...prev, fontId: POSTER_FONTS[0]!.id }));
    }
    showToast('已移除本地字体', 'info');
  };

  const handleUploadQrAndEnable = useCallback(
    async (file: File) => {
      await handleUploadQrImage(file);
      setPrefs((prev) => ({
        ...prev,
        qrCode: { ...prev.qrCode, enabled: true, mode: 'image' },
      }));
    },
    [handleUploadQrImage, setPrefs],
  );

  return (
    <div className="flex h-screen w-full flex-col gap-2 overflow-hidden bg-[#F5F4FA] p-2 text-[#181426] md:gap-2.5 md:p-2.5">
      <StudioHeader
        themeName={activeTheme.name}
        ratioName={activeRatio.name}
        shortcut={nativeStatus?.shortcut ?? ''}
        exportReady={exportReady}
        slideCount={slides.length}
        exportFormat={prefs.typography.exportFormat}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onOpenLookbook={() => setLookbookOpen(true)}
        onRandomInspiration={handleRandomInspiration}
        onCopy={() => void handleCopy()}
        onDownloadZip={() => void handleDownloadZip()}
        onDownload={() => void handleDownload()}
      />

      {nativeStatus && (!nativeStatus.trusted || nativeStatus.shortcutError) && (
        <AccessBanner status={nativeStatus} onChanged={refreshStatus} />
      )}

      <main className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row md:gap-2.5">
        <PosterPreview
          previewUrl={previewUrl}
          pixelWidth={dimensions.width}
          pixelHeight={dimensions.height}
          fontBusy={loadingFontId !== null}
          fontName={loadingFontId ? activeFont.name : previewFontName || activeFont.name}
          truncated={truncated}
          slideIndex={clampedSlideIndex}
          slideTotal={slides.length}
          onPrevSlide={() => setSlideIndex((i) => Math.max(0, i - 1))}
          onNextSlide={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
          onSelectSlide={setSlideIndex}
          onDoubleClickCopy={() => void handleCopy()}
          onSwitchAutoRatio={() =>
            setPrefs((prev) => ({ ...prev, ratioId: 'auto' }))
          }
          onSwitchCarouselMode={() =>
            setPrefs((prev) => ({
              ...prev,
              typography: { ...prev.typography, carouselMode: true },
            }))
          }
          onDropImageFile={(file) => void handleUploadPhoto(file)}
        />

        <ControlPanel
          initialTab={initialTab}
          input={input}
          prefs={prefs}
          fonts={allFonts}
          activeTheme={activeTheme}
          loadingFontId={loadingFontId}
          savedLooks={savedLooks}
          activeLookId={activeLookId}
          avatarDataUrl={avatarDataUrl}
          photoDataUrl={photoDataUrl}
          qrDataUrl={qrDataUrl}
          photoMode={photoMode}
          photoOpenSignal={photoOpenSignal}
          onChangeInput={setInput}
          onChangePrefs={setPrefs}
          onSelectFont={(fontId) =>
            setPrefs((prev) => ({ ...prev, fontId }))
          }
          onImportFont={handleImportFont}
          onDeleteCustomFont={handleDeleteCustomFont}
          onSaveLook={handleSaveLook}
          onImportLookCode={handleImportLookCode}
          onShareLook={(look) => void handleShareLook(look)}
          onApplyLook={handleApplyLook}
          onDeleteLook={handleDeleteLook}
          onAutoHighlight={handleAutoHighlight}
          onPolishText={handlePolishText}
          onResetCraft={handleResetCraft}
          onUploadPhoto={handleUploadPhoto}
          onClearPhoto={handleClearPhoto}
          onChangePhotoMode={handleChangePhotoMode}
          onExtractPaletteFromPhoto={handleExtractPaletteFromPhoto}
          onUploadAvatar={handleUploadAvatar}
          onClearAvatar={handleClearAvatar}
          onUploadQrImage={handleUploadQrAndEnable}
          onClearQrImage={handleClearQrImage}
          onNotify={(msg) => showToast(msg, 'info')}
        />
      </main>

      <LookbookModal
        open={lookbookOpen}
        input={lookbookInput}
        ratio={activeRatio}
        baseTypography={prefs.typography}
        author={prefs.author}
        qrCode={prefs.qrCode}
        qrImage={qrImage}
        avatarImage={avatarImage}
        photoImage={photoImage}
        photoMode={photoMode}
        fonts={allFonts}
        fallbackFont={activeFont}
        onClose={closeLookbook}
        onApplyRecipe={handleApplyRecipe}
        onNotify={showToast}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

function fileNameOf(path: string): string {
  return path.split('/').pop() ?? path;
}
