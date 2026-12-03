/**
 * [INPUT]: depends on react, core/types, core/renderer, lib/export, native/bridge revealNative
 * [OUTPUT]: exports usePosterExport hook providing handleCopy, handleDownload, handleDownloadAll, exportingSingle, and exportingAll
 * [POS]: export coordinator hook inside src/studio/, with reentrancy locks and multi-slide single-export awareness
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type {
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterSlide,
  PosterTheme,
  ResolvedBackground,
  UserPrefs,
} from '../core/types';
import { renderPosterCanvas } from '../core/renderer';
import {
  copyCanvasToClipboard,
  downloadCanvasAsFile,
  downloadCanvasesAsFolder,
} from '../lib/export';
import { revealNative } from '../native/bridge';
import type { ToastMessage } from '../components/ui/Toast';

function fileNameOf(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function usePosterExport({
  canvasRef,
  resolvedFontRef,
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
  photoMode,
  showToast,
}: {
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  resolvedFontRef: MutableRefObject<PosterFont>;
  input: PosterInput;
  slides: PosterSlide[];
  activeSlide: PosterSlide;
  activeTheme: PosterTheme;
  activeRatio: PosterRatio;
  prefs: UserPrefs;
  resolvedBackground: ResolvedBackground | null;
  qrImage: HTMLImageElement | null;
  avatarImage: HTMLImageElement | null;
  photoImage: HTMLImageElement | null;
  photoMode: PhotoMode;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: { label: string; onAction: () => void },
  ) => void;
}) {
  const [exportingSingle, setExportingSingle] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const exportingSingleRef = useRef(false);
  const exportingAllRef = useRef(false);

  const handleCopy = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = await copyCanvasToClipboard(canvas);
    if (result.ok) {
      showToast('已复制高清海报到剪贴板，可直接粘贴到小红书 / X / 微信', 'success');
    } else {
      showToast(`复制失败：${result.reason ?? '未知错误'}`, 'error');
    }
  }, [canvasRef, showToast]);

  const handleDownload = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || exportingSingleRef.current) return;
    exportingSingleRef.current = true;
    setExportingSingle(true);
    try {
      const path = await downloadCanvasAsFile(
        canvas,
        input,
        prefs.typography.exportFormat,
        {
          index: activeSlide.index,
          total: activeSlide.total,
          text: activeSlide.text,
          isCover: activeSlide.isCover,
        },
      );
      if (!path) return;
      showToast(`已保存 ${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('导出失败，请重试', 'error');
    } finally {
      exportingSingleRef.current = false;
      setExportingSingle(false);
    }
  }, [
    canvasRef,
    input,
    prefs.typography.exportFormat,
    activeSlide.index,
    activeSlide.total,
    activeSlide.text,
    activeSlide.isCover,
    showToast,
  ]);

  const handleDownloadAll = useCallback(async () => {
    if (slides.length <= 1 || exportingAllRef.current) return;
    exportingAllRef.current = true;
    setExportingAll(true);
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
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
      const path = await downloadCanvasesAsFolder(
        canvases,
        input,
        prefs.typography.exportFormat,
        slides,
      );
      if (!path) return;
      showToast(`已导出 ${slides.length} 张组图到文件夹：${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('批量导出失败，请重试', 'error');
    } finally {
      exportingAllRef.current = false;
      setExportingAll(false);
    }
  }, [
    slides,
    resolvedFontRef,
    input,
    activeTheme,
    activeRatio,
    prefs.typography,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    qrImage,
    avatarImage,
    photoImage,
    photoMode,
    showToast,
  ]);

  return { handleCopy, handleDownload, handleDownloadAll, exportingSingle, exportingAll };
}
