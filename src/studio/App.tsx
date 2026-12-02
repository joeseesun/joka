/**
 * [INPUT]: depends on react, core renderer/fonts/themes/paginator/imagePalette/goldenSentence/smartPolish, lib storage/customFontsDb/export/aiProviders/aiPrompts/draftHistory, native/bridge (revealNative/grantAccess/setNativeShortcut), hooks useStudioMedia/usePrefsHistory/useSavedLooks/useNativeCapture/useStudioIntegrations/useStudioKeyboard, and components ControlPanel/PosterPreview/LookbookModal/SettingsModal/AiStudioModal/StudioHeader/AccessBanner/Toast
 * [OUTPUT]: exports App, the desktop studio orchestrator: shortcut captures, AI Xiaohongshu carousel studio, multi-slide export, SubCast-style Settings, signed auto-updates, saved looks, and 8-card Lookbook gallery
 * [POS]: top-level studio coordinator inside src/studio/; renders system font preview while remote fonts load, encodes the preview off the main thread (toBlob), and yields the keyboard to active modals
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ExportFormat,
  PosterFont,
  PosterInput,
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
import { resolveActiveEngine } from '../lib/aiProviders';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';
import { PosterPreview } from '../components/PosterPreview';
import {
  ControlPanel,
  type ControlTabId,
} from '../components/ControlPanel';
import { LookbookModal } from '../components/LookbookModal';
import {
  SettingsModal,
  type SettingsTabId,
} from '../components/settings/SettingsModal';
import { AiStudioModal } from '../components/ai/AiStudioModal';
import { Toast, type ToastMessage } from '../components/ui/Toast';
import { StudioHeader } from './StudioHeader';
import { useStudioMedia } from './useStudioMedia';
import { useNativeCapture } from './useNativeCapture';
import { useStudioIntegrations } from './useStudioIntegrations';
import { useStudioKeyboard } from './useStudioKeyboard';
import { usePosterExport } from './usePosterExport';
import { useThemeActions } from './useThemeActions';
import { AccessBanner } from './AccessBanner';
import {
  grantAccess,
  setNativeShortcut,
} from '../native/bridge';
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('ai');
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<AiTaskMode>('writeXhs');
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

  const openSettings = useCallback((tab: SettingsTabId = 'ai') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const openAiStudio = useCallback((mode: AiTaskMode = 'writeXhs') => {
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
    customShortcuts,
    updateCustomShortcuts,
    draftHistory,
    recordDraftSnapshot,
    removeDraftSnapshot,
    appInfo,
    toggleOpenAtLogin,
    updateState,
    checkForUpdate,
    installUpdate,
    relaunchApp,
  } = useStudioIntegrations({
    ready,
    showToast,
    onOpenSettingsFromMenu: openSettings,
  });

  const activeEngine = useMemo(
    () => resolveActiveEngine(nativeSettings, keyState, agents),
    [nativeSettings, keyState, agents],
  );

  const inputRef = useRef(input);
  inputRef.current = input;

  const { nativeStatus, refreshStatus } = useNativeCapture({
    ready,
    setInput,
    onCaptured: () => {
      const prev = inputRef.current;
      if (prev.text.trim() && prev.text !== SAMPLE_POSTER_INPUT.text) {
        void recordDraftSnapshot(prev, '划词替换前备份');
      }
      setSlideIndex(0);
    },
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

  const { handleRandomInspiration, cycleTheme, handleApplyRecipe } = useThemeActions({
    themeId: prefs.themeId,
    setPrefs,
    setActiveLookId,
    showToast,
  });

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
      },
    }));
    showToast('已重置色彩、装饰与质感细节', 'info');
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

  const { handleCopy, handleDownload, handleDownloadZip } = usePosterExport({
    canvasRef,
    resolvedFontRef,
    input,
    slides,
    activeTheme,
    activeRatio,
    prefs,
    resolvedBackground,
    qrImage,
    avatarImage,
    photoImage,
    photoMode,
    showToast,
  });

  useStudioKeyboard({
    modalOpen: lookbookOpen || settingsOpen || aiModalOpen,
    slidesCount: slides.length,
    customShortcuts,
    onUndo: undo,
    onRedo: redo,
    onPrevSlide: () => setSlideIndex((i) => Math.max(0, i - 1)),
    onNextSlide: () => setSlideIndex((i) => Math.min(slides.length - 1, i + 1)),
    onOpenAiStudio: () => openAiStudio('writeXhs'),
    onOpenLookbook: () => setLookbookOpen(true),
    onRandomInspiration: handleRandomInspiration,
    onCycleTheme: cycleTheme,
    onCopy: () => void handleCopy(),
    onDownload: () => void handleDownload(),
    onDownloadZip: () => void handleDownloadZip(),
    onOpenSettings: () => openSettings('ai'),
  });

  const handleApplyAiMarkdown = useCallback(
    (nextMarkdown: string, switchXhsRatio: boolean) => {
      const prevInput = inputRef.current;
      if (prevInput.text.trim() && prevInput.text !== SAMPLE_POSTER_INPUT.text) {
        void recordDraftSnapshot(prevInput, 'AI 改写前备份');
      }
      setInput((prev) => ({ ...prev, text: nextMarkdown }));
      setSlideIndex(0);
      if (switchXhsRatio) {
        setPrefs((prev) => ({
          ...prev,
          ratioId: '3:4',
          typography: { ...prev.typography, carouselMode: true },
        }));
      }
      showToast('已应用 AI 创作内容到画布', 'success', {
        label: '恢复上一版',
        onAction: () => {
          setInput(prevInput);
          setSlideIndex(0);
        },
      });
    },
    [recordDraftSnapshot, setPrefs, showToast],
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

  const hasUpdate =
    updateState.phase === 'available' || updateState.phase === 'ready';

  return (
    <div className="flex h-screen w-full flex-col gap-2 overflow-hidden bg-[#F5F4FA] p-2 text-[#181426] md:gap-2.5 md:p-2.5">
      <StudioHeader
        themeName={activeTheme.name}
        ratioName={activeRatio.name}
        shortcut={nativeStatus?.shortcut ?? ''}
        customShortcuts={customShortcuts}
        exportReady={exportReady}
        slideCount={slides.length}
        exportFormat={prefs.typography.exportFormat}
        canUndo={canUndo}
        canRedo={canRedo}
        hasUpdate={hasUpdate}
        onUndo={undo}
        onRedo={redo}
        onOpenAiStudio={() => openAiStudio('writeXhs')}
        onOpenLookbook={() => setLookbookOpen(true)}
        onRandomInspiration={handleRandomInspiration}
        onOpenSettings={openSettings}
        onCheckUpdate={() => void checkForUpdate(true)}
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
          isCoverSlide={activeSlide.isCover}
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
          draftHistory={draftHistory}
          onOpenAiStudio={openAiStudio}
          onRestoreDraft={handleRestoreDraft}
          onDeleteDraft={(id) => void removeDraftSnapshot(id)}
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
        nativeStatus={nativeStatus}
        onSetGlobalShortcut={handleSetGlobalShortcut}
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
        onRelaunch={relaunchApp}
        onNotify={showToast}
      />

      <AiStudioModal
        open={aiModalOpen}
        initialMode={aiModalMode}
        currentText={input.text}
        activeProvider={activeEngine.provider}
        engineReady={activeEngine.ready}
        engineLabel={activeEngine.label}
        onClose={() => setAiModalOpen(false)}
        onOpenAiSettings={() => {
          setAiModalOpen(false);
          openSettings('ai');
        }}
        onApplyMarkdown={handleApplyAiMarkdown}
        onNotify={showToast}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
