/**
 * [INPUT]: depends on react, lucide-react icons, CanvasElement/LatinFontId/PosterFont/PosterTheme from ../core/types, computeElementDrawSize/isFreeTextElement/LayerReorderOp/resolveElementColor from ../core/canvasElements, getFontStack from ../core/fonts, renderTokenizedSvg from ../core/vectorShapes, textPresetById from ../core/textPresets, snapAspectRatio/clampAspectRatio from ../core/aspectSnap, CanvasElementToolbar/CanvasElementContextMenu from ./CanvasElementToolbar
 * [OUTPUT]: exports CanvasElementLayer providing 120FPS GPU-composited move, corner resize (with proportional fontSize scaling for freeform text), left/right width reflow for freeform text, floating-image aspect-ratio edge drag, 15deg magnetic rotate, WYSIWYG thin-stroke hit targets, Figma Z-order shortcuts/menu, and multi-line inline text editing
 * [POS]: unified vector, freeform text, art-text, drawing, and Word-style floating-image manipulation layer mounted inside CanvasDirectOverlay.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { RotateCw } from 'lucide-react';
import { clampAspectRatio, snapAspectRatio } from '../core/aspectSnap';
import {
  computeElementDrawSize,
  isFreeTextElement,
  resolveElementColor,
  type LayerReorderOp,
} from '../core/canvasElements';
import { getFontStack } from '../core/fonts';
import {
  alignNormalizedBoxes,
  boxesIntersect,
  computeSmartSnap,
  distributeNormalizedBoxes,
  type AlignOp,
  type AlignmentGuideLine,
  type DistributeOp,
  type NormalizedBox,
  type SpacingGapGuide,
} from '../core/smartGuides';
import { textPresetById } from '../core/textPresets';
import type {
  CanvasElement,
  LatinFontId,
  PosterFont,
  PosterTheme,
} from '../core/types';
import { renderTokenizedSvg } from '../core/vectorShapes';
import {
  CanvasElementContextMenu,
  CanvasElementToolbar,
} from './CanvasElementToolbar';
import { CanvasMultiSelectBar } from './CanvasMultiSelectBar';

interface CanvasElementLayerProps {
  elements: CanvasElement[];
  slideTotal?: number;
  hasCopiedElements?: boolean;
  activeTheme: PosterTheme;
  activeFont?: PosterFont;
  fonts?: PosterFont[];
  latinFontId?: LatinFontId;
  inlineImages?: Record<string, HTMLImageElement | null>;
  logicalWidth: number;
  logicalHeight: number;
  selectedId: string | null;
  pastedSelectIds?: string[];
  onPastedSelectHandled?: () => void;
  autoEditId?: string | null;
  onAutoEditHandled?: () => void;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>) => void;
  onBatchUpdateElements?: (patches: Record<string, Partial<CanvasElement>>) => void;
  onBatchDuplicateElements?: (ids: string[]) => string[];
  onBatchDeleteElements?: (ids: string[]) => void;
  onCopyElements?: (ids: string[]) => void;
  onPasteElements?: () => string[];
  onApplyElementsToAllSlides?: (ids: string[]) => void;
  onInsertElement?: (el: CanvasElement) => void;
  onDuplicateElement: (id: string) => string | null | void;
  onDeleteElement: (id: string) => void;
  onReorderElement?: (id: string, op: LayerReorderOp) => void;
  onCutoutElement?: (id: string) => void;
  onDragElementIdChange?: (id: string | null) => void;
}

type CornerResizeMode = 'resize-nw' | 'resize-ne' | 'resize-sw' | 'resize-se';
type DragMode = 'move' | CornerResizeMode | 'width-l' | 'width-r' | 'aspect' | 'rotate';

interface ElementDrag {
  id: string;
  kind: CanvasElement['kind'];
  isFreeText: boolean;
  mode: DragMode;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origSize: number;
  origFontSize: number;
  origBoxHeight?: number;
  origAspect: number;
  naturalAspect?: number;
  origRotation: number;
  centerClientX: number;
  centerClientY: number;
  stageW: number;
  stageH: number;
  moved: boolean;
  liveX: number;
  liveY: number;
  liveSize: number;
  liveFontSize: number;
  liveBoxHeight?: number;
  liveAspect: number;
  liveAspectLabel: string;
  liveAspectSnapped: boolean;
  liveRotation: number;
  guides: AlignmentGuideLine[];
  spacingGuides: SpacingGapGuide[];
  movingNormW: number;
  movingNormH: number;
  siblings: NormalizedBox[];
  duplicateOnDrop: boolean;
  /** Group multi-select drag snapshot (when moving >= 2 selected elements together) */
  groupIds?: string[];
  groupOrig?: Record<string, { x: number; y: number }>;
  groupBox?: { cx: number; cy: number; w: number; h: number };
  liveDx?: number;
  liveDy?: number;
}

interface MarqueeBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  active: boolean;
}

type CopiedStyleSnapshot = Pick<
  CanvasElement,
  | 'kind'
  | 'fontId'
  | 'fontSize'
  | 'fontWeight'
  | 'fontItalic'
  | 'textAlign'
  | 'lineHeight'
  | 'textBgStyle'
  | 'frameStyle'
  | 'colorMode'
  | 'customColor'
  | 'opacity'
>;

