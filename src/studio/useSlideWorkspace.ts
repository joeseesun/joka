/**
 * [INPUT]: depends on react, core/types, core/paginator (updateSlideText, deleteSlideAt, moveSlide, appendNewSlide), core/slideState (LEGACY_PHOTO_REF, clearSlideOverrideKeys, patchSlideOverride, remapElementsOnDeleteSlide, remapElementsOnMoveSlide, remapRecordOnDeleteSlide, remapRecordOnMoveSlide)
 * [OUTPUT]: exports useSlideWorkspace hook encapsulating per-slide font & typography overrides, album text editing, reordering, appending, and undoable deletion with atomic remapping of per-slide elements, photos, and style overrides
 * [POS]: slide-deck & per-slide override state coordinator inside src/studio/, keeping App.tsx under 750 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterSlide,
  PosterTypography,
  SlidePhotoConfig,
  SlideTypographyOverride,
  UserPrefs,
} from '../core/types';
import {
  appendNewSlide,
  deleteSlideAt,
  moveSlide,
  updateSlideText,
} from '../core/paginator';
import {
  clearSlideOverrideKeys,
  LEGACY_PHOTO_REF,
  patchSlideOverride,
  remapElementsOnDeleteSlide,
  remapElementsOnMoveSlide,
  remapRecordOnDeleteSlide,
  remapRecordOnMoveSlide,
} from '../core/slideState';
import type { StudioSnapshot } from './useStudioHistory';
import type { ToastMessage } from '../components/ui/Toast';

export function useSlideWorkspace({
  allFonts,
  slides,
  inputRef,
  prefsRef,
  legacyPhotoDataUrl,
  legacyPhotoMode,
  setInput,
  setPrefs,
  setStudioState,
  onClearLegacyPhoto,
  onRestoreLegacyPhoto,
  setSlideIndex,
  showToast,
}: {
  allFonts: PosterFont[];
  slides: PosterSlide[];
  inputRef: MutableRefObject<PosterInput>;
  prefsRef: MutableRefObject<UserPrefs>;
  legacyPhotoDataUrl: string | null;
  legacyPhotoMode: PhotoMode;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  setPrefs: Dispatch<SetStateAction<UserPrefs>>;
  setStudioState: (updater: (prev: StudioSnapshot) => StudioSnapshot) => void;
  onClearLegacyPhoto: () => Promise<void>;
  onRestoreLegacyPhoto: (dataUrl: string, mode: PhotoMode) => Promise<void>;
  setSlideIndex: Dispatch<SetStateAction<number>>;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: { label: string; onAction: () => void },
  ) => void;
}) {
  const handleSelectAllFonts = useCallback(
    (fontId: string) => {
      setPrefs((prev) => ({
        ...prev,
        fontId,
        slideFontOverrides: {},
      }));
    },
    [setPrefs],
  );

  const handleSelectSlideFont = useCallback(
    (targetIndex: number, fontId: string) => {
      setPrefs((prev) => ({
        ...prev,
        slideFontOverrides: {
          ...(prev.slideFontOverrides ?? {}),
          [targetIndex]: fontId,
        },
      }));
      const ft = allFonts.find((f) => f.id === fontId);
      if (ft && slides.length > 1) {
        showToast(`已仅对第 ${targetIndex + 1} 张应用「${ft.name}」`, 'success', {
          label: `应用到全部 ${slides.length} 张`,
          onAction: () => handleSelectAllFonts(fontId),
        });
      }
    },
    [allFonts, handleSelectAllFonts, setPrefs, showToast, slides.length],
  );

  const handleClearSlideFont = useCallback(
    (targetIndex: number) => {
      setPrefs((prev) => {
        const nextFonts = { ...(prev.slideFontOverrides ?? {}) };
        delete nextFonts[targetIndex];
        const nextOverrides = patchSlideOverride(prev.slideOverrides, targetIndex, {
          fontScale: undefined,
        });
        return { ...prev, slideFontOverrides: nextFonts, slideOverrides: nextOverrides };
      });
    },
    [setPrefs],
  );

  const handlePatchSlideOverride = useCallback(
    (targetIndex: number, patch: Partial<SlideTypographyOverride>) => {
      setPrefs((prev) => ({
        ...prev,
        slideOverrides: patchSlideOverride(prev.slideOverrides, targetIndex, patch),
      }));
    },
    [setPrefs],
  );

  const handleResetSlideOverrides = useCallback(
    (targetIndex: number) => {
      setPrefs((prev) => {
        const nextOverrides = { ...(prev.slideOverrides ?? {}) };
        delete nextOverrides[targetIndex];
        const nextFonts = { ...(prev.slideFontOverrides ?? {}) };
        delete nextFonts[targetIndex];
        return {
          ...prev,
          slideOverrides: nextOverrides,
          slideFontOverrides: nextFonts,
        };
      });
      showToast(`已将第 ${targetIndex + 1} 张恢复为整组统一排版`, 'info');
    },
    [setPrefs, showToast],
  );

  const handleApplySlideTypographyToAll = useCallback(
    (resolvedTypography: PosterTypography, resolvedFontId?: string) => {
      setPrefs((prev) => ({
        ...prev,
        ...(resolvedFontId ? { fontId: resolvedFontId, slideFontOverrides: {} } : {}),
        typography: {
          ...prev.typography,
          fontScale: resolvedTypography.fontScale,
          lineHeight: resolvedTypography.lineHeight,
          letterSpacing: resolvedTypography.letterSpacing,
          align: resolvedTypography.align,
          verticalAlign: resolvedTypography.verticalAlign,
          paddingPreset: resolvedTypography.paddingPreset,
          dropCap: resolvedTypography.dropCap,
        },
        slideOverrides: clearSlideOverrideKeys(prev.slideOverrides, [
          'fontScale',
          'lineHeight',
          'letterSpacing',
          'align',
          'verticalAlign',
          'paddingPreset',
          'dropCap',
        ]),
      }));
      showToast(`已将当前排版同步到全部 ${slides.length} 张卡片`, 'success');
    },
    [setPrefs, showToast, slides.length],
  );

  const handleEditSlideText = useCallback(
    (targetIndex: number, nextText: string) => {
      setInput((prev) => ({
        ...prev,
        text: updateSlideText(slides, targetIndex, nextText),
      }));
    },
    [slides, setInput],
  );

  /** Materializes legacy slide-0 photo into slidePhotos map before slide-index shifts */
  const materializeSlidePhotos = useCallback(
    (curInput: PosterInput): Record<number, SlidePhotoConfig> | undefined => {
      const existing = curInput.slidePhotos ? { ...curInput.slidePhotos } : {};
      if (!Object.prototype.hasOwnProperty.call(existing, 0) && legacyPhotoDataUrl) {
        existing[0] = {
          src: LEGACY_PHOTO_REF,
          mode: legacyPhotoMode === 'none' ? 'top' : legacyPhotoMode,
        };
      }
      return Object.keys(existing).length > 0 ? existing : undefined;
    },
    [legacyPhotoDataUrl, legacyPhotoMode],
  );

  const handleDeleteSlide = useCallback(
    (targetIndex: number) => {
      if (slides.length <= 1) return;
      const prevInput = inputRef.current;
      const prevPrefs = prefsRef.current;
      const prevLegacyUrl = legacyPhotoDataUrl;
      const prevLegacyMode = legacyPhotoMode;
      const result = deleteSlideAt(slides, targetIndex, prevPrefs.slideFontOverrides);
      const nextElements = remapElementsOnDeleteSlide(prevInput.elements, targetIndex);
      const materializedPhotos = materializeSlidePhotos(prevInput);
      const remappedPhotos = remapRecordOnDeleteSlide(materializedPhotos, targetIndex);
      const nextSlidePhotos =
        Object.keys(remappedPhotos).length > 0 ? remappedPhotos : undefined;
      const nextSlideOverrides = remapRecordOnDeleteSlide(
        prevPrefs.slideOverrides,
        targetIndex,
      );

      setStudioState((cur) => ({
        input: {
          ...cur.input,
          text: result.text,
          elements: nextElements,
          slidePhotos: nextSlidePhotos,
        },
        prefs: {
          ...cur.prefs,
          slideFontOverrides: result.fontOverrides,
          slideOverrides: nextSlideOverrides,
        },
      }));
      if (targetIndex === 0 && prevLegacyUrl) {
        void onClearLegacyPhoto();
      }
      setSlideIndex(result.nextIndex);
      showToast(`已删除第 ${targetIndex + 1} 张卡片`, 'info', {
        label: '撤销删除',
        onAction: () => {
          setStudioState(() => ({ input: prevInput, prefs: prevPrefs }));
          if (targetIndex === 0 && prevLegacyUrl) {
            void onRestoreLegacyPhoto(prevLegacyUrl, prevLegacyMode);
          }
          setSlideIndex(targetIndex);
        },
      });
    },
    [
      slides,
      inputRef,
      prefsRef,
      legacyPhotoDataUrl,
      legacyPhotoMode,
      materializeSlidePhotos,
      setStudioState,
      onClearLegacyPhoto,
      onRestoreLegacyPhoto,
      setSlideIndex,
      showToast,
    ],
  );

  const handleMoveSlide = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      const prevInput = inputRef.current;
      const prevPrefs = prefsRef.current;
      const result = moveSlide(slides, fromIndex, toIndex, prevPrefs.slideFontOverrides);
      const nextElements = remapElementsOnMoveSlide(prevInput.elements, fromIndex, toIndex);
      const materializedPhotos = materializeSlidePhotos(prevInput);
      const remappedPhotos = remapRecordOnMoveSlide(
        materializedPhotos,
        fromIndex,
        toIndex,
        slides.length,
      );
      const nextSlidePhotos =
        Object.keys(remappedPhotos).length > 0 ? remappedPhotos : undefined;
      const nextSlideOverrides = remapRecordOnMoveSlide(
        prevPrefs.slideOverrides,
        fromIndex,
        toIndex,
        slides.length,
      );

      setStudioState((cur) => ({
        input: {
          ...cur.input,
          text: result.text,
          elements: nextElements,
          slidePhotos: nextSlidePhotos,
        },
        prefs: {
          ...cur.prefs,
          slideFontOverrides: result.fontOverrides,
          slideOverrides: nextSlideOverrides,
        },
      }));
      setSlideIndex(result.nextIndex);
    },
    [slides, inputRef, prefsRef, materializeSlidePhotos, setStudioState, setSlideIndex],
  );

  const handleAddSlide = useCallback(() => {
    const result = appendNewSlide(slides);
    setInput((prev) => ({ ...prev, text: result.text }));
    setSlideIndex(result.nextIndex);
  }, [slides, setInput, setSlideIndex]);

  return {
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
  };
}
