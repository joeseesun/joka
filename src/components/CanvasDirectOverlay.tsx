/**
 * [INPUT]: depends on react, lucide-react icons, CanvasElement/InteractiveOverlayRects/PhotoMode/PosterFont from ../core/types, getFontStack from ../core/fonts, aspectSnap helpers from ../core/aspectSnap, CanvasElementLayer from ./CanvasElementLayer
 * [OUTPUT]: exports CanvasDirectOverlay providing direct image focal-point pan, aspect-ratio drag, atomic selection + keyboard delete, contextual toolbar & right-click menu, multi-image row actions, spatial drop zones, sticker/icon/shape manipulation, and in-place Markdown text editing
 * [POS]: unified direct-manipulation overlay mounted over the poster preview image inside PosterPreview.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlignCenter,
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  Bold,
  Check,
  Columns2,
  Copy,
  Heading1,
  Highlighter,
  ImagePlus,
  List,
  ListOrdered,
  Move,
  PenLine,
  RefreshCw,
  RotateCcw,
  Rows2,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  clampAspectRatio,
  formatAspectRatioLabel,
  snapAspectRatio,
} from '../core/aspectSnap';
import type { LayerReorderOp } from '../core/canvasElements';
import { getFontStack } from '../core/fonts';
import type {
  CanvasElement,
  CanvasRect,
  FloatingTextBox,
  FloatingTextBoxBg,
  InteractiveInlineImageRect,
  InteractiveOverlayRects,
  LatinFontId,
  PhotoMode,
  PosterFont,
  PosterTheme,
  PosterTypography,
} from '../core/types';
import { CanvasElementLayer } from './CanvasElementLayer';

export type SpatialDropIntent =
  | { kind: 'replace-hero' }
  | { kind: 'side-hero'; side: 'left' | 'right' }
  | { kind: 'replace-inline'; src: string }
  | { kind: 'side-inline'; src: string; side: 'left' | 'right' }
  | { kind: 'insert-body' };

interface CanvasDirectOverlayProps {
  rects: InteractiveOverlayRects;
  text: string;
  activeTheme: PosterTheme;
  activeFont: PosterFont;
  fonts?: PosterFont[];
  latinFontId?: LatinFontId;
  photoMode: PhotoMode;
  hasPhoto: boolean;
  photoAspectRatio?: number;
  inlineImageAspectRatio?: number;
  photoFocalX?: number;
  photoFocalY?: number;
  imageRowMode?: 'adaptive' | 'equal';
  textBox?: FloatingTextBox;
  textAlign?: PosterTypography['align'];
  photoNaturalRatio?: number;
  inlineImages?: Record<string, HTMLImageElement | null>;
  elements?: CanvasElement[];
  slideTotal?: number;
  hasCopiedElements?: boolean;
  pastedSelectIds?: string[];
  onPastedSelectHandled?: () => void;
  externalFileDragging?: boolean;
  editingText: boolean;
  onEditingTextChange: (editing: boolean) => void;
  onChangeText: (nextText: string) => void;
  onChangeTextBox?: (next: FloatingTextBox | undefined) => void;
  onChangeTextAlign?: (align: PosterTypography['align']) => void;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onChangePhotoAspectRatio: (ratio: number | undefined) => void;
  onChangeInlineImageAspectRatio: (ratio: number | undefined) => void;
  onChangePhotoFocal: (fx: number, fy: number) => void;
  onChangeImageRowMode: (mode: 'adaptive' | 'equal') => void;
  onDeleteHeroPhoto: () => void;
  onReplaceHeroPhotoFile: (file: File) => void;
  onAddSideBySideFromHero: (file: File, side: 'left' | 'right') => void;
  onDeleteInlineImage: (src: string) => void;
  onReplaceInlineImageFile: (oldSrc: string, file: File) => void;
  onAddSideBySideInlineFile: (anchorSrc: string, file: File, side: 'left' | 'right') => void;
  onSwapInlineImages: (srcA: string, srcB: string) => void;
  onSplitInlineRowToStack: (rowSrcs: string[]) => void;
  onPromoteInlineToHero: (src: string) => void;
  onInsertBodyImageFile: (file: File) => void;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>) => void;
  onBatchUpdateElements?: (patches: Record<string, Partial<CanvasElement>>) => void;
  onBatchDuplicateElements?: (ids: string[]) => string[];
  onBatchDeleteElements?: (ids: string[]) => void;
  onCopyElements?: (ids: string[]) => void;
  onPasteElements?: () => string[];
  onApplyElementsToAllSlides?: (ids: string[]) => void;
  onInsertElement?: (el: CanvasElement) => void;
  onDuplicateElement: (id: string) => string | null | void;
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
  onDeleteElement: (id: string) => void;
  onReorderElement?: (id: string, op: LayerReorderOp) => void;
  onClearBodyText?: () => void;
  selectedElementId?: string | null;
  onSelectElementId?: (id: string | null) => void;
  autoEditElementId?: string | null;
  onAutoEditHandled?: () => void;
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
  onCutoutElement?: (id: string) => void;
  onDragElementIdChange?: (id: string | null) => void;
  onDraggingChange?: (dragging: boolean) => void;
  onDoubleClickCopy: () => void;
}

type SelectedImageTarget =
  | { kind: 'hero' }
  | { kind: 'inline'; src: string; rect: InteractiveInlineImageRect }
  | { kind: 'textbox' };

interface ResizeDragState {
  target: 'hero' | 'inline';
  rect: CanvasRect;
  startClientY: number;
  startClientX: number;
  cornerMode: boolean;
  stagePixelHeight: number;
  stagePixelWidth: number;
  naturalRatio?: number;
  previewH: number;
  ratio: number;
  label: string;
  snapped: boolean;
}

interface PanDragState {
  startClientX: number;
  startClientY: number;
  origFx: number;
  origFy: number;
  boxW: number;
  boxH: number;
  moved: boolean;
  liveFx: number;
  liveFy: number;
}

interface ContextMenuState {
  xPct: number;
  yPct: number;
  target: SelectedImageTarget;
}

type TextBoxDragMode = 'move' | 'resize-l' | 'resize-r' | 'resize-t' | 'resize-b' | 'resize-br';

interface ResolvedFloatingBox {
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  bgStyle: FloatingTextBoxBg;
}

interface TextBoxDragState {
  mode: TextBoxDragMode;
  startClientX: number;
  startClientY: number;
  stageW: number;
  stageH: number;
  orig: ResolvedFloatingBox;
  moved: boolean;
  live: ResolvedFloatingBox;
  snapX: boolean;
  snapY: boolean;
}

const TEXT_BOX_BG_CYCLE: Array<{ id: FloatingTextBoxBg; label: string }> = [
  { id: 'none', label: '透明' },
  { id: 'glass', label: '磨砂' },
  { id: 'card', label: '白卡' },
  { id: 'dark', label: '深卡' },
];

const QUICK_RATIO_PILLS: Array<{ id: string; label: string; ratio: number | 'natural' | undefined }> = [
  { id: 'auto', label: '自动', ratio: undefined },
  { id: 'natural', label: '原图', ratio: 'natural' },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
];

const HERO_STYLE_OPTIONS: Array<{ id: PhotoMode; label: string }> = [
  { id: 'top', label: '顶图' },
  { id: 'polaroid', label: '拍立得' },
  { id: 'backdrop', label: '底图' },
  { id: 'cinema-sub', label: '字幕' },
];

export function CanvasDirectOverlay({
  rects,
  text,
  activeTheme,
  activeFont,
  fonts,
  latinFontId,
  photoMode,
  hasPhoto,
  photoAspectRatio,
  inlineImageAspectRatio,
  photoFocalX = 0.5,
  photoFocalY = 0.5,
  imageRowMode = 'adaptive',
  textBox,
  textAlign = 'theme',
  photoNaturalRatio,
  inlineImages,
  elements = [],
  slideTotal = 1,
  hasCopiedElements = false,
  pastedSelectIds,
  onPastedSelectHandled,
  externalFileDragging = false,
  editingText,
  onEditingTextChange,
  onChangeText,
  onChangeTextBox,
  onChangeTextAlign,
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
  onCopyElements,
  onPasteElements,
  onApplyElementsToAllSlides,
  onInsertElement,
  onDuplicateElement,
  onDuplicateBodyTextToElement,
  onDuplicateHeroToFloating,
  onDuplicateInlineToFloating,
  onDeleteElement,
  onReorderElement,
  onClearBodyText,
  selectedElementId: controlledSelectedElementId,
  onSelectElementId,
  autoEditElementId,
  onAutoEditHandled,
  onCutoutHeroPhoto,
  onCutoutInlineImage,
  onConvertHeroToFloating,
  onConvertInlineToFloating,
  onCutoutElement,
  onDragElementIdChange,
  onDraggingChange,
  onDoubleClickCopy,
}: CanvasDirectOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const filePickerRef = useRef<HTMLInputElement | null>(null);
  const filePickerActionRef = useRef<((file: File) => void) | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRatioRef = useRef<{ target: 'hero' | 'inline'; ratio: number } | null>(null);
  const textBoxRafRef = useRef<number | null>(null);
  const pendingTextBoxRef = useRef<FloatingTextBox | null>(null);
  const mainImeComposingRef = useRef(false);

  const [resizeDrag, setResizeDrag] = useState<ResizeDragState | null>(null);
  const [panDrag, setPanDrag] = useState<PanDragState | null>(null);
  const [textBoxDrag, setTextBoxDrag] = useState<TextBoxDragState | null>(null);
  const [selectedImage, setSelectedImage] = useState<SelectedImageTarget | null>(null);
  const [internalSelectedElementId, setInternalSelectedElementId] = useState<string | null>(null);
  const selectedElementId =
    controlledSelectedElementId !== undefined
      ? controlledSelectedElementId
      : internalSelectedElementId;
  const setSelectedElementId = useCallback(
    (id: string | null) => {
      if (onSelectElementId) {
        onSelectElementId(id);
      } else {
        setInternalSelectedElementId(id);
      }
    },
    [onSelectElementId],
  );
  const [selectedTextBox, setSelectedTextBox] = useState(false);
  const [draftText, setDraftText] = useState(text);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [dropZone, setDropZone] = useState<{ intent: SpatialDropIntent; rect: CanvasRect } | null>(
    null,
  );
  const [overlaySize, setOverlaySize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = overlayRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => {
      const box = el.getBoundingClientRect();
      setOverlaySize({ w: box.width, h: box.height });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!externalFileDragging) setDropZone(null);
  }, [externalFileDragging]);

  useEffect(() => {
    if (editingText) {
      setDraftText(text);
      setSelectedImage(null);
      setSelectedElementId(null);
      setSelectedTextBox(false);
      setContextMenu(null);
    }
    // Only snapshot external text when entering edit mode so multi-slide trim never swallows trailing Enter/spaces
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingText]);

  // Clicking ANYWHERE outside the active image / element / text box / toolbar clears selection cleanly
  useEffect(() => {
    if (!selectedImage && !selectedElementId && !selectedTextBox && !contextMenu) return;
    const onGlobalPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-joka-interactive]')) return;
      setSelectedImage(null);
      setSelectedElementId(null);
      setSelectedTextBox(false);
      setContextMenu(null);
    };
    document.addEventListener('pointerdown', onGlobalPointerDown, true);
    return () => document.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }, [contextMenu, selectedElementId, selectedImage, selectedTextBox]);

  // Clear stale selection if the image was removed
  useEffect(() => {
    if (!selectedImage) return;
    if (selectedImage.kind === 'hero' && (!hasPhoto || !rects.photoRect)) {
      setSelectedImage(null);
    } else if (
      selectedImage.kind === 'inline' &&
      !rects.inlineImages.some((it) => it.src === selectedImage.src)
    ) {
      setSelectedImage(null);
    }
  }, [hasPhoto, rects.inlineImages, rects.photoRect, selectedImage]);

  // Capture-phase Figma shortcuts for selected Hero/Inline Image or Main Text Block (zero collision with studio shortcuts!)
  useEffect(() => {
    if ((!selectedImage && !selectedTextBox) || editingText) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSelectedImage(null);
        setSelectedTextBox(false);
        setContextMenu(null);
        return;
      }
      if (e.key === 'Enter' && selectedTextBox) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onEditingTextChange(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (selectedTextBox && onDuplicateBodyTextToElement) {
          const cur = textBox
            ? textBox
            : {
                x: (rects.textRect.x + rects.textRect.w / 2) / Math.max(1, rects.logicalWidth),
                y: (rects.textRect.y + rects.textRect.h / 2) / Math.max(1, rects.logicalHeight),
                w: rects.textRect.w / Math.max(1, rects.logicalWidth),
                h: rects.textRect.h / Math.max(1, rects.logicalHeight),
                bgStyle: 'none' as const,
              };
          const newId = onDuplicateBodyTextToElement({
            fontId: activeFont.id,
            fontSize: rects.effectiveFontSize,
            align: rects.centerAlign ? 'center' : 'left',
            x: cur.x,
            y: cur.y,
            size: cur.w,
            h: cur.h,
            hasCustomBox: Boolean(textBox),
            bgStyle: cur.bgStyle,
            inkColor: rects.inkColor,
          });
          if (newId) {
            setSelectedTextBox(false);
            setSelectedElementId(newId);
          }
        } else if (selectedImage?.kind === 'hero' && onDuplicateHeroToFloating) {
          const p = rects.photoRect;
          const normRect = p
            ? {
                x: (p.x + p.w / 2) / Math.max(1, rects.logicalWidth),
                y: (p.y + p.h / 2) / Math.max(1, rects.logicalHeight),
                size: p.w / Math.max(1, rects.logicalWidth),
                aspect: p.w / Math.max(1, p.h),
              }
            : undefined;
          void onDuplicateHeroToFloating(normRect).then((newId) => {
            if (newId) {
              setSelectedImage(null);
              setSelectedElementId(newId);
            }
          });
        } else if (selectedImage?.kind === 'inline' && onDuplicateInlineToFloating) {
          const r = selectedImage.rect;
          const normRect = {
            x: (r.x + r.w / 2) / Math.max(1, rects.logicalWidth),
            y: (r.y + r.h / 2) / Math.max(1, rects.logicalHeight),
            size: r.w / Math.max(1, rects.logicalWidth),
            aspect: r.w / Math.max(1, r.h),
          };
          void onDuplicateInlineToFloating(selectedImage.src, normRect).then((newId) => {
            if (newId) {
              setSelectedImage(null);
              setSelectedElementId(newId);
            }
          });
        }
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (selectedImage?.kind === 'hero') {
          onDeleteHeroPhoto();
        } else if (selectedImage?.kind === 'inline') {
          onDeleteInlineImage(selectedImage.src);
        } else if (selectedTextBox && onClearBodyText) {
          onClearBodyText();
        }
        setSelectedImage(null);
        setSelectedTextBox(false);
        setContextMenu(null);
        return;
      }
      if (
        selectedTextBox &&
        onChangeTextBox &&
        !activeTheme.isVertical &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const step = e.shiftKey ? 0.03 : 0.008;
        const W = Math.max(1, rects.logicalWidth);
        const H = Math.max(1, rects.logicalHeight);
        const cur = textBox
          ? { ...textBox }
          : {
              x: (rects.textRect.x + rects.textRect.w / 2) / W,
              y: (rects.textRect.y + rects.textRect.h / 2) / H,
              w: Math.max(0.22, Math.min(0.94, rects.textRect.w / W)),
              h: Math.max(0.1, Math.min(0.92, rects.textRect.h / H)),
              scale: 1,
              bgStyle: 'none' as const,
            };
        if (e.key === 'ArrowLeft') cur.x = Math.max(cur.w / 2 + 0.015, cur.x - step);
        if (e.key === 'ArrowRight') cur.x = Math.min(1 - cur.w / 2 - 0.015, cur.x + step);
        if (e.key === 'ArrowUp') cur.y = Math.max(cur.h / 2 + 0.015, cur.y - step);
        if (e.key === 'ArrowDown') cur.y = Math.min(1 - cur.h / 2 - 0.015, cur.y + step);
        onChangeTextBox({
          ...cur,
          x: Number(cur.x.toFixed(4)),
          y: Number(cur.y.toFixed(4)),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeFont.id,
    activeTheme.isVertical,
    editingText,
    onChangeTextBox,
    onClearBodyText,
    onDeleteHeroPhoto,
    onDeleteInlineImage,
    onDuplicateBodyTextToElement,
    onDuplicateHeroToFloating,
    onDuplicateInlineToFloating,
    onEditingTextChange,
    rects.centerAlign,
    rects.effectiveFontSize,
    rects.inkColor,
    rects.logicalHeight,
    rects.logicalWidth,
    rects.photoRect,
    rects.textRect,
    selectedImage,
    selectedTextBox,
    setSelectedElementId,
    textBox,
  ]);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (textBoxRafRef.current) window.cancelAnimationFrame(textBoxRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!editingText) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, [editingText]);

  const openFilePicker = (cb: (file: File) => void) => {
    filePickerActionRef.current = cb;
    filePickerRef.current?.click();
  };

  const flushPendingRatio = useCallback(() => {
    rafRef.current = null;
    const pending = pendingRatioRef.current;
    if (!pending) return;
    pendingRatioRef.current = null;
    if (pending.target === 'hero') {
      onChangePhotoAspectRatio(pending.ratio);
    } else {
      onChangeInlineImageAspectRatio(pending.ratio);
    }
  }, [onChangeInlineImageAspectRatio, onChangePhotoAspectRatio]);

  const scheduleRatioUpdate = useCallback(
    (target: 'hero' | 'inline', ratio: number) => {
      pendingRatioRef.current = { target, ratio };
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushPendingRatio);
      }
    },
    [flushPendingRatio],
  );

  // ---------- Image Aspect-Ratio Drag Handlers ----------
  const startResizeDrag = (
    e: ReactPointerEvent<HTMLDivElement>,
    target: 'hero' | 'inline',
    rect: CanvasRect,
    cornerMode: boolean,
    naturalRatio?: number,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const host = overlayRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;

    setContextMenu(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    const initialRatio = rect.w / Math.max(1, rect.h);
    const snapped = snapAspectRatio(initialRatio, naturalRatio);
    onDraggingChange?.(true);
    setResizeDrag({
      target,
      rect,
      startClientY: e.clientY,
      startClientX: e.clientX,
      cornerMode,
      stagePixelHeight: box.height,
      stagePixelWidth: box.width,
      naturalRatio,
      previewH: rect.h,
      ratio: snapped.ratio,
      label: snapped.label,
      snapped: snapped.snapped,
    });
  };

  const handleResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeDrag) return;
    e.preventDefault();
    e.stopPropagation();
    const dyPx = e.clientY - resizeDrag.startClientY;
    const dyLogical = dyPx * (rects.logicalHeight / Math.max(1, resizeDrag.stagePixelHeight));
    const dxPx = resizeDrag.cornerMode ? e.clientX - resizeDrag.startClientX : 0;
    const dxLogical = dxPx * (rects.logicalWidth / Math.max(1, resizeDrag.stagePixelWidth));

    const effectiveH = resizeDrag.rect.h + dyLogical - dxLogical * 0.35;
    const rawRatio = clampAspectRatio(resizeDrag.rect.w / Math.max(80, effectiveH));
    const snapped = snapAspectRatio(rawRatio, resizeDrag.naturalRatio);
    const previewH = Math.max(
      90,
      Math.min(rects.logicalHeight * 0.64, Math.round(resizeDrag.rect.w / snapped.ratio)),
    );

    setResizeDrag((prev) =>
      prev
        ? {
            ...prev,
            previewH,
            ratio: snapped.ratio,
            label: snapped.label,
            snapped: snapped.snapped,
          }
        : null,
    );
    scheduleRatioUpdate(resizeDrag.target, snapped.ratio);
  };

  const endResizeDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeDrag) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingRatioRef.current = null;
    if (resizeDrag.target === 'hero') {
      onChangePhotoAspectRatio(resizeDrag.ratio);
    } else {
      onChangeInlineImageAspectRatio(resizeDrag.ratio);
    }
    setResizeDrag(null);
    onDraggingChange?.(false);
  };

  // ---------- Hero Photo Focal-Point Pan Handlers ----------
  const startHeroPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const box = e.currentTarget.getBoundingClientRect();
    setContextMenu(null);
    setSelectedElementId(null);
    setSelectedImage({ kind: 'hero' });
    e.currentTarget.setPointerCapture(e.pointerId);
    setPanDrag({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origFx: photoFocalX,
      origFy: photoFocalY,
      boxW: Math.max(1, box.width),
      boxH: Math.max(1, box.height),
      moved: false,
      liveFx: photoFocalX,
      liveFy: photoFocalY,
    });
  };

  const handleHeroPanMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panDrag) return;
    const dx = e.clientX - panDrag.startClientX;
    const dy = e.clientY - panDrag.startClientY;
    if (!panDrag.moved && Math.hypot(dx, dy) <= 4) return;
    if (!panDrag.moved) onDraggingChange?.(true);

    // Dragging down reveals the upper part of the photo (focalY decreases)
    const nextFx = Math.max(0, Math.min(1, panDrag.origFx - dx / (panDrag.boxW * 0.75)));
    const nextFy = Math.max(0, Math.min(1, panDrag.origFy - dy / (panDrag.boxH * 0.75)));
    const roundedX = Number(nextFx.toFixed(3));
    const roundedY = Number(nextFy.toFixed(3));
    setPanDrag((prev) =>
      prev ? { ...prev, moved: true, liveFx: roundedX, liveFy: roundedY } : null,
    );
    onChangePhotoFocal(roundedX, roundedY);
  };

  const endHeroPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panDrag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (panDrag.moved) {
      onDraggingChange?.(false);
    }
    setPanDrag(null);
  };

  // ---------- Spatial External File Drop Zone Resolver ----------
  const resolveSpatialDrop = (
    clientX: number,
    clientY: number,
  ): { intent: SpatialDropIntent; rect: CanvasRect } | null => {
    const host = overlayRef.current;
    if (!host) return null;
    const box = host.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    const lx = ((clientX - box.left) / box.width) * rects.logicalWidth;
    const ly = ((clientY - box.top) / box.height) * rects.logicalHeight;

    // 1. Check inline images first (they sit inside textRect)
    for (const img of rects.inlineImages) {
      if (lx >= img.x && lx <= img.x + img.w && ly >= img.y && ly <= img.y + img.h) {
        const relX = (lx - img.x) / Math.max(1, img.w);
        const canAddSide = (img.rowLength ?? 1) < 4;
        if (canAddSide && relX < 0.26) {
          return { intent: { kind: 'side-inline', src: img.src, side: 'left' }, rect: img };
        }
        if (canAddSide && relX > 0.74) {
          return { intent: { kind: 'side-inline', src: img.src, side: 'right' }, rect: img };
        }
        return { intent: { kind: 'replace-inline', src: img.src }, rect: img };
      }
    }

    // 2. Check hero photo
    if (rects.photoRect) {
      const p = rects.photoRect;
      if (lx >= p.x && lx <= p.x + p.w && ly >= p.y && ly <= p.y + p.h) {
        const relX = (lx - p.x) / Math.max(1, p.w);
        if (relX < 0.25) {
          return { intent: { kind: 'side-hero', side: 'left' }, rect: p };
        }
        if (relX > 0.75) {
          return { intent: { kind: 'side-hero', side: 'right' }, rect: p };
        }
        return { intent: { kind: 'replace-hero' }, rect: p };
      }
    }

    // 3. Default to inserting into poster body (when photo already exists) or hero photo
    if (hasPhoto) {
      return { intent: { kind: 'insert-body' }, rect: rects.textRect };
    }
    return { intent: { kind: 'replace-hero' }, rect: rects.textRect };
  };

  const handleSpatialDragOver = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    setDropZone(resolveSpatialDrop(e.clientX, e.clientY));
  };

  const handleSpatialDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    e.stopPropagation();
    const resolved = dropZone ?? resolveSpatialDrop(e.clientX, e.clientY);
    setDropZone(null);
    if (!resolved) {
      onReplaceHeroPhotoFile(file);
      return;
    }
    const { intent } = resolved;
    if (intent.kind === 'replace-hero') {
      onReplaceHeroPhotoFile(file);
    } else if (intent.kind === 'side-hero') {
      onAddSideBySideFromHero(file, intent.side);
    } else if (intent.kind === 'replace-inline') {
      onReplaceInlineImageFile(intent.src, file);
    } else if (intent.kind === 'side-inline') {
      onAddSideBySideInlineFile(intent.src, file, intent.side);
    } else {
      onInsertBodyImageFile(file);
    }
  };

  // ---------- Context Menu Opener ----------
  const openImageContextMenu = (
    e: ReactMouseEvent<HTMLDivElement>,
    target: SelectedImageTarget,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const host = overlayRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(72, ((e.clientX - box.left) / Math.max(1, box.width)) * 100));
    const yPct = Math.max(8, Math.min(74, ((e.clientY - box.top) / Math.max(1, box.height)) * 100));
    setSelectedImage(target);
    setSelectedElementId(null);
    setContextMenu({ xPct, yPct, target });
  };

  // ---------- Floating Text Box Move & Resize Handlers ----------
  const getCurrentFloatingBox = useCallback((): ResolvedFloatingBox => {
    if (textBox) {
      return {
        x: textBox.x,
        y: textBox.y,
        w: textBox.w,
        h: textBox.h,
        scale: textBox.scale ?? 1,
        bgStyle: textBox.bgStyle ?? 'none',
      };
    }
    const W = Math.max(1, rects.logicalWidth);
    const H = Math.max(1, rects.logicalHeight);
    const w = Math.max(0.22, Math.min(0.94, rects.textRect.w / W));
    const h = Math.max(0.1, Math.min(0.92, rects.textRect.h / H));
    const x = Math.max(0.08, Math.min(0.92, (rects.textRect.x + rects.textRect.w / 2) / W));
    const y = Math.max(0.06, Math.min(0.94, (rects.textRect.y + rects.textRect.h / 2) / H));
    return {
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
      scale: 1,
      bgStyle: 'none',
    };
  }, [rects.logicalHeight, rects.logicalWidth, rects.textRect, textBox]);

  const flushPendingTextBox = useCallback(() => {
    textBoxRafRef.current = null;
    const pending = pendingTextBoxRef.current;
    if (!pending || !onChangeTextBox) return;
    pendingTextBoxRef.current = null;
    onChangeTextBox(pending);
  }, [onChangeTextBox]);

  const scheduleTextBoxUpdate = useCallback(
    (next: FloatingTextBox) => {
      pendingTextBoxRef.current = next;
      if (textBoxRafRef.current === null) {
        textBoxRafRef.current = window.requestAnimationFrame(flushPendingTextBox);
      }
    },
    [flushPendingTextBox],
  );

  const startTextBoxDrag = (e: ReactPointerEvent<HTMLDivElement>, mode: TextBoxDragMode) => {
    if (e.button !== 0 || !onChangeTextBox || activeTheme.isVertical || editingText) return;
    e.stopPropagation();
    if (mode !== 'move') e.preventDefault();
    const host = overlayRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;

    setSelectedImage(null);
    setSelectedElementId(null);
    setContextMenu(null);
    setSelectedTextBox(true);
    e.currentTarget.setPointerCapture(e.pointerId);

    const orig = getCurrentFloatingBox();
    if (mode !== 'move') {
      onDraggingChange?.(true);
    }
    setTextBoxDrag({
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      stageW: box.width,
      stageH: box.height,
      orig,
      moved: mode !== 'move',
      live: { ...orig },
      snapX: false,
      snapY: false,
    });
  };

  const handleTextBoxMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!textBoxDrag) return;
    const dxPx = e.clientX - textBoxDrag.startClientX;
    const dyPx = e.clientY - textBoxDrag.startClientY;
    if (!textBoxDrag.moved && Math.hypot(dxPx, dyPx) <= 5) return;
    e.preventDefault();
    e.stopPropagation();

    if (!textBoxDrag.moved) {
      onDraggingChange?.(true);
    }

    const dxNorm = dxPx / Math.max(1, textBoxDrag.stageW);
    const dyNorm = dyPx / Math.max(1, textBoxDrag.stageH);
    const { orig } = textBoxDrag;
    let { x, y, w, h, scale } = orig;
    let snapX = false;
    let snapY = false;

    if (textBoxDrag.mode === 'move') {
      const halfW = w / 2;
      const halfH = h / 2;
      x = Math.max(halfW + 0.015, Math.min(1 - halfW - 0.015, orig.x + dxNorm));
      y = Math.max(halfH + 0.015, Math.min(1 - halfH - 0.015, orig.y + dyNorm));
      if (Math.abs(x - 0.5) < 0.018) {
        x = 0.5;
        snapX = true;
      }
      if (Math.abs(y - 0.5) < 0.018) {
        y = 0.5;
        snapY = true;
      }
    } else if (textBoxDrag.mode === 'resize-r') {
      const left = orig.x - orig.w / 2;
      w = Math.max(0.22, Math.min(0.94, Math.min(0.985 - left, orig.w + dxNorm)));
      x = left + w / 2;
    } else if (textBoxDrag.mode === 'resize-l') {
      const right = orig.x + orig.w / 2;
      w = Math.max(0.22, Math.min(0.94, Math.min(right - 0.015, orig.w - dxNorm)));
      x = right - w / 2;
    } else if (textBoxDrag.mode === 'resize-b') {
      const top = orig.y - orig.h / 2;
      h = Math.max(0.1, Math.min(0.92, Math.min(0.985 - top, orig.h + dyNorm)));
      y = top + h / 2;
    } else if (textBoxDrag.mode === 'resize-t') {
      const bottom = orig.y + orig.h / 2;
      h = Math.max(0.1, Math.min(0.92, Math.min(bottom - 0.015, orig.h - dyNorm)));
      y = bottom - h / 2;
    } else if (textBoxDrag.mode === 'resize-br') {
      const left = orig.x - orig.w / 2;
      const top = orig.y - orig.h / 2;
      const deltaFactor = 1 + (dxNorm / Math.max(0.15, orig.w) + dyNorm / Math.max(0.1, orig.h)) * 0.5;
      const maxScaleW = Math.min(0.94, 0.985 - left) / orig.w;
      const maxScaleH = Math.min(0.92, 0.985 - top) / orig.h;
      const minScaleW = 0.22 / orig.w;
      const minScaleH = 0.1 / orig.h;
      const factor = Math.max(
        Math.max(0.45, minScaleW, minScaleH),
        Math.min(Math.min(2.4, maxScaleW, maxScaleH), deltaFactor),
      );
      w = orig.w * factor;
      h = orig.h * factor;
      x = left + w / 2;
      y = top + h / 2;
      scale = Math.max(0.45, Math.min(2.4, orig.scale * factor));
    }

    const live: ResolvedFloatingBox = {
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
      scale: Number(scale.toFixed(3)),
      bgStyle: orig.bgStyle,
    };

    setTextBoxDrag((prev) => (prev ? { ...prev, moved: true, live, snapX, snapY } : null));
    scheduleTextBoxUpdate(live);
  };

  const endTextBoxDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!textBoxDrag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (textBoxRafRef.current !== null) {
      window.cancelAnimationFrame(textBoxRafRef.current);
      textBoxRafRef.current = null;
    }
    pendingTextBoxRef.current = null;

    if (textBoxDrag.moved) {
      onChangeTextBox?.(textBoxDrag.live);
      onDraggingChange?.(false);
    } else if (textBoxDrag.mode === 'move') {
      // Pure click without drag
      if (textBox) {
        if (clickTimerRef.current !== null) {
          window.clearTimeout(clickTimerRef.current);
          clickTimerRef.current = null;
          onEditingTextChange(true);
        } else {
          setSelectedTextBox(true);
          clickTimerRef.current = window.setTimeout(() => {
            clickTimerRef.current = null;
          }, 260);
        }
      } else {
        if (clickTimerRef.current !== null) {
          window.clearTimeout(clickTimerRef.current);
          clickTimerRef.current = null;
          onDoubleClickCopy();
        } else {
          clickTimerRef.current = window.setTimeout(() => {
            clickTimerRef.current = null;
            onEditingTextChange(true);
          }, 210);
        }
      }
    }
    setTextBoxDrag(null);
  };

  // ---------- On-Canvas Text Editing ----------
  const handleTextAreaClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedImage(null);
    setSelectedElementId(null);
    setContextMenu(null);
    if (editingText || resizeDrag || panDrag) return;
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
      onDoubleClickCopy();
      return;
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      onEditingTextChange(true);
    }, 210);
  };

  const applyInlineFormat = (mode: 'heading' | 'bold' | 'highlight' | 'bullet' | 'ordered') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const srcText = draftText;
    let next = srcText;
    let nextStart = start;
    let nextEnd = end;

    if (mode === 'bold' || mode === 'highlight') {
      const marker = mode === 'bold' ? '**' : '==';
      if (start === end) {
        next = srcText.slice(0, start) + `${marker}重点文字${marker}` + srcText.slice(end);
        nextStart = start + marker.length;
        nextEnd = nextStart + 4;
      } else {
        const sel = srcText.slice(start, end);
        const wrapped =
          sel.startsWith(marker) && sel.endsWith(marker) && sel.length > marker.length * 2;
        const rep = wrapped ? sel.slice(marker.length, -marker.length) : `${marker}${sel}${marker}`;
        next = srcText.slice(0, start) + rep + srcText.slice(end);
        nextStart = start;
        nextEnd = start + rep.length;
      }
    } else {
      const lineStart = srcText.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineEndIdx = srcText.indexOf('\n', end);
      const lineEnd = lineEndIdx === -1 ? srcText.length : lineEndIdx;
      const lines = srcText.slice(lineStart, lineEnd).split('\n');
      let idx = 1;
      const prefix = mode === 'heading' ? '# ' : mode === 'bullet' ? '- ' : '';
      const updated = lines
        .map((line) => {
          if (!line.trim()) return line;
          if (mode === 'ordered') {
            return /^\d+\.\s+/.test(line) ? line.replace(/^\d+\.\s+/, '') : `${idx++}. ${line}`;
          }
          return line.startsWith(prefix) ? line.slice(prefix.length) : `${prefix}${line}`;
        })
        .join('\n');
      next = srcText.slice(0, lineStart) + updated + srcText.slice(lineEnd);
      nextStart = lineStart;
      nextEnd = lineStart + updated.length;
    }

    setDraftText(next);
    onChangeText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const toPctStyle = (r: CanvasRect) => ({
    left: `${(r.x / Math.max(1, rects.logicalWidth)) * 100}%`,
    top: `${(r.y / Math.max(1, rects.logicalHeight)) * 100}%`,
    width: `${(r.w / Math.max(1, rects.logicalWidth)) * 100}%`,
    height: `${(r.h / Math.max(1, rects.logicalHeight)) * 100}%`,
  });

  const cssScale =
    overlaySize.w > 0 && rects.logicalWidth > 0 ? overlaySize.w / rects.logicalWidth : 0.45;
  const editorFontSize = Math.max(12, Math.min(24, Math.round(rects.effectiveFontSize * cssScale)));
  const editorFontStack = useMemo(
    () => getFontStack(activeFont, latinFontId),
    [activeFont, latinFontId],
  );

  const heroFocalCustomized =
    Math.abs(photoFocalX - 0.5) > 0.02 || Math.abs(photoFocalY - 0.5) > 0.02;
  const isFullBleedPhoto =
    hasPhoto && (photoMode === 'backdrop' || photoMode === 'cinema-sub') && !rects.photoRect;
  const textTopPct = (rects.textRect.y / Math.max(1, rects.logicalHeight)) * 100;
  const toolbarInsideTop = textTopPct < 14;

  // Group inline images by rowGroup so row-level actions know sibling srcs
  const rowSiblingsMap = useMemo(() => {
    const map = new Map<number, InteractiveInlineImageRect[]>();
    for (const img of rects.inlineImages) {
      if (img.rowGroup !== undefined) {
        const list = map.get(img.rowGroup) ?? [];
        list.push(img);
        map.set(img.rowGroup, list);
      }
    }
    return map;
  }, [rects.inlineImages]);

  return (
    <div
      ref={overlayRef}
      onDragOver={handleSpatialDragOver}
      onDrop={handleSpatialDrop}
      className="pointer-events-none absolute inset-0 z-10 select-none"
    >
      {/* Hidden local file input for Replace / + Side-by-Side */}
      <input
        ref={filePickerRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          const fn = filePickerActionRef.current;
          filePickerActionRef.current = null;
          if (file && fn) fn(file);
        }}
      />

      {/* Backdrop click catcher while editing text or context menu open */}
      {(editingText || contextMenu) && (
        <div
          className="pointer-events-auto absolute inset-0 z-20 cursor-default"
          onClick={(e) => {
            e.stopPropagation();
            setContextMenu(null);
            if (editingText) onEditingTextChange(false);
          }}
        />
      )}

      {/* Full-bleed Backdrop / Cinema-Subtle Photo Micro-Control Pill */}
      {!editingText && isFullBleedPhoto && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute left-2.5 top-2.5 z-20 flex items-center gap-1 rounded-full bg-[#181426]/82 px-2 py-1 text-[10px] text-white opacity-0 shadow-md ring-1 ring-white/15 backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100"
        >
          <span className="px-1 font-medium text-white/75">
            {photoMode === 'cinema-sub' ? '字幕底图' : '全幅底图'}
          </span>
          <button
            type="button"
            onClick={() => onChangePhotoMode('top')}
            className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 hover:bg-white/15"
          >
            切顶图
          </button>
          <button
            type="button"
            onClick={() => onChangePhotoMode('polaroid')}
            className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 hover:bg-white/15"
          >
            拍立得
          </button>
          {onConvertHeroToFloating && (
            <button
              type="button"
              onClick={() => onConvertHeroToFloating()}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[#DDD6FE] hover:bg-white/15"
            >
              <Move size={10} />
              <span>转浮动</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openFilePicker(onReplaceHeroPhotoFile)}
            className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 hover:bg-white/15"
          >
            换图
          </button>
          <button
            type="button"
            aria-label="移除底图"
            onClick={onDeleteHeroPhoto}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 size={10} />
            <span>移除</span>
          </button>
        </div>
      )}

      {/* 1. Hero Photo Direct Overlay (Focal Pan + Aspect Resize + Toolbar + Delete) */}
      {!editingText &&
        rects.photoRect &&
        (() => {
          const rect = rects.photoRect;
          const isResizing = resizeDrag?.target === 'hero';
          const isPanning = Boolean(panDrag?.moved);
          const isSelected = selectedImage?.kind === 'hero';
          const displayRect = isResizing ? { ...rect, h: resizeDrag.previewH } : rect;
          const toolbarVisible = (isSelected || false) && !isResizing && !isPanning;

          return (
            <div
              data-joka-interactive="hero"
              style={toPctStyle(displayRect)}
              onPointerDown={startHeroPan}
              onPointerMove={handleHeroPanMove}
              onPointerUp={endHeroPan}
              onPointerCancel={endHeroPan}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onChangePhotoFocal(0.5, 0.5);
              }}
              onContextMenu={(e) => openImageContextMenu(e, { kind: 'hero' })}
              className={`group/img pointer-events-auto absolute z-10 rounded-lg transition-colors ${
                isPanning ? 'cursor-grabbing' : 'cursor-grab'
              } ${
                isResizing
                  ? 'ring-2 ring-dashed ring-[#7C3AED] bg-[#7C3AED]/8'
                  : isSelected
                    ? 'ring-2 ring-[#7C3AED]'
                    : 'ring-1 ring-transparent hover:ring-2 hover:ring-[#7C3AED]/70'
              }`}
            >
              {/* Top Minimal Contextual Toolbar */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-1.5 right-1.5 top-1.5 z-20 flex flex-wrap items-center justify-between gap-1 transition-opacity duration-150 ${
                  isResizing || isPanning
                    ? 'pointer-events-none opacity-0'
                    : toolbarVisible
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/img:opacity-100'
                }`}
              >
                {/* Left: quick ratio presets */}
                <div className="flex items-center gap-0.5 rounded-lg bg-[#181426]/86 p-0.5 text-[10px] text-white shadow-md backdrop-blur-md">
                  {QUICK_RATIO_PILLS.map((pill) => {
                    if (pill.ratio === 'natural' && !photoNaturalRatio) return null;
                    const targetVal =
                      pill.ratio === 'natural'
                        ? Number(clampAspectRatio(photoNaturalRatio!).toFixed(3))
                        : pill.ratio;
                    const active =
                      targetVal === undefined
                        ? photoAspectRatio === undefined
                        : photoAspectRatio !== undefined &&
                          Math.abs(photoAspectRatio - targetVal) <= 0.025;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => onChangePhotoAspectRatio(targetVal)}
                        className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 font-medium transition-colors ${
                          active
                            ? 'bg-[#7C3AED] text-white'
                            : 'text-white/80 hover:bg-white/15 hover:text-white'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                {/* Right: style + side-by-side + replace + reset + delete */}
                <div className="flex items-center gap-0.5 rounded-lg bg-[#181426]/86 p-0.5 text-[10px] text-white shadow-md backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() =>
                      onChangePhotoMode(photoMode === 'polaroid' ? 'top' : 'polaroid')
                    }
                    className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
                  >
                    {photoMode === 'polaroid' ? '顶图' : '拍立得'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openFilePicker((f) => onAddSideBySideFromHero(f, 'right'))
                    }
                    className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
                  >
                    <Columns2 size={10} />
                    <span>并排</span>
                  </button>
                  {onConvertHeroToFloating && (
                    <button
                      type="button"
                      onClick={() => {
                        onConvertHeroToFloating({
                          x: (rect.x + rect.w / 2) / Math.max(1, rects.logicalWidth),
                          y: (rect.y + rect.h / 2) / Math.max(1, rects.logicalHeight),
                          size: rect.w / Math.max(1, rects.logicalWidth),
                          aspect: rect.w / Math.max(1, rect.h),
                        });
                        setSelectedImage(null);
                      }}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[#DDD6FE] hover:bg-white/15 hover:text-white"
                    >
                      <Move size={10} />
                      <span>浮动</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="替换配图"
                    onClick={() => openFilePicker(onReplaceHeroPhotoFile)}
                    className="rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white"
                  >
                    <RefreshCw size={10} />
                  </button>
                  {onCutoutHeroPhoto && (
                    <button
                      type="button"
                      onClick={onCutoutHeroPhoto}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
                    >
                      <Scissors size={10} />
                      <span>抠底</span>
                    </button>
                  )}
                  {(heroFocalCustomized || photoAspectRatio !== undefined) && (
                    <button
                      type="button"
                      aria-label="重置构图与比例"
                      onClick={() => {
                        onChangePhotoFocal(0.5, 0.5);
                        onChangePhotoAspectRatio(undefined);
                      }}
                      className="rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white"
                    >
                      <RotateCcw size={10} />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="删除配图"
                    onClick={() => {
                      onDeleteHeroPhoto();
                      setSelectedImage(null);
                    }}
                    className="rounded-md p-1 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200"
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              </div>

              {/* Live HUD Pill during Aspect Resize or Focal Pan */}
              {(isResizing || isPanning) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full bg-[#181426]/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/20 backdrop-blur-md">
                    {isResizing
                      ? resizeDrag.snapped
                        ? `${resizeDrag.label} · 吸附`
                        : resizeDrag.label
                      : `构图焦点 ${Math.round(panDrag!.liveFx * 100)}% · ${Math.round(panDrag!.liveFy * 100)}%`}
                  </span>
                </div>
              )}

              {/* Bottom Drag Pill */}
              <div
                role="slider"
                aria-label="拖拽调整配图宽高比"
                aria-valuenow={Math.round(
                  (photoAspectRatio ?? rect.w / Math.max(1, rect.h)) * 100,
                )}
                onPointerDown={(e) =>
                  startResizeDrag(e, 'hero', rect, false, photoNaturalRatio)
                }
                onPointerMove={handleResizeMove}
                onPointerUp={endResizeDrag}
                onPointerCancel={endResizeDrag}
                className={`absolute -bottom-2 left-1/2 z-20 flex h-4 w-16 -translate-x-1/2 cursor-ns-resize items-center justify-center transition-opacity duration-150 ${
                  isResizing || isSelected ? 'opacity-100' : 'opacity-0 group-hover/img:opacity-100'
                }`}
              >
                <span className="h-1.5 w-11 rounded-full bg-[#7C3AED] shadow-[0_2px_8px_rgba(124,58,237,0.45)] ring-2 ring-white" />
              </div>

              {/* Bottom-Right Corner Grip */}
              <div
                onPointerDown={(e) =>
                  startResizeDrag(e, 'hero', rect, true, photoNaturalRatio)
                }
                onPointerMove={handleResizeMove}
                onPointerUp={endResizeDrag}
                onPointerCancel={endResizeDrag}
                className={`absolute -bottom-1.5 -right-1.5 z-20 h-3.5 w-3.5 cursor-nwse-resize rounded-full bg-[#7C3AED] shadow-md ring-2 ring-white transition-opacity duration-150 ${
                  isResizing || isSelected ? 'opacity-100' : 'opacity-0 group-hover/img:opacity-100'
                }`}
              />
            </div>
          );
        })()}

      {/* 2. Inline Images (Single & 2-4 Side-by-Side Adaptive Row Cells) */}
      {!editingText &&
        rects.inlineImages.map((imgRect) => {
          const el = inlineImages?.[imgRect.src];
          const natRatio =
            el && el.naturalWidth > 0 && el.naturalHeight > 0
              ? el.naturalWidth / el.naturalHeight
              : undefined;
          const isRow = imgRect.rowGroup !== undefined && (imgRect.rowLength ?? 1) > 1;
          const siblings =
            imgRect.rowGroup !== undefined ? (rowSiblingsMap.get(imgRect.rowGroup) ?? []) : [];
          const rowIndex = imgRect.rowIndex ?? 0;
          const isSelected =
            selectedImage?.kind === 'inline' && selectedImage.src === imgRect.src;
          const isResizing = resizeDrag?.target === 'inline';
          const resizeBaseRect = isRow && imgRect.rowRect ? imgRect.rowRect : imgRect;
          const displayRect =
            isResizing && (!isRow || rowIndex === 0)
              ? { ...imgRect, h: resizeDrag.previewH }
              : imgRect;

          return (
            <div
              key={`inline-${imgRect.index}-${imgRect.src}`}
              data-joka-interactive="inline"
              style={toPctStyle(displayRect)}
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
                setSelectedElementId(null);
                setSelectedImage({ kind: 'inline', src: imgRect.src, rect: imgRect });
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              onContextMenu={(e) =>
                openImageContextMenu(e, { kind: 'inline', src: imgRect.src, rect: imgRect })
              }
              className={`group/img pointer-events-auto absolute z-10 rounded-lg transition-colors ${
                isResizing
                  ? 'ring-2 ring-dashed ring-[#7C3AED] bg-[#7C3AED]/8'
                  : isSelected
                    ? 'ring-2 ring-[#7C3AED]'
                    : 'ring-1 ring-transparent hover:ring-2 hover:ring-[#7C3AED]/70'
              }`}
            >
              {/* Inline Image Floating Toolbar */}
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-1 right-1 top-1 z-20 flex flex-wrap items-center justify-between gap-1 transition-opacity duration-150 ${
                  isResizing
                    ? 'pointer-events-none opacity-0'
                    : isSelected
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/img:opacity-100'
                }`}
              >
                {isRow ? (
                  <div className="flex items-center gap-0.5 rounded-lg bg-[#181426]/88 p-0.5 text-[10px] text-white shadow-md backdrop-blur-md">
                    {rowIndex > 0 && siblings[rowIndex - 1] && (
                      <button
                        type="button"
                        aria-label="向左移动"
                        onClick={() =>
                          onSwapInlineImages(imgRect.src, siblings[rowIndex - 1]!.src)
                        }
                        className="rounded p-1 text-white/85 hover:bg-white/15"
                      >
                        <ArrowLeft size={10} />
                      </button>
                    )}
                    {rowIndex < siblings.length - 1 && siblings[rowIndex + 1] && (
                      <button
                        type="button"
                        aria-label="向右移动"
                        onClick={() =>
                          onSwapInlineImages(imgRect.src, siblings[rowIndex + 1]!.src)
                        }
                        className="rounded p-1 text-white/85 hover:bg-white/15"
                      >
                        <ArrowRight size={10} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onChangeImageRowMode(imageRowMode === 'equal' ? 'adaptive' : 'equal')
                      }
                      className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-white/85 hover:bg-white/15"
                    >
                      {imageRowMode === 'equal' ? '等宽' : '自适应'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSplitInlineRowToStack(siblings.map((s) => s.src))}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-white/85 hover:bg-white/15"
                    >
                      <Rows2 size={10} />
                      <span>拆行</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 rounded-lg bg-[#181426]/88 p-0.5 text-[10px] text-white shadow-md backdrop-blur-md">
                    {QUICK_RATIO_PILLS.slice(0, 5).map((pill) => {
                      if (pill.ratio === 'natural' && !natRatio) return null;
                      const targetVal =
                        pill.ratio === 'natural'
                          ? Number(clampAspectRatio(natRatio!).toFixed(3))
                          : pill.ratio;
                      const active =
                        targetVal === undefined
                          ? inlineImageAspectRatio === undefined
                          : inlineImageAspectRatio !== undefined &&
                            Math.abs(inlineImageAspectRatio - targetVal) <= 0.025;
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => onChangeInlineImageAspectRatio(targetVal)}
                          className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-medium ${
                            active
                              ? 'bg-[#7C3AED] text-white'
                              : 'text-white/80 hover:bg-white/15'
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-0.5 rounded-lg bg-[#181426]/88 p-0.5 text-[10px] text-white shadow-md backdrop-blur-md">
                  {(imgRect.rowLength ?? 1) < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        openFilePicker((f) => onAddSideBySideInlineFile(imgRect.src, f, 'right'))
                      }
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-white/85 hover:bg-white/15"
                    >
                      <Columns2 size={10} />
                      <span>+并排</span>
                    </button>
                  )}
                  {onConvertInlineToFloating && (
                    <button
                      type="button"
                      onClick={() => {
                        onConvertInlineToFloating(imgRect.src, {
                          x: (imgRect.x + imgRect.w / 2) / Math.max(1, rects.logicalWidth),
                          y: (imgRect.y + imgRect.h / 2) / Math.max(1, rects.logicalHeight),
                          size: imgRect.w / Math.max(1, rects.logicalWidth),
                          aspect: imgRect.w / Math.max(1, imgRect.h),
                        });
                        setSelectedImage(null);
                      }}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[#DDD6FE] hover:bg-white/15 hover:text-white"
                    >
                      <Move size={10} />
                      <span>浮动</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="替换此图"
                    onClick={() =>
                      openFilePicker((f) => onReplaceInlineImageFile(imgRect.src, f))
                    }
                    className="rounded p-1 text-white/80 hover:bg-white/15"
                  >
                    <RefreshCw size={10} />
                  </button>
                  <button
                    type="button"
                    aria-label="删除此图"
                    onClick={() => {
                      onDeleteInlineImage(imgRect.src);
                      setSelectedImage(null);
                    }}
                    className="rounded p-1 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200"
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              </div>

              {isResizing && (!isRow || rowIndex === 0) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full bg-[#181426]/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/20">
                    {resizeDrag.snapped ? `${resizeDrag.label} · 吸附` : resizeDrag.label}
                  </span>
                </div>
              )}

              {/* Bottom Height Drag Handle */}
              <div
                onPointerDown={(e) =>
                  startResizeDrag(e, 'inline', resizeBaseRect, false, natRatio)
                }
                onPointerMove={handleResizeMove}
                onPointerUp={endResizeDrag}
                onPointerCancel={endResizeDrag}
                className={`absolute -bottom-2 left-1/2 z-20 flex h-4 w-14 -translate-x-1/2 cursor-ns-resize items-center justify-center transition-opacity duration-150 ${
                  isResizing || isSelected ? 'opacity-100' : 'opacity-0 group-hover/img:opacity-100'
                }`}
              >
                <span className="h-1.5 w-9 rounded-full bg-[#7C3AED] shadow-md ring-2 ring-white" />
              </div>
            </div>
          );
        })}

      {/* 3. Spatial External File Drop Indicator */}
      {externalFileDragging && dropZone && (
        <div
          style={toPctStyle(dropZone.rect)}
          className="pointer-events-none absolute z-35 rounded-xl border-2 border-dashed border-[#7C3AED] bg-[#7C3AED]/12"
        >
          {(dropZone.intent.kind === 'side-hero' || dropZone.intent.kind === 'side-inline') && (
            <div
              className={`absolute bottom-1 top-1 w-1.5 rounded-full bg-[#7C3AED] shadow-[0_0_12px_rgba(124,58,237,0.8)] ${
                dropZone.intent.side === 'left' ? 'left-1' : 'right-1'
              }`}
            />
          )}
          <div className="flex h-full w-full items-center justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#181426]/92 px-3 py-1 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/20">
              <ImagePlus size={12} className="text-[#C4B5FD]" />
              <span>
                {dropZone.intent.kind === 'replace-hero' || dropZone.intent.kind === 'replace-inline'
                  ? '松开替换此图（保留比例与滤镜）'
                  : dropZone.intent.kind === 'side-hero' || dropZone.intent.kind === 'side-inline'
                    ? `松开${dropZone.intent.side === 'left' ? '在左侧' : '在右侧'}并排放置（自适应分宽）`
                    : '松开插入正文排版'}
              </span>
            </span>
          </div>
        </div>
      )}

      {/* 4. Freeform Canvas Elements Layer (Floating Images / Free Text / Stickers / Icons / Shapes / Decor / Art Text / Drawings) */}
      {!editingText && (
        <CanvasElementLayer
          elements={elements}
          slideTotal={slideTotal}
          hasCopiedElements={hasCopiedElements}
          activeTheme={activeTheme}
          activeFont={activeFont}
          fonts={fonts}
          latinFontId={latinFontId}
          inlineImages={inlineImages}
          logicalWidth={rects.logicalWidth}
          logicalHeight={rects.logicalHeight}
          selectedId={selectedElementId}
          pastedSelectIds={pastedSelectIds}
          onPastedSelectHandled={onPastedSelectHandled}
          autoEditId={autoEditElementId}
          onAutoEditHandled={onAutoEditHandled}
          onSelect={(id) => {
            setSelectedElementId(id);
            if (id) {
              setSelectedImage(null);
              setSelectedTextBox(false);
            }
          }}
          onUpdateElement={onUpdateElement}
          onBatchUpdateElements={onBatchUpdateElements}
          onBatchDuplicateElements={onBatchDuplicateElements}
          onBatchDeleteElements={onBatchDeleteElements}
          onCopyElements={onCopyElements}
          onPasteElements={onPasteElements}
          onApplyElementsToAllSlides={onApplyElementsToAllSlides}
          onInsertElement={onInsertElement}
          onDuplicateElement={onDuplicateElement}
          onDeleteElement={onDeleteElement}
          onReorderElement={onReorderElement}
          onCutoutElement={onCutoutElement}
          onDragElementIdChange={onDragElementIdChange}
        />
      )}

      {/* 5. Custom Right-Click Image Context Menu */}
      {contextMenu && (
        <div
          data-joka-interactive="menu"
          style={{ left: `${contextMenu.xPct}%`, top: `${contextMenu.yPct}%` }}
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute z-50 w-44 rounded-xl border border-white/15 bg-[#181426]/95 p-1 text-[11.5px] text-white shadow-2xl backdrop-blur-xl"
        >
          {contextMenu.target.kind === 'textbox' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  onEditingTextChange(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
              >
                <PenLine size={12} />
                <span>编辑文字</span>
              </button>
              {onChangeTextBox && (
                <button
                  type="button"
                  onClick={() => {
                    const cur = getCurrentFloatingBox();
                    const idx = TEXT_BOX_BG_CYCLE.findIndex((b) => b.id === cur.bgStyle);
                    const nextBg = TEXT_BOX_BG_CYCLE[(idx + 1) % TEXT_BOX_BG_CYCLE.length]!.id;
                    onChangeTextBox({ ...cur, bgStyle: nextBg });
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  <Move size={12} />
                  <span>切换文字底板样式</span>
                </button>
              )}
              {textBox && onChangeTextBox && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeTextBox(undefined);
                    setSelectedTextBox(false);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  <RotateCcw size={12} />
                  <span>归位默认排版</span>
                </button>
              )}
              {onDuplicateBodyTextToElement && text.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const cur = getCurrentFloatingBox();
                    const newId = onDuplicateBodyTextToElement({
                      fontId: activeFont.id,
                      fontSize: rects.effectiveFontSize,
                      align: rects.centerAlign ? 'center' : 'left',
                      x: cur.x,
                      y: cur.y,
                      size: cur.w,
                      h: cur.h,
                      hasCustomBox: Boolean(textBox),
                      bgStyle: cur.bgStyle,
                      inkColor: rects.inkColor,
                    });
                    setContextMenu(null);
                    if (newId) {
                      setSelectedTextBox(false);
                      setSelectedElementId(newId);
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-2">
                    <Copy size={12} />
                    <span>复制一份</span>
                  </span>
                  <span className="font-mono text-[10px] text-white/45">⌘D</span>
                </button>
              )}
              {onClearBodyText && (
                <>
                  <div className="my-0.5 h-px bg-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      onClearBodyText();
                      setSelectedTextBox(false);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Trash2 size={12} />
                      <span>删除文本块</span>
                    </span>
                    <span className="font-mono text-[10px] text-rose-300/70">Del</span>
                  </button>
                </>
              )}
            </>
          ) : contextMenu.target.kind === 'hero' ? (
            <>
              <div className="grid grid-cols-4 gap-0.5 p-1">
                {HERO_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangePhotoMode(opt.id);
                      setContextMenu(null);
                    }}
                    className={`rounded-md py-1 text-[10px] font-medium ${
                      photoMode === opt.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-white/80 hover:bg-white/12'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="my-0.5 h-px bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  openFilePicker((f) => onAddSideBySideFromHero(f, 'right'));
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
              >
                <Columns2 size={12} />
                <span>并排添加第二张图</span>
              </button>
              {onConvertHeroToFloating && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setSelectedImage(null);
                    const p = rects.photoRect;
                    onConvertHeroToFloating(
                      p
                        ? {
                            x: (p.x + p.w / 2) / Math.max(1, rects.logicalWidth),
                            y: (p.y + p.h / 2) / Math.max(1, rects.logicalHeight),
                            size: p.w / Math.max(1, rects.logicalWidth),
                            aspect: p.w / Math.max(1, p.h),
                          }
                        : undefined,
                    );
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[#DDD6FE] hover:bg-white/10"
                >
                  <Move size={12} />
                  <span>转为自由浮动图</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onChangePhotoFocal(0.5, 0.5);
                  onChangePhotoAspectRatio(undefined);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
              >
                <RotateCcw size={12} />
                <span>重置构图与比例</span>
              </button>
              {onCutoutHeroPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onCutoutHeroPhoto();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  <Scissors size={12} />
                  <span>一键抠纯色透明底</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  openFilePicker(onReplaceHeroPhotoFile);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
              >
                <RefreshCw size={12} />
                <span>替换配图</span>
              </button>
              <div className="my-0.5 h-px bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  onDeleteHeroPhoto();
                  setSelectedImage(null);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 size={12} />
                <span>删除配图 (Delete)</span>
              </button>
            </>
          ) : (
            (() => {
              const target = contextMenu.target;
              const src = target.src;
              return (
                <>
                  {(target.rect.rowLength ?? 1) < 4 && (
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        openFilePicker((f) => onAddSideBySideInlineFile(src, f, 'right'));
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                    >
                      <Columns2 size={12} />
                      <span>在右侧并排加图</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onPromoteInlineToHero(src);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                  >
                    <ImagePlus size={12} />
                    <span>设为顶部配图</span>
                  </button>
                  {onConvertInlineToFloating && (
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        setSelectedImage(null);
                        const r = target.rect;
                        onConvertInlineToFloating(src, {
                          x: (r.x + r.w / 2) / Math.max(1, rects.logicalWidth),
                          y: (r.y + r.h / 2) / Math.max(1, rects.logicalHeight),
                          size: r.w / Math.max(1, rects.logicalWidth),
                          aspect: r.w / Math.max(1, r.h),
                        });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[#DDD6FE] hover:bg-white/10"
                    >
                      <Move size={12} />
                      <span>转为自由浮动图</span>
                    </button>
                  )}
                  {onCutoutInlineImage && (
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        onCutoutInlineImage(src);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                    >
                      <Scissors size={12} />
                      <span>一键抠纯色透明底</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      openFilePicker((f) => onReplaceInlineImageFile(src, f));
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                  >
                    <RefreshCw size={12} />
                    <span>替换此图</span>
                  </button>
                  <div className="my-0.5 h-px bg-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteInlineImage(src);
                      setSelectedImage(null);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 size={12} />
                    <span>删除此图 (Delete)</span>
                  </button>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* 6. Direct On-Canvas Text Editing & Word/Canva-Style Floating Text Box Zone */}
      {textBoxDrag?.moved && textBoxDrag.mode === 'move' && textBoxDrag.snapX && (
        <div className="pointer-events-none absolute bottom-0 left-1/2 top-0 z-25 w-px -translate-x-1/2 border-l border-dashed border-[#7C3AED]" />
      )}
      {textBoxDrag?.moved && textBoxDrag.mode === 'move' && textBoxDrag.snapY && (
        <div className="pointer-events-none absolute left-0 right-0 top-1/2 z-25 h-px -translate-y-1/2 border-t border-dashed border-[#7C3AED]" />
      )}
      {(() => {
        const hasBodyProse = text.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim().length > 0;
        if (!editingText && !hasBodyProse) return null;
        const canFloatText = !activeTheme.isVertical && Boolean(onChangeTextBox) && hasBodyProse;
        const isDraggingBox = Boolean(textBoxDrag?.moved);
        const curBox = textBoxDrag?.moved ? textBoxDrag.live : textBox;
        const boxPctStyle = curBox
          ? {
              left: `${(curBox.x - curBox.w / 2) * 100}%`,
              top: `${(curBox.y - curBox.h / 2) * 100}%`,
              width: `${curBox.w * 100}%`,
              height: `${curBox.h * 100}%`,
            }
          : toPctStyle(rects.textRect);
        const boxBgStyle: FloatingTextBoxBg = textBox?.bgStyle ?? 'none';
        const boxBgLabel = TEXT_BOX_BG_CYCLE.find((b) => b.id === boxBgStyle)?.label ?? '透明';
        const isCentered =
          textAlign === 'center' || (textAlign === 'theme' && rects.centerAlign);
        const boxTopPct = curBox ? (curBox.y - curBox.h / 2) * 100 : textTopPct;
        const tbToolbarInside = boxTopPct < 10;

        return (
          <div
            data-joka-interactive="textbox"
            style={boxPctStyle}
            onPointerDown={
              !editingText && canFloatText
                ? (e) => startTextBoxDrag(e, 'move')
                : undefined
            }
            onPointerMove={!editingText && textBoxDrag ? handleTextBoxMove : undefined}
            onPointerUp={!editingText && textBoxDrag ? endTextBoxDrag : undefined}
            onPointerCancel={!editingText && textBoxDrag ? endTextBoxDrag : undefined}
            onContextMenu={
              !editingText && (text.trim().length > 0 || Boolean(textBox))
                ? (e) => {
                    setSelectedTextBox(true);
                    openImageContextMenu(e, { kind: 'textbox' });
                  }
                : undefined
            }
            onClick={!editingText && !canFloatText ? handleTextAreaClick : (e) => e.stopPropagation()}
            className={`group/txt pointer-events-auto absolute rounded-xl transition-colors ${
              editingText
                ? 'z-45 ring-2 ring-[#7C3AED] shadow-[0_12px_36px_-10px_rgba(124,58,237,0.32)]'
                : isDraggingBox
                  ? 'z-20 cursor-grabbing ring-2 ring-dashed ring-[#7C3AED] bg-[#7C3AED]/5'
                  : selectedTextBox && canFloatText
                    ? 'z-8 cursor-move ring-2 ring-[#7C3AED]'
                    : canFloatText
                      ? 'z-8 cursor-move ring-1 ring-transparent hover:ring-1 hover:ring-[#7C3AED]/60'
                      : 'z-5 cursor-text ring-1 ring-transparent hover:ring-[#7C3AED]/40'
            }`}
          >
            {!editingText ? (
              <>
                {/* Floating Text Box Mini Toolbar */}
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-[#181426]/92 px-1.5 py-0.5 text-[10px] text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md transition-opacity duration-150 ${
                    tbToolbarInside ? 'top-1.5' : '-top-8'
                  } ${
                    isDraggingBox
                      ? 'pointer-events-none opacity-0'
                      : selectedTextBox && canFloatText
                        ? 'opacity-100'
                        : 'opacity-0 group-hover/txt:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (clickTimerRef.current !== null) {
                        window.clearTimeout(clickTimerRef.current);
                        clickTimerRef.current = null;
                      }
                      onEditingTextChange(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 font-medium text-white hover:bg-[#7C3AED]"
                  >
                    <PenLine size={10} className="shrink-0" />
                    <span>编辑</span>
                  </button>
                  {canFloatText && (
                    <>
                      <span className="mx-0.5 h-3 w-px bg-white/15" />
                      <button
                        type="button"
                        onClick={() => {
                          const cur = getCurrentFloatingBox();
                          const idx = TEXT_BOX_BG_CYCLE.findIndex((b) => b.id === cur.bgStyle);
                          const nextBg = TEXT_BOX_BG_CYCLE[(idx + 1) % TEXT_BOX_BG_CYCLE.length]!.id;
                          onChangeTextBox?.({ ...cur, bgStyle: nextBg });
                        }}
                        className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
                      >
                        底:{boxBgLabel}
                      </button>
                      {onChangeTextAlign && (
                        <button
                          type="button"
                          aria-label={isCentered ? '切换居左对齐' : '切换居中对齐'}
                          onClick={() => onChangeTextAlign(isCentered ? 'left' : 'center')}
                          className="rounded-full p-1 text-white/85 hover:bg-white/15 hover:text-white"
                        >
                          {isCentered ? <AlignCenter size={10} /> : <AlignLeft size={10} />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const cur = getCurrentFloatingBox();
                          const nextScale = Number(Math.max(0.45, cur.scale - 0.1).toFixed(2));
                          onChangeTextBox?.({ ...cur, scale: nextScale });
                        }}
                        className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 font-mono text-white/85 hover:bg-white/15 hover:text-white"
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cur = getCurrentFloatingBox();
                          const nextScale = Number(Math.min(2.4, cur.scale + 0.1).toFixed(2));
                          onChangeTextBox?.({ ...cur, scale: nextScale });
                        }}
                        className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 font-mono text-white/85 hover:bg-white/15 hover:text-white"
                      >
                        A+
                      </button>
                      {textBox && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeTextBox?.(undefined);
                            setSelectedTextBox(false);
                          }}
                          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[#DDD6FE] hover:bg-white/15 hover:text-white"
                        >
                          <RotateCcw size={9.5} />
                          <span>归位</span>
                        </button>
                      )}
                      {onDuplicateBodyTextToElement && text.trim().length > 0 && (
                        <button
                          type="button"
                          aria-label="复制文本块 (⌘D)"
                          onClick={() => {
                            const cur = getCurrentFloatingBox();
                            const newId = onDuplicateBodyTextToElement({
                              fontId: activeFont.id,
                              fontSize: rects.effectiveFontSize,
                              align: rects.centerAlign ? 'center' : 'left',
                              x: cur.x,
                              y: cur.y,
                              size: cur.w,
                              h: cur.h,
                              hasCustomBox: Boolean(textBox),
                              bgStyle: cur.bgStyle,
                              inkColor: rects.inkColor,
                            });
                            if (newId) {
                              setSelectedTextBox(false);
                              setSelectedElementId(newId);
                            }
                          }}
                          className="rounded-full p-1 text-white/85 hover:bg-white/15 hover:text-white"
                        >
                          <Copy size={10} />
                        </button>
                      )}
                      {onClearBodyText && text.trim().length > 0 && (
                        <button
                          type="button"
                          aria-label="删除文本块"
                          onClick={() => {
                            onClearBodyText();
                            setSelectedTextBox(false);
                          }}
                          className="rounded-full p-1 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200"
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Live Drag/Resize HUD Pill */}
                {isDraggingBox && textBoxDrag && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="rounded-full bg-[#181426]/92 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-white shadow-lg ring-1 ring-white/20">
                      {textBoxDrag.mode === 'move'
                        ? textBoxDrag.snapX && textBoxDrag.snapY
                          ? '画布正中 · 吸附'
                          : textBoxDrag.snapX
                            ? '水平居中 · 吸附'
                            : textBoxDrag.snapY
                              ? '垂直居中 · 吸附'
                              : `X ${Math.round(textBoxDrag.live.x * 100)}% · Y ${Math.round(textBoxDrag.live.y * 100)}%`
                        : textBoxDrag.mode === 'resize-br'
                          ? `框内等比缩放 ${Math.round(textBoxDrag.live.scale * 100)}%`
                          : `宽 ${Math.round(textBoxDrag.live.w * 100)}% × 高 ${Math.round(textBoxDrag.live.h * 100)}%`}
                    </span>
                  </div>
                )}

                {/* Left / Right Width Reflow Handles + Bottom Height Handle + Bottom-Right Scale Corner */}
                {canFloatText && (
                  <>
                    <div
                      onPointerDown={(e) => startTextBoxDrag(e, 'resize-l')}
                      onPointerMove={handleTextBoxMove}
                      onPointerUp={endTextBoxDrag}
                      onPointerCancel={endTextBoxDrag}
                      className={`absolute -left-2 top-1/2 z-25 flex h-12 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center transition-opacity duration-150 ${
                        selectedTextBox || isDraggingBox ? 'opacity-100' : 'opacity-0 group-hover/txt:opacity-100'
                      }`}
                    >
                      <span className="h-8 w-1.5 rounded-full bg-[#7C3AED] shadow-sm ring-2 ring-white" />
                    </div>
                    <div
                      onPointerDown={(e) => startTextBoxDrag(e, 'resize-r')}
                      onPointerMove={handleTextBoxMove}
                      onPointerUp={endTextBoxDrag}
                      onPointerCancel={endTextBoxDrag}
                      className={`absolute -right-2 top-1/2 z-25 flex h-12 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center transition-opacity duration-150 ${
                        selectedTextBox || isDraggingBox ? 'opacity-100' : 'opacity-0 group-hover/txt:opacity-100'
                      }`}
                    >
                      <span className="h-8 w-1.5 rounded-full bg-[#7C3AED] shadow-sm ring-2 ring-white" />
                    </div>
                    <div
                      onPointerDown={(e) => startTextBoxDrag(e, 'resize-b')}
                      onPointerMove={handleTextBoxMove}
                      onPointerUp={endTextBoxDrag}
                      onPointerCancel={endTextBoxDrag}
                      className={`absolute -bottom-2 left-1/2 z-25 flex h-4 w-14 -translate-x-1/2 cursor-ns-resize items-center justify-center transition-opacity duration-150 ${
                        selectedTextBox || isDraggingBox ? 'opacity-100' : 'opacity-0 group-hover/txt:opacity-100'
                      }`}
                    >
                      <span className="h-1.5 w-9 rounded-full bg-[#7C3AED] shadow-sm ring-2 ring-white" />
                    </div>
                    <div
                      onPointerDown={(e) => startTextBoxDrag(e, 'resize-br')}
                      onPointerMove={handleTextBoxMove}
                      onPointerUp={endTextBoxDrag}
                      onPointerCancel={endTextBoxDrag}
                      className={`absolute -bottom-1.5 -right-1.5 z-25 h-3.5 w-3.5 cursor-nwse-resize rounded-full bg-[#7C3AED] shadow-md ring-2 ring-white transition-opacity duration-150 ${
                        selectedTextBox || isDraggingBox ? 'opacity-100' : 'opacity-0 group-hover/txt:opacity-100'
                      }`}
                    />
                  </>
                )}
              </>
            ) : (
              <div
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className="relative flex h-full w-full flex-col rounded-lg"
                style={{
                  backgroundColor: rects.isDarkSurface
                    ? '#14121E'
                    : rects.surfaceBg || '#FFFFFF',
                }}
              >
                <div
                  className={`absolute left-0 right-0 z-40 flex items-center justify-between gap-1 ${
                    toolbarInsideTop ? 'top-1.5 px-1.5' : '-top-9'
                  }`}
                >
                  <div className="inline-flex items-center gap-0.5 rounded-lg bg-[#181426]/92 p-0.5 text-[10px] text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyInlineFormat('heading')}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 hover:bg-white/15"
                    >
                      <Heading1 size={11} />
                      <span>标题</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyInlineFormat('bold')}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 hover:bg-white/15"
                    >
                      <Bold size={11} />
                      <span>加粗</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyInlineFormat('highlight')}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 text-[#DDD6FE] hover:bg-white/15"
                    >
                      <Highlighter size={11} />
                      <span>高亮</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyInlineFormat('bullet')}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 hover:bg-white/15"
                    >
                      <List size={11} />
                      <span>列点</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyInlineFormat('ordered')}
                      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 hover:bg-white/15"
                    >
                      <ListOrdered size={11} />
                      <span>序号</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditingTextChange(false)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#7C3AED] px-2.5 py-1 text-[10px] font-semibold text-white shadow-lg transition-colors hover:bg-[#6D28D9]"
                  >
                    <Check size={11} />
                    <span>完成</span>
                  </button>
                </div>

                <textarea
                  ref={textareaRef}
                  value={draftText}
                  onCompositionStart={() => {
                    mainImeComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    mainImeComposingRef.current = false;
                    const next = e.currentTarget.value;
                    setDraftText(next);
                    onChangeText(next);
                  }}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDraftText(next);
                    if (!mainImeComposingRef.current) {
                      onChangeText(next);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || mainImeComposingRef.current) return;
                    if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                      e.preventDefault();
                      onEditingTextChange(false);
                    }
                  }}
                  spellCheck={false}
                  placeholder="直接在这里输入或修改正文（支持 Markdown）…"
                  className={`h-full w-full resize-none rounded-lg bg-transparent p-2.5 outline-none ${
                    toolbarInsideTop ? 'pt-9' : ''
                  }`}
                  style={{
                    color: rects.inkColor,
                    fontFamily: editorFontStack,
                    fontWeight: activeFont.weight ?? 400,
                    fontSize: `${editorFontSize}px`,
                    lineHeight: 1.55,
                    textAlign: rects.centerAlign ? 'center' : 'left',
                  }}
                />
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