export function CanvasElementLayer({
  elements,
  slideTotal = 1,
  hasCopiedElements = false,
  activeTheme,
  activeFont,
  fonts = [],
  latinFontId,
  inlineImages,
  logicalWidth,
  logicalHeight,
  selectedId,
  pastedSelectIds,
  onPastedSelectHandled,
  autoEditId,
  onAutoEditHandled,
  onSelect,
  onUpdateElement,
  onBatchUpdateElements,
  onBatchDuplicateElements,
  onBatchDeleteElements,
  onCopyElements,
  onPasteElements,
  onApplyElementsToAllSlides,
  onInsertElement,
  onDuplicateElement,
  onDeleteElement,
  onReorderElement,
  onCutoutElement,
  onDragElementIdChange,
}: CanvasElementLayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<ElementDrag | null>(null);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [extraSelectedIds, setExtraSelectedIds] = useState<string[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [elMenu, setElMenu] = useState<{ id: string; xPct: number; yPct: number } | null>(null);
  const [hostWidth, setHostWidth] = useState(0);
  const [draftEditText, setDraftEditText] = useState('');
  const editingAnchorTopRef = useRef<number | null>(null);
  const artInputRef = useRef<HTMLInputElement | null>(null);
  const freeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const pasteEventSeenRef = useRef(false);
  const [copiedStyle, setCopiedStyle] = useState<CopiedStyleSnapshot | null>(null);
  const copiedStyleRef = useRef<CopiedStyleSnapshot | null>(null);
  copiedStyleRef.current = copiedStyle;

  // Deduplicated active multi-selection (always synchronized with primary selectedId)
  const unlockedIdSet = new Set(elements.filter((e) => !e.locked).map((e) => e.id));
  const activeSelectedIds: string[] = [];
  if (selectedId && unlockedIdSet.has(selectedId)) activeSelectedIds.push(selectedId);
  for (const id of extraSelectedIds) {
    if (unlockedIdSet.has(id) && !activeSelectedIds.includes(id)) {
      activeSelectedIds.push(id);
    }
  }
  const selectedIdSet = new Set(activeSelectedIds);
  const isMultiSelected = activeSelectedIds.length >= 2;

  useEffect(() => {
    if (!selectedId) {
      setExtraSelectedIds([]);
    }
  }, [selectedId]);

  const applyBatchPatches = (patches: Record<string, Partial<CanvasElement>>) => {
    if (onBatchUpdateElements) {
      onBatchUpdateElements(patches);
      return;
    }
    for (const [id, patch] of Object.entries(patches)) {
      onUpdateElement(id, patch);
    }
  };

  const toNormalizedBox = (el: CanvasElement): NormalizedBox => {
    const d = computeElementDrawSize(el, logicalWidth, 1, logicalHeight);
    return {
      id: el.id,
      cx: el.x,
      cy: el.y,
      w: d.width / Math.max(1, logicalWidth),
      h: d.height / Math.max(1, logicalHeight),
    };
  };

  const handleMultiAlign = (op: AlignOp) => {
    const boxes = elements
      .filter((el) => selectedIdSet.has(el.id))
      .map(toNormalizedBox);
    const updates = alignNormalizedBoxes(boxes, op);
    applyBatchPatches(updates);
  };

  const handleMultiDistribute = (op: DistributeOp) => {
    const boxes = elements
      .filter((el) => selectedIdSet.has(el.id))
      .map(toNormalizedBox);
    const updates = distributeNormalizedBoxes(boxes, op);
    applyBatchPatches(updates);
  };

  const handleMultiDuplicate = () => {
    if (onBatchDuplicateElements) {
      const nextIds = onBatchDuplicateElements(activeSelectedIds);
      if (nextIds.length > 0) {
        onSelect(nextIds[0]!);
        setExtraSelectedIds(nextIds.slice(1));
      }
      return;
    }
    const created: string[] = [];
    for (const id of activeSelectedIds) {
      const nid = onDuplicateElement(id);
      if (typeof nid === 'string' && nid) created.push(nid);
    }
    if (created.length > 0) {
      onSelect(created[0]!);
      setExtraSelectedIds(created.slice(1));
    }
  };

  const handleMultiDelete = () => {
    setElMenu(null);
    if (onBatchDeleteElements) {
      onBatchDeleteElements(activeSelectedIds);
    } else {
      for (const id of activeSelectedIds) onDeleteElement(id);
    }
    setExtraSelectedIds([]);
    onSelect(null);
  };

  const copyStyleOf = (el: CanvasElement) => {
    const snap: CopiedStyleSnapshot = {
      kind: el.kind,
      fontId: el.fontId,
      fontSize: el.fontSize,
      fontWeight: el.fontWeight,
      fontItalic: el.fontItalic,
      textAlign: el.textAlign,
      lineHeight: el.lineHeight,
      textBgStyle: el.textBgStyle,
      frameStyle: el.frameStyle,
      colorMode: el.colorMode,
      customColor: el.customColor,
      opacity: el.opacity,
    };
    setCopiedStyle(snap);
  };

  const pasteStyleTo = (el: CanvasElement) => {
    const snap = copiedStyleRef.current;
    if (!snap) return;
    const patch: Partial<CanvasElement> = { opacity: snap.opacity };
    if (el.kind === 'image' && snap.frameStyle) {
      patch.frameStyle = snap.frameStyle;
    } else if (isFreeTextElement(el)) {
      if (snap.fontId !== undefined) patch.fontId = snap.fontId;
      if (snap.fontSize !== undefined) patch.fontSize = snap.fontSize;
      if (snap.fontWeight !== undefined) patch.fontWeight = snap.fontWeight;
      if (snap.fontItalic !== undefined) patch.fontItalic = snap.fontItalic;
      if (snap.textAlign !== undefined) patch.textAlign = snap.textAlign;
      if (snap.lineHeight !== undefined) patch.lineHeight = snap.lineHeight;
      if (snap.textBgStyle !== undefined) patch.textBgStyle = snap.textBgStyle;
      patch.colorMode = snap.colorMode;
      patch.customColor = snap.customColor;
    } else if (el.kind !== 'sticker' && el.kind !== 'image') {
      patch.colorMode = snap.colorMode;
      patch.customColor = snap.customColor;
    }
    onUpdateElement(el.id, patch);
  };

  const duplicateAndSelect = (id: string) => {
    const newId = onDuplicateElement(id);
    if (typeof newId === 'string' && newId) {
      onSelect(newId);
    }
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === 'undefined') return;
    const sync = () => setHostWidth(host.getBoundingClientRect().width);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, [elements.length]);

  useEffect(() => {
    if (!autoEditId) return;
    if (elements.some((el) => el.id === autoEditId)) {
      onSelect(autoEditId);
      setEditingTextId(autoEditId);
      onAutoEditHandled?.();
    }
  }, [autoEditId, elements, onAutoEditHandled, onSelect]);

  // Run focus & initial select STRICTLY ONCE when entering edit mode (never depend on `elements`!)
  useEffect(() => {
    if (!editingTextId) {
      isComposingRef.current = false;
      editingAnchorTopRef.current = null;
      onDragElementIdChange?.(null);
      return;
    }
    const target = elementsRef.current.find((e) => e.id === editingTextId);
    if (!target) return;
    const isFree = isFreeTextElement(target);
    const preset = !isFree ? textPresetById(target.textPresetId ?? target.assetId) : undefined;
    const initial = target.textContent ?? preset?.sample ?? '';
    setDraftEditText(initial);
    if (isFree) {
      const dims = computeElementDrawSize(target, logicalWidth, 1, logicalHeight);
      const hNorm = dims.height / Math.max(1, logicalHeight);
      editingAnchorTopRef.current = target.y - hNorm / 2;
    }
    // Hide base canvas draw of this element while editing to avoid ghost double-text & IME lag
    onDragElementIdChange?.(editingTextId);
    const raf = window.requestAnimationFrame(() => {
      const node = isFree ? freeTextareaRef.current : artInputRef.current;
      if (!node) return;
      node.focus();
      node.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [editingTextId, logicalHeight, logicalWidth, onDragElementIdChange]);

  const commitInlineText = (el: CanvasElement, val: string, adjustCenter = false) => {
    const patch: Partial<CanvasElement> = {
      textContent: val,
      label: isFreeTextElement(el)
        ? val.trim().slice(0, 16) || '文字块'
        : el.label,
    };
    if (adjustCenter && isFreeTextElement(el) && editingAnchorTopRef.current !== null) {
      const nextDims = computeElementDrawSize({ ...el, textContent: val }, logicalWidth, 1, logicalHeight);
      const nextHNorm = nextDims.height / Math.max(1, logicalHeight);
      patch.y = Number(
        Math.max(0.04, Math.min(0.96, editingAnchorTopRef.current + nextHNorm / 2)).toFixed(4),
      );
    }
    onUpdateElement(el.id, patch);
  };

  // Figma-style empty-canvas marquee drag selection (starts only on empty stage background)
  useEffect(() => {
    const host = hostRef.current;
    const stage = host?.parentElement?.parentElement;
    if (!host || !stage || editingTextId || elements.length === 0) return;

    let activeMarquee: MarqueeBox | null = null;

    const onStageDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-joka-interactive]')) return;
      const box = host.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const nx = (e.clientX - box.left) / box.width;
      const ny = (e.clientY - box.top) / box.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
      activeMarquee = { startX: nx, startY: ny, curX: nx, curY: ny, active: false };
    };

    const onWinMove = (e: PointerEvent) => {
      if (!activeMarquee) return;
      const box = host.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      const distPx = Math.hypot(
        (nx - activeMarquee.startX) * box.width,
        (ny - activeMarquee.startY) * box.height,
      );
      if (!activeMarquee.active && distPx < 6) return;
      activeMarquee = { ...activeMarquee, curX: nx, curY: ny, active: true };
      setMarquee({ ...activeMarquee });
    };

    const onWinUp = () => {
      if (!activeMarquee) return;
      const finished = activeMarquee;
      activeMarquee = null;
      setMarquee(null);
      if (!finished.active) return;

      const mRect = {
        left: Math.min(finished.startX, finished.curX),
        right: Math.max(finished.startX, finished.curX),
        top: Math.min(finished.startY, finished.curY),
        bottom: Math.max(finished.startY, finished.curY),
      };
      const hitIds: string[] = [];
      for (const el of elementsRef.current) {
        if (el.locked) continue;
        const d = computeElementDrawSize(el, logicalWidth, 1, logicalHeight);
        const halfW = d.width / Math.max(1, logicalWidth) / 2;
        const halfH = d.height / Math.max(1, logicalHeight) / 2;
        if (
          boxesIntersect(mRect, {
            left: el.x - halfW,
            right: el.x + halfW,
            top: el.y - halfH,
            bottom: el.y + halfH,
          })
        ) {
          hitIds.push(el.id);
        }
      }
      if (hitIds.length > 0) {
        onSelect(hitIds[0]!);
        setExtraSelectedIds(hitIds.slice(1));
      } else {
        setExtraSelectedIds([]);
        onSelect(null);
      }
    };

    stage.addEventListener('pointerdown', onStageDown);
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      stage.removeEventListener('pointerdown', onStageDown);
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [editingTextId, elements.length, logicalHeight, logicalWidth, onSelect]);

  useEffect(() => {
    if (selectedId !== editingTextId) {
      setEditingTextId(null);
    }
  }, [editingTextId, selectedId]);

  useEffect(() => {
    if (!elMenu) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-joka-el-menu]')) return;
      setElMenu(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [elMenu]);

  useEffect(() => {
    if (!pastedSelectIds || pastedSelectIds.length === 0) return;
    if (elements.some((el) => el.id === pastedSelectIds[0])) {
      onSelect(pastedSelectIds[0]!);
      setExtraSelectedIds(pastedSelectIds.slice(1));
      onPastedSelectHandled?.();
    }
  }, [elements, onPastedSelectHandled, onSelect, pastedSelectIds]);

  const pasteCopiedAndSelect = () => {
    if (!onPasteElements) return;
    const ids = onPasteElements();
    if (ids.length > 0) {
      onSelect(ids[0]!);
      setExtraSelectedIds(ids.slice(1));
    }
  };

  // Fallback for Cmd+V when the OS pasteboard is completely empty (so DOM `paste` never fires).
  // When OS clipboard has an image or text, App.tsx's `paste` listener handles it first.
  useEffect(() => {
    if (!hasCopiedElements || !onPasteElements) return;
    let fallbackTimer: number | null = null;
    const onNativePaste = () => {
      pasteEventSeenRef.current = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    };
    const onPasteKey = (e: KeyboardEvent) => {
      if (editingTextId) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v') {
        pasteEventSeenRef.current = false;
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
        fallbackTimer = window.setTimeout(() => {
          fallbackTimer = null;
          if (!pasteEventSeenRef.current) {
            pasteCopiedAndSelect();
          }
        }, 30);
      }
    };
    window.addEventListener('paste', onNativePaste, true);
    window.addEventListener('keydown', onPasteKey, false);
    return () => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      window.removeEventListener('paste', onNativePaste, true);
      window.removeEventListener('keydown', onPasteKey, false);
    };
  }, [editingTextId, hasCopiedElements, onPasteElements]);

  // Figma-style capture shortcuts (supports single & multi-select, zero collision with studio shortcuts!)
  useEffect(() => {
    if (activeSelectedIds.length === 0 || editingTextId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const cur = elements.find((it) => it.id === selectedId);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setElMenu(null);
        setExtraSelectedIds([]);
        onSelect(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        const unlocked = elements.filter((it) => !it.locked).map((it) => it.id);
        if (unlocked.length > 0) {
          e.preventDefault();
          e.stopImmediatePropagation();
          onSelect(unlocked[0]!);
          setExtraSelectedIds(unlocked.slice(1));
        }
        return;
      }
      if (e.key === 'Enter' && !isMultiSelected && cur?.kind === 'text') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setEditingTextId(cur.id);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (isMultiSelected) {
          handleMultiDelete();
        } else if (selectedId) {
          setElMenu(null);
          onDeleteElement(selectedId);
          onSelect(null);
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (isMultiSelected) {
          handleMultiDuplicate();
        } else if (selectedId) {
          duplicateAndSelect(selectedId);
        }
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.shiftKey && e.key.toLowerCase() === 'h' && cur && cur.kind !== 'text') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onUpdateElement(cur.id, { flipX: !cur.flipX });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c' && cur) {
        e.preventDefault();
        e.stopImmediatePropagation();
        copyStyleOf(cur);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v' && cur) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pasteStyleTo(cur);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'l' && cur) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onUpdateElement(cur.id, { locked: true });
        setExtraSelectedIds([]);
        onSelect(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c' && activeSelectedIds.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCopyElements?.(activeSelectedIds);
        return;
      }
      if (onReorderElement && !isMultiSelected && selectedId && (e.key === ']' || e.key === '}')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onReorderElement(selectedId, e.metaKey || e.ctrlKey || e.shiftKey ? 'top' : 'up');
        return;
      }
      if (onReorderElement && !isMultiSelected && selectedId && (e.key === '[' || e.key === '{')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onReorderElement(selectedId, e.metaKey || e.ctrlKey || e.shiftKey ? 'bottom' : 'down');
        return;
      }
      const step = e.shiftKey ? 0.03 : 0.008;
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const patches: Record<string, Partial<CanvasElement>> = {};
        for (const id of activeSelectedIds) {
          const item = elements.find((it) => it.id === id);
          if (!item) continue;
          patches[id] = {
            x: Number(Math.max(0.03, Math.min(0.97, item.x + dx)).toFixed(4)),
            y: Number(Math.max(0.03, Math.min(0.97, item.y + dy)).toFixed(4)),
          };
        }
        applyBatchPatches(patches);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeSelectedIds.join(','),
    editingTextId,
    elements,
    isMultiSelected,
    onDeleteElement,
    onDuplicateElement,
    onReorderElement,
    onSelect,
    onUpdateElement,
    selectedId,
  ]);

  const startDrag = (
    e: ReactPointerEvent<HTMLElement>,
    el: CanvasElement,
    mode: DragMode,
  ) => {
    if (e.button !== 0 || editingTextId === el.id) return;
    e.preventDefault();
    e.stopPropagation();
    setElMenu(null);

    // Shift+Click toggles element in/out of multi-selection (Figma/Keynote standard)
    if (mode === 'move' && e.shiftKey) {
      if (selectedIdSet.has(el.id)) {
        const remaining = activeSelectedIds.filter((id) => id !== el.id);
        onSelect(remaining[0] ?? null);
        setExtraSelectedIds(remaining.slice(1));
      } else if (!selectedId) {
        onSelect(el.id);
        setExtraSelectedIds([]);
      } else {
        setExtraSelectedIds((prev) => (prev.includes(el.id) ? prev : [...prev, el.id]));
      }
      return;
    }

    const host = hostRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;

    // Clicking an element already inside multi-selection keeps the group for group move!
    const draggingGroup = mode === 'move' && isMultiSelected && selectedIdSet.has(el.id);
    if (!draggingGroup) {
      setExtraSelectedIds([]);
      onSelect(el.id);
    }

    const minAspect = el.kind === 'drawing' ? 0.005 : 0.05;
    const origAspect = Number.isFinite(el.aspect) && el.aspect > minAspect ? el.aspect : 1;
    const origFontSize = el.fontSize ?? 44;
    const selfDims = computeElementDrawSize(el, logicalWidth, 1, logicalHeight);
    const movingNormW = selfDims.width / Math.max(1, logicalWidth);
    const movingNormH = selfDims.height / Math.max(1, logicalHeight);

    const groupIds = draggingGroup ? [...activeSelectedIds] : undefined;
    const groupOrig: Record<string, { x: number; y: number }> | undefined = draggingGroup
      ? {}
      : undefined;
    let groupBox: { cx: number; cy: number; w: number; h: number } | undefined;

    if (draggingGroup && groupOrig && groupIds) {
      let minL = Infinity;
      let maxR = -Infinity;
      let minT = Infinity;
      let maxB = -Infinity;
      for (const gid of groupIds) {
        const gEl = elements.find((it) => it.id === gid);
        if (!gEl) continue;
        groupOrig[gid] = { x: gEl.x, y: gEl.y };
        const gd = computeElementDrawSize(gEl, logicalWidth, 1, logicalHeight);
        const gw = gd.width / Math.max(1, logicalWidth);
        const gh = gd.height / Math.max(1, logicalHeight);
        minL = Math.min(minL, gEl.x - gw / 2);
        maxR = Math.max(maxR, gEl.x + gw / 2);
        minT = Math.min(minT, gEl.y - gh / 2);
        maxB = Math.max(maxB, gEl.y + gh / 2);
      }
      if (Number.isFinite(minL)) {
        groupBox = {
          cx: (minL + maxR) / 2,
          cy: (minT + maxB) / 2,
          w: maxR - minL,
          h: maxB - minT,
        };
      }
    }

    const excludeSet = new Set(groupIds ?? [el.id]);
    const siblings: NormalizedBox[] = elements
      .filter((other) => !excludeSet.has(other.id))
      .map(toNormalizedBox);

    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      id: el.id,
      kind: el.kind,
      isFreeText: isFreeTextElement(el),
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origSize: el.size,
      origFontSize,
      origBoxHeight: el.boxHeight,
      origAspect,
      naturalAspect: el.naturalAspect,
      origRotation: el.rotation ?? 0,
      centerClientX: box.left + box.width * el.x,
      centerClientY: box.top + box.height * el.y,
      stageW: box.width,
      stageH: box.height,
      moved: false,
      liveX: el.x,
      liveY: el.y,
      liveSize: el.size,
      liveFontSize: origFontSize,
      liveBoxHeight: el.boxHeight,
      liveAspect: origAspect,
      liveAspectLabel: `${origAspect.toFixed(2)}:1`,
      liveAspectSnapped: false,
      liveRotation: el.rotation ?? 0,
      guides: [],
      spacingGuides: [],
      movingNormW,
      movingNormH,
      siblings,
      duplicateOnDrop: !draggingGroup && mode === 'move' && e.altKey && Boolean(onInsertElement),
      groupIds,
      groupOrig,
      groupBox,
      liveDx: 0,
      liveDy: 0,
    });
  };

  // Pure local state update at 60–120 FPS: ZERO canvas redraws during pointermove!
  const handleMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (!drag.moved && dist <= 3) return;
    if (!drag.moved && !drag.duplicateOnDrop && !drag.groupIds) {
      onDragElementIdChange?.(drag.id);
    }

    if (drag.mode === 'move') {
      const rawDx = (e.clientX - drag.startClientX) / Math.max(1, drag.stageW);
      const rawDy = (e.clientY - drag.startClientY) / Math.max(1, drag.stageH);

      if (drag.groupIds && drag.groupBox) {
        const snap = computeSmartSnap(
          {
            cx: Math.max(0.02, Math.min(0.98, drag.groupBox.cx + rawDx)),
            cy: Math.max(0.02, Math.min(0.98, drag.groupBox.cy + rawDy)),
            w: drag.groupBox.w,
            h: drag.groupBox.h,
          },
          drag.siblings,
        );
        const snappedDx = snap.x - drag.groupBox.cx;
        const snappedDy = snap.y - drag.groupBox.cy;
        setDrag((prev) =>
          prev
            ? {
                ...prev,
                moved: true,
                liveDx: snappedDx,
                liveDy: snappedDy,
                liveX: Number(Math.max(0.02, Math.min(0.98, prev.origX + snappedDx)).toFixed(4)),
                liveY: Number(Math.max(0.02, Math.min(0.98, prev.origY + snappedDy)).toFixed(4)),
                guides: snap.guides,
                spacingGuides: snap.spacingGuides,
              }
            : null,
        );
        return;
      }

      const rawX = Math.max(0.02, Math.min(0.98, drag.origX + rawDx));
      const rawY = Math.max(0.02, Math.min(0.98, drag.origY + rawDy));
      const snap = computeSmartSnap(
        { cx: rawX, cy: rawY, w: drag.movingNormW, h: drag.movingNormH },
        drag.siblings,
      );
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              moved: true,
              liveX: snap.x,
              liveY: snap.y,
              guides: snap.guides,
              spacingGuides: snap.spacingGuides,
            }
          : null,
      );
    } else if (drag.mode === 'width-r' || drag.mode === 'width-l') {
      const dxNorm = (e.clientX - drag.startClientX) / Math.max(1, drag.stageW);
      if (drag.mode === 'width-r') {
        const left = drag.origX - drag.origSize / 2;
        const nextSize = Math.max(0.12, Math.min(0.94, Math.min(0.98 - left, drag.origSize + dxNorm)));
        const nextX = left + nextSize / 2;
        setDrag((prev) =>
          prev
            ? { ...prev, moved: true, liveSize: Number(nextSize.toFixed(4)), liveX: Number(nextX.toFixed(4)) }
            : null,
        );
      } else {
        const right = drag.origX + drag.origSize / 2;
        const nextSize = Math.max(0.12, Math.min(0.94, Math.min(right - 0.02, drag.origSize - dxNorm)));
        const nextX = right - nextSize / 2;
        setDrag((prev) =>
          prev
            ? { ...prev, moved: true, liveSize: Number(nextSize.toFixed(4)), liveX: Number(nextX.toFixed(4)) }
            : null,
        );
      }
    } else if (
      drag.mode === 'resize-nw' ||
      drag.mode === 'resize-ne' ||
      drag.mode === 'resize-sw' ||
      drag.mode === 'resize-se'
    ) {
      // Figma/Keynote 4-corner proportional resize: pins diagonally opposite corner (hold Alt to pin center!)
      const sx = drag.mode === 'resize-ne' || drag.mode === 'resize-se' ? 1 : -1;
      const sy = drag.mode === 'resize-sw' || drag.mode === 'resize-se' ? 1 : -1;
      const dx = ((e.clientX - drag.startClientX) / Math.max(1, drag.stageW)) * sx;
      const dy = ((e.clientY - drag.startClientY) / Math.max(1, drag.stageH)) * sy;
      const centerAnchor = e.altKey;
      const mult = centerAnchor ? 2 : 1;
      const scaleX = (drag.movingNormW + dx * mult) / Math.max(0.015, drag.movingNormW);
      const scaleY = (drag.movingNormH + dy * mult) / Math.max(0.015, drag.movingNormH);
      const rawScale = (scaleX + scaleY) / 2;

      const minS = drag.kind === 'drawing' ? 0.008 : 0.05;
      const maxS = drag.kind === 'drawing' ? 1.0 : 0.94;
      const nextSize = Math.max(minS, Math.min(maxS, drag.origSize * rawScale));
      const actualScale = nextSize / Math.max(0.004, drag.origSize);

      let nextX = drag.origX;
      let nextY = drag.origY;
      if (!centerAnchor) {
        const anchorX = drag.origX - sx * (drag.movingNormW / 2);
        const anchorY = drag.origY - sy * (drag.movingNormH / 2);
        nextX = Math.max(0.02, Math.min(0.98, anchorX + sx * ((drag.movingNormW * actualScale) / 2)));
        nextY = Math.max(0.02, Math.min(0.98, anchorY + sy * ((drag.movingNormH * actualScale) / 2)));
      }

      const nextFontSize = drag.isFreeText
        ? Math.max(16, Math.min(180, Math.round(drag.origFontSize * actualScale)))
        : drag.origFontSize;
      const nextBoxHeight =
        drag.isFreeText && drag.origBoxHeight
          ? Number(Math.max(0.08, Math.min(0.92, drag.origBoxHeight * actualScale)).toFixed(4))
          : drag.origBoxHeight;

      setDrag((prev) =>
        prev
          ? {
              ...prev,
              moved: true,
              liveX: Number(nextX.toFixed(4)),
              liveY: Number(nextY.toFixed(4)),
              liveSize: Number(nextSize.toFixed(5)),
              liveFontSize: nextFontSize,
              liveBoxHeight: nextBoxHeight,
            }
          : null,
      );
    } else if (drag.mode === 'aspect') {
      const wLogical = Math.max(40, logicalWidth * drag.origSize);
      const origH = wLogical / Math.max(0.2, drag.origAspect);
      const dyLogical =
        ((e.clientY - drag.startClientY) / Math.max(1, drag.stageH)) * logicalHeight;
      const nextH = Math.max(40, origH + dyLogical * 2);
      const rawAspect = clampAspectRatio(wLogical / nextH);
      const snapped = snapAspectRatio(rawAspect, drag.naturalAspect);
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              moved: true,
              liveAspect: snapped.ratio,
              liveAspectLabel: snapped.label,
              liveAspectSnapped: snapped.snapped,
            }
          : null,
      );
    } else if (drag.mode === 'rotate') {
      const angleRad = Math.atan2(
        e.clientY - drag.centerClientY,
        e.clientX - drag.centerClientX,
      );
      let deg = Math.round((angleRad * 180) / Math.PI + 90);
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      const nearest15 = Math.round(deg / 15) * 15;
      if (Math.abs(deg - nearest15) <= 4) deg = nearest15;
      setDrag((prev) =>
        prev ? { ...prev, moved: true, liveRotation: deg } : null,
      );
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      if (drag.groupIds && drag.groupOrig) {
        const dx = drag.liveDx ?? 0;
        const dy = drag.liveDy ?? 0;
        const patches: Record<string, Partial<CanvasElement>> = {};
        for (const gid of drag.groupIds) {
          const o = drag.groupOrig[gid];
          if (!o) continue;
          patches[gid] = {
            x: Number(Math.max(0.02, Math.min(0.98, o.x + dx)).toFixed(4)),
            y: Number(Math.max(0.02, Math.min(0.98, o.y + dy)).toFixed(4)),
          };
        }
        applyBatchPatches(patches);
      } else if (drag.duplicateOnDrop && onInsertElement) {
        const origEl = elements.find((it) => it.id === drag.id);
        if (origEl) {
          const newId = `el-opt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
          onInsertElement({
            ...origEl,
            id: newId,
            x: drag.liveX,
            y: drag.liveY,
          });
          onSelect(newId);
        }
      } else {
        const patch: Partial<CanvasElement> = {
          x: drag.liveX,
          y: drag.liveY,
          size: drag.liveSize,
          aspect: drag.liveAspect,
          rotation: drag.liveRotation,
        };
        if (drag.isFreeText) {
          patch.fontSize = drag.liveFontSize;
          if (drag.liveBoxHeight !== undefined) {
            patch.boxHeight = drag.liveBoxHeight;
          }
        }
        onUpdateElement(drag.id, patch);
        onDragElementIdChange?.(null);
      }
    }
    setDrag(null);
  };

  const openElementMenu = (e: ReactMouseEvent<HTMLDivElement>, el: CanvasElement) => {
    e.preventDefault();
    e.stopPropagation();
    const host = hostRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    const xPct = Math.max(6, Math.min(70, ((e.clientX - box.left) / Math.max(1, box.width)) * 100));
    const yPct = Math.max(6, Math.min(68, ((e.clientY - box.top) / Math.max(1, box.height)) * 100));
    onSelect(el.id);
    setElMenu({ id: el.id, xPct, yPct });
  };

  if (elements.length === 0) return null;

  const cssScale = hostWidth > 0 && logicalWidth > 0 ? hostWidth / logicalWidth : 0.45;

  // Multi-select bounding box in % for group outline & floating align/distribute bar
  const multiBounds = (() => {
    if (!isMultiSelected) return null;
    let minL = Infinity;
    let maxR = -Infinity;
    let minT = Infinity;
    let maxB = -Infinity;
    for (const id of activeSelectedIds) {
      const el = elements.find((it) => it.id === id);
      if (!el) continue;
      const d = computeElementDrawSize(el, logicalWidth, 1, logicalHeight);
      const cx = drag?.moved && drag.groupIds?.includes(id) ? el.x + (drag.liveDx ?? 0) : el.x;
      const cy = drag?.moved && drag.groupIds?.includes(id) ? el.y + (drag.liveDy ?? 0) : el.y;
      const w = d.width / Math.max(1, logicalWidth);
      const h = d.height / Math.max(1, logicalHeight);
      minL = Math.min(minL, cx - w / 2);
      maxR = Math.max(maxR, cx + w / 2);
      minT = Math.min(minT, cy - h / 2);
      maxB = Math.max(maxB, cy + h / 2);
    }
    if (!Number.isFinite(minL)) return null;
    return {
      leftPct: minL * 100,
      topPct: minT * 100,
      widthPct: (maxR - minL) * 100,
      heightPct: (maxB - minT) * 100,
      centerXPct: ((minL + maxR) / 2) * 100,
      bottomPct: maxB * 100,
    };
  })();

  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0">
      {/* Figma-style Marquee Selection Rectangle */}
      {marquee?.active && (
        <div
          style={{
            left: `${Math.min(marquee.startX, marquee.curX) * 100}%`,
            top: `${Math.min(marquee.startY, marquee.curY) * 100}%`,
            width: `${Math.abs(marquee.curX - marquee.startX) * 100}%`,
            height: `${Math.abs(marquee.curY - marquee.startY) * 100}%`,
          }}
          className="pointer-events-none absolute z-45 rounded-xs border border-[#7C3AED] bg-[#7C3AED]/12"
        />
      )}

      {/* Multi-Select Group Bounding Box + Floating Align & Distribute Bar */}
      {multiBounds && !editingTextId && (
        <>
          <div
            style={{
              left: `${multiBounds.leftPct}%`,
              top: `${multiBounds.topPct}%`,
              width: `${multiBounds.widthPct}%`,
              height: `${multiBounds.heightPct}%`,
            }}
            className="pointer-events-none absolute z-20 rounded-md border border-dashed border-[#7C3AED]/75 bg-[#7C3AED]/[0.03]"
          />
          {!drag?.moved && (
            <CanvasMultiSelectBar
              count={activeSelectedIds.length}
              slideTotal={slideTotal}
              leftPct={multiBounds.centerXPct}
              topPct={multiBounds.topPct < 10 ? multiBounds.bottomPct : multiBounds.topPct}
              placeBelow={multiBounds.topPct < 10}
              onAlign={handleMultiAlign}
              onDistribute={handleMultiDistribute}
              onDuplicate={handleMultiDuplicate}
              onApplyToAllSlides={
                onApplyElementsToAllSlides
                  ? () => onApplyElementsToAllSlides(activeSelectedIds)
                  : undefined
              }
              onDelete={handleMultiDelete}
            />
          )}
        </>
      )}

      {/* Keynote-style Smart Alignment Guides (violet = canvas center/margin, amber = object edge/center) */}
      {drag?.moved &&
        drag.mode === 'move' &&
        drag.guides.map((g, idx) =>
          g.orientation === 'v' ? (
            <div
              key={`gv-${idx}`}
              style={{
                left: `${g.pos * 100}%`,
                top: `${g.from * 100}%`,
                height: `${Math.max(4, (g.to - g.from) * 100)}%`,
              }}
              className={`pointer-events-none absolute z-35 w-px -translate-x-1/2 border-l border-dashed ${
                g.source === 'object' ? 'border-[#F59E0B]' : 'border-[#7C3AED]'
              }`}
            />
          ) : (
            <div
              key={`gh-${idx}`}
              style={{
                top: `${g.pos * 100}%`,
                left: `${g.from * 100}%`,
                width: `${Math.max(4, (g.to - g.from) * 100)}%`,
              }}
              className={`pointer-events-none absolute z-35 h-px -translate-y-1/2 border-t border-dashed ${
                g.source === 'object' ? 'border-[#F59E0B]' : 'border-[#7C3AED]'
              }`}
            />
          ),
        )}

      {/* Keynote-style Equal-Spacing Gap Guides (amber double-tick bars when gaps match) */}
      {drag?.moved &&
        drag.mode === 'move' &&
        drag.spacingGuides.map((sg, idx) =>
          sg.orientation === 'h' ? (
            <div
              key={`sgh-${idx}`}
              style={{
                left: `${sg.from * 100}%`,
                width: `${Math.max(0.5, (sg.to - sg.from) * 100)}%`,
                top: `${sg.crossPos * 100}%`,
              }}
              className="pointer-events-none absolute z-36 flex h-3 -translate-y-1/2 items-center justify-between"
            >
              <span className="h-2.5 w-0.5 bg-[#F59E0B]" />
              <span className="h-0.5 flex-1 bg-[#F59E0B]" />
              <span className="h-2.5 w-0.5 bg-[#F59E0B]" />
            </div>
          ) : (
            <div
              key={`sgv-${idx}`}
              style={{
                top: `${sg.from * 100}%`,
                height: `${Math.max(0.5, (sg.to - sg.from) * 100)}%`,
                left: `${sg.crossPos * 100}%`,
              }}
              className="pointer-events-none absolute z-36 flex w-3 -translate-x-1/2 flex-col items-center justify-between"
            >
              <span className="h-0.5 w-2.5 bg-[#F59E0B]" />
              <span className="w-0.5 flex-1 bg-[#F59E0B]" />
              <span className="h-0.5 w-2.5 bg-[#F59E0B]" />
            </div>
          ),
        )}

      {elements.map((el) => {
        if (el.locked) return null;
        const selected = selectedIdSet.has(el.id);
        const isSingleSelected = selected && !isMultiSelected;
        const isGroupDragged = Boolean(drag?.moved && drag.groupIds?.includes(el.id));
        const isDraggingThis = Boolean(drag?.id === el.id && drag.moved && !drag.groupIds);
        const isEditingThisText = editingTextId === el.id;
        const isImage = el.kind === 'image';
        const isFreeText = isFreeTextElement(el);
        const isArtText = el.kind === 'text' && !isFreeText;
        const isDrawing = el.kind === 'drawing';

        const curX = isGroupDragged
          ? Math.max(0.02, Math.min(0.98, el.x + (drag?.liveDx ?? 0)))
          : isDraggingThis
            ? drag!.liveX
            : el.x;
        const curY = isGroupDragged
          ? Math.max(0.02, Math.min(0.98, el.y + (drag?.liveDy ?? 0)))
          : isDraggingThis
            ? drag!.liveY
            : el.y;
        const curSize = isDraggingThis ? drag!.liveSize : el.size;
        const curFontSize = isDraggingThis ? drag!.liveFontSize : el.fontSize ?? 44;
        const curBoxHeight = isDraggingThis ? drag!.liveBoxHeight : el.boxHeight;
        const curAspect = isDraggingThis ? drag!.liveAspect : el.aspect;
        const curRot = isDraggingThis ? drag!.liveRotation : el.rotation;

        const { width: wLogical, height: hLogical } = computeElementDrawSize(
          {
            ...el,
            textContent: isEditingThisText && isFreeText ? draftEditText || ' ' : el.textContent,
            size: curSize,
            aspect: curAspect,
            fontSize: curFontSize,
            boxHeight: curBoxHeight,
          },
          logicalWidth,
          1,
          logicalHeight,
        );
        const wPct = (wLogical / Math.max(1, logicalWidth)) * 100;
        const hPct = (hLogical / Math.max(1, logicalHeight)) * 100;
        const leftPct = curX * 100 - wPct / 2;
        const topPct =
          isEditingThisText && isFreeText && editingAnchorTopRef.current !== null
            ? editingAnchorTopRef.current * 100
            : curY * 100 - hPct / 2;

        const curLayer = el.layer ?? 'front';
        const curFrame = el.frameStyle ?? 'rounded';

        const effectiveFont =
          (el.fontId ? fonts.find((f) => f.id === el.fontId) : undefined) ?? activeFont;
        const freeFontStack = effectiveFont
          ? getFontStack(effectiveFont, latinFontId)
          : '"LXGW WenKai", "Noto Sans SC", sans-serif';
        const freeTextColor =
          el.colorMode === 'custom' && el.customColor
            ? el.customColor
            : el.colorMode === 'theme-accent'
              ? el.textBgStyle === 'accent'
                ? '#FFFFFF'
                : activeTheme.accent
              : el.textBgStyle === 'dark' || el.textBgStyle === 'accent'
                ? '#FFFFFF'
                : el.textBgStyle === 'light'
                  ? '#181426'
                  : activeTheme.ink;

        const liveImgSrc =
          isDraggingThis && isImage && el.imageSrc
            ? inlineImages?.[el.imageSrc]?.src ?? el.imageSrc
            : null;
        const liveSvgUrl =
          isDraggingThis && !isArtText && !isFreeText && !isImage
            ? (() => {
                const { color, altColor } = resolveElementColor(el, activeTheme);
                const svg = renderTokenizedSvg(el.viewBox, el.svgBody, color, altColor);
                return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
              })()
            : null;
        const preset = isArtText ? textPresetById(el.textPresetId ?? el.assetId) : undefined;

        return (
          <div
            key={el.id}
            data-joka-interactive="element"
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              width: `${wPct}%`,
              height: `${hPct}%`,
              transform: curRot ? `rotate(${curRot}deg)` : undefined,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.shiftKey) return;
              if (!isMultiSelected || !selectedIdSet.has(el.id)) {
                setExtraSelectedIds([]);
                onSelect(el.id);
              }
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (el.kind === 'text') {
                setExtraSelectedIds([]);
                onSelect(el.id);
                setEditingTextId(el.id);
              } else if (
                el.kind === 'image' &&
                el.naturalAspect &&
                Math.abs(el.aspect - el.naturalAspect) > 0.03
              ) {
                onUpdateElement(el.id, { aspect: el.naturalAspect });
              }
            }}
            onPointerDown={(e) => startDrag(e, el, 'move')}
            onPointerMove={handleMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onContextMenu={(e) => openElementMenu(e, el)}
            className={`group/el pointer-events-auto absolute cursor-move rounded-md transition-colors ${
              isGroupDragged
                ? 'z-30 bg-[#7C3AED]/10 ring-2 ring-[#7C3AED]'
                : selected
                  ? 'z-25 ring-2 ring-[#7C3AED]'
                  : curLayer === 'behind'
                    ? 'z-5 ring-1 ring-transparent hover:ring-[#7C3AED]/60'
                    : 'z-15 ring-1 ring-transparent hover:ring-[#7C3AED]/60'
            }`}
          >
            {/* Expanded invisible hit target for thin freehand strokes (preserves exact visual bbox!) */}
            {isDrawing && <div className="pointer-events-auto absolute -inset-2" />}

            {/* 120FPS GPU Live Preview while dragging */}
            {isDraggingThis && liveImgSrc && (
              <img
                src={liveImgSrc}
                alt=""
                draggable={false}
                style={{
                  opacity: el.opacity ?? 1,
                  transform: el.flipX ? 'scaleX(-1)' : undefined,
                }}
                className={`pointer-events-none h-full w-full object-cover ${
                  curFrame === 'polaroid'
                    ? 'rounded-xs border-4 border-b-8 border-white shadow-lg'
                    : curFrame === 'circle'
                      ? 'rounded-full shadow-xl'
                      : curFrame === 'arch'
                        ? 'rounded-t-full rounded-b-md shadow-xl'
                        : curFrame === 'shadow'
                          ? 'rounded-lg shadow-xl'
                          : curFrame === 'rounded'
                            ? 'rounded-lg'
                            : ''
                }`}
              />
            )}
            {isDraggingThis && liveSvgUrl && (
              <img
                src={liveSvgUrl}
                alt=""
                draggable={false}
                style={{
                  opacity: el.opacity ?? 1,
                  transform: el.flipX ? 'scaleX(-1)' : undefined,
                }}
                className="pointer-events-none h-full w-full object-fill"
              />
            )}
            {isDraggingThis && isFreeText && (
              <div
                style={{
                  opacity: el.opacity ?? 1,
                  color: freeTextColor,
                  fontFamily: freeFontStack,
                  fontSize: `${Math.max(10, Math.round(curFontSize * cssScale))}px`,
                  fontWeight: el.fontWeight === 'bold' ? 700 : effectiveFont?.weight ?? 500,
                  fontStyle: el.fontItalic ? 'italic' : 'normal',
                  letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
                  textAlign: el.textAlign ?? 'left',
                  lineHeight: el.lineHeight ?? 1.35,
                  backgroundColor:
                    el.textBgStyle === 'light'
                      ? 'rgba(255,253,248,0.94)'
                      : el.textBgStyle === 'glass'
                        ? activeTheme.dark
                          ? 'rgba(20,17,32,0.54)'
                          : 'rgba(255,255,255,0.72)'
                        : el.textBgStyle === 'dark'
                          ? 'rgba(20,17,32,0.88)'
                          : el.textBgStyle === 'accent'
                            ? activeTheme.accent
                            : 'transparent',
                  border:
                    el.textBgStyle === 'light' || el.textBgStyle === 'glass'
                      ? '1px solid rgba(24,20,38,0.09)'
                      : el.textBgStyle === 'dark'
                        ? '1px solid rgba(255,255,255,0.18)'
                        : undefined,
                }}
                className="pointer-events-none flex h-full w-full items-center overflow-hidden rounded-[14px] px-3 py-2 whitespace-pre-wrap break-words shadow-md"
              >
                <span className="w-full">{el.textContent || '双击输入文字'}</span>
              </div>
            )}
            {isDraggingThis && isArtText && (
              <div
                style={{
                  opacity: el.opacity ?? 1,
                  color: preset?.pill ? preset.pill.ink : preset?.color ?? activeTheme.ink,
                  backgroundColor: preset?.pill?.bg ?? 'transparent',
                }}
                className="pointer-events-none flex h-full w-full items-center justify-center rounded-md px-1 text-center text-[13px] font-bold"
              >
                <span className="truncate">{el.textContent || preset?.sample || el.label}</span>
              </div>
            )}

            {/* Live HUD pill during aspect / font scale resize */}
            {isDraggingThis &&
              (drag?.mode === 'aspect' ||
                (isFreeText &&
                  (drag?.mode === 'resize-nw' ||
                    drag?.mode === 'resize-ne' ||
                    drag?.mode === 'resize-sw' ||
                    drag?.mode === 'resize-se'))) && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="rounded-full bg-[#181426]/90 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-white shadow-lg ring-1 ring-white/20">
                  {drag.mode === 'aspect'
                    ? drag.liveAspectSnapped
                      ? `${drag.liveAspectLabel} · 吸附`
                      : drag.liveAspectLabel
                    : `${curFontSize}px`}
                </span>
              </div>
            )}

            {/* Inline Multi-Line Freeform Text Editor (WYSIWYG + CJK IME Safe) */}
            {isEditingThisText && isFreeText && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                style={{
                  backgroundColor:
                    el.textBgStyle === 'dark'
                      ? '#141120'
                      : el.textBgStyle === 'accent'
                        ? activeTheme.accent
                        : activeTheme.dark && el.textBgStyle !== 'light'
                          ? '#141120'
                          : '#FFFFFF',
                }}
                className="absolute inset-0 z-40 flex items-center rounded-lg p-1.5 shadow-xl ring-2 ring-[#7C3AED]"
              >
                <textarea
                  ref={freeTextareaRef}
                  value={draftEditText}
                  placeholder="支持 Markdown（# 标题 / - 列点 / 1. 有序 / **加粗** / ==高亮==，Esc 完成）…"
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingRef.current = false;
                    const val = e.currentTarget.value;
                    setDraftEditText(val);
                    commitInlineText(el, val);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftEditText(val);
                    if (!isComposingRef.current) {
                      commitInlineText(el, val);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || isComposingRef.current) return;
                    if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                      e.preventDefault();
                      commitInlineText(el, draftEditText, true);
                      setEditingTextId(null);
                      return;
                    }
                    // Smart Markdown list auto-continuation on Enter (Notion/Obsidian UX)
                    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
                      const ta = e.currentTarget;
                      const pos = ta.selectionStart ?? draftEditText.length;
                      const endPos = ta.selectionEnd ?? pos;
                      if (pos === endPos) {
                        const lineStart = draftEditText.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
                        const curLine = draftEditText.slice(lineStart, pos);
                        const taskM = curLine.match(/^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/);
                        const bulletM = curLine.match(/^(\s*[-*+•]\s+)(.*)$/);
                        const numM = curLine.match(/^(\s*)(\d+)([.)]\s+)(.*)$/);
                        if (taskM || bulletM || numM) {
                          e.preventDefault();
                          const body = (taskM?.[2] ?? bulletM?.[2] ?? numM?.[4] ?? '').trim();
                          let nextVal: string;
                          let nextCaret: number;
                          if (!body) {
                            // Empty list item -> exit list cleanly
                            nextVal = draftEditText.slice(0, lineStart) + draftEditText.slice(pos);
                            nextCaret = lineStart;
                          } else {
                            const nextPrefix = taskM
                              ? taskM[1]!.replace(/\[[xX]\]/, '[ ]')
                              : bulletM
                                ? bulletM[1]!
                                : `${numM![1]}${Number(numM![2]) + 1}${numM![3]}`;
                            nextVal =
                              draftEditText.slice(0, pos) +
                              '\n' +
                              nextPrefix +
                              draftEditText.slice(pos);
                            nextCaret = pos + 1 + nextPrefix.length;
                          }
                          setDraftEditText(nextVal);
                          commitInlineText(el, nextVal);
                          window.requestAnimationFrame(() => {
                            ta.setSelectionRange(nextCaret, nextCaret);
                          });
                        }
                      }
                    }
                  }}
                  onBlur={() => {
                    commitInlineText(el, draftEditText, true);
                    setEditingTextId(null);
                  }}
                  spellCheck={false}
                  style={{
                    color: freeTextColor,
                    fontFamily: freeFontStack,
                    fontSize: `${Math.max(11, Math.round(curFontSize * cssScale))}px`,
                    fontWeight: el.fontWeight === 'bold' ? 700 : effectiveFont?.weight ?? 500,
                    fontStyle: el.fontItalic ? 'italic' : 'normal',
                    letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
                    textAlign: el.textAlign ?? 'left',
                    lineHeight: el.lineHeight ?? 1.35,
                  }}
                  className="h-full w-full resize-none bg-transparent outline-none"
                />
              </div>
            )}

            {/* Inline Double-Click Art-Text Editor (CJK IME Safe) */}
            {isEditingThisText && isArtText && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-40 flex items-center justify-center rounded-md bg-white p-1 shadow-lg ring-2 ring-[#7C3AED]"
              >
                <input
                  ref={artInputRef}
                  type="text"
                  value={draftEditText}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingRef.current = false;
                    const val = e.currentTarget.value;
                    setDraftEditText(val);
                    commitInlineText(el, val);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftEditText(val);
                    if (!isComposingRef.current) {
                      commitInlineText(el, val);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || isComposingRef.current) return;
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.preventDefault();
                      commitInlineText(el, draftEditText);
                      setEditingTextId(null);
                    }
                  }}
                  onBlur={() => {
                    commitInlineText(el, draftEditText);
                    setEditingTextId(null);
                  }}
                  style={{ fontFamily: freeFontStack }}
                  className="w-full bg-transparent text-center text-[12px] font-bold text-[#181426] outline-none"
                />
              </div>
            )}

            {/* Floating contextual toolbar when single-selected */}
            {isSingleSelected && !isDraggingThis && !isEditingThisText && (
              <CanvasElementToolbar
                el={el}
                activeTheme={activeTheme}
                fonts={fonts}
                rotation={curRot}
                placeBelow={topPct < 14}
                onStartEditText={() => setEditingTextId(el.id)}
                onUpdate={(patch) => onUpdateElement(el.id, patch)}
                onReorder={onReorderElement ? (op) => onReorderElement(el.id, op) : undefined}
                onDuplicate={() => duplicateAndSelect(el.id)}
                onDelete={() => {
                  onDeleteElement(el.id);
                  onSelect(null);
                }}
                onCutout={onCutoutElement ? () => onCutoutElement(el.id) : undefined}
              />
            )}

            {/* Freeform text left/right width-reflow handles (Figma Dual Behavior!) */}
            {isFreeText && !isEditingThisText && !isMultiSelected && (
              <>
                <div
                  onPointerDown={(e) => startDrag(e, el, 'width-l')}
                  onPointerMove={handleMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={`absolute -left-2 top-1/2 z-30 flex h-8 w-3.5 -translate-y-1/2 cursor-ew-resize items-center justify-center transition-opacity duration-150 ${
                    selected ? 'opacity-100' : 'opacity-0 group-hover/el:opacity-100'
                  }`}
                >
                  <span className="h-5 w-1.5 rounded-full bg-[#7C3AED] shadow-sm ring-2 ring-white" />
                </div>
                <div
                  onPointerDown={(e) => startDrag(e, el, 'width-r')}
                  onPointerMove={handleMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={`absolute -right-2 top-1/2 z-30 flex h-8 w-3.5 -translate-y-1/2 cursor-ew-resize items-center justify-center transition-opacity duration-150 ${
                    selected ? 'opacity-100' : 'opacity-0 group-hover/el:opacity-100'
                  }`}
                >
                  <span className="h-5 w-1.5 rounded-full bg-[#7C3AED] shadow-sm ring-2 ring-white" />
                </div>
              </>
            )}

            {/* Floating-image bottom-center aspect-ratio drag handle */}
            {isImage && !isEditingThisText && !isMultiSelected && (
              <div
                onPointerDown={(e) => startDrag(e, el, 'aspect')}
                onPointerMove={handleMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`absolute -bottom-2 left-1/2 z-30 flex h-3.5 w-12 -translate-x-1/2 cursor-ns-resize items-center justify-center transition-opacity duration-150 ${
                  selected ? 'opacity-100' : 'opacity-0 group-hover/el:opacity-100'
                }`}
              >
                <span className="h-1.5 w-8 rounded-full bg-[#7C3AED] shadow-md ring-2 ring-white" />
              </div>
            )}

            {/* Rotation handle (bottom-center stem when single-selected) */}
            {isSingleSelected && !isEditingThisText && (
              <div
                onPointerDown={(e) => startDrag(e, el, 'rotate')}
                onPointerMove={handleMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`absolute left-1/2 z-30 flex h-4 w-4 -translate-x-1/2 cursor-grab items-center justify-center rounded-full bg-white text-[#7C3AED] shadow-md ring-1 ring-[#7C3AED]/60 active:cursor-grabbing ${
                  isImage ? '-bottom-7' : '-bottom-6'
                }`}
              >
                <RotateCw size={9} />
              </div>
            )}

            {isDraggingThis && drag?.mode === 'rotate' && (
              <span className="pointer-events-none absolute -bottom-12 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#181426]/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-white shadow-md">
                {drag.liveRotation}°
              </span>
            )}

            {/* Figma/Keynote 4-Corner Opposite-Anchor Proportional Resize Handles (hold Alt for center anchor) */}
            {!isEditingThisText && !isMultiSelected && (
              <>
                {(
                  [
                    { mode: 'resize-nw' as const, pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                    { mode: 'resize-ne' as const, pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                    { mode: 'resize-sw' as const, pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                    { mode: 'resize-se' as const, pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                  ] as const
                ).map((h) => (
                  <div
                    key={h.mode}
                    onPointerDown={(e) => startDrag(e, el, h.mode)}
                    onPointerMove={handleMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className={`absolute ${h.pos} z-30 h-3 w-3 rounded-full bg-[#7C3AED] shadow-md ring-2 ring-white transition-opacity duration-150 ${
                      selected ? 'opacity-100' : 'opacity-0 group-hover/el:opacity-100'
                    }`}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}

      {elMenu &&
        (() => {
          const target = elements.find((it) => it.id === elMenu.id);
          if (!target) return null;
          const isBehind = (target.layer ?? 'front') === 'behind';
          return (
            <CanvasElementContextMenu
              target={target}
              xPct={elMenu.xPct}
              yPct={elMenu.yPct}
              slideTotal={slideTotal}
              hasCopiedStyle={Boolean(copiedStyle)}
              hasCopiedElements={hasCopiedElements}
              onReorder={onReorderElement ? (op) => onReorderElement(target.id, op) : undefined}
              onAlignCenterX={() => onUpdateElement(target.id, { x: 0.5 })}
              onAlignCenterY={() => onUpdateElement(target.id, { y: 0.5 })}
              onCopyStyle={() => copyStyleOf(target)}
              onPasteStyle={() => pasteStyleTo(target)}
              onCopyElement={onCopyElements ? () => onCopyElements([target.id]) : undefined}
              onPasteElements={onPasteElements ? pasteCopiedAndSelect : undefined}
              onApplyToAllSlides={
                onApplyElementsToAllSlides
                  ? () => onApplyElementsToAllSlides([target.id])
                  : undefined
              }
              onToggleFlipX={
                target.kind !== 'text'
                  ? () => onUpdateElement(target.id, { flipX: !target.flipX })
                  : undefined
              }
              onToggleLock={() => {
                onUpdateElement(target.id, { locked: true });
                onSelect(null);
              }}
              onToggleLayer={() =>
                onUpdateElement(target.id, { layer: isBehind ? 'front' : 'behind' })
              }
              onDuplicate={() => duplicateAndSelect(target.id)}
              onDelete={() => {
                onDeleteElement(target.id);
                onSelect(null);
              }}
              onClose={() => setElMenu(null)}
            />
          );
        })()}
    </div>
  );
}
