/**
 * [INPUT]: depends on react, core/types, core/fonts (POSTER_FONTS, loadPosterFont), core/renderer (renderPosterCanvas)
 * [OUTPUT]: exports usePosterRender hook managing font loading, fallback preview, off-main-thread PNG blob encoding, and exportReady state
 * [POS]: preview rendering pipeline hook inside src/studio/, extracted from App.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { POSTER_FONTS, loadLatinFont, loadPosterFont } from '../core/fonts';
import { renderPosterCanvas } from '../core/renderer';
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

const FONT_PREVIEW_DELAY_MS = 250;

export function usePosterRender({
  ready,
  input,
  activeSlide,
  activeTheme,
  activeFont,
  activeRatio,
  prefs,
  resolvedBackground,
  avatarImage,
  photoImage,
  inlineImages,
  qrImage,
  photoMode,
}: {
  ready: boolean;
  input: PosterInput;
  activeSlide: PosterSlide;
  activeTheme: PosterTheme;
  activeFont: PosterFont;
  activeRatio: PosterRatio;
  prefs: UserPrefs;
  resolvedBackground: ResolvedBackground | null;
  avatarImage: HTMLImageElement | null;
  photoImage: HTMLImageElement | null;
  inlineImages?: Record<string, HTMLImageElement | null>;
  qrImage: HTMLImageElement | null;
  photoMode: PhotoMode;
}) {
  const [loadingFontId, setLoadingFontId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFontName, setPreviewFontName] = useState('');
  const [exportReady, setExportReady] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [truncated, setTruncated] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutBlocksRef = useRef<LayoutBlockRect[]>([]);
  const logicalDimensionsRef = useRef({ width: 0, height: 0 });
  const resolvedFontRef = useRef<PosterFont>(POSTER_FONTS[0]!);
  const previewTokenRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  // 预览图异步编码：toBlob 不阻塞主线程；只采纳最新一次绘制，旧 URL 延迟回收
  const publishPreview = useCallback((canvas: HTMLCanvasElement) => {
    const token = ++previewTokenRef.current;
    canvas.toBlob((blob) => {
      if (!blob || token !== previewTokenRef.current) return;
      const url = URL.createObjectURL(blob);
      const stale = previewUrlRef.current;
      previewUrlRef.current = url;
      setPreviewUrl(url);
      if (stale) window.setTimeout(() => URL.revokeObjectURL(stale), 1000);
    }, 'image/png');
  }, []);

  useEffect(() => {
    if (!ready) return;
    const request = new AbortController();
    let fallbackTimer: number | undefined;
    canvasRef.current = null;
    setExportReady(false);

    const draw = (font: PosterFont, fontName: string, final: boolean) => {
      const res = renderPosterCanvas(
        { ...input, text: activeSlide.text },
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
          inlineImages,
          photoMode,
          slideMeta:
            activeSlide.total > 1
              ? { index: activeSlide.index, total: activeSlide.total, isCover: activeSlide.isCover }
              : undefined,
        },
      );
      resolvedFontRef.current = font;
      layoutBlocksRef.current = res.layoutBlocks ?? [];
      logicalDimensionsRef.current = { width: res.logicalWidth, height: res.logicalHeight };
      setPreviewFontName(fontName);
      setDimensions({ width: res.pixelWidth, height: res.pixelHeight });
      setTruncated(res.truncated);
      publishPreview(res.canvas);
      if (final) {
        canvasRef.current = res.canvas;
        setExportReady(true);
      }
    };

    const render = async () => {
      const latinId = prefs.typography.latinFontId ?? 'auto';
      if (!activeFont.sources?.length) {
        if (latinId !== 'auto') {
          await loadLatinFont(latinId);
          if (request.signal.aborted) return;
        }
        setLoadingFontId(null);
        draw(activeFont, activeFont.name, true);
        return;
      }
      const fallbackFont = { ...activeFont, family: activeFont.sans ? 'PingFang SC' : 'Songti SC' };
      setLoadingFontId(activeFont.id);
      fallbackTimer = window.setTimeout(() => {
        draw(fallbackFont, '系统字体', false);
      }, FONT_PREVIEW_DELAY_MS);
      const sampleText = [input.text, input.attribution, input.kicker].join(' ');
      const [loadedFamily] = await Promise.all([
        loadPosterFont(activeFont, sampleText, request.signal),
        latinId !== 'auto' ? loadLatinFont(latinId) : Promise.resolve(null),
      ]);
      if (request.signal.aborted) return;
      window.clearTimeout(fallbackTimer);
      setLoadingFontId(null);
      if (loadedFamily) {
        draw({ ...activeFont, family: loadedFamily }, activeFont.name, true);
      } else {
        draw(fallbackFont, '系统字体', true);
      }
    };

    const timer = window.setTimeout(() => {
      void render();
    }, 85);

    return () => {
      request.abort();
      window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
    };
  }, [
    ready,
    input,
    activeSlide,
    activeTheme,
    activeFont,
    activeRatio,
    prefs.typography,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    avatarImage,
    photoImage,
    inlineImages,
    qrImage,
    photoMode,
    publishPreview,
  ]);

  return {
    canvasRef,
    layoutBlocksRef,
    logicalDimensionsRef,
    resolvedFontRef,
    loadingFontId,
    previewUrl,
    previewFontName,
    exportReady,
    dimensions,
    truncated,
  };
}
