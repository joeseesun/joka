/**
 * [INPUT]: depends on react, core/types, core/renderer, core/smartSlicer, lib/export, native/bridge revealNative
 * [OUTPUT]: exports usePosterExport hook providing handleCopy, handleDownload, handleDownloadAll, handleSmartSliceExport, renderSilentAndCopy, exportingSingle, and exportingAll
 * [POS]: export coordinator hook inside src/studio/, with reentrancy locks, zero-break smart long-poster slicing (R51), and headless silent copy (#70)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type {
  LayoutBlockRect,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterSlide,
  PosterTheme,
  ResolvedBackground,
  UserPrefs,
} from '../core/types';
import { preloadCanvasElements } from '../core/canvasElements';
import { resolveCardSurfaceTheme, resolveEffectiveTheme } from '../core/color';
import {
  POSTER_FONTS,
  loadLatinFont,
  loadPosterFont,
  resolveSlideFont,
} from '../core/fonts';
import {
  filterElementsForSlide,
  resolveSlidePhotoAssets,
  resolveSlidePhotoConfig,
  resolveSlideTypography,
} from '../core/slideState';
import { renderPosterCanvas } from '../core/renderer';
import {
  renderSmartSlicedCanvases,
  type SliceRatioId,
} from '../core/smartSlicer';
import {
  copyCanvasToClipboard,
  downloadCanvasAsFile,
  downloadCanvasesAsFolder,
} from '../lib/export';
import type { EmbeddedPngRecipe } from '../lib/pngRecipe';
import { revealNative } from '../native/bridge';
import type { ToastMessage } from '../components/ui/Toast';

function fileNameOf(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function usePosterExport({
  canvasRef,
  layoutBlocksRef,
  logicalDimensionsRef,
  resolvedFontRef,
  fonts,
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
  photoDataUrl,
  inlineImages,
  inlineImageUrls,
  photoMode,
  showToast,
}: {
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  layoutBlocksRef?: MutableRefObject<LayoutBlockRect[]>;
  logicalDimensionsRef?: MutableRefObject<{ width: number; height: number }>;
  resolvedFontRef: MutableRefObject<PosterFont>;
  fonts?: PosterFont[];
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
  photoDataUrl?: string | null;
  inlineImages?: Record<string, HTMLImageElement | null>;
  inlineImageUrls?: Record<string, string>;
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

  const buildRecipe = useCallback(
    (): EmbeddedPngRecipe => ({
      v: 1,
      input,
      prefs: {
        themeId: prefs.themeId,
        fontId: prefs.fontId,
        ratioId: prefs.ratioId,
        typography: prefs.typography,
        author: prefs.author,
        qrCode: prefs.qrCode,
        slideFontOverrides: prefs.slideFontOverrides,
        slideOverrides: prefs.slideOverrides,
      },
    }),
    [input, prefs],
  );

  const handleCopy = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = await copyCanvasToClipboard(canvas, buildRecipe());
    if (result.ok) {
      showToast('已复制高清海报到剪贴板（PNG 内嵌配方，拖回可一键还原）', 'success');
    } else {
      showToast(`复制失败：${result.reason ?? '未知错误'}`, 'error');
    }
  }, [canvasRef, buildRecipe, showToast]);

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
        buildRecipe(),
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
      const fontCatalog = fonts && fonts.length > 0 ? [...fonts] : [...POSTER_FONTS];
      const sampleText = [
        input.text,
        input.attribution,
        input.kicker,
        ...(input.elements ?? [])
          .filter((el) => el.kind === 'text')
          .map((el) => el.textContent ?? ''),
      ].join(' ');
      if (prefs.typography.latinFontId && prefs.typography.latinFontId !== 'auto') {
        await loadLatinFont(prefs.typography.latinFontId);
      }
      if (input.elements && input.elements.length > 0) {
        const effTheme = resolveCardSurfaceTheme(
          resolveEffectiveTheme(activeTheme, resolvedBackground),
          prefs.typography.cardSurface,
          prefs.typography.accentOverride,
          prefs.typography.inkOverride,
        );
        await preloadCanvasElements(input.elements, effTheme, inlineImages);
        const resolvedMap = new Map<string, string>();
        for (const el of input.elements) {
          if (el.kind === 'text' && el.fontId && !resolvedMap.has(el.fontId)) {
            const tf = fontCatalog.find((f) => f.id === el.fontId);
            if (tf?.sources?.length) {
              const fam = await loadPosterFont(tf, el.textContent || '文字').catch(() => null);
              if (fam) resolvedMap.set(tf.id, fam);
            }
          }
        }
        if (resolvedMap.size > 0) {
          for (let i = 0; i < fontCatalog.length; i++) {
            const f = fontCatalog[i]!;
            const resolvedFam = resolvedMap.get(f.id);
            if (resolvedFam) fontCatalog[i] = { ...f, family: resolvedFam };
          }
        }
      }
      const slideFonts = await Promise.all(
        slides.map(async (sl) => {
          const targetFont = resolveSlideFont(
            fontCatalog,
            prefs.fontId,
            prefs.slideFontOverrides,
            sl.index,
          );
          if (!targetFont.sources?.length) return targetFont;
          const loadedFamily = await loadPosterFont(targetFont, sampleText);
          if (loadedFamily) return { ...targetFont, family: loadedFamily };
          return {
            ...targetFont,
            family: targetFont.sans ? 'PingFang SC' : 'Songti SC',
          };
        }),
      );
      const canvases = slides.map((sl, idx) => {
        const slideElements = filterElementsForSlide(input.elements, idx, slides.length);
        const slidePhotoCfg = resolveSlidePhotoConfig(
          input,
          idx,
          photoDataUrl ?? null,
          photoMode,
        );
        const slidePhotoAssets = resolveSlidePhotoAssets(
          slidePhotoCfg,
          inlineImages,
          inlineImageUrls,
          photoImage,
          photoDataUrl ?? null,
        );
        const slideTypo = resolveSlideTypography(
          prefs.typography,
          prefs.slideOverrides,
          idx,
          slides.length,
          slidePhotoCfg,
        );
        return renderPosterCanvas(
          { ...input, text: sl.text, elements: slideElements },
          activeTheme,
          slideFonts[idx] ?? resolvedFontRef.current,
          activeRatio,
          slideTypo,
          {
            backgroundOverride: resolvedBackground,
            author: prefs.author,
            qrCode: prefs.qrCode,
            qrImage,
            avatarImage,
            photoImage: slidePhotoAssets.photoImage,
            inlineImages,
            photoMode: slidePhotoAssets.photoMode,
            fonts: fontCatalog,
            slideMeta: { index: sl.index, total: sl.total, isCover: sl.isCover },
          },
        ).canvas;
      });
      const path = await downloadCanvasesAsFolder(
        canvases,
        input,
        prefs.typography.exportFormat,
        slides,
        buildRecipe(),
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
    fonts,
    resolvedFontRef,
    input,
    activeTheme,
    activeRatio,
    prefs.fontId,
    prefs.slideFontOverrides,
    prefs.slideOverrides,
    prefs.typography,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    qrImage,
    avatarImage,
    photoImage,
    photoDataUrl,
    inlineImages,
    inlineImageUrls,
    photoMode,
    showToast,
  ]);

  const handleSmartSliceExport = useCallback(
    async (sliceRatio: SliceRatioId) => {
      const canvas = canvasRef.current;
      if (!canvas || exportingAllRef.current) return;
      const logical = logicalDimensionsRef?.current ?? { width: 1080, height: 1440 };
      const blocks = layoutBlocksRef?.current ?? [];
      if (logical.width <= 0 || logical.height <= 0) return;

      exportingAllRef.current = true;
      setExportingAll(true);
      try {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        const slicedCanvases = renderSmartSlicedCanvases(
          canvas,
          logical.width,
          logical.height,
          blocks,
          sliceRatio,
          activeTheme,
          resolvedBackground,
        );
        const sliceSlides: PosterSlide[] = slicedCanvases.map((_, idx) => ({
          index: idx,
          total: slicedCanvases.length,
          text: `${input.text.slice(0, 24)}_${idx + 1}`,
          isCover: idx === 0,
        }));
        const path = await downloadCanvasesAsFolder(
          slicedCanvases,
          input,
          prefs.typography.exportFormat,
          sliceSlides,
        );
        if (!path) return;
        showToast(
          `已零断行智能切分为 ${slicedCanvases.length} 张 ${sliceRatio} 卡片：${fileNameOf(path)}`,
          'success',
          {
            label: '在访达中显示',
            onAction: () => revealNative(path),
          },
        );
      } catch {
        showToast('智能长图切片导出失败，请重试', 'error');
      } finally {
        exportingAllRef.current = false;
        setExportingAll(false);
      }
    },
    [
      canvasRef,
      layoutBlocksRef,
      logicalDimensionsRef,
      activeTheme,
      resolvedBackground,
      input,
      prefs.typography.exportFormat,
      showToast,
    ],
  );

  const renderSilentAndCopy = useCallback(
    async (silentInput: PosterInput): Promise<boolean> => {
      try {
        const fontCatalog = fonts && fonts.length > 0 ? [...fonts] : [...POSTER_FONTS];
        const baseFont = resolveSlideFont(fontCatalog, prefs.fontId, undefined, 0);
        let readyFont = resolvedFontRef.current;
        if (baseFont.sources?.length) {
          const loaded = await loadPosterFont(
            baseFont,
            [silentInput.text, silentInput.attribution, silentInput.kicker].join(' '),
          );
          readyFont = loaded
            ? { ...baseFont, family: loaded }
            : { ...baseFont, family: baseFont.sans ? 'PingFang SC' : 'Songti SC' };
        } else {
          readyFont = baseFont;
        }
        if (prefs.typography.latinFontId && prefs.typography.latinFontId !== 'auto') {
          await loadLatinFont(prefs.typography.latinFontId);
        }
        const rendered = renderPosterCanvas(
          silentInput,
          activeTheme,
          readyFont,
          activeRatio,
          prefs.typography,
          {
            backgroundOverride: resolvedBackground,
            author: prefs.author,
            qrCode: prefs.qrCode,
            qrImage,
            avatarImage,
            photoImage,
            inlineImages,
            photoMode,
          },
        );
        const res = await copyCanvasToClipboard(rendered.canvas);
        return res.ok;
      } catch {
        return false;
      }
    },
    [
      fonts,
      prefs.fontId,
      prefs.typography,
      prefs.author,
      prefs.qrCode,
      resolvedFontRef,
      activeTheme,
      activeRatio,
      resolvedBackground,
      qrImage,
      avatarImage,
      photoImage,
      inlineImages,
      photoMode,
    ],
  );

  return {
    handleCopy,
    handleDownload,
    handleDownloadAll,
    handleSmartSliceExport,
    renderSilentAndCopy,
    exportingSingle,
    exportingAll,
  };
}
