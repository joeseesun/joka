/**
 * [INPUT]: depends on react, core/types, core/renderer, lib/export, native/bridge revealNative
 * [OUTPUT]: exports usePosterExport hook providing handleCopy, handleDownload, and handleDownloadZip
 * [POS]: export coordinator hook inside src/studio/, extracted to keep App.tsx well under 800 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, type MutableRefObject } from 'react';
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
  downloadCanvasesAsZip,
} from '../lib/export';
import { revealNative } from '../native/bridge';
import type { ToastMessage } from '../components/ui/Toast';

function fileNameOf(path: string): string {
  return path.split('/').pop() ?? path;
}

export function usePosterExport({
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
}: {
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  resolvedFontRef: MutableRefObject<PosterFont>;
  input: PosterInput;
  slides: PosterSlide[];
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
    if (!canvas) return;
    try {
      const hint =
        input.attribution ||
        input.text.replace(/[#>*=\-\n]/g, '').trim().slice(0, 18) ||
        'poster';
      const path = await downloadCanvasAsFile(
        canvas,
        hint,
        prefs.typography.exportFormat,
      );
      if (!path) return;
      showToast(`已保存 ${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('导出失败，请重试', 'error');
    }
  }, [canvasRef, input.attribution, input.text, prefs.typography.exportFormat, showToast]);

  const handleDownloadZip = useCallback(async () => {
    if (slides.length <= 1) return;
    try {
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
      const hint =
        input.attribution ||
        input.text.replace(/[#>*=\-\n]/g, '').trim().slice(0, 18) ||
        'poster';
      const path = await downloadCanvasesAsZip(
        canvases,
        hint,
        prefs.typography.exportFormat,
      );
      if (!path) return;
      showToast(`已打包导出 ${slides.length} 张组图：${fileNameOf(path)}`, 'success', {
        label: '在访达中显示',
        onAction: () => revealNative(path),
      });
    } catch {
      showToast('批量导出失败，请重试', 'error');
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

  return { handleCopy, handleDownload, handleDownloadZip };
}
