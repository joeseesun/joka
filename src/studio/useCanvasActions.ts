/**
 * [INPUT]: depends on react, applyLocalCutoutToDataUrl from ../core/cutout, clampAspectRatio from ../core/aspectSnap, inlineImageOps from ../core/inlineImageOps, filterElementsForSlide/patchSlideOverride/reorderSlideCanvasElement/stampElementSlide from ../core/slideState, loadHtmlImage from ../lib/mediaStorage, CanvasElement/PhotoMode/PosterInput/PosterSlide/UserPrefs from ../core/types, ToastMessage from ../components/ui/Toast
 * [OUTPUT]: exports useCanvasActions hook bundling per-slide inline image ops, side-by-side conversion, floating image upload/conversion/cutout, Unsplash photo insertion, and slide-scoped freeform canvas element CRUD
 * [POS]: direct-manipulation canvas action coordinator inside src/studio/, guaranteeing every element and text-clear action stays scoped to the active slide
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { clampAspectRatio } from '../core/aspectSnap';
import type { LayerReorderOp } from '../core/canvasElements';
import { applyLocalCutoutToDataUrl } from '../core/cutout';
import {
  insertSideBySideImageInText,
  removeInlineImageFromText,
  replaceInlineImageInText,
  splitImageRowToStackInText,
  swapInlineImagesInText,
} from '../core/inlineImageOps';
import {
  cloneElementsForSlide,
  cloneElementsToAllSlides,
  filterElementsForSlide,
  patchSlideOverride,
  reorderSlideCanvasElement,
  stampElementSlide,
} from '../core/slideState';
import type {
  CanvasElement,
  PhotoMode,
  PosterInput,
  PosterSlide,
  UserPrefs,
} from '../core/types';
import { loadHtmlImage } from '../lib/mediaStorage';
import type { ToastMessage } from '../components/ui/Toast';

async function measureAspectFromSrc(src: string): Promise<number> {
  try {
    const img = await loadHtmlImage(src);
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      return Number(clampAspectRatio(img.naturalWidth / img.naturalHeight).toFixed(3));
    }
  } catch {
    // Fallback to classic 4:3
  }
  return 1.333;
}

function createFloatingImageId(): string {
  return `el-img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface UseCanvasActionsOptions {
  inputRef: MutableRefObject<PosterInput>;
  prefsRef: MutableRefObject<UserPrefs>;
  slides: PosterSlide[];
  clampedSlideIndex: number;
  photoDataUrl: string | null;
  photoMode: PhotoMode;
  photoAspectRatio?: number;
  inlineImageUrls: Record<string, string>;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  setPrefs: Dispatch<SetStateAction<UserPrefs>>;
  handleEditSlideText: (slideIndex: number, nextText: string) => void;
  handleClearSlidePhoto: () => Promise<void>;
  handleApplySlidePhotoDataUrl: (
    dataUrl: string,
    notifyText?: string,
    preferredMode?: PhotoMode,
  ) => Promise<boolean>;
  handlePromoteInlineImageToSlidePhoto: (ref: string) => Promise<boolean>;
  registerInlineImageFile: (file: File) => Promise<string | null>;
  registerInlineImageDataUrl: (dataUrl: string) => Promise<string | null>;
  removeInlineImage: (ref: string) => void;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: { label: string; onAction: () => void },
  ) => void;
}

export function useCanvasActions({
  inputRef,
  prefsRef,
  slides,
  clampedSlideIndex,
  photoDataUrl,
  photoMode,
  photoAspectRatio,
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
}: UseCanvasActionsOptions) {
  const slideTotal = slides.length;
  const copiedClipboardRef = useRef<{
    elements: CanvasElement[];
    sourceSlideIndex: number;
    sameSlidePasteCount: number;
  } | null>(null);
  const [copiedElementsCount, setCopiedElementsCount] = useState(0);

  const getActiveSlideText = useCallback(
    () => slides[clampedSlideIndex]?.text ?? inputRef.current.text,
    [clampedSlideIndex, inputRef, slides],
  );

  // 1. Convert current slide's Hero Photo + New Image into a 2-up Adaptive Side-by-Side Row
  const handleAddSideBySideFromHero = useCallback(
    (file: File, side: 'left' | 'right') => {
      void (async () => {
        const prevUrl = photoDataUrl;
        const prevMode = photoMode;
        const prevText = getActiveSlideText();
        const targetIdx = clampedSlideIndex;
        const newRef = await registerInlineImageFile(file);
        if (!newRef) return;
        let heroRef: string | null = null;
        if (prevUrl) {
          heroRef = await registerInlineImageDataUrl(prevUrl);
        }
        const pairLines = heroRef
          ? side === 'left'
            ? `![](${newRef}#grid)\n![](${heroRef}#grid)`
            : `![](${heroRef}#grid)\n![](${newRef}#grid)`
          : `![](${newRef})`;
        const nextText = prevText.trim() ? `${pairLines}\n\n${prevText.trim()}` : pairLines;
        handleEditSlideText(targetIdx, nextText);
        if (prevUrl) {
          await handleClearSlidePhoto();
        }
        showToast('已转为并排双图（自适应宽度分割）', 'success', {
          label: '撤销',
          onAction: () => {
            handleEditSlideText(targetIdx, prevText);
            if (prevUrl) {
              void handleApplySlidePhotoDataUrl(
                prevUrl,
                undefined,
                prevMode === 'none' ? 'top' : prevMode,
              );
            }
          },
        });
      })();
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleApplySlidePhotoDataUrl,
      handleClearSlidePhoto,
      handleEditSlideText,
      photoDataUrl,
      photoMode,
      registerInlineImageDataUrl,
      registerInlineImageFile,
      showToast,
    ],
  );

  // 2. Inline Image Delete / Replace / Side-by-Side / Reorder / Split / Promote / Body Insert
  const handleDeleteInlineImage = useCallback(
    (src: string) => {
      const prevText = getActiveSlideText();
      const nextText = removeInlineImageFromText(prevText, src);
      if (nextText === prevText) return;
      handleEditSlideText(clampedSlideIndex, nextText);
      showToast('已移除卡片内图片', 'info', {
        label: '撤销',
        onAction: () => handleEditSlideText(clampedSlideIndex, prevText),
      });
    },
    [clampedSlideIndex, getActiveSlideText, handleEditSlideText, showToast],
  );

  const handleReplaceInlineImageFile = useCallback(
    (oldSrc: string, file: File) => {
      void (async () => {
        const newRef = await registerInlineImageFile(file);
        if (!newRef) return;
        const nextText = replaceInlineImageInText(getActiveSlideText(), oldSrc, newRef);
        handleEditSlideText(clampedSlideIndex, nextText);
        removeInlineImage(oldSrc);
      })();
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleEditSlideText,
      registerInlineImageFile,
      removeInlineImage,
    ],
  );

  const handleAddSideBySideInlineFile = useCallback(
    (anchorSrc: string, file: File, side: 'left' | 'right') => {
      void (async () => {
        const newRef = await registerInlineImageFile(file);
        if (!newRef) return;
        const nextText = insertSideBySideImageInText(getActiveSlideText(), anchorSrc, newRef, side);
        handleEditSlideText(clampedSlideIndex, nextText);
      })();
    },
    [clampedSlideIndex, getActiveSlideText, handleEditSlideText, registerInlineImageFile],
  );

  const handleSwapInlineImages = useCallback(
    (srcA: string, srcB: string) => {
      const nextText = swapInlineImagesInText(getActiveSlideText(), srcA, srcB);
      handleEditSlideText(clampedSlideIndex, nextText);
    },
    [clampedSlideIndex, getActiveSlideText, handleEditSlideText],
  );

  const handleSplitInlineRowToStack = useCallback(
    (rowSrcs: string[]) => {
      const nextText = splitImageRowToStackInText(getActiveSlideText(), rowSrcs);
      handleEditSlideText(clampedSlideIndex, nextText);
    },
    [clampedSlideIndex, getActiveSlideText, handleEditSlideText],
  );

  const handlePromoteInlineToHero = useCallback(
    (src: string) => {
      void (async () => {
        const ok = await handlePromoteInlineImageToSlidePhoto(src);
        if (!ok) return;
        const nextText = removeInlineImageFromText(getActiveSlideText(), src);
        handleEditSlideText(clampedSlideIndex, nextText);
      })();
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleEditSlideText,
      handlePromoteInlineImageToSlidePhoto,
    ],
  );

  const handleInsertBodyImageFile = useCallback(
    (file: File) => {
      void (async () => {
        const ref = await registerInlineImageFile(file);
        if (!ref) return;
        const prev = getActiveSlideText().trim();
        const next = prev ? `${prev}\n\n![](${ref})` : `![](${ref})`;
        handleEditSlideText(clampedSlideIndex, next);
      })();
    },
    [clampedSlideIndex, getActiveSlideText, handleEditSlideText, registerInlineImageFile],
  );

  // 3. Slide-Scoped Freeform Canvas Elements (Stickers / Icons / Shapes / Decor / Drawings / Art Text / Floating Images)
  const handleInsertElement = useCallback(
    (el: CanvasElement) => {
      const stamped = stampElementSlide(el, el.slideIndex ?? clampedSlideIndex);
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), stamped],
      }));
    },
    [clampedSlideIndex, setInput],
  );

  const handleUpdateElement = useCallback(
    (id: string, patch: Partial<CanvasElement>) => {
      setInput((prev) => ({
        ...prev,
        elements: (prev.elements ?? []).map((el) => (el.id === id ? { ...el, ...patch } : el)),
      }));
    },
    [setInput],
  );

  /** Atomic batch update for multi-select move / align / distribute (pushes 1 single Undo step) */
  const handleBatchUpdateElements = useCallback(
    (patches: Record<string, Partial<CanvasElement>>) => {
      const keys = Object.keys(patches);
      if (keys.length === 0) return;
      setInput((prev) => ({
        ...prev,
        elements: (prev.elements ?? []).map((el) =>
          patches[el.id] ? { ...el, ...patches[el.id] } : el,
        ),
      }));
    },
    [setInput],
  );

  /** Atomic batch duplicate for multi-select ⌘D (pushes 1 single Undo step) */
  const handleBatchDuplicateElements = useCallback(
    (ids: string[]): string[] => {
      const idSet = new Set(ids);
      const originals = (inputRef.current.elements ?? []).filter((el) => idSet.has(el.id));
      if (originals.length === 0) return [];
      const baseTs = Date.now().toString(36);
      const copies: CanvasElement[] = originals.map((orig, idx) => ({
        ...orig,
        id: `el-copy-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        slideIndex: orig.slideIndex ?? clampedSlideIndex,
        locked: false,
        x: Math.min(0.94, Number((orig.x + 0.03).toFixed(4))),
        y: Math.min(0.94, Number((orig.y + 0.03).toFixed(4))),
      }));
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), ...copies],
      }));
      return copies.map((c) => c.id);
    },
    [clampedSlideIndex, inputRef, setInput],
  );

  /** Atomic batch delete for multi-select Delete/Backspace (pushes 1 single Undo step + Toast undo) */
  const handleBatchDeleteElements = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const prevElements = inputRef.current.elements ?? [];
      const removed = prevElements.filter((el) => idSet.has(el.id));
      if (removed.length === 0) return;
      setInput((prev) => ({
        ...prev,
        elements: (prev.elements ?? []).filter((el) => !idSet.has(el.id)),
      }));
      showToast(`已移除 ${removed.length} 个元素`, 'info', {
        label: '撤销',
        onAction: () => {
          setInput((prev) => ({
            ...prev,
            elements: [...(prev.elements ?? []), ...removed],
          }));
        },
      });
    },
    [inputRef, setInput, showToast],
  );

  const handleDuplicateElement = useCallback(
    (id: string): string | null => {
      const orig = (inputRef.current.elements ?? []).find((el) => el.id === id);
      if (!orig) return null;
      const copyId = `el-copy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const copy: CanvasElement = {
        ...orig,
        id: copyId,
        slideIndex: orig.slideIndex ?? clampedSlideIndex,
        locked: false,
        x: Math.min(0.94, Number((orig.x + 0.03).toFixed(4))),
        y: Math.min(0.94, Number((orig.y + 0.03).toFixed(4))),
      };
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), copy],
      }));
      return copyId;
    },
    [clampedSlideIndex, inputRef, setInput],
  );

  const handleDuplicateBodyTextToElement = useCallback(
    (opts: {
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
    }): string | null => {
      const rawSlide = getActiveSlideText().replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
      if (!rawSlide) return null;
      const copyId = `el-txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const mappedBg: CanvasElement['textBgStyle'] =
        opts.bgStyle === 'glass'
          ? 'glass'
          : opts.bgStyle === 'card'
            ? 'light'
            : opts.bgStyle === 'dark'
              ? 'dark'
              : 'none';
      const inkOverride = prefsRef.current.typography.inkOverride?.trim();
      const resolvedFontSize = Math.max(16, Math.min(180, Math.round(opts.fontSize ?? 42)));
      const preserveBoxHeight =
        Boolean(opts.h && (opts.hasCustomBox || (opts.bgStyle && opts.bgStyle !== 'none')));
      const plainLabel = rawSlide.replace(/[#>*=`\-\n]+/g, ' ').trim().slice(0, 16) || '文字块';
      const el: CanvasElement = {
        id: copyId,
        kind: 'text',
        assetId: 'free',
        textPresetId: 'free',
        textContent: rawSlide,
        label: plainLabel,
        svgBody: '',
        viewBox: '0 0 100 40',
        slideIndex: clampedSlideIndex,
        x: Math.min(0.92, Number(((opts.x ?? 0.5) + 0.03).toFixed(4))),
        y: Math.min(0.92, Number(((opts.y ?? 0.5) + 0.03).toFixed(4))),
        size: Math.max(0.22, Math.min(0.94, opts.size ?? 0.68)),
        boxHeight: preserveBoxHeight
          ? Math.max(0.08, Math.min(0.92, Number((opts.h ?? 0.24).toFixed(4))))
          : undefined,
        aspect: 2.5,
        rotation: 0,
        opacity: 1,
        colorMode: inkOverride ? 'custom' : 'theme-ink',
        customColor: inkOverride || opts.inkColor,
        fontId: opts.fontId,
        fontSize: resolvedFontSize,
        fontWeight: 'normal',
        fontItalic: false,
        textAlign: opts.align ?? 'left',
        lineHeight: prefsRef.current.typography.lineHeight ?? 1.45,
        letterSpacing: prefsRef.current.typography.letterSpacing ?? 0,
        textBgStyle: mappedBg,
        layer: 'front',
      };
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), el],
      }));
      return copyId;
    },
    [clampedSlideIndex, getActiveSlideText, prefsRef, setInput],
  );

  const handleDuplicateHeroToFloating = useCallback(
    async (rect?: { x: number; y: number; size: number; aspect: number }): Promise<string | null> => {
      if (!photoDataUrl) return null;
      const ref = await registerInlineImageDataUrl(photoDataUrl);
      if (!ref) return null;
      const naturalAspect = await measureAspectFromSrc(photoDataUrl);
      const id = createFloatingImageId();
      const el: CanvasElement = {
        id,
        kind: 'image',
        assetId: ref,
        imageSrc: ref,
        naturalAspect,
        frameStyle: photoMode === 'polaroid' ? 'polaroid' : 'rounded',
        layer: 'front',
        slideIndex: clampedSlideIndex,
        label: '配图副本',
        svgBody: '',
        viewBox: '0 0 100 100',
        x: Math.min(0.94, Number(((rect?.x ?? 0.5) + 0.03).toFixed(4))),
        y: Math.min(0.94, Number(((rect?.y ?? 0.36) + 0.03).toFixed(4))),
        size: Math.max(0.12, Math.min(0.94, Number((rect?.size ?? 0.72).toFixed(4)))),
        aspect: rect?.aspect ?? photoAspectRatio ?? naturalAspect,
        rotation: 0,
        opacity: 1,
        colorMode: 'theme-accent',
      };
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), el],
      }));
      return id;
    },
    [
      clampedSlideIndex,
      photoAspectRatio,
      photoDataUrl,
      photoMode,
      registerInlineImageDataUrl,
      setInput,
    ],
  );

  const handleDuplicateInlineToFloating = useCallback(
    async (
      src: string,
      rect?: { x: number; y: number; size: number; aspect: number },
    ): Promise<string | null> => {
      const dataUrl = inlineImageUrls[src] ?? src;
      const naturalAspect = await measureAspectFromSrc(dataUrl);
      const id = createFloatingImageId();
      const el: CanvasElement = {
        id,
        kind: 'image',
        assetId: src,
        imageSrc: src,
        naturalAspect,
        frameStyle: 'rounded',
        layer: 'front',
        slideIndex: clampedSlideIndex,
        label: '插图副本',
        svgBody: '',
        viewBox: '0 0 100 100',
        x: Math.min(0.94, Number(((rect?.x ?? 0.5) + 0.03).toFixed(4))),
        y: Math.min(0.94, Number(((rect?.y ?? 0.5) + 0.03).toFixed(4))),
        size: Math.max(0.12, Math.min(0.94, Number((rect?.size ?? 0.56).toFixed(4)))),
        aspect: rect?.aspect ?? naturalAspect,
        rotation: 0,
        opacity: 1,
        colorMode: 'theme-accent',
      };
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), el],
      }));
      return id;
    },
    [clampedSlideIndex, inlineImageUrls, setInput],
  );

  const handleCopyElements = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const selected = (inputRef.current.elements ?? [])
        .filter((el) => idSet.has(el.id))
        .map((el) => ({ ...el }));
      if (selected.length === 0) return;
      copiedClipboardRef.current = {
        elements: selected,
        sourceSlideIndex: clampedSlideIndex,
        sameSlidePasteCount: 0,
      };
      setCopiedElementsCount(selected.length);
      showToast(
        slideTotal > 1
          ? `已复制 ${selected.length} 个元素（切换卡片后按 ⌘V 原位粘贴）`
          : `已复制 ${selected.length} 个元素（按 ⌘V 粘贴）`,
        'info',
      );
    },
    [clampedSlideIndex, inputRef, showToast, slideTotal],
  );

  const handlePasteCopiedElements = useCallback((): string[] => {
    const clip = copiedClipboardRef.current;
    if (!clip || clip.elements.length === 0) return [];
    const isSameSlide = clip.sourceSlideIndex === clampedSlideIndex;
    const repeat = isSameSlide ? clip.sameSlidePasteCount + 1 : 0;
    if (isSameSlide) {
      clip.sameSlidePasteCount = repeat;
    }
    const copies = cloneElementsForSlide(
      clip.elements,
      clampedSlideIndex,
      clip.sourceSlideIndex,
      repeat,
    );
    if (copies.length === 0) return [];
    setInput((prev) => ({
      ...prev,
      elements: [...(prev.elements ?? []), ...copies],
    }));
    if (!isSameSlide && slideTotal > 1) {
      showToast(
        `已原位粘贴 ${copies.length} 个元素到第 ${clampedSlideIndex + 1} 张`,
        'success',
      );
    }
    return copies.map((c) => c.id);
  }, [clampedSlideIndex, setInput, showToast, slideTotal]);

  const handleApplyElementsToAllSlides = useCallback(
    (ids: string[]) => {
      if (slideTotal <= 1 || ids.length === 0) return;
      const idSet = new Set(ids);
      const originals = (inputRef.current.elements ?? []).filter((el) => idSet.has(el.id));
      if (originals.length === 0) return;
      const created = cloneElementsToAllSlides(originals, clampedSlideIndex, slideTotal);
      if (created.length === 0) return;
      const createdIdSet = new Set(created.map((c) => c.id));
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), ...created],
      }));
      showToast(
        `已将 ${originals.length} 个元素原位复制到其余 ${slideTotal - 1} 张卡片`,
        'success',
        {
          label: '撤销',
          onAction: () => {
            setInput((prev) => ({
              ...prev,
              elements: (prev.elements ?? []).filter((el) => !createdIdSet.has(el.id)),
            }));
          },
        },
      );
    },
    [clampedSlideIndex, inputRef, setInput, showToast, slideTotal],
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      const prevElements = inputRef.current.elements ?? [];
      const removed = prevElements.find((el) => el.id === id);
      if (!removed) return;
      setInput((prev) => ({
        ...prev,
        elements: (prev.elements ?? []).filter((el) => el.id !== id),
      }));
      showToast(`已移除「${removed.label}」`, 'info', {
        label: '撤销',
        onAction: () => {
          setInput((prev) => ({
            ...prev,
            elements: [...(prev.elements ?? []), removed],
          }));
        },
      });
    },
    [inputRef, setInput, showToast],
  );

  const handleReorderElement = useCallback(
    (id: string, op: LayerReorderOp) => {
      setInput((prev) => {
        const cur = prev.elements ?? [];
        const next = reorderSlideCanvasElement(cur, id, op, clampedSlideIndex, slideTotal);
        if (next === cur) return prev;
        return { ...prev, elements: next };
      });
    },
    [clampedSlideIndex, setInput, slideTotal],
  );

  const handleUndoLastDrawing = useCallback(() => {
    const cur = inputRef.current.elements ?? [];
    let lastDrawIdx = -1;
    for (let i = cur.length - 1; i >= 0; i--) {
      const item = cur[i];
      const matchesSlide = slideTotal <= 1 || (item?.slideIndex ?? 0) === clampedSlideIndex;
      if (item?.kind === 'drawing' && matchesSlide) {
        lastDrawIdx = i;
        break;
      }
    }
    if (lastDrawIdx === -1) return;
    const removed = cur[lastDrawIdx]!;
    setInput((prev) => ({
      ...prev,
      elements: (prev.elements ?? []).filter((el) => el.id !== removed.id),
    }));
  }, [clampedSlideIndex, inputRef, setInput, slideTotal]);

  const handleClearDrawings = useCallback(() => {
    const prevElements = inputRef.current.elements ?? [];
    const drawings = filterElementsForSlide(prevElements, clampedSlideIndex, slideTotal).filter(
      (el) => el.kind === 'drawing',
    );
    if (drawings.length === 0) return;
    const drawIds = new Set(drawings.map((d) => d.id));
    setInput((prev) => ({
      ...prev,
      elements: (prev.elements ?? []).filter((el) => !drawIds.has(el.id)),
    }));
    showToast(`已清空 ${drawings.length} 笔手绘涂鸦`, 'info', {
      label: '撤销',
      onAction: () => {
        setInput((prev) => ({
          ...prev,
          elements: [...(prev.elements ?? []), ...drawings],
        }));
      },
    });
  }, [clampedSlideIndex, inputRef, setInput, showToast, slideTotal]);

  const handleClearBodyText = useCallback(() => {
    const prevText = getActiveSlideText();
    if (!prevText.trim()) return;
    const targetIdx = clampedSlideIndex;
    handleEditSlideText(targetIdx, '');
    if (slideTotal > 1) {
      setPrefs((prev) => ({
        ...prev,
        slideOverrides: patchSlideOverride(prev.slideOverrides, targetIdx, { textBox: null }),
      }));
    } else {
      setPrefs((prev) => ({
        ...prev,
        typography: { ...prev.typography, textBox: undefined },
      }));
    }
    showToast(
      slideTotal > 1
        ? `已清空第 ${targetIdx + 1} 张正文文字（保留纯视觉画布）`
        : '已清空正文文字（保留纯视觉画布）',
      'info',
      {
        label: '撤销',
        onAction: () => handleEditSlideText(targetIdx, prevText),
      },
    );
  }, [clampedSlideIndex, getActiveSlideText, handleEditSlideText, setPrefs, showToast, slideTotal]);

  // 4. Unsplash High-Res Photo Insertion (Hero / Backdrop / Inline / Word-Style Floating)
  const handleInsertUnsplashImage = useCallback(
    async (dataUrl: string, target: 'hero' | 'backdrop' | 'inline' | 'floating', alt: string) => {
      if (target === 'floating') {
        const ref = await registerInlineImageDataUrl(dataUrl);
        if (!ref) return;
        const naturalAspect = await measureAspectFromSrc(dataUrl);
        const jitter = () => (Math.random() - 0.5) * 0.08;
        const el: CanvasElement = {
          id: createFloatingImageId(),
          kind: 'image',
          assetId: ref,
          imageSrc: ref,
          naturalAspect,
          frameStyle: 'shadow',
          layer: 'front',
          slideIndex: clampedSlideIndex,
          label: alt.trim().slice(0, 18) || '浮动图片',
          svgBody: '',
          viewBox: '0 0 100 100',
          x: Number((0.5 + jitter()).toFixed(3)),
          y: Number((0.46 + jitter()).toFixed(3)),
          size: 0.48,
          aspect: naturalAspect,
          rotation: 0,
          opacity: 1,
          colorMode: 'theme-accent',
        };
        setInput((prev) => ({
          ...prev,
          elements: [...(prev.elements ?? []), el],
        }));
        return;
      }
      if (target === 'inline') {
        const ref = await registerInlineImageDataUrl(dataUrl);
        if (!ref) return;
        const prev = getActiveSlideText().trim();
        const safeAlt = alt.replace(/[\[\]()]/g, '').slice(0, 40);
        const next = prev ? `${prev}\n\n![${safeAlt}](${ref})` : `![${safeAlt}](${ref})`;
        handleEditSlideText(clampedSlideIndex, next);
        return;
      }
      await handleApplySlidePhotoDataUrl(
        dataUrl,
        undefined,
        target === 'backdrop' ? 'backdrop' : 'top',
      );
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleApplySlidePhotoDataUrl,
      handleEditSlideText,
      registerInlineImageDataUrl,
      setInput,
    ],
  );

  const handleAddFloatingImageDataUrl = useCallback(
    async (dataUrl: string, label?: string): Promise<string | null> => {
      const ref = await registerInlineImageDataUrl(dataUrl);
      if (!ref) return null;
      const naturalAspect = await measureAspectFromSrc(dataUrl);
      const slideEls = filterElementsForSlide(
        inputRef.current.elements,
        clampedSlideIndex,
        slideTotal,
      );
      const existingCount = slideEls.filter((it) => it.kind === 'image').length;
      const offset = Math.min(0.18, (existingCount % 5) * 0.045);
      const id = createFloatingImageId();
      const el: CanvasElement = {
        id,
        kind: 'image',
        assetId: ref,
        imageSrc: ref,
        naturalAspect,
        frameStyle: 'shadow',
        layer: 'front',
        slideIndex: clampedSlideIndex,
        label: (label || '浮动图片').trim().slice(0, 18) || '浮动图片',
        svgBody: '',
        viewBox: '0 0 100 100',
        x: Number(Math.min(0.84, 0.5 + offset - 0.04).toFixed(3)),
        y: Number(Math.min(0.82, 0.44 + offset).toFixed(3)),
        size: 0.48,
        aspect: naturalAspect,
        rotation: 0,
        opacity: 1,
        colorMode: 'theme-accent',
      };
      setInput((prev) => ({
        ...prev,
        elements: [...(prev.elements ?? []), el],
      }));
      return id;
    },
    [clampedSlideIndex, inputRef, registerInlineImageDataUrl, setInput, slideTotal],
  );

  // 5. Word-Style Floating Image Actions (Upload / Convert from Hero or Inline / Local Cutout)
  const handleAddFloatingImageFile = useCallback(
    (file: File) => {
      void (async () => {
        const ref = await registerInlineImageFile(file);
        if (!ref) return;
        const objectUrl = URL.createObjectURL(file);
        let naturalAspect = 1.333;
        try {
          naturalAspect = await measureAspectFromSrc(objectUrl);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
        const slideEls = filterElementsForSlide(
          inputRef.current.elements,
          clampedSlideIndex,
          slideTotal,
        );
        const existingCount = slideEls.filter((it) => it.kind === 'image').length;
        const offset = Math.min(0.18, (existingCount % 5) * 0.045);
        const el: CanvasElement = {
          id: createFloatingImageId(),
          kind: 'image',
          assetId: ref,
          imageSrc: ref,
          naturalAspect,
          frameStyle: 'shadow',
          layer: 'front',
          slideIndex: clampedSlideIndex,
          label: file.name.replace(/\.[^.]+$/, '').slice(0, 18) || '浮动图片',
          svgBody: '',
          viewBox: '0 0 100 100',
          x: Number(Math.min(0.84, 0.5 + offset - 0.04).toFixed(3)),
          y: Number(Math.min(0.82, 0.44 + offset).toFixed(3)),
          size: 0.46,
          aspect: naturalAspect,
          rotation: 0,
          opacity: 1,
          colorMode: 'theme-accent',
        };
        setInput((prev) => ({
          ...prev,
          elements: [...(prev.elements ?? []), el],
        }));
      })();
    },
    [clampedSlideIndex, inputRef, registerInlineImageFile, setInput, slideTotal],
  );

  const handleConvertHeroToFloating = useCallback(
    (rect?: { x: number; y: number; size: number; aspect: number }) => {
      if (!photoDataUrl) return;
      const prevUrl = photoDataUrl;
      const prevMode = photoMode;
      const prevAspect = photoAspectRatio;
      const targetIdx = clampedSlideIndex;
      void (async () => {
        const ref = await registerInlineImageDataUrl(prevUrl);
        if (!ref) return;
        const naturalAspect = await measureAspectFromSrc(prevUrl);
        const id = createFloatingImageId();
        const el: CanvasElement = {
          id,
          kind: 'image',
          assetId: ref,
          imageSrc: ref,
          naturalAspect,
          frameStyle: prevMode === 'polaroid' ? 'polaroid' : 'rounded',
          layer: 'front',
          slideIndex: targetIdx,
          label: '浮动配图',
          svgBody: '',
          viewBox: '0 0 100 100',
          x: Math.max(0.06, Math.min(0.94, Number((rect?.x ?? 0.5).toFixed(4)))),
          y: Math.max(0.06, Math.min(0.94, Number((rect?.y ?? 0.34).toFixed(4)))),
          size: Math.max(0.12, Math.min(0.94, Number((rect?.size ?? 0.58).toFixed(4)))),
          aspect: rect?.aspect ?? prevAspect ?? naturalAspect,
          rotation: 0,
          opacity: 1,
          colorMode: 'theme-accent',
        };
        setInput((prev) => ({
          ...prev,
          elements: [...(prev.elements ?? []), el],
        }));
        await handleClearSlidePhoto();
        showToast('已转为自由浮动图（保留原位与尺寸，可任意拖放缩放）', 'success', {
          label: '撤销',
          onAction: () => {
            setInput((prev) => ({
              ...prev,
              elements: (prev.elements ?? []).filter((item) => item.id !== id),
            }));
            void handleApplySlidePhotoDataUrl(
              prevUrl,
              undefined,
              prevMode === 'none' ? 'top' : prevMode,
            );
          },
        });
      })();
    },
    [
      clampedSlideIndex,
      handleApplySlidePhotoDataUrl,
      handleClearSlidePhoto,
      photoAspectRatio,
      photoDataUrl,
      photoMode,
      registerInlineImageDataUrl,
      setInput,
      showToast,
    ],
  );

  const handleConvertInlineToFloating = useCallback(
    (src: string, rect?: { x: number; y: number; size: number; aspect: number }) => {
      const prevText = getActiveSlideText();
      const targetIdx = clampedSlideIndex;
      const dataUrl = inlineImageUrls[src] ?? src;
      void (async () => {
        const naturalAspect = await measureAspectFromSrc(dataUrl);
        const id = createFloatingImageId();
        const el: CanvasElement = {
          id,
          kind: 'image',
          assetId: src,
          imageSrc: src,
          naturalAspect,
          frameStyle: 'rounded',
          layer: 'front',
          slideIndex: targetIdx,
          label: '浮动插图',
          svgBody: '',
          viewBox: '0 0 100 100',
          x: Math.max(0.06, Math.min(0.94, Number((rect?.x ?? 0.5).toFixed(4)))),
          y: Math.max(0.06, Math.min(0.94, Number((rect?.y ?? 0.52).toFixed(4)))),
          size: Math.max(0.12, Math.min(0.94, Number((rect?.size ?? 0.48).toFixed(4)))),
          aspect: rect?.aspect ?? naturalAspect,
          rotation: 0,
          opacity: 1,
          colorMode: 'theme-accent',
        };
        const nextText = removeInlineImageFromText(prevText, src);
        handleEditSlideText(targetIdx, nextText);
        setInput((prev) => ({
          ...prev,
          elements: [...(prev.elements ?? []), el],
        }));
        showToast('已转为自由浮动图（保留原位与尺寸）', 'success', {
          label: '撤销',
          onAction: () => {
            setInput((prev) => ({
              ...prev,
              elements: (prev.elements ?? []).filter((item) => item.id !== id),
            }));
            handleEditSlideText(targetIdx, prevText);
          },
        });
      })();
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleEditSlideText,
      inlineImageUrls,
      setInput,
      showToast,
    ],
  );

  const handleCutoutElement = useCallback(
    (id: string) => {
      const target = (inputRef.current.elements ?? []).find((el) => el.id === id);
      if (!target || target.kind !== 'image' || !target.imageSrc) return;
      const prevSrc = target.imageSrc;
      const prevFrame = target.frameStyle;
      const rawUrl = inlineImageUrls[prevSrc] ?? prevSrc;
      void (async () => {
        const cutUrl = await applyLocalCutoutToDataUrl(rawUrl);
        if (!cutUrl) {
          showToast('该图片背景非纯色，暂无法自动抠除透明底', 'info');
          return;
        }
        const nextRef = await registerInlineImageDataUrl(cutUrl);
        if (!nextRef) return;
        setInput((prev) => ({
          ...prev,
          elements: (prev.elements ?? []).map((el) =>
            el.id === id ? { ...el, imageSrc: nextRef, frameStyle: 'clean' } : el,
          ),
        }));
        showToast('已本地一键抠除纯色背景并切换为无框透明图', 'success', {
          label: '撤销',
          onAction: () => {
            setInput((prev) => ({
              ...prev,
              elements: (prev.elements ?? []).map((el) =>
                el.id === id ? { ...el, imageSrc: prevSrc, frameStyle: prevFrame } : el,
              ),
            }));
          },
        });
      })();
    },
    [inlineImageUrls, inputRef, registerInlineImageDataUrl, setInput, showToast],
  );

  const handleCutoutInlineImage = useCallback(
    (src: string) => {
      const origUrl = inlineImageUrls[src];
      if (!origUrl) return;
      const prevText = getActiveSlideText();
      const targetIdx = clampedSlideIndex;
      void (async () => {
        const cutUrl = await applyLocalCutoutToDataUrl(origUrl);
        if (!cutUrl) {
          showToast('该图片背景非纯色，暂无法自动抠除透明底', 'info');
          return;
        }
        const nextRef = await registerInlineImageDataUrl(cutUrl);
        if (!nextRef) return;
        const nextText = replaceInlineImageInText(prevText, src, nextRef);
        handleEditSlideText(targetIdx, nextText);
        showToast('已本地一键抠除纯色背景', 'success', {
          label: '撤销',
          onAction: () => handleEditSlideText(targetIdx, prevText),
        });
      })();
    },
    [
      clampedSlideIndex,
      getActiveSlideText,
      handleEditSlideText,
      inlineImageUrls,
      registerInlineImageDataUrl,
      showToast,
    ],
  );

  return {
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
  };
}
