/**
 * [INPUT]: depends on react, core/types, core/paginator (updateSlideText, deleteSlideAt, moveSlide, appendNewSlide)
 * [OUTPUT]: exports useSlideWorkspace hook encapsulating per-slide font overrides, album text editing, reordering, appending, and undoable deletion
 * [POS]: slide-deck & per-slide font state coordinator inside src/studio/, keeping App.tsx under 750 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { PosterFont, PosterInput, PosterSlide, UserPrefs } from '../core/types';
import {
  appendNewSlide,
  deleteSlideAt,
  moveSlide,
  updateSlideText,
} from '../core/paginator';
import type { ToastMessage } from '../components/ui/Toast';

export function useSlideWorkspace({
  allFonts,
  slides,
  inputRef,
  setInput,
  prefs,
  setPrefs,
  setSlideIndex,
  showToast,
}: {
  allFonts: PosterFont[];
  slides: PosterSlide[];
  inputRef: MutableRefObject<PosterInput>;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  prefs: UserPrefs;
  setPrefs: Dispatch<SetStateAction<UserPrefs>>;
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
      if (ft) {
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
        const next = { ...(prev.slideFontOverrides ?? {}) };
        delete next[targetIndex];
        return { ...prev, slideFontOverrides: next };
      });
    },
    [setPrefs],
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

  const handleDeleteSlide = useCallback(
    (targetIndex: number) => {
      if (slides.length <= 1) return;
      const prevText = inputRef.current.text;
      const prevOverrides = prefs.slideFontOverrides;
      const result = deleteSlideAt(slides, targetIndex, prevOverrides);
      setInput((prev) => ({ ...prev, text: result.text }));
      setPrefs((prev) => ({ ...prev, slideFontOverrides: result.fontOverrides }));
      setSlideIndex(result.nextIndex);
      showToast(`已删除第 ${targetIndex + 1} 张卡片`, 'info', {
        label: '撤销删除',
        onAction: () => {
          setInput((prev) => ({ ...prev, text: prevText }));
          setPrefs((prev) => ({ ...prev, slideFontOverrides: prevOverrides }));
          setSlideIndex(targetIndex);
        },
      });
    },
    [slides, inputRef, prefs.slideFontOverrides, setInput, setPrefs, setSlideIndex, showToast],
  );

  const handleMoveSlide = useCallback(
    (fromIndex: number, toIndex: number) => {
      const result = moveSlide(slides, fromIndex, toIndex, prefs.slideFontOverrides);
      setInput((prev) => ({ ...prev, text: result.text }));
      setPrefs((prev) => ({ ...prev, slideFontOverrides: result.fontOverrides }));
      setSlideIndex(result.nextIndex);
    },
    [slides, prefs.slideFontOverrides, setInput, setPrefs, setSlideIndex],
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
    handleEditSlideText,
    handleDeleteSlide,
    handleMoveSlide,
    handleAddSlide,
  };
}
