/**
 * [INPUT]: depends on lucide-react icons
 * [OUTPUT]: exports PosterPreview live canvas image preview stage with floating glass HUD dock, slide navigation, drag-and-drop upload, hover double-click copy cue, pulse badge, and social feed preview
 * [POS]: left-pane live poster preview stage inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Brush,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Heart,
  ImagePlus,
  Layers,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Minus,
  MoveVertical,
  Plus,
  Scissors,
  Smartphone,
  Square,
  Type,
} from 'lucide-react';
import type { LayerReorderOp } from '../core/canvasElements';
import type { SliceRatioId } from '../core/smartSlicer';
import type {
  CanvasElement,
  FloatingTextBox,
  InteractiveOverlayRects,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterSlide,
  PosterTheme,
  PosterTypography,
  ResolvedBackground,
  UserPrefs,
} from '../core/types';
import { CanvasDirectOverlay } from './CanvasDirectOverlay';
import { CanvasDrawingLayer } from './CanvasDrawingLayer';
import { CanvasLayersPopover } from './CanvasLayersPopover';
import { QuickFontPopover } from './QuickFontPopover';
import { SlideAlbumView } from './SlideAlbumView';
import { Tooltip } from './ui/Tooltip';
import { IS_MAC } from '../lib/shortcuts';

interface PosterPreviewProps {
  previewCanvas: HTMLCanvasElement | null;
  previewTick: number;
  pixelWidth: number;
  pixelHeight: number;
  fontBusy: boolean;
  fontName: string;
  fonts: PosterFont[];
  globalFontId: string;
  activeSlideFontId: string;
  hasSlideFontOverride: boolean;
  loadingFontId: string | null;
  truncated: boolean;
  slideIndex: number;
  slideTotal: number;
  isCoverSlide?: boolean;
  albumMode: boolean;
  slides: PosterSlide[];
  input: PosterInput;
  activeSlideElements: CanvasElement[];
  activeTypography: PosterTypography;
  prefs: UserPrefs;
  activeTheme: PosterTheme;
  activeRatio: PosterRatio;
  resolvedBackground: ResolvedBackground | null;
  avatarImage: HTMLImageElement | null;
  photoImage: HTMLImageElement | null;
  legacyPhotoImage?: HTMLImageElement | null;
  legacyPhotoDataUrl?: string | null;
  legacyPhotoMode?: PhotoMode;
  inlineImages?: Record<string, HTMLImageElement | null>;
  inlineImageUrls?: Record<string, string>;
  qrImage: HTMLImageElement | null;
  photoMode: PhotoMode;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onSelectSlide: (index: number) => void;
  onToggleAlbumMode: () => void;
  onSelectAllFonts: (fontId: string) => void;
  onSelectSlideFont: (slideIndex: number, fontId: string) => void;
  onClearSlideFont: (slideIndex: number) => void;
  onChangeFontScale: (scale: number, scope?: 'single' | 'all') => void;
  onEditSlideText: (slideIndex: number, nextText: string) => void;
  onDeleteSlide: (slideIndex: number) => void;
  onMoveSlide: (from: number, to: number) => void;
  onAddSlide: () => void;
  onSwitchAutoRatio: () => void;
  onSwitchCarouselMode: () => void;
  onSmartSliceExport?: (ratio: SliceRatioId) => void;
  exportingAll?: boolean;
  interactiveRects?: InteractiveOverlayRects | null;
  activeFont: PosterFont;
  onChangePhotoMode?: (mode: PhotoMode) => void;
  onChangePhotoAspectRatio?: (ratio: number | undefined) => void;
  onChangeInlineImageAspectRatio?: (ratio: number | undefined) => void;
  onChangePhotoFocal?: (fx: number, fy: number) => void;
  onChangeImageRowMode?: (mode: 'adaptive' | 'equal') => void;
  onDeleteHeroPhoto?: () => void;
  onReplaceHeroPhotoFile?: (file: File) => void;
  onAddSideBySideFromHero?: (file: File, side: 'left' | 'right') => void;
  onDeleteInlineImage?: (src: string) => void;
  onReplaceInlineImageFile?: (oldSrc: string, file: File) => void;
  onAddSideBySideInlineFile?: (anchorSrc: string, file: File, side: 'left' | 'right') => void;
  onSwapInlineImages?: (srcA: string, srcB: string) => void;
  onSplitInlineRowToStack?: (rowSrcs: string[]) => void;
  onPromoteInlineToHero?: (src: string) => void;
  onInsertBodyImageFile?: (file: File) => void;
  onUpdateElement?: (id: string, patch: Partial<CanvasElement>) => void;
  onBatchUpdateElements?: (patches: Record<string, Partial<CanvasElement>>) => void;
  onBatchDuplicateElements?: (ids: string[]) => string[];
  onBatchDeleteElements?: (ids: string[]) => void;
  copiedElementsCount?: number;
  pastedSelectIds?: string[];
  onPastedSelectHandled?: () => void;
  onCopyElements?: (ids: string[]) => void;
  onPasteElements?: () => string[];
  onApplyElementsToAllSlides?: (ids: string[]) => void;
  onDuplicateElement?: (id: string) => string | null | void;
  onDuplicateBodyTextToElement?: (opts: {
    fontId?: string;
    fontSize?: number;
    align?: 'left' | 'center' | 'right';
    x?: number;
    y?: number;
    size?: number;
    h?: number;
    hasCustomBox?: boolean;
    bgStyle?: 'none' | 'glass' | 'card' | 'dark';
    inkColor?: string;
  }) => string | null;
  onDuplicateHeroToFloating?: (rect?: {
    x: number;
    y: number;
    size: number;
    aspect: number;
  }) => Promise<string | null>;
  onDuplicateInlineToFloating?: (
    src: string,
    rect?: { x: number; y: number; size: number; aspect: number },
  ) => Promise<string | null>;
  onDeleteElement?: (id: string) => void;
  onReorderElement?: (id: string, op: LayerReorderOp) => void;
  onInsertElement?: (el: CanvasElement) => void;
  onUndoLastDrawing?: () => void;
  onClearDrawings?: () => void;
  onClearBodyText?: () => void;
  onCutoutHeroPhoto?: () => void;
  onCutoutInlineImage?: (src: string) => void;
  onConvertHeroToFloating?: (rect?: {
    x: number;
    y: number;
    size: number;
    aspect: number;
  }) => void;
  onConvertInlineToFloating?: (
    src: string,
    rect?: { x: number; y: number; size: number; aspect: number },
  ) => void;
  onAddFloatingImageFile?: (file: File) => void;
  onCutoutElement?: (id: string) => void;
  onChangeTextBox?: (next: FloatingTextBox | undefined) => void;
  onChangeTextAlign?: (align: PosterTypography['align']) => void;
  isPureCanvas?: boolean;
  onTogglePureCanvas?: () => void;
  hasCanvasContent?: boolean;
  onClearCanvas?: () => void;
  modalOpen?: boolean;
  onDragElementIdChange?: (id: string | null) => void;
  onOpenAssetModal?: () => void;
  onDraggingRatioChange?: (dragging: boolean) => void;
  onDropImageFile: (file: File) => void;
  onDoubleClickCopy: () => void;
}

export function PosterPreview({
  previewCanvas,
  previewTick,
  pixelWidth,
  pixelHeight,
  fontBusy,
  fontName,
  fonts,
  globalFontId,
  activeSlideFontId,
  hasSlideFontOverride,
  loadingFontId,
  truncated,
  slideIndex,
  slideTotal,
  isCoverSlide = false,
  albumMode,
  slides,
  input,
  activeSlideElements,
  activeTypography,
  prefs,
  activeTheme,
  activeRatio,
  resolvedBackground,
  avatarImage,
  photoImage,
  legacyPhotoImage,
  legacyPhotoDataUrl,
  legacyPhotoMode,
  inlineImages,
  inlineImageUrls,
  qrImage,
  photoMode,
  onPrevSlide,
  onNextSlide,
  onSelectSlide,
  onToggleAlbumMode,
  onSelectAllFonts,
  onSelectSlideFont,
  onClearSlideFont,
  onChangeFontScale,
  onEditSlideText,
  onDeleteSlide,
  onMoveSlide,
  onAddSlide,
  onSwitchAutoRatio,
  onSwitchCarouselMode,
  onSmartSliceExport,
  exportingAll = false,
  interactiveRects = null,
  activeFont,
  onChangePhotoMode,
  onChangePhotoAspectRatio,
  onChangeInlineImageAspectRatio,
  onChangePhotoFocal,
  onChangeImageRowMode,
  onDeleteHeroPhoto,
  onReplaceHeroPhotoFile,
  onAddSideBySideFromHero,
  onDeleteInlineImage,
  onReplaceInlineImageFile,
  onAddSideBySideInlineFile,
  onSwapInlineImages,
  onSplitInlineRowToStack,
  onPromoteInlineToHero,
  onInsertBodyImageFile,
  onUpdateElement,
  onBatchUpdateElements,
  onBatchDuplicateElements,
  onBatchDeleteElements,
  copiedElementsCount = 0,
  pastedSelectIds,
  onPastedSelectHandled,
  onCopyElements,
  onPasteElements,
  onApplyElementsToAllSlides,
  onDuplicateElement,
  onDuplicateBodyTextToElement,
  onDuplicateHeroToFloating,
  onDuplicateInlineToFloating,
  onDeleteElement,
  onReorderElement,
  onInsertElement,
  onUndoLastDrawing,
  onClearDrawings,
  onClearBodyText,
  onCutoutHeroPhoto,
  onCutoutInlineImage,
  onConvertHeroToFloating,
  onConvertInlineToFloating,
  onAddFloatingImageFile,
  onCutoutElement,
  onChangeTextBox,
  onChangeTextAlign,
  isPureCanvas = false,
  onTogglePureCanvas,
  hasCanvasContent = false,
  onClearCanvas,
  modalOpen = false,
  onDragElementIdChange,
  onOpenAssetModal,
  onDraggingRatioChange,
  onDropImageFile,
  onDoubleClickCopy,
}: PosterPreviewProps) {
  const [dragging, setDragging] = useState(false);
  const [feedMode, setFeedMode] = useState(false);
  const [editingText, setEditingText] = useState(false);
  const [drawingMode, setDrawingMode] = useState(false);
  const [fontPopoverOpen, setFontPopoverOpen] = useState(false);
  const [layersPopoverOpen, setLayersPopoverOpen] = useState(false);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [autoEditElementId, setAutoEditElementId] = useState<string | null>(null);
  const [slicePopoverOpen, setSlicePopoverOpen] = useState(false);

  const handleInsertFreeText = useCallback(() => {
    if (!onInsertElement) return;
    setEditingText(false);
    setDrawingMode(false);
    const existingTextCount = activeSlideElements.filter(
      (el) => el.kind === 'text' && (!el.textPresetId || el.textPresetId === 'free'),
    ).length;
    const offset = Math.min(0.16, (existingTextCount % 5) * 0.04);
    const id = `el-txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const newEl: CanvasElement = {
      id,
      kind: 'text',
      assetId: 'free',
      textPresetId: 'free',
      textContent: '双击编辑文字',
      label: '文字块',
      svgBody: '',
      viewBox: '0 0 100 40',
      slideIndex,
      x: 0.5,
      y: Number(Math.min(0.84, 0.44 + offset).toFixed(3)),
      size: 0.52,
      aspect: 3,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-ink',
      fontSize: 44,
      fontWeight: 'normal',
      fontItalic: false,
      textAlign: 'left',
      lineHeight: 1.42,
      textBgStyle: 'none',
      layer: 'front',
    };
    onInsertElement(newEl);
    setSelectedElementId(id);
    setAutoEditElementId(id);
  }, [activeSlideElements, onInsertElement, slideIndex]);
  const [copyPulse, setCopyPulse] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomToast, setZoomToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [handPanning, setHandPanning] = useState(false);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const floatingFileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const zoomToastTimerRef = useRef<number | null>(null);
  const handPanRef = useRef<{
    startX: number;
    startY: number;
    origScrollLeft: number;
    origScrollTop: number;
  } | null>(null);

  const MIN_ZOOM = 0.35;
  const MAX_ZOOM = 3;
  const ZOOM_STEPS = [0.35, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

  const flashZoomToast = useCallback((nextZoom: number) => {
    if (zoomToastTimerRef.current) window.clearTimeout(zoomToastTimerRef.current);
    const pct = Math.round(nextZoom * 100);
    setZoomToast(pct === 100 ? '适应窗口 100%' : `${pct}%${nextZoom > 1.02 ? ' · 按住空格拖拽平移' : ''}`);
    zoomToastTimerRef.current = window.setTimeout(() => setZoomToast(null), 1100);
  }, []);

  const applyZoom = useCallback(
    (nextRaw: number, anchorClientX?: number, anchorClientY?: number) => {
      const prev = zoomRef.current;
      const next = Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextRaw)).toFixed(3));
      if (Math.abs(next - prev) < 0.001) return;

      const vp = viewportRef.current;
      let anchorRatioX = 0.5;
      let anchorRatioY = 0.5;
      let offsetX = 0;
      let offsetY = 0;

      if (vp) {
        const rect = vp.getBoundingClientRect();
        offsetX = anchorClientX !== undefined ? anchorClientX - rect.left : rect.width / 2;
        offsetY = anchorClientY !== undefined ? anchorClientY - rect.top : rect.height / 2;
        const totalW = Math.max(1, vp.scrollWidth);
        const totalH = Math.max(1, vp.scrollHeight);
        anchorRatioX = (vp.scrollLeft + offsetX) / totalW;
        anchorRatioY = (vp.scrollTop + offsetY) / totalH;
      }

      zoomRef.current = next;
      setZoom(next);
      flashZoomToast(next);

      if (vp && next > 1) {
        window.requestAnimationFrame(() => {
          const targetLeft = anchorRatioX * vp.scrollWidth - offsetX;
          const targetTop = anchorRatioY * vp.scrollHeight - offsetY;
          vp.scrollLeft = Math.max(0, targetLeft);
          vp.scrollTop = Math.max(0, targetTop);
        });
      }
    },
    [flashZoomToast],
  );

  const zoomIn = useCallback(() => {
    const cur = zoomRef.current;
    const next = ZOOM_STEPS.find((s) => s > cur + 0.03) ?? MAX_ZOOM;
    applyZoom(next);
  }, [applyZoom]);

  const zoomOut = useCallback(() => {
    const cur = zoomRef.current;
    const next = [...ZOOM_STEPS].reverse().find((s) => s < cur - 0.03) ?? MIN_ZOOM;
    applyZoom(next);
  }, [applyZoom]);

  const resetZoom = useCallback(() => {
    applyZoom(1);
  }, [applyZoom]);

  useEffect(() => {
    setEditingText(false);
    setDrawingMode(false);
    setSelectedElementId(null);
  }, [slideIndex, albumMode, feedMode]);

  useEffect(() => {
    if (albumMode || feedMode) {
      setZoom(1);
    }
  }, [albumMode, feedMode]);

  // Observe preview viewport size for exact layout-level fit & razor-sharp zoom
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return;
    const sync = () => {
      const rect = vp.getBoundingClientRect();
      setViewportSize({ w: rect.width, h: rect.height });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [albumMode, feedMode]);

  // Trackpad pinch-to-zoom (WKWebView gesturechange + ctrlKey wheel) & Cmd/Ctrl + wheel zoom
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || albumMode || feedMode) return;
    let gestureBaseZoom = zoomRef.current;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const clampedDelta = Math.max(-80, Math.min(80, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.0085);
      applyZoom(zoomRef.current * factor, e.clientX, e.clientY);
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureBaseZoom = zoomRef.current;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as Event & { scale?: number; clientX?: number; clientY?: number };
      if (typeof ge.scale === 'number' && Number.isFinite(ge.scale) && ge.scale > 0) {
        applyZoom(gestureBaseZoom * ge.scale, ge.clientX, ge.clientY);
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('gesturestart', onGestureStart, { passive: false });
    vp.addEventListener('gesturechange', onGestureChange, { passive: false });
    return () => {
      vp.removeEventListener('wheel', onWheel);
      vp.removeEventListener('gesturestart', onGestureStart);
      vp.removeEventListener('gesturechange', onGestureChange);
    };
  }, [albumMode, applyZoom, feedMode]);

  // Keyboard zoom (Cmd/Ctrl +/-/0), Spacebar hand-pan, and Figma canvas tools (T / D / L / V)
  useEffect(() => {
    if (albumMode || feedMode || modalOpen) return;
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(el?.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || editingText || isEditableTarget(e.target)) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          zoomIn();
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          zoomOut();
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          resetZoom();
          return;
        }
      }
      if (e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (zoomRef.current > 1.01) {
          e.preventDefault();
          setSpaceHeld(true);
        }
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const k = e.key.toLowerCase();
        if (k === 'v' && drawingMode) {
          e.preventDefault();
          setDrawingMode(false);
          return;
        }
        if (k === 't' && !drawingMode && onInsertElement) {
          e.preventDefault();
          handleInsertFreeText();
          return;
        }
        if (k === 'd' && interactiveRects && onInsertElement) {
          e.preventDefault();
          setEditingText(false);
          setDrawingMode((v) => !v);
          return;
        }
        if (k === 'l' && !drawingMode && onReorderElement) {
          e.preventDefault();
          setFontPopoverOpen(false);
          setSlicePopoverOpen(false);
          setLayersPopoverOpen((v) => !v);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
        setHandPanning(false);
        handPanRef.current = null;
      }
    };
    const onBlur = () => {
      setSpaceHeld(false);
      setHandPanning(false);
      handPanRef.current = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    albumMode,
    drawingMode,
    editingText,
    feedMode,
    handleInsertFreeText,
    interactiveRects,
    modalOpen,
    onInsertElement,
    onReorderElement,
    resetZoom,
    zoomIn,
    zoomOut,
  ]);

  useLayoutEffect(() => {
    const dest = stageCanvasRef.current;
    if (!dest || !previewCanvas) return;
    if (dest.width !== previewCanvas.width || dest.height !== previewCanvas.height) {
      dest.width = previewCanvas.width;
      dest.height = previewCanvas.height;
    }
    const ctx = dest.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(previewCanvas, 0, 0);
  }, [previewCanvas, previewTick, feedMode, albumMode]);

  const activeSlideText = slides[slideIndex]?.text ?? input.text;
  const photoNaturalRatio =
    photoImage && photoImage.naturalWidth > 0 && photoImage.naturalHeight > 0
      ? photoImage.naturalWidth / photoImage.naturalHeight
      : undefined;
  const isTallAutoPoster =
    !albumMode &&
    slideTotal === 1 &&
    activeRatio.id === 'auto' &&
    pixelWidth > 0 &&
    pixelHeight > pixelWidth * 1.35;
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (zoomToastTimerRef.current) window.clearTimeout(zoomToastTimerRef.current);
    };
  }, []);

  // Compute exact layout-level fit & zoomed dimensions (keeps canvas Retina-sharp & handles 1:1 crisp)
  const logicalW =
    interactiveRects?.logicalWidth ??
    (previewCanvas ? Math.max(1, previewCanvas.width / Math.max(1, prefs.typography.exportScale)) : activeRatio.width);
  const logicalH =
    interactiveRects?.logicalHeight ??
    (previewCanvas ? Math.max(1, previewCanvas.height / Math.max(1, prefs.typography.exportScale)) : activeRatio.height ?? activeRatio.minHeight);

  const stageDisplaySize = (() => {
    if (viewportSize.w <= 0 || viewportSize.h <= 0 || logicalW <= 0 || logicalH <= 0) {
      return null;
    }
    const availW = Math.max(160, viewportSize.w - 36);
    const availH = Math.max(160, viewportSize.h - 36);
    const fitScale = Math.min(availW / logicalW, availH / logicalH);
    const fitW = Math.max(120, Math.round(logicalW * fitScale));
    const fitH = Math.max(120, Math.round(logicalH * fitScale));
    return {
      width: Math.round(fitW * zoom),
      height: Math.round(fitH * zoom),
    };
  })();

  const handleImgDoubleClick = () => {
    if (!previewCanvas) return;
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    setCopyPulse(true);
    pulseTimerRef.current = window.setTimeout(() => setCopyPulse(false), 520);
    onDoubleClickCopy();
  };

  return (
    <div
      className="joka-stage-bg relative flex h-full min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/85 px-3 pb-3 pt-2.5 shadow-[0_10px_32px_-14px_rgba(45,29,88,0.08)] md:px-4 md:pb-3.5 md:pt-3"
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = [...e.dataTransfer.files].find((f) =>
          f.type.startsWith('image/'),
        );
        if (file) onDropImageFile(file);
      }}
    >
      {dragging && (!interactiveRects || albumMode || feedMode) && (
        <div className="pointer-events-none absolute inset-4 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#7C3AED] bg-white/88 text-[#6D28D9] shadow-xl backdrop-blur-md">
          <ImagePlus size={28} />
          <p className="text-[13px] font-semibold">松开即可将图片嵌入海报</p>
        </div>
      )}

      {/* Top Minimal Stage Bar: Left = Canvas Meta (Size / Font / Frameless), Right = View Modes (Page / Slice / Feed / Album) */}
      <div className="relative z-30 mb-1.5 flex w-full shrink-0 items-center justify-between gap-2 text-[11px] text-[#57506E]">
        <div className="flex min-w-0 items-center gap-1.5">
          {pixelWidth > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-white/75 px-2 py-0.5 font-mono text-[10px] font-medium text-[#6B6482] ring-1 ring-[#E6E3F0]/90 backdrop-blur-md">
              {pixelWidth} × {pixelHeight}
            </span>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLayersPopoverOpen(false);
                setSlicePopoverOpen(false);
                setFontPopoverOpen((v) => !v);
              }}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ring-1 backdrop-blur-md transition ${
                fontPopoverOpen || hasSlideFontOverride
                  ? 'bg-[#F5F0FF] text-[#6D28D9] ring-[#DDD6FE]'
                  : 'bg-white/80 text-[#57506E] ring-[#E6E3F0]/90 hover:bg-white hover:text-[#181426]'
              }`}
            >
              {fontBusy ? (
                <span className="inline-flex items-center gap-1 text-[#7C3AED]">
                  <Loader2 size={10.5} className="animate-spin" />
                  <span>加载中…</span>
                </span>
              ) : (
                <>
                  <span className="max-w-[104px] truncate">
                    {fontName}
                    {hasSlideFontOverride && slideTotal > 1 ? '·单页' : ''}
                  </span>
                  <ChevronDown size={10.5} className="shrink-0 opacity-70" />
                </>
              )}
            </button>
            {fontPopoverOpen && (
              <div className="absolute left-0 top-full z-40 mt-1.5">
                <QuickFontPopover
                  open={fontPopoverOpen}
                  fonts={fonts}
                  globalFontId={globalFontId}
                  activeSlideFontId={activeSlideFontId}
                  slideIndex={slideIndex}
                  slideTotal={slideTotal}
                  hasOverride={hasSlideFontOverride}
                  loadingFontId={loadingFontId}
                  fontScale={activeTypography.fontScale}
                  globalFontScale={prefs.typography.fontScale}
                  onChangeFontScale={onChangeFontScale}
                  onClose={() => setFontPopoverOpen(false)}
                  onSelectAll={onSelectAllFonts}
                  onSelectSingle={onSelectSlideFont}
                  onResetSingle={onClearSlideFont}
                />
              </div>
            )}
          </div>
          {!albumMode && !feedMode && onTogglePureCanvas && (
            <button
              type="button"
              onClick={onTogglePureCanvas}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ring-1 backdrop-blur-md transition ${
                isPureCanvas
                  ? 'bg-[#181426] text-white ring-[#181426]'
                  : 'bg-white/80 text-[#57506E] ring-[#E6E3F0]/90 hover:bg-white hover:text-[#181426]'
              }`}
            >
              <Square size={10} />
              <span>{isPureCanvas ? '无框中' : '纯净画布'}</span>
            </button>
          )}
          {!albumMode && !feedMode && hasCanvasContent && onClearCanvas && (
            <Tooltip
              content="清空画布内容（保留主题与字体，支持 ⌘Z 撤销）"
              shortcut={IS_MAC ? '⇧⌘⌫' : 'Ctrl+Shift+⌫'}
              side="bottom"
            >
              <button
                type="button"
                onClick={onClearCanvas}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/80 px-2.5 py-0.5 font-medium text-[#57506E] ring-1 ring-[#E6E3F0]/90 backdrop-blur-md transition-colors hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200"
              >
                <Eraser size={10} />
                <span>清空</span>
              </button>
            </Tooltip>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {slideTotal > 1 && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#181426] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
              {isCoverSlide && slideIndex === 0
                ? `封面 1/${slideTotal}`
                : `${slideIndex + 1}/${slideTotal}`}
            </span>
          )}
          {!albumMode && isTallAutoPoster && onSmartSliceExport && (
            <div className="relative">
              <button
                type="button"
                disabled={exportingAll}
                onClick={() => {
                  setFontPopoverOpen(false);
                  setLayersPopoverOpen(false);
                  setSlicePopoverOpen((v) => !v);
                }}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ring-1 backdrop-blur-md transition disabled:opacity-50 ${
                  slicePopoverOpen
                    ? 'bg-[#7C3AED] text-white ring-[#7C3AED]'
                    : 'bg-[#F5F0FF] text-[#6D28D9] ring-[#DDD6FE] hover:bg-[#EDE9FE]'
                }`}
              >
                {exportingAll ? (
                  <Loader2 size={10.5} className="animate-spin" />
                ) : (
                  <Scissors size={10.5} />
                )}
                <span>切片</span>
              </button>
              {slicePopoverOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-2xl border border-[#E6E3F0] bg-white/96 p-2 shadow-[0_14px_36px_-10px_rgba(32,20,68,0.22)] backdrop-blur-xl">
                  <p className="px-2 pb-1.5 text-[10.5px] font-semibold text-[#57506E]">
                    零断行智能切分长图
                  </p>
                  {(
                    [
                      { id: '3:4' as SliceRatioId, label: '3:4 小红书卡片' },
                      { id: '4:5' as SliceRatioId, label: '4:5 信息流卡片' },
                      { id: '1:1' as SliceRatioId, label: '1:1 方形图组' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={exportingAll}
                      onClick={() => {
                        setSlicePopoverOpen(false);
                        onSmartSliceExport(opt.id);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[#181426] transition hover:bg-[#F5F0FF] hover:text-[#6D28D9] disabled:opacity-50"
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10px] text-[#8C85A3]">{opt.id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="inline-flex items-center rounded-full bg-white/80 p-0.5 ring-1 ring-[#E6E3F0]/90 backdrop-blur-md">
            {!albumMode && (
              <button
                type="button"
                onClick={() => setFeedMode((f) => !f)}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition ${
                  feedMode
                    ? 'bg-[#181426] text-white'
                    : 'text-[#57506E] hover:text-[#181426]'
                }`}
              >
                <Smartphone size={10.5} />
                <span>{feedMode ? '退出' : '信息流'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleAlbumMode}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition ${
                albumMode
                  ? 'bg-[#181426] text-white'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              <LayoutGrid size={10.5} />
              <span>{albumMode ? '返回画布' : '相册'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {!albumMode && !feedMode && zoomToast && (
          <div className="pointer-events-none absolute left-1/2 top-2 z-40 -translate-x-1/2 rounded-full bg-[#181426]/88 px-3 py-1 font-mono text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
            {zoomToast}
          </div>
        )}

        {!albumMode && slideTotal > 1 && (
          <button
            type="button"
            aria-label="上一张"
            disabled={slideIndex <= 0}
            onClick={onPrevSlide}
            className="absolute left-2 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/90 bg-white/90 text-[#181426] shadow-[0_8px_20px_-6px_rgba(45,29,88,0.18)] backdrop-blur-md transition hover:bg-white hover:ring-1 hover:ring-[#7C3AED]/30 disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
        )}

        {!albumMode && slideTotal > 1 && (
          <button
            type="button"
            aria-label="下一张"
            disabled={slideIndex >= slideTotal - 1}
            onClick={onNextSlide}
            className="absolute right-2 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/90 bg-white/90 text-[#181426] shadow-[0_8px_20px_-6px_rgba(45,29,88,0.18)] backdrop-blur-md transition hover:bg-white hover:ring-1 hover:ring-[#7C3AED]/30 disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
        )}

        {/* Spacebar Hand-Pan Overlay when zoomed in */}
        {!albumMode && !feedMode && spaceHeld && (
          <div
            onPointerDown={(e) => {
              const vp = viewportRef.current;
              if (!vp) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              setHandPanning(true);
              handPanRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origScrollLeft: vp.scrollLeft,
                origScrollTop: vp.scrollTop,
              };
            }}
            onPointerMove={(e) => {
              const pan = handPanRef.current;
              const vp = viewportRef.current;
              if (!pan || !vp) return;
              vp.scrollLeft = pan.origScrollLeft - (e.clientX - pan.startX);
              vp.scrollTop = pan.origScrollTop - (e.clientY - pan.startY);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setHandPanning(false);
              handPanRef.current = null;
            }}
            onPointerCancel={() => {
              setHandPanning(false);
              handPanRef.current = null;
            }}
            className={`absolute inset-0 z-40 ${handPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
          />
        )}

        <div
          ref={viewportRef}
          onMouseDown={(e) => {
            if (e.button !== 1 || albumMode || feedMode) return;
            const vp = viewportRef.current;
            if (!vp) return;
            e.preventDefault();
            const startX = e.clientX;
            const startY = e.clientY;
            const origLeft = vp.scrollLeft;
            const origTop = vp.scrollTop;
            const onMove = (me: MouseEvent) => {
              vp.scrollLeft = origLeft - (me.clientX - startX);
              vp.scrollTop = origTop - (me.clientY - startY);
            };
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          className="relative flex min-h-0 w-full flex-1 overflow-auto"
        >
        {albumMode ? (
          <SlideAlbumView
            slides={slides}
            activeIndex={slideIndex}
            input={input}
            prefs={prefs}
            fonts={fonts}
            activeTheme={activeTheme}
            activeRatio={activeRatio}
            resolvedBackground={resolvedBackground}
            avatarImage={avatarImage}
            photoImage={legacyPhotoImage ?? photoImage}
            photoDataUrl={legacyPhotoDataUrl}
            inlineImages={inlineImages}
            inlineImageUrls={inlineImageUrls}
            qrImage={qrImage}
            photoMode={legacyPhotoMode ?? photoMode}
            onSelectSlide={(idx) => {
              onSelectSlide(idx);
              onToggleAlbumMode();
            }}
            onEditSlideText={onEditSlideText}
            onDeleteSlide={onDeleteSlide}
            onMoveSlide={onMoveSlide}
            onAddSlide={onAddSlide}
          />
        ) : (
          <div className="flex min-h-full min-w-full p-3">
            {previewCanvas ? (
              feedMode ? (
                <div className="m-auto w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_24px_56px_-16px_rgba(45,29,88,0.24)]">
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <span className="h-6 w-6 rounded-full bg-[#7C3AED]" />
                    <span className="text-[12px] font-semibold text-[#181426]">
                      信息流预览
                    </span>
                    <span className="ml-auto rounded-full bg-[#F5F4FA] px-2 py-0.5 text-[10px] font-medium text-[#57506E]">
                      双击复制
                    </span>
                  </div>
                  <div className="bg-[#F8F7FC]">
                    <canvas
                      ref={stageCanvasRef}
                      onDoubleClick={handleImgDoubleClick}
                      className={`mx-auto block max-h-[calc(100vh-310px)] w-full cursor-pointer object-contain transition-transform duration-200 ${
                        copyPulse ? 'scale-[0.98]' : 'scale-100'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-[#57506E]">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Heart size={13} />
                        <span>128</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <MessageCircle size={13} />
                        <span>24</span>
                      </span>
                    </div>
                    <Bookmark size={13} />
                  </div>
                </div>
              ) : (
                <div
                  style={
                    stageDisplaySize
                      ? { width: stageDisplaySize.width, height: stageDisplaySize.height }
                      : undefined
                  }
                  className="group relative m-auto flex shrink-0 items-center justify-center"
                >
                  <canvas
                    ref={stageCanvasRef}
                    onDoubleClick={handleImgDoubleClick}
                    className={`block cursor-pointer rounded-xl object-contain shadow-[0_26px_64px_-18px_rgba(32,20,68,0.28),0_4px_16px_-4px_rgba(32,20,68,0.10)] ring-1 ring-[#181426]/6 transition-transform duration-200 ${
                      stageDisplaySize ? 'h-full w-full' : 'max-h-[calc(100vh-195px)] w-auto max-w-full'
                    } ${copyPulse ? 'scale-[0.985]' : 'scale-100'}`}
                  />
                  {drawingMode && interactiveRects && onInsertElement && (
                    <CanvasDrawingLayer
                      active={drawingMode}
                      logicalWidth={interactiveRects.logicalWidth}
                      logicalHeight={interactiveRects.logicalHeight}
                      accentColor={activeTheme.accent}
                      inkColor={activeTheme.ink}
                      drawingCount={
                        activeSlideElements.filter((el) => el.kind === 'drawing').length
                      }
                      onFinishStroke={onInsertElement}
                      onUndoLastStroke={onUndoLastDrawing}
                      onClearDrawings={onClearDrawings}
                      onExit={() => setDrawingMode(false)}
                    />
                  )}
                  {!drawingMode &&
                    interactiveRects &&
                    onChangePhotoMode &&
                    onChangePhotoAspectRatio &&
                    onChangeInlineImageAspectRatio &&
                    onChangePhotoFocal &&
                    onChangeImageRowMode &&
                    onDeleteHeroPhoto &&
                    onReplaceHeroPhotoFile &&
                    onAddSideBySideFromHero &&
                    onDeleteInlineImage &&
                    onReplaceInlineImageFile &&
                    onAddSideBySideInlineFile &&
                    onSwapInlineImages &&
                    onSplitInlineRowToStack &&
                    onPromoteInlineToHero &&
                    onInsertBodyImageFile &&
                    onUpdateElement &&
                    onDuplicateElement &&
                    onDeleteElement && (
                    <CanvasDirectOverlay
                      rects={interactiveRects}
                      text={activeSlideText}
                      activeTheme={activeTheme}
                      activeFont={activeFont}
                      fonts={fonts}
                      latinFontId={prefs.typography.latinFontId}
                      photoMode={photoMode}
                      hasPhoto={Boolean(photoImage)}
                      photoAspectRatio={activeTypography.photoAspectRatio}
                      inlineImageAspectRatio={activeTypography.inlineImageAspectRatio}
                      photoFocalX={activeTypography.photoFocalX}
                      photoFocalY={activeTypography.photoFocalY}
                      imageRowMode={activeTypography.imageRowMode}
                      textBox={activeTypography.textBox}
                      textAlign={activeTypography.align}
                      photoNaturalRatio={photoNaturalRatio}
                      inlineImages={inlineImages}
                      elements={activeSlideElements}
                      slideTotal={slideTotal}
                      hasCopiedElements={copiedElementsCount > 0}
                      pastedSelectIds={pastedSelectIds}
                      onPastedSelectHandled={onPastedSelectHandled}
                      externalFileDragging={dragging}
                      editingText={editingText}
                      onEditingTextChange={setEditingText}
                      onChangeText={(nextText) => onEditSlideText(slideIndex, nextText)}
                      onChangeTextBox={onChangeTextBox}
                      onChangeTextAlign={onChangeTextAlign}
                      onChangePhotoMode={onChangePhotoMode}
                      onChangePhotoAspectRatio={onChangePhotoAspectRatio}
                      onChangeInlineImageAspectRatio={onChangeInlineImageAspectRatio}
                      onChangePhotoFocal={onChangePhotoFocal}
                      onChangeImageRowMode={onChangeImageRowMode}
                      onDeleteHeroPhoto={onDeleteHeroPhoto}
                      onReplaceHeroPhotoFile={onReplaceHeroPhotoFile}
                      onAddSideBySideFromHero={onAddSideBySideFromHero}
                      onDeleteInlineImage={onDeleteInlineImage}
                      onReplaceInlineImageFile={onReplaceInlineImageFile}
                      onAddSideBySideInlineFile={onAddSideBySideInlineFile}
                      onSwapInlineImages={onSwapInlineImages}
                      onSplitInlineRowToStack={onSplitInlineRowToStack}
                      onPromoteInlineToHero={onPromoteInlineToHero}
                      onInsertBodyImageFile={onInsertBodyImageFile}
                      onUpdateElement={onUpdateElement}
                      onBatchUpdateElements={onBatchUpdateElements}
                      onBatchDuplicateElements={onBatchDuplicateElements}
                      onBatchDeleteElements={onBatchDeleteElements}
                      onCopyElements={onCopyElements}
                      onPasteElements={onPasteElements}
                      onApplyElementsToAllSlides={onApplyElementsToAllSlides}
                      onInsertElement={onInsertElement}
                      onDuplicateElement={onDuplicateElement}
                      onDuplicateBodyTextToElement={onDuplicateBodyTextToElement}
                      onDuplicateHeroToFloating={onDuplicateHeroToFloating}
                      onDuplicateInlineToFloating={onDuplicateInlineToFloating}
                      onDeleteElement={onDeleteElement}
                      onReorderElement={onReorderElement}
                      onClearBodyText={onClearBodyText}
                      selectedElementId={selectedElementId}
                      onSelectElementId={setSelectedElementId}
                      autoEditElementId={autoEditElementId}
                      onAutoEditHandled={() => setAutoEditElementId(null)}
                      onCutoutHeroPhoto={onCutoutHeroPhoto}
                      onCutoutInlineImage={onCutoutInlineImage}
                      onConvertHeroToFloating={onConvertHeroToFloating}
                      onConvertInlineToFloating={onConvertInlineToFloating}
                      onCutoutElement={onCutoutElement}
                      onDragElementIdChange={onDragElementIdChange}
                      onDraggingChange={onDraggingRatioChange}
                      onDoubleClickCopy={handleImgDoubleClick}
                    />
                  )}
                  {!editingText &&
                    !drawingMode &&
                    !photoImage &&
                    !activeSlideText.trim() &&
                    activeSlideElements.length === 0 && (
                      <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center p-6">
                        <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-[#7C3AED]/30 bg-white/75 px-5 py-4 text-center backdrop-blur-md">
                          <span className="text-[12.5px] font-semibold text-[#181426]">
                            空白自由画布
                          </span>
                          <span className="text-[11px] text-[#57506E]">
                            按 <kbd className="rounded bg-[#F5F0FF] px-1 py-0.5 font-mono text-[10px] text-[#6D28D9]">T</kbd> 插文字 · 拖入或粘贴图片 · 底部工具自由创作
                          </span>
                        </div>
                      </div>
                    )}
                  <span
                    className={`pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-[#1B1530]/80 px-2.5 py-0.5 text-[10px] font-medium text-white shadow-sm ring-1 ring-white/15 backdrop-blur-md transition-opacity duration-150 ${
                      copyPulse || editingText ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {activeSlideText.trim() ? '双击复制 · 点文字可直改' : '双击复制'}
                  </span>
                  {copyPulse && (
                    <span className="pointer-events-none absolute z-30 inline-flex items-center gap-1.5 rounded-full bg-[#1B1530]/92 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md">
                      <Check size={13} className="text-[#02CBDA]" />
                      <span>已复制</span>
                    </span>
                  )}
                </div>
              )
            ) : (
              <div className="m-auto flex items-center gap-2 text-sm text-[#57506E]">
                <Loader2 size={16} className="animate-spin text-[#7C3AED]" />
                <span>正在排版渲染…</span>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Optional Overflow Suggestion Strip or Multi-Slide Dots */}
      {!albumMode && truncated && slideTotal === 1 && (
        <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={onSwitchAutoRatio}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EFFBFD] px-2.5 py-0.5 font-medium text-[#0E7490] ring-1 ring-[#A5F3FC] transition hover:bg-[#CFFAFE]"
          >
            <MoveVertical size={11} aria-hidden="true" />
            <span>切至自适应长图</span>
          </button>
          <button
            type="button"
            onClick={onSwitchCarouselMode}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#F5F0FF] px-2.5 py-0.5 font-medium text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EDE9FE]"
          >
            <Layers size={11} aria-hidden="true" />
            <span>拆为多图组图</span>
          </button>
        </div>
      )}

      {!albumMode && slideTotal > 1 && (
        <div className="mt-1.5 flex items-center gap-1.5">
          {Array.from({ length: slideTotal }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`切换到第 ${idx + 1} 张`}
              onClick={() => onSelectSlide(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === slideIndex
                  ? 'w-5 bg-[#7C3AED]'
                  : 'w-1.5 bg-[#C9C3DE] hover:bg-[#9E95BE]'
              }`}
            />
          ))}
        </div>
      )}

      {/* Bottom Spatial Footer: Center = 5-Button Pure Creation Dock, Right = Figma Viewport Zoom Capsule */}
      {!albumMode && !feedMode && (
        <div className="relative mt-2 grid w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <div className="hidden sm:block" />
          {/* Center: Clean Single-Row Creation Dock */}
          <div className="relative flex items-center justify-self-center gap-1 rounded-full border border-white/90 bg-white/90 px-2 py-1 text-[11.5px] text-[#57506E] shadow-[0_10px_28px_-10px_rgba(45,29,88,0.18)] backdrop-blur-xl">
            {layersPopoverOpen && onReorderElement && onUpdateElement && onDeleteElement && (
              <div className="absolute bottom-full left-1/2 z-40 mb-2 -translate-x-1/2">
                <CanvasLayersPopover
                  open={layersPopoverOpen}
                  elements={activeSlideElements}
                  selectedElementId={selectedElementId}
                  hasText={activeSlideText.trim().length > 0}
                  textSnippet={activeSlideText.replace(/[#>*=`\-\n]+/g, ' ').trim().slice(0, 22)}
                  hasPhoto={Boolean(photoImage)}
                  onSelectElement={(id) => setSelectedElementId(id)}
                  onReorderElement={onReorderElement}
                  onToggleElementLayer={(id, nextLayer) =>
                    onUpdateElement(id, { layer: nextLayer })
                  }
                  onToggleElementLock={(id, locked) =>
                    onUpdateElement(id, { locked })
                  }
                  onDeleteElement={onDeleteElement}
                  onClearBodyText={onClearBodyText}
                  onDeleteHeroPhoto={onDeleteHeroPhoto}
                  onClose={() => setLayersPopoverOpen(false)}
                />
              </div>
            )}

            {onInsertElement && (
              <button
                type="button"
                onClick={handleInsertFreeText}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-medium text-[#181426] transition-colors hover:bg-[#F5F0FF] hover:text-[#6D28D9]"
              >
                <Type size={12.5} className="text-[#7C3AED]" />
                <span>文字</span>
              </button>
            )}

            {onAddFloatingImageFile && (
              <>
                <input
                  ref={floatingFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = '';
                    for (const file of files) {
                      if (file.type.startsWith('image/')) {
                        onAddFloatingImageFile(file);
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => floatingFileInputRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-medium text-[#181426] transition-colors hover:bg-[#F5F0FF] hover:text-[#6D28D9]"
                >
                  <ImagePlus size={12.5} className="text-[#7C3AED]" />
                  <span>图片</span>
                </button>
              </>
            )}

            {onOpenAssetModal && (
              <button
                type="button"
                onClick={onOpenAssetModal}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-medium text-[#181426] transition-colors hover:bg-[#F5F0FF] hover:text-[#6D28D9]"
              >
                <Plus size={12.5} className="text-[#7C3AED]" />
                <span>素材</span>
              </button>
            )}

            {interactiveRects && onInsertElement && (
              <button
                type="button"
                onClick={() => {
                  setEditingText(false);
                  setDrawingMode((v) => !v);
                }}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition-colors ${
                  drawingMode
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#181426] hover:bg-[#F5F0FF] hover:text-[#6D28D9]'
                }`}
              >
                <Brush size={12} className={drawingMode ? 'text-white' : 'text-[#7C3AED]'} />
                <span>{drawingMode ? '退出涂鸦' : '涂鸦'}</span>
              </button>
            )}

            {onReorderElement && (
              <>
                <span className="mx-0.5 h-4 w-px bg-[#E6E3F0]" />
                <button
                  type="button"
                  data-joka-layers-trigger="true"
                  onClick={() => {
                    setFontPopoverOpen(false);
                    setSlicePopoverOpen(false);
                    setLayersPopoverOpen((v) => !v);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition-colors ${
                    layersPopoverOpen
                      ? 'bg-[#181426] text-white'
                      : 'text-[#57506E] hover:bg-[#F5F4FA] hover:text-[#181426]'
                  }`}
                >
                  <Layers size={12} />
                  <span>
                    图层
                    {activeSlideElements.length > 0 ? ` ${activeSlideElements.length}` : ''}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Right Corner: Figma-style Independent Viewport Zoom Capsule */}
          <div className="inline-flex shrink-0 items-center justify-self-end rounded-full border border-white/90 bg-white/88 p-0.5 text-[10.5px] text-[#57506E] shadow-[0_8px_22px_-8px_rgba(45,29,88,0.16)] backdrop-blur-xl">
            <button
              type="button"
              aria-label="缩小画布"
              disabled={zoom <= MIN_ZOOM + 0.01}
              onClick={zoomOut}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
            >
              <Minus size={11} />
            </button>
            <button
              type="button"
              aria-label="点击重置为适应窗口 100%"
              onClick={resetZoom}
              className={`min-w-[38px] shrink-0 whitespace-nowrap rounded-full px-1 py-0.5 text-center font-mono text-[10.5px] font-semibold transition-colors hover:bg-[#F5F4FA] ${
                Math.abs(zoom - 1) > 0.02 ? 'text-[#6D28D9]' : 'text-[#57506E]'
              }`}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="放大画布"
              disabled={zoom >= MAX_ZOOM - 0.01}
              onClick={zoomIn}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
            >
              <Plus size={11} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
