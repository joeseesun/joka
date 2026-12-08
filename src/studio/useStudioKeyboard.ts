/**
 * [INPUT]: depends on react, shortcuts helpers (actionForCombo, comboOf, isPlainCombo, ShortcutMap), hideWindowNative from ../native/bridge
 * [OUTPUT]: exports useStudioKeyboard hook wiring customizable studio shortcuts, ⌘W hide-window, ⌘Z/⇧⌘Z undo-redo, and carousel paging
 * [POS]: keyboard orchestrator hook inside src/studio/, yielding to Lookbook/Settings/AI modals while open
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect } from 'react';
import {
  actionForCombo,
  comboOf,
  isPlainCombo,
  type ShortcutMap,
} from '../lib/shortcuts';
import { hideWindowNative } from '../native/bridge';

interface UseStudioKeyboardOptions {
  modalOpen: boolean;
  slidesCount: number;
  customShortcuts: ShortcutMap;
  onUndo: () => void;
  onRedo: () => void;
  onClearCanvas?: () => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onSelectSlide: (index: number) => void;
  onOpenAiStudio: () => void;
  onOpenLookbook: () => void;
  onRandomInspiration: () => void;
  onCycleTheme: (delta: -1 | 1) => void;
  onToggleAlbumMode?: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onDownloadAll: () => void;
  onOpenSettings: () => void;
}

export function useStudioKeyboard({
  modalOpen,
  slidesCount,
  customShortcuts,
  onUndo,
  onRedo,
  onClearCanvas,
  onPrevSlide,
  onNextSlide,
  onSelectSlide,
  onOpenAiStudio,
  onOpenLookbook,
  onRandomInspiration,
  onCycleTheme,
  onToggleAlbumMode,
  onCopy,
  onDownload,
  onDownloadAll,
  onOpenSettings,
}: UseStudioKeyboardOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || modalOpen) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        hideWindowNative();
        return;
      }

      if (!isEditable && (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onRedo();
        return;
      }

      if (!isEditable && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onUndo();
        return;
      }

      if (
        !isEditable &&
        onClearCanvas &&
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        !e.altKey &&
        (e.key === 'Backspace' || e.key === 'Delete')
      ) {
        e.preventDefault();
        onClearCanvas();
        return;
      }

      if (!isEditable && slidesCount > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrevSlide();
        return;
      }

      if (!isEditable && slidesCount > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        onNextSlide();
        return;
      }

      if (
        !isEditable &&
        slidesCount > 1 &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key >= '1' &&
        e.key <= '9'
      ) {
        const targetIndex = Number(e.key) - 1;
        if (targetIndex < slidesCount) {
          e.preventDefault();
          onSelectSlide(targetIndex);
          return;
        }
      }

      if (
        !isEditable &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.shiftKey &&
        e.key.toLowerCase() === 'g'
      ) {
        if (onToggleAlbumMode) {
          e.preventDefault();
          onToggleAlbumMode();
          return;
        }
      }

      const combo = comboOf(e);
      if (!combo) return;
      const matched = actionForCombo(combo, customShortcuts);
      if (!matched) return;
      if (isEditable && isPlainCombo(combo)) return;

      e.preventDefault();
      switch (matched.id) {
        case 'aiStudio':
          onOpenAiStudio();
          break;
        case 'lookbook':
          onOpenLookbook();
          break;
        case 'random':
          onRandomInspiration();
          break;
        case 'prevTheme':
          onCycleTheme(-1);
          break;
        case 'nextTheme':
          onCycleTheme(1);
          break;
        case 'copy':
          onCopy();
          break;
        case 'download':
          onDownload();
          break;
        case 'downloadZip':
          onDownloadAll();
          break;
        case 'settings':
          onOpenSettings();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modalOpen,
    slidesCount,
    customShortcuts,
    onUndo,
    onRedo,
    onClearCanvas,
    onPrevSlide,
    onNextSlide,
    onSelectSlide,
    onOpenAiStudio,
    onOpenLookbook,
    onRandomInspiration,
    onCycleTheme,
    onToggleAlbumMode,
    onCopy,
    onDownload,
    onDownloadAll,
    onOpenSettings,
  ]);
}
