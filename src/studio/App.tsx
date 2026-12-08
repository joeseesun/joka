/**
 * [INPUT]: depends on react, core/fonts/themes/paginator/imagePalette/goldenSentence/smartPolish, lib/storage/customFontsDb/aiProviders/aiPrompts/draftHistory, native/bridge (grantAccess/setNativeShortcut), hooks useStudioMedia/usePrefsHistory/useSavedLooks/useNativeCapture/useStudioIntegrations/useStudioKeyboard/usePosterExport/usePosterRender/useToast/useThemeActions, and components ControlPanel/PosterPreview/LookbookModal/SettingsModal/AiStudioModal/StudioHeader/AccessBanner/Toast
 * [OUTPUT]: exports App, the desktop studio orchestrator: shortcut captures, AI Xiaohongshu carousel studio, multi-slide export, SubCast-style Settings, signed auto-updates, saved looks, and Lookbook gallery
 * [POS]: top-level studio coordinator inside src/studio/, yielding the keyboard to active modals
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ExportFormat,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterThemeId,
} from '../core/types';
import { POSTER_FONTS, resolveSlideFont } from '../core/fonts';
import {
  clearSlideOverrideKeys,
  filterElementsForSlide,
  hasSlideOverride,
  resolveSlidePhotoAssets,
  resolveSlidePhotoConfig,
  resolveSlideTypography,
} from '../core/slideState';
import {
  DEFAULT_TYPOGRAPHY,
  POSTER_THEMES,
  SAMPLE_POSTER_INPUT,
  resolvePosterBackground,
  resolvePosterRatio,
} from '../core/themes';
import { splitTextIntoSlides } from '../core/paginator';
import { autoHighlightGoldenSentence } from '../core/goldenSentence';
import { smartPolishPosterText } from '../core/smartPolish';
import {
  getPrefs,
  getSavedLooks,
  loadDraft,
  mergePrefs,
  saveDraft,
  savePrefs,
} from '../lib/storage';
import { extractRecipeFromPngBlob } from '../lib/pngRecipe';
import { loadHtmlImage } from '../lib/mediaStorage';
import {
  deleteCustomFont,
  hydrateCustomFonts,
  saveCustomFontFile,
} from '../lib/customFontsDb';
import { mergeProviders, resolveActiveEngine } from '../lib/aiProviders';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';
import { PosterPreview } from '../components/PosterPreview';
import { AssetInsertModal, type AssetTabId } from '../components/AssetInsertModal';
import { useCanvasActions } from './useCanvasActions';
import { useSlidePhotoActions } from './useSlidePhotoActions';
import {
  ControlPanel,
  type ControlTabId,
} from '../components/ControlPanel';
import { LookbookModal } from '../components/LookbookModal';
import {
  SettingsModal,
  type SettingsTabId,
} from '../components/settings/SettingsModal';
import { AiStudioModal, type AiQuickLaunchRequest } from '../components/ai/AiStudioModal';
import { Toast } from '../components/ui/Toast';
import { StudioHeader } from './StudioHeader';
import { useStudioMedia } from './useStudioMedia';
import { useNativeCapture } from './useNativeCapture';
import { useStudioIntegrations } from './useStudioIntegrations';
import { useStudioKeyboard } from './useStudioKeyboard';
import { usePosterExport } from './usePosterExport';
import { usePosterRender } from './usePosterRender';
import { useToast } from './useToast';
import { useThemeActions } from './useThemeActions';
import { AccessBanner } from './AccessBanner';
import {
  grantAccess,
  setNativeShortcut,
} from '../native/bridge';
import { useStudioHistory } from './useStudioHistory';
import { useSavedLooks } from './useSavedLooks';
import { useSlideWorkspace } from './useSlideWorkspace';

export default function App() {
  const initialTab: ControlTabId = 'style';

  const [ready, setReady] = useState(false);
  const {
    prefs,
    input,
    setPrefs,
    setInput,
    setStudioState,
    hydrateStudio,
    canUndo,
    canRedo,
    undo,
    redo,
  } = useStudioHistory();
  const [customFonts, setCustomFonts] = useState<PosterFont[]>([]);
  const [lookbookOpen, setLookbookOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('ai');
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<AiTaskMode>('writeXhs');
  const [aiQuickLaunch, setAiQuickLaunch] = useState<AiQuickLaunchRequest | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [albumMode, setAlbumMode] = useState(false);
  const [draggingRatio, setDraggingRatio] = useState(false);
  const [dragElementId, setDragElementId] = useState<string | null>(null);
  const [pastedSelectIds, setPastedSelectIds] = useState<string[]>([]);
  const [assetModalTab, setAssetModalTab] = useState<AssetTabId | null>(null);

  const { toast, showToast, dismissToast, pauseToast, resumeToast } = useToast();

  const allFonts = useMemo(() => [...POSTER_FONTS, ...customFonts], [customFonts]);

  const activeTheme = useMemo(
    () => POSTER_THEMES.find((t) => t.id === prefs.themeId) ?? POSTER_THEMES[0]!,
    [prefs.themeId],
  );

  const activeRatio = useMemo(
    () => resolvePosterRatio(prefs.ratioId, prefs.typography.customSize),
    [prefs.ratioId, prefs.typography.customSize],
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

  const activeFont = useMemo(
    () =>
      resolveSlideFont(
        allFonts,
        prefs.fontId,
        slides.length > 1 ? prefs.slideFontOverrides : undefined,
        clampedSlideIndex,
      ),
    [allFonts, prefs.fontId, prefs.slideFontOverrides, slides.length, clampedSlideIndex],
  );

  const hasSlideFontOverride = Boolean(
    slides.length > 1 &&
      prefs.slideFontOverrides?.[clampedSlideIndex] &&
      prefs.slideFontOverrides[clampedSlideIndex] !== prefs.fontId,
  );

  useEffect(() => {
    if (slideIndex !== clampedSlideIndex) {
      setSlideIndex(clampedSlideIndex);
    }
  }, [slideIndex, clampedSlideIndex]);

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
    triggerPhotoOpenSignal,
    inlineImageUrls,
    inlineImages,
    applyPhotoDataUrl,
    registerInlineImageDataUrl,
    registerInlineImageFile,
    removeInlineImage,
    handleClearPhoto,
    handleChangePhotoMode,
    handleUploadAvatar,
    handleClearAvatar,
    handleUploadQrImage,
    handleClearQrImage,
  } = useStudioMedia(showToast);

  const activeSlideElements = useMemo(
    () => filterElementsForSlide(input.elements, clampedSlideIndex, slides.length),
    [input.elements, clampedSlideIndex, slides.length],
  );

  const activeSlidePhotoConfig = useMemo(
    () => resolveSlidePhotoConfig(input, clampedSlideIndex, photoDataUrl, photoMode),
    [input, clampedSlideIndex, photoDataUrl, photoMode],
  );

  const activeSlidePhotoAssets = useMemo(
    () =>
      resolveSlidePhotoAssets(
        activeSlidePhotoConfig,
        inlineImages,
        inlineImageUrls,
        photoImage,
        photoDataUrl,
      ),
    [activeSlidePhotoConfig, inlineImages, inlineImageUrls, photoImage, photoDataUrl],
  );

  const activeSlideTypography = useMemo(
    () =>
      resolveSlideTypography(
        prefs.typography,
        prefs.slideOverrides,
        clampedSlideIndex,
        slides.length,
        activeSlidePhotoConfig,
      ),
    [
      prefs.typography,
      prefs.slideOverrides,
      clampedSlideIndex,
      slides.length,
      activeSlidePhotoConfig,
    ],
  );

  const hasActiveSlideOverride = useMemo(
    () =>
      slides.length > 1 &&
      (hasSlideFontOverride || hasSlideOverride(prefs.slideOverrides?.[clampedSlideIndex])),
    [slides.length, hasSlideFontOverride, prefs.slideOverrides, clampedSlideIndex],
  );

  const openSettings = useCallback((tab: SettingsTabId = 'ai') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const openAiStudio = useCallback((mode: AiTaskMode = 'writeXhs') => {
    setAiQuickLaunch(null);
    setAiModalMode(mode);
    setAiModalOpen(true);
  }, []);

  const {
    nativeSettings,
    persistNativeSettings,
    keyState,
    refreshKeyState,
    agents,
    agentsChecking,
    refreshAgents,
    localServers,
    localServersChecking,
    refreshLocalServers,
    customShortcuts,
    updateCustomShortcuts,
    draftHistory,
    recordDraftSnapshot,
    removeDraftSnapshot,
    appInfo,
    toggleOpenAtLogin,
    updateState,
    dismissedUpdateKey,
    dismissUpdatePill,
    checkForUpdate,
    installUpdate,
    skipUpdate,
    relaunchApp,
  } = useStudioIntegrations({
    ready,
    showToast,
    onOpenSettingsFromMenu: openSettings,
  });

  const activeEngine = useMemo(
    () => resolveActiveEngine(nativeSettings, keyState, agents, localServers),
    [nativeSettings, keyState, agents, localServers],
  );

  const handleSelectAiEngine = useCallback(
    async (providerId: string, model?: string) => {
      const merged = mergeProviders(nativeSettings.providers, agents, localServers);
      const target = merged[providerId];
      if (!target) return;
      const nextModel = model ?? target.model;
      await persistNativeSettings({
        ...nativeSettings,
        activeProvider: providerId,
        activeModel: nextModel,
        modelChosen: true,
        providers: {
          ...(nativeSettings.providers ?? {}),
          [providerId]: { ...target, model: nextModel },
        },
      });
      showToast(
        nextModel ? `已切换 AI 引擎：${target.name} · ${nextModel}` : `已切换 AI 引擎：${target.name}`,
        'success',
      );
    },
    [nativeSettings, agents, persistNativeSettings, showToast],
  );

  const inputRef = useRef(input);
  inputRef.current = input;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const lastFramedThemeRef = useRef<PosterThemeId>('gallery');
  if (prefs.themeId !== 'pure-canvas') {
    lastFramedThemeRef.current = prefs.themeId;
  }
  const silentRenderCopyRef = useRef<((silentInput: PosterInput) => Promise<boolean>) | null>(
    null,
  );
  const extractSilkRef = useRef<((img: HTMLImageElement | null) => void) | null>(null);
  const addFloatingDataUrlRef = useRef<
    ((dataUrl: string, label?: string) => Promise<string | null>) | null
  >(null);
  const addFloatingFileRef = useRef<((file: File) => void) | null>(null);
  const uploadSlidePhotoRef = useRef<((file: File, mode?: PhotoMode) => Promise<void>) | null>(
    null,
  );
  const applySlidePhotoDataUrlRef = useRef<
    ((dataUrl: string, notifyText?: string, mode?: PhotoMode) => Promise<boolean>) | null
  >(null);
  const pasteCopiedElementsRef = useRef<(() => string[]) | null>(null);
  const copiedElementsCountRef = useRef(0);

  const capturedImageMode: 'floating' | 'hero' | 'backdrop' =
    nativeSettings.capturedImageMode === 'hero' || nativeSettings.capturedImageMode === 'backdrop'
      ? nativeSettings.capturedImageMode
      : 'floating';

  const handleImageFileOrRecipe = useCallback(
    async (file: File) => {
      if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) {
        const recipe = await extractRecipeFromPngBlob(file);
        if (recipe) {
          const prevInput = inputRef.current;
          const prevPrefs = prefsRef.current;
          if (prevInput.text.trim() && prevInput.text !== SAMPLE_POSTER_INPUT.text) {
            void recordDraftSnapshot(prevInput, 'PNG 配方还原前备份');
          }
          setStudioState((prev) => ({
            input: recipe.input,
            prefs: mergePrefs({ ...prev.prefs, ...recipe.prefs }),
          }));
          setSlideIndex(0);
          showToast('已从 Joka 原图瞬间还原文字与全部版式配方', 'success', {
            label: '改为仅作配图',
            onAction: () => {
              setStudioState(() => ({ input: prevInput, prefs: prevPrefs }));
              void uploadSlidePhotoRef.current?.(file);
            },
          });
          return;
        }
      }
      if (capturedImageMode === 'floating' && addFloatingFileRef.current) {
        addFloatingFileRef.current(file);
        return;
      }
      await uploadSlidePhotoRef.current?.(
        file,
        capturedImageMode === 'backdrop' ? 'backdrop' : 'top',
      );
    },
    [
      capturedImageMode,
      recordDraftSnapshot,
      setStudioState,
      showToast,
    ],
  );

  const {
    nativeStatus,
    refreshStatus,
    basket,
    flushBasket,
    clearBasket,
    triggerAreaOCR,
    triggerAreaScreenshot,
  } = useNativeCapture({
    ready,
    capturedImageMode,
    setInput,
    onCaptured: () => {
      const prev = inputRef.current;
      if (prev.text.trim() && prev.text !== SAMPLE_POSTER_INPUT.text) {
        void recordDraftSnapshot(prev, '划词替换前备份');
      }
      setSlideIndex(0);
    },
    onEnableCarousel: () => {
      setPrefs((prev) => ({
        ...prev,
        typography: { ...prev.typography, carouselMode: true },
      }));
    },
    onSetQrUrl: (url) => {
      setInput((prev) => ({ ...prev, sourceUrl: url }));
      setPrefs((prev) => ({
        ...prev,
        qrCode: { ...prev.qrCode, enabled: true, mode: 'text', content: url },
      }));
      showToast('已将该链接设为底栏二维码', 'success');
    },
    onSilentRenderAndCopy: async (silentInput) => {
      if (!silentRenderCopyRef.current) return false;
      return silentRenderCopyRef.current(silentInput);
    },
    onApplyCapturedPhoto: async (dataUrl, notifyText) => {
      if (!applySlidePhotoDataUrlRef.current) return false;
      return applySlidePhotoDataUrlRef.current(dataUrl, notifyText, 'top');
    },
    onApplyBackdropPhoto: async (dataUrl) => {
      if (!applySlidePhotoDataUrlRef.current) return false;
      return applySlidePhotoDataUrlRef.current(dataUrl, undefined, 'backdrop');
    },
    onInsertFloatingImageDataUrl: async (dataUrl, label) => {
      if (!addFloatingDataUrlRef.current) return null;
      return addFloatingDataUrlRef.current(dataUrl, label);
    },
    onRemoveFloatingElement: (id) => {
      setInput((prev) => ({
        ...prev,
        elements: (prev.elements ?? []).filter((el) => el.id !== id),
      }));
    },
    onApplyScreenshotSilkCard: async (dataUrl) => {
      const ok = applySlidePhotoDataUrlRef.current
        ? await applySlidePhotoDataUrlRef.current(dataUrl, undefined, 'top')
        : false;
      if (!ok) {
        showToast('读取区域截图失败，请重试', 'error');
        return;
      }
      try {
        const imgEl = await loadHtmlImage(dataUrl);
        if (imgEl) extractSilkRef.current?.(imgEl);
      } catch {
        // Keep current backdrop if silk extraction fails
      }
      showToast('已将区域截屏装入互补丝绸样机卡，可直接配文导出', 'success');
    },
    onTriggerAiGenerate: (req) => {
      setSettingsOpen(false);
      setLookbookOpen(false);
      setAssetModalTab(null);
      setAiModalMode(req.mode);
      setAiQuickLaunch({
        id: Date.now(),
        mode: req.mode,
        text: req.text,
        fromClipboard: req.fromClipboard,
        truncated: req.truncated,
      });
      setAiModalOpen(true);
    },
    onRegisterInlineImageDataUrl: registerInlineImageDataUrl,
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
      setSavedLooks(loadedLooks);
      hydrateStudio(loadedPrefs, loadedDraft?.input);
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
    if (!ready) return;
    if (!input.text.trim() && !(input.elements && input.elements.length > 0)) return;
    const t = window.setTimeout(() => {
      void saveDraft(input, 'compose-autosave');
    }, 500);
    return () => window.clearTimeout(t);
  }, [input, ready]);

  // Allow Cmd/Ctrl+V image paste OR cross-slide canvas element paste straight onto Studio when not typing
  useEffect(() => {
    if (!ready) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const imgItem = [...(e.clipboardData?.items ?? [])].find((it) =>
        it.type.startsWith('image/'),
      );
      const file = imgItem?.getAsFile();
      if (file) {
        e.preventDefault();
        void handleImageFileOrRecipe(file);
        return;
      }
      if (
        !albumMode &&
        !lookbookOpen &&
        !settingsOpen &&
        !aiModalOpen &&
        assetModalTab === null &&
        copiedElementsCountRef.current > 0 &&
        pasteCopiedElementsRef.current
      ) {
        e.preventDefault();
        const ids = pasteCopiedElementsRef.current();
        if (ids.length > 0) setPastedSelectIds(ids);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    ready,
    albumMode,
    lookbookOpen,
    settingsOpen,
    aiModalOpen,
    assetModalTab,
    handleImageFileOrRecipe,
  ]);

  const {
    canvasRef,
    layoutBlocksRef,
    logicalDimensionsRef,
    resolvedFontRef,
    resolvedFont,
    resolvedFonts,
    interactiveRects,
    loadingFontId,
    previewCanvas,
    previewTick,
    previewFontName,
    exportReady,
    dimensions,
    truncated,
  } = usePosterRender({
    ready,
    input,
    activeSlide,
    activeSlideElements,
    activeTypography: activeSlideTypography,
    activeTheme,
    activeFont,
    fonts: allFonts,
    activeRatio,
    prefs,
    resolvedBackground,
    avatarImage,
    photoImage: activeSlidePhotoAssets.photoImage,
    inlineImages,
    qrImage,
    photoMode: activeSlidePhotoAssets.photoMode,
    fastDebounce: draggingRatio,
    skipElementId: dragElementId,
  });

  const {
    handleRandomInspiration,
    cycleTheme,
    handleApplyRecipe,
    handleExtractPaletteFromPhoto,
    handleExtractSilkFromPhoto,
  } = useThemeActions({
    themeId: prefs.themeId,
    setPrefs,
    setActiveLookId,
    showToast,
  });
  extractSilkRef.current = handleExtractSilkFromPhoto;

  const closeLookbook = useCallback(() => setLookbookOpen(false), []);

  // 画廊输入必须身份稳定：每次 App 渲染新建对象会让 8 张缩略图全部重画
  const lookbookInput = useMemo(
    () => ({ ...input, text: activeSlide.text, elements: activeSlideElements }),
    [input, activeSlide.text, activeSlideElements],
  );

  const handleAutoHighlight = (slideOnly = false) => {
    if (slideOnly && slides.length > 1) {
      const updated = autoHighlightGoldenSentence(activeSlide.text);
      if (updated === activeSlide.text) {
        showToast('当前卡片已有 ==高亮== 或暂无合适短句', 'info');
        return;
      }
      handleEditSlideText(clampedSlideIndex, updated);
      showToast(`已为第 ${clampedSlideIndex + 1} 张智能划出金句`, 'success');
      return;
    }
    const updated = autoHighlightGoldenSentence(input.text);
    if (updated === input.text) {
      showToast('正文中已有 ==高亮== 或暂无合适短句', 'info');
      return;
    }
    setInput((prev) => ({ ...prev, text: updated }));
    showToast('已为你智能划出金句，现在可切换 5 种笔触预览', 'success');
  };

  const handlePolishText = (slideOnly = false) => {
    if (slideOnly && slides.length > 1) {
      const updated = smartPolishPosterText(activeSlide.text);
      if (updated === activeSlide.text) {
        showToast('当前卡片文本排版已很工整，无需润色', 'info');
        return;
      }
      handleEditSlideText(clampedSlideIndex, updated);
      showToast(`已完成第 ${clampedSlideIndex + 1} 张断行合并、标点规整与金句提取`, 'success');
      return;
    }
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
        accentOverride: DEFAULT_TYPOGRAPHY.accentOverride,
        inkOverride: DEFAULT_TYPOGRAPHY.inkOverride,
        decorMarkStyle: DEFAULT_TYPOGRAPHY.decorMarkStyle,
        showDecorMark: DEFAULT_TYPOGRAPHY.showDecorMark,
        lightOverlay: DEFAULT_TYPOGRAPHY.lightOverlay,
        paperTexture: DEFAULT_TYPOGRAPHY.paperTexture,
        cardRadius: DEFAULT_TYPOGRAPHY.cardRadius,
        cardElevation: DEFAULT_TYPOGRAPHY.cardElevation,
        framePresentation: DEFAULT_TYPOGRAPHY.framePresentation,
        paperStack: DEFAULT_TYPOGRAPHY.paperStack,
        bookmarkRibbon: DEFAULT_TYPOGRAPHY.bookmarkRibbon,
        watermarkGlyph: DEFAULT_TYPOGRAPHY.watermarkGlyph,
        sketchStyle: DEFAULT_TYPOGRAPHY.sketchStyle,
        photoFilter: DEFAULT_TYPOGRAPHY.photoFilter,
        photoAspectRatio: DEFAULT_TYPOGRAPHY.photoAspectRatio,
        inlineImageAspectRatio: DEFAULT_TYPOGRAPHY.inlineImageAspectRatio,
        textBox: undefined,
      },
    }));
    showToast('已重置色彩、装饰与质感细节', 'info');
  };

  const {
    handleCopy,
    handleDownload,
    handleDownloadAll,
    handleSmartSliceExport,
    renderSilentAndCopy,
    exportingSingle,
    exportingAll,
  } = usePosterExport({
    canvasRef,
    layoutBlocksRef,
    logicalDimensionsRef,
    resolvedFontRef,
    fonts: allFonts,
    input,
    slides,
    activeSlide,
    activeTheme,
    activeRatio,
    prefs,
    resolvedBackground,
    qrImage,
    avatarImage,
    photoImage,
    photoDataUrl,
    inlineImages,
    inlineImageUrls,
    photoMode,
    showToast,
  });
  silentRenderCopyRef.current = renderSilentAndCopy;

  const restoreLegacyPhoto = useCallback(
    async (dataUrl: string, mode: PhotoMode) => {
      const ok = await applyPhotoDataUrl(dataUrl);
      if (ok && mode !== 'none') {
        handleChangePhotoMode(mode);
      }
      return ok;
    },
    [applyPhotoDataUrl, handleChangePhotoMode],
  );

  const {
    handleSelectAllFonts,
    handleSelectSlideFont,
    handleClearSlideFont,
    handlePatchSlideOverride,
    handleResetSlideOverrides,
    handleApplySlideTypographyToAll,
    handleEditSlideText,
    handleDeleteSlide,
    handleMoveSlide,
    handleAddSlide,
  } = useSlideWorkspace({
    allFonts,
    slides,
    inputRef,
    prefsRef,
    legacyPhotoDataUrl: photoDataUrl,
    legacyPhotoMode: photoMode,
    setInput,
    setPrefs,
    setStudioState,
    onClearLegacyPhoto: handleClearPhoto,
    onRestoreLegacyPhoto: async (url, mode) => {
      await restoreLegacyPhoto(url, mode);
    },
    setSlideIndex,
    showToast,
  });

  const {
    handleUploadSlidePhoto,
    handleApplySlidePhotoDataUrl,
    handleClearSlidePhoto,
    handleDeleteHeroPhoto,
    handleReplaceHeroPhotoFile,
    handleChangeSlidePhotoMode,
    handleChangeSlidePhotoAspectRatio,
    handleChangeSlidePhotoFocal,
    handleChangeSlidePhotoFilter,
    handlePromoteInlineImageToSlidePhoto,
    handleCutoutHeroPhoto,
    handleSyncPhotoToAllSlides,
  } = useSlidePhotoActions({
    inputRef,
    prefsRef,
    slides,
    clampedSlideIndex,
    activeSlidePhotoConfig,
    activePhotoDataUrl: activeSlidePhotoAssets.photoDataUrl,
    activePhotoMode: activeSlidePhotoAssets.photoMode,
    legacyPhotoDataUrl: photoDataUrl,
    legacyPhotoMode: photoMode,
    inlineImageUrls,
    setInput,
    setPrefs,
    onOpenPhotoPanel: triggerPhotoOpenSignal,
    clearLegacyPhoto: handleClearPhoto,
    restoreLegacyPhoto,
    registerInlineImageFile,
    registerInlineImageDataUrl,
    showToast,
  });
  uploadSlidePhotoRef.current = handleUploadSlidePhoto;
  applySlidePhotoDataUrlRef.current = handleApplySlidePhotoDataUrl;

  const {
    handleAddSideBySideFromHero,
    handleDeleteInlineImage,
    handleReplaceInlineImageFile,
    handleAddSideBySideInlineFile,
    handleSwapInlineImages,
    handleSplitInlineRowToStack,
    handlePromoteInlineToHero,
    handleInsertBodyImageFile,
    handleInsertElement,
    handleUpdateElement,
    handleBatchUpdateElements,
    handleBatchDuplicateElements,
    handleBatchDeleteElements,
    handleDuplicateElement,
    handleDuplicateBodyTextToElement,
    handleDuplicateHeroToFloating,
    handleDuplicateInlineToFloating,
    copiedElementsCount,
    handleCopyElements,
    handlePasteCopiedElements,
    handleApplyElementsToAllSlides,
    handleDeleteElement,
    handleReorderElement,
    handleUndoLastDrawing,
    handleClearDrawings,
    handleClearBodyText,
    handleInsertUnsplashImage,
    handleAddFloatingImageDataUrl,
    handleAddFloatingImageFile,
    handleConvertHeroToFloating,
    handleConvertInlineToFloating,
    handleCutoutElement,
    handleCutoutInlineImage,
  } = useCanvasActions({
    inputRef,
    prefsRef,
    slides,
    clampedSlideIndex,
    photoDataUrl: activeSlidePhotoAssets.photoDataUrl,
    photoMode: activeSlidePhotoAssets.photoMode,
    photoAspectRatio: activeSlideTypography.photoAspectRatio,
    inlineImageUrls,
    setInput,
    setPrefs,
    handleEditSlideText,
    handleClearSlidePhoto,
    handleApplySlidePhotoDataUrl,
    handlePromoteInlineImageToSlidePhoto,
    registerInlineImageFile,
    registerInlineImageDataUrl,
    removeInlineImage,
    showToast,
  });
  addFloatingDataUrlRef.current = handleAddFloatingImageDataUrl;
  addFloatingFileRef.current = handleAddFloatingImageFile;
  pasteCopiedElementsRef.current = handlePasteCopiedElements;
  copiedElementsCountRef.current = copiedElementsCount;

  const handleChangeFontScaleScoped = useCallback(
    (scale: number, scope: 'single' | 'all' = slides.length > 1 ? 'single' : 'all') => {
      if (slides.length > 1 && scope === 'single') {
        handlePatchSlideOverride(clampedSlideIndex, { fontScale: scale });
      } else {
        setPrefs((prev) => ({
          ...prev,
          typography: { ...prev.typography, fontScale: scale },
          slideOverrides: clearSlideOverrideKeys(prev.slideOverrides, ['fontScale']),
        }));
      }
    },
    [clampedSlideIndex, handlePatchSlideOverride, setPrefs, slides.length],
  );

  const hasCanvasContent = Boolean(
    input.text.trim() ||
      input.attribution.trim() ||
      input.kicker?.trim() ||
      (input.elements && input.elements.length > 0) ||
      (input.slidePhotos && Object.keys(input.slidePhotos).length > 0) ||
      photoDataUrl,
  );

  const handleClearCanvas = useCallback(() => {
    const curInput = inputRef.current;
    const curPhotoUrl = photoDataUrl;
    const curPhotoMode = photoMode;
    const hasAny = Boolean(
      curInput.text.trim() ||
        curInput.attribution.trim() ||
        curInput.kicker?.trim() ||
        (curInput.elements && curInput.elements.length > 0) ||
        (curInput.slidePhotos && Object.keys(curInput.slidePhotos).length > 0) ||
        curPhotoUrl,
    );
    if (!hasAny) {
      showToast('画布已经是空的', 'info');
      return;
    }
    if (curInput.text.trim() || (curInput.elements && curInput.elements.length > 0)) {
      void recordDraftSnapshot(curInput, '清空画布前备份');
    }
    setStudioState((prev) => ({
      prefs: {
        ...prev.prefs,
        slideFontOverrides: {},
        slideOverrides: {},
        typography: {
          ...prev.prefs.typography,
          textBox: undefined,
        },
      },
      input: {
        text: '',
        attribution: '',
        kicker: '',
        sourceUrl: undefined,
        elements: [],
        slidePhotos: undefined,
      },
    }));
    setSlideIndex(0);
    setAlbumMode(false);
    if (curPhotoUrl) {
      void handleClearPhoto();
    }
    showToast('已清空画布内容（已保留主题与字体）', 'info', {
      label: '撤销',
      onAction: () => {
        undo();
        if (curPhotoUrl) {
          void applyPhotoDataUrl(curPhotoUrl).then((ok) => {
            if (ok && curPhotoMode !== 'none') {
              handleChangePhotoMode(curPhotoMode);
            }
          });
        }
      },
    });
  }, [
    photoDataUrl,
    photoMode,
    recordDraftSnapshot,
    setStudioState,
    handleClearPhoto,
    showToast,
    undo,
    applyPhotoDataUrl,
    handleChangePhotoMode,
  ]);

  useStudioKeyboard({
    modalOpen: lookbookOpen || settingsOpen || aiModalOpen || assetModalTab !== null,
    slidesCount: slides.length,
    customShortcuts,
    onUndo: undo,
    onRedo: redo,
    onClearCanvas: handleClearCanvas,
    onPrevSlide: () => setSlideIndex((i) => Math.max(0, i - 1)),
    onNextSlide: () => setSlideIndex((i) => Math.min(slides.length - 1, i + 1)),
    onSelectSlide: setSlideIndex,
    onOpenAiStudio: () => openAiStudio('writeXhs'),
    onOpenLookbook: () => setLookbookOpen(true),
    onRandomInspiration: handleRandomInspiration,
    onCycleTheme: cycleTheme,
    onToggleAlbumMode: () => setAlbumMode((v) => !v),
    onCopy: () => void handleCopy(),
    onDownload: () => void handleDownload(),
    onDownloadAll: () => void handleDownloadAll(),
    onOpenSettings: () => openSettings('general'),
  });

  const handleApplyAiMarkdown = useCallback(
    (nextMarkdown: string, switchXhsRatio: boolean) => {
      const prevInput = inputRef.current;
      if (prevInput.text.trim() && prevInput.text !== SAMPLE_POSTER_INPUT.text) {
        void recordDraftSnapshot(prevInput, 'AI 改写前备份');
      }
      setStudioState((prev) => ({
        input: { ...prev.input, text: nextMarkdown },
        prefs: switchXhsRatio
          ? {
              ...prev.prefs,
              ratioId: '3:4',
              typography: { ...prev.prefs.typography, carouselMode: true },
            }
          : prev.prefs,
      }));
      setSlideIndex(0);
      showToast('已应用 AI 创作内容到画布', 'success', {
        label: '恢复上一版',
        onAction: () => {
          setInput(prevInput);
          setSlideIndex(0);
        },
      });
    },
    [recordDraftSnapshot, setInput, setStudioState, showToast],
  );

  const handleSetGlobalShortcut = useCallback(
    async (accelerator: string) => {
      const st = await setNativeShortcut(accelerator);
      refreshStatus();
      await persistNativeSettings({
        ...nativeSettings,
        shortcut: st.shortcut,
      });
      showToast('全局划词快捷键已更新', 'success');
    },
    [nativeSettings, persistNativeSettings, refreshStatus, showToast],
  );

  const handleSetAiShortcut = useCallback(
    async (accelerator: string) => {
      await persistNativeSettings(
        {
          ...nativeSettings,
          aiShortcut: accelerator,
        },
        true,
      );
      showToast('AI 一键生卡快捷键已更新', 'success');
    },
    [nativeSettings, persistNativeSettings, showToast],
  );

  const handleRestoreDraft = useCallback(
    (snap: DraftSnapshot) => {
      const cur = inputRef.current;
      if (cur.text.trim() && cur.text !== snap.input.text.trim()) {
        void recordDraftSnapshot(cur, '恢复草稿前备份');
      }
      setInput(snap.input);
      setSlideIndex(0);
      showToast(`已恢复草稿：${snap.title}`, 'info');
    },
    [recordDraftSnapshot, showToast],
  );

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

  const exportDirLabel =
    nativeSettings.exportDir?.trim() || appInfo.defaultExportDir || '系统下载目录';
  const autoSaveToDefault = Boolean(nativeSettings.autoSaveToDefault);

  return (
    <div className="flex h-screen w-full flex-col gap-2 overflow-hidden bg-[#F5F4FA] p-2 text-[#181426] md:gap-2.5 md:p-2.5">
      <StudioHeader
        themeName={activeTheme.name}
        ratioName={activeRatio.name}
        shortcut={nativeStatus?.shortcut ?? ''}
        dockMode={nativeSettings.dockMode ?? 'auto'}
        customShortcuts={customShortcuts}
        exportReady={exportReady}
        exportingSingle={exportingSingle}
        exportingAll={exportingAll}
        slideCount={slides.length}
        exportFormat={prefs.typography.exportFormat}
        canUndo={canUndo}
        canRedo={canRedo}
        basketCount={basket.count}
        onFlushBasket={() => void flushBasket()}
        onClearBasket={() => void clearBasket()}
        onTriggerAreaOCR={() => void triggerAreaOCR()}
        onTriggerAreaScreenshot={() => void triggerAreaScreenshot()}
        updateState={updateState}
        dismissedUpdateKey={dismissedUpdateKey}
        onDismissUpdatePill={dismissUpdatePill}
        onInstallUpdate={installUpdate}
        onRelaunch={relaunchApp}
        onSkipUpdate={skipUpdate}
        onUndo={undo}
        onRedo={redo}
        hasCanvasContent={hasCanvasContent}
        onClearCanvas={handleClearCanvas}
        onOpenAiStudio={() => openAiStudio('writeXhs')}
        onOpenLookbook={() => setLookbookOpen(true)}
        onRandomInspiration={handleRandomInspiration}
        onOpenSettings={openSettings}
        onCheckUpdate={() => void checkForUpdate(true)}
        onCopy={() => void handleCopy()}
        onDownloadAll={() => void handleDownloadAll()}
        onDownload={() => void handleDownload()}
      />

      {nativeStatus && (!nativeStatus.trusted || nativeStatus.shortcutError) && (
        <AccessBanner status={nativeStatus} onChanged={refreshStatus} />
      )}

      <main className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row md:gap-2.5">
        <PosterPreview
          previewCanvas={previewCanvas}
          previewTick={previewTick}
          pixelWidth={dimensions.width}
          pixelHeight={dimensions.height}
          fontBusy={loadingFontId !== null}
          fontName={loadingFontId ? activeFont.name : previewFontName || activeFont.name}
          fonts={resolvedFonts}
          globalFontId={prefs.fontId}
          activeSlideFontId={activeFont.id}
          hasSlideFontOverride={hasSlideFontOverride}
          loadingFontId={loadingFontId}
          truncated={truncated}
          slideIndex={clampedSlideIndex}
          slideTotal={slides.length}
          isCoverSlide={activeSlide.isCover}
          albumMode={albumMode}
          slides={slides}
          input={input}
          activeSlideElements={activeSlideElements}
          activeTypography={activeSlideTypography}
          prefs={prefs}
          activeTheme={activeTheme}
          activeRatio={activeRatio}
          resolvedBackground={resolvedBackground}
          avatarImage={avatarImage}
          photoImage={activeSlidePhotoAssets.photoImage}
          legacyPhotoImage={photoImage}
          legacyPhotoDataUrl={photoDataUrl}
          legacyPhotoMode={photoMode}
          inlineImages={inlineImages}
          inlineImageUrls={inlineImageUrls}
          qrImage={qrImage}
          photoMode={activeSlidePhotoAssets.photoMode}
          onPrevSlide={() => setSlideIndex((i) => Math.max(0, i - 1))}
          onNextSlide={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
          onSelectSlide={setSlideIndex}
          onToggleAlbumMode={() => setAlbumMode((v) => !v)}
          onSelectAllFonts={handleSelectAllFonts}
          onSelectSlideFont={handleSelectSlideFont}
          onClearSlideFont={handleClearSlideFont}
          onChangeFontScale={handleChangeFontScaleScoped}
          onEditSlideText={handleEditSlideText}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
          onAddSlide={handleAddSlide}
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
          onSmartSliceExport={(r) => void handleSmartSliceExport(r)}
          exportingAll={exportingAll}
          interactiveRects={interactiveRects}
          activeFont={resolvedFont}
          onChangePhotoMode={handleChangeSlidePhotoMode}
          onChangePhotoAspectRatio={handleChangeSlidePhotoAspectRatio}
          onChangeInlineImageAspectRatio={(ratio) => {
            if (slides.length > 1) {
              handlePatchSlideOverride(clampedSlideIndex, {
                inlineImageAspectRatio: ratio ?? null,
              });
            } else {
              setPrefs((prev) => ({
                ...prev,
                typography: { ...prev.typography, inlineImageAspectRatio: ratio },
              }));
            }
          }}
          onChangePhotoFocal={handleChangeSlidePhotoFocal}
          onChangeImageRowMode={(mode) => {
            if (slides.length > 1) {
              handlePatchSlideOverride(clampedSlideIndex, { imageRowMode: mode });
            } else {
              setPrefs((prev) => ({
                ...prev,
                typography: { ...prev.typography, imageRowMode: mode },
              }));
            }
          }}
          onDeleteHeroPhoto={handleDeleteHeroPhoto}
          onReplaceHeroPhotoFile={handleReplaceHeroPhotoFile}
          onAddSideBySideFromHero={handleAddSideBySideFromHero}
          onDeleteInlineImage={handleDeleteInlineImage}
          onReplaceInlineImageFile={handleReplaceInlineImageFile}
          onAddSideBySideInlineFile={handleAddSideBySideInlineFile}
          onSwapInlineImages={handleSwapInlineImages}
          onSplitInlineRowToStack={handleSplitInlineRowToStack}
          onPromoteInlineToHero={handlePromoteInlineToHero}
          onInsertBodyImageFile={handleInsertBodyImageFile}
          onUpdateElement={handleUpdateElement}
          onBatchUpdateElements={handleBatchUpdateElements}
          onBatchDuplicateElements={handleBatchDuplicateElements}
          onBatchDeleteElements={handleBatchDeleteElements}
          copiedElementsCount={copiedElementsCount}
          pastedSelectIds={pastedSelectIds}
          onPastedSelectHandled={() => setPastedSelectIds([])}
          onCopyElements={handleCopyElements}
          onPasteElements={handlePasteCopiedElements}
          onApplyElementsToAllSlides={handleApplyElementsToAllSlides}
          onDuplicateElement={handleDuplicateElement}
          onDuplicateBodyTextToElement={handleDuplicateBodyTextToElement}
          onDuplicateHeroToFloating={handleDuplicateHeroToFloating}
          onDuplicateInlineToFloating={handleDuplicateInlineToFloating}
          onDeleteElement={handleDeleteElement}
          onReorderElement={handleReorderElement}
          onInsertElement={handleInsertElement}
          onUndoLastDrawing={handleUndoLastDrawing}
          onClearDrawings={handleClearDrawings}
          onClearBodyText={handleClearBodyText}
          onCutoutHeroPhoto={handleCutoutHeroPhoto}
          onCutoutInlineImage={handleCutoutInlineImage}
          onConvertHeroToFloating={handleConvertHeroToFloating}
          onConvertInlineToFloating={handleConvertInlineToFloating}
          onAddFloatingImageFile={handleAddFloatingImageFile}
          onCutoutElement={handleCutoutElement}
          onChangeTextBox={(next) => {
            if (slides.length > 1) {
              handlePatchSlideOverride(clampedSlideIndex, { textBox: next ?? null });
            } else {
              setPrefs((prev) => ({
                ...prev,
                typography: { ...prev.typography, textBox: next },
              }));
            }
          }}
          onChangeTextAlign={(align) => {
            if (slides.length > 1) {
              handlePatchSlideOverride(clampedSlideIndex, { align });
            } else {
              setPrefs((prev) => ({
                ...prev,
                typography: { ...prev.typography, align },
              }));
            }
          }}
          isPureCanvas={prefs.themeId === 'pure-canvas'}
          hasCanvasContent={hasCanvasContent}
          onClearCanvas={handleClearCanvas}
          modalOpen={lookbookOpen || settingsOpen || aiModalOpen || assetModalTab !== null}
          onTogglePureCanvas={() => {
            if (prefs.themeId === 'pure-canvas') {
              const back = lastFramedThemeRef.current || 'gallery';
              setPrefs((prev) => ({ ...prev, themeId: back }));
            } else {
              lastFramedThemeRef.current = prefs.themeId;
              setPrefs((prev) => ({ ...prev, themeId: 'pure-canvas' }));
            }
          }}
          onDragElementIdChange={setDragElementId}
          onOpenAssetModal={() => setAssetModalTab('arttext')}
          onDraggingRatioChange={setDraggingRatio}
          onDropImageFile={(file) => void handleImageFileOrRecipe(file)}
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
          slideIndex={clampedSlideIndex}
          slideTotal={slides.length}
          activeSlideText={activeSlide.text}
          activeSlideFontId={activeFont.id}
          activeSlideTypography={activeSlideTypography}
          hasActiveSlideOverride={hasActiveSlideOverride}
          avatarDataUrl={avatarDataUrl}
          photoDataUrl={activeSlidePhotoAssets.photoDataUrl}
          qrDataUrl={qrDataUrl}
          photoMode={activeSlidePhotoAssets.photoMode}
          photoOpenSignal={photoOpenSignal}
          inlineImageUrls={inlineImageUrls}
          onChangeInput={setInput}
          onEditSlideText={handleEditSlideText}
          onChangePrefs={setPrefs}
          onSelectFont={handleSelectAllFonts}
          onSelectSlideFont={handleSelectSlideFont}
          onPatchSlideOverride={handlePatchSlideOverride}
          onResetSlideOverrides={handleResetSlideOverrides}
          onApplySlideTypographyToAll={() =>
            handleApplySlideTypographyToAll(activeSlideTypography, activeFont.id)
          }
          onChangeFontScale={handleChangeFontScaleScoped}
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
          onUploadPhoto={handleUploadSlidePhoto}
          onClearPhoto={handleClearSlidePhoto}
          onChangePhotoMode={handleChangeSlidePhotoMode}
          onChangePhotoAspectRatio={handleChangeSlidePhotoAspectRatio}
          onChangePhotoFilter={handleChangeSlidePhotoFilter}
          onSyncPhotoToAllSlides={() => handleSyncPhotoToAllSlides()}
          onExtractPaletteFromPhoto={() =>
            handleExtractPaletteFromPhoto(activeSlidePhotoAssets.photoImage)
          }
          onExtractSilkFromPhoto={() =>
            handleExtractSilkFromPhoto(activeSlidePhotoAssets.photoImage)
          }
          onTriggerAreaOCR={() => void triggerAreaOCR()}
          onTriggerAreaScreenshot={() => void triggerAreaScreenshot()}
          onRegisterInlineImageFile={registerInlineImageFile}
          onPromoteInlineImageToPhoto={async (ref) => {
            await handlePromoteInlineImageToSlidePhoto(ref);
          }}
          onRemoveInlineImage={removeInlineImage}
          onUploadAvatar={handleUploadAvatar}
          onClearAvatar={handleClearAvatar}
          onUploadQrImage={handleUploadQrAndEnable}
          onClearQrImage={handleClearQrImage}
          onNotify={(msg) => showToast(msg, 'info')}
          draftHistory={draftHistory}
          exportDirLabel={exportDirLabel}
          autoSaveToDefault={autoSaveToDefault}
          onToggleAutoSaveToDefault={(enabled) =>
            void persistNativeSettings({
              ...nativeSettings,
              autoSaveToDefault: enabled,
            })
          }
          onOpenExportSettings={() => openSettings('general')}
          onOpenAiStudio={openAiStudio}
          onRestoreDraft={handleRestoreDraft}
          onDeleteDraft={(id) => void removeDraftSnapshot(id)}
        />
      </main>

      <LookbookModal
        open={lookbookOpen}
        input={lookbookInput}
        ratio={activeRatio}
        baseTypography={activeSlideTypography}
        author={prefs.author}
        qrCode={prefs.qrCode}
        qrImage={qrImage}
        avatarImage={avatarImage}
        photoImage={activeSlidePhotoAssets.photoImage}
        inlineImages={inlineImages}
        photoMode={activeSlidePhotoAssets.photoMode}
        fonts={allFonts}
        fallbackFont={activeFont}
        onClose={closeLookbook}
        onApplyRecipe={handleApplyRecipe}
        onNotify={showToast}
      />

      <SettingsModal
        open={settingsOpen}
        tab={settingsTab}
        onChangeTab={setSettingsTab}
        onClose={() => setSettingsOpen(false)}
        nativeSettings={nativeSettings}
        onSaveNativeSettings={persistNativeSettings}
        keyState={keyState}
        onRefreshKeys={async () => {
          await refreshKeyState();
        }}
        agents={agents}
        agentsChecking={agentsChecking}
        onDetectAgents={async () => {
          await refreshAgents();
        }}
        localServers={localServers}
        localServersChecking={localServersChecking}
        onDetectLocalServers={async () => {
          await refreshLocalServers();
        }}
        nativeStatus={nativeStatus}
        onSetGlobalShortcut={handleSetGlobalShortcut}
        onSetAiShortcut={handleSetAiShortcut}
        onGrantAccess={async () => {
          await grantAccess();
          refreshStatus();
        }}
        customShortcuts={customShortcuts}
        onSaveCustomShortcuts={updateCustomShortcuts}
        appInfo={appInfo}
        onToggleOpenAtLogin={toggleOpenAtLogin}
        prefs={prefs}
        onChangeDefaultExportFormat={(fmt: ExportFormat) =>
          setPrefs((prev) => ({
            ...prev,
            typography: { ...prev.typography, exportFormat: fmt },
          }))
        }
        updateState={updateState}
        onCheckUpdate={checkForUpdate}
        onInstallUpdate={installUpdate}
        onSkipUpdate={skipUpdate}
        onRelaunch={relaunchApp}
        onNotify={showToast}
      />

      <AiStudioModal
        open={aiModalOpen}
        initialMode={aiModalMode}
        quickLaunch={aiQuickLaunch}
        currentText={input.text}
        activeProvider={activeEngine.provider}
        engineReady={activeEngine.ready}
        engineLabel={activeEngine.label}
        nativeSettings={nativeSettings}
        agents={agents}
        localServers={localServers}
        keyState={keyState}
        onSelectEngine={(providerId, model) => void handleSelectAiEngine(providerId, model)}
        onClose={() => {
          setAiModalOpen(false);
          setAiQuickLaunch(null);
        }}
        onOpenAiSettings={() => {
          setAiModalOpen(false);
          openSettings('ai');
        }}
        onApplyMarkdown={handleApplyAiMarkdown}
        onNotify={showToast}
      />

      <AssetInsertModal
        open={assetModalTab !== null}
        initialTab={assetModalTab ?? 'sticker'}
        activeTheme={activeTheme}
        onClose={() => setAssetModalTab(null)}
        onInsertElement={handleInsertElement}
        onAddFloatingImageFile={handleAddFloatingImageFile}
        onInsertUnsplashImage={handleInsertUnsplashImage}
        onNotify={showToast}
      />

      <Toast
        toast={toast}
        onDismiss={dismissToast}
        onMouseEnter={pauseToast}
        onMouseLeave={resumeToast}
      />
    </div>
  );
}
