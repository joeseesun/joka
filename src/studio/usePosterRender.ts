/**
 * [INPUT]: depends on react, core/types, core/fonts, core/renderer, core/canvasElements, core/color
 * [OUTPUT]: exports usePosterRender hook providing 60FPS direct-canvas preview (zero toBlob PNG lag), 1x fast interactive drag rendering, 2x Retina settle, resolved loaded CSS font families for WYSIWYG inline editing, and exportReady state
 * [POS]: preview rendering pipeline hook inside src/studio/, extracted from App.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { preloadCanvasElements } from '../core/canvasElements';
import { resolveCardSurfaceTheme, resolveEffectiveTheme } from '../core/color';
import { POSTER_FONTS, loadLatinFont, loadPosterFont } from '../core/fonts';
import { renderPosterCanvas } from '../core/renderer';
import type {
  CanvasElement,
  InteractiveOverlayRects,
  LayoutBlockRect,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterSlide,
  PosterTheme,
  PosterTypography,
  ResolvedBackground,
  UserPrefs,
} from '../core/types';

const FONT_PREVIEW_DELAY_MS = 250;

export function usePosterRender({
  ready,
  input,
  activeSlide,
  activeSlideElements,
  activeTypography,
  activeTheme,
  activeFont,
  fonts = POSTER_FONTS,
  activeRatio,
  prefs,
  resolvedBackground,
  avatarImage,
  photoImage,
  inlineImages,
  qrImage,
  photoMode,
  fastDebounce = false,
  skipElementId = null,
}: {
  ready: boolean;
  input: PosterInput;
  activeSlide: PosterSlide;
  activeSlideElements: CanvasElement[];
  activeTypography: PosterTypography;
  activeTheme: PosterTheme;
  activeFont: PosterFont;
  fonts?: PosterFont[];
  activeRatio: PosterRatio;
  prefs: UserPrefs;
  resolvedBackground: ResolvedBackground | null;
  avatarImage: HTMLImageElement | null;
  photoImage: HTMLImageElement | null;
  inlineImages?: Record<string, HTMLImageElement | null>;
  qrImage: HTMLImageElement | null;
  photoMode: PhotoMode;
  fastDebounce?: boolean;
  skipElementId?: string | null;
}) {
  const [loadingFontId, setLoadingFontId] = useState<string | null>(null);
  const [previewCanvas, setPreviewCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [previewFontName, setPreviewFontName] = useState('');
  const [exportReady, setExportReady] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [truncated, setTruncated] = useState(false);
  const [interactiveRects, setInteractiveRects] = useState<InteractiveOverlayRects | null>(null);
  const [resolvedFamilies, setResolvedFamilies] = useState<Record<string, string>>({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutBlocksRef = useRef<LayoutBlockRect[]>([]);
  const logicalDimensionsRef = useRef({ width: 0, height: 0 });
  const resolvedFontRef = useRef<PosterFont>(POSTER_FONTS[0]!);

  useEffect(() => {
    if (!ready) return;
    const request = new AbortController();
    let fallbackTimer: number | undefined;
    if (!fastDebounce) {
      setExportReady(false);
    }

    const draw = (
      font: PosterFont,
      fontName: string,
      final: boolean,
      resolvedCatalog: PosterFont[] = fonts,
    ) => {
      // Use 1x resolution during interactive drag/pan for 4x faster GPU blit, full exportScale on settle
      const renderTypography = fastDebounce
        ? { ...activeTypography, exportScale: 1 as const }
        : activeTypography;
      const res = renderPosterCanvas(
        { ...input, text: activeSlide.text, elements: activeSlideElements },
        activeTheme,
        font,
        activeRatio,
        renderTypography,
        {
          backgroundOverride: resolvedBackground,
          author: prefs.author,
          qrCode: prefs.qrCode,
          qrImage,
          avatarImage,
          photoImage,
          inlineImages,
          photoMode,
          skipElementId,
          fonts: resolvedCatalog,
          slideMeta:
            activeSlide.total > 1
              ? { index: activeSlide.index, total: activeSlide.total, isCover: activeSlide.isCover }
              : undefined,
        },
      );
      resolvedFontRef.current = font;
      layoutBlocksRef.current = res.layoutBlocks ?? [];
      logicalDimensionsRef.current = { width: res.logicalWidth, height: res.logicalHeight };
      setInteractiveRects(res.interactiveRects ?? null);
      setPreviewFontName(fontName);
      setDimensions({
        width: res.logicalWidth * activeTypography.exportScale,
        height: res.logicalHeight * activeTypography.exportScale,
      });
      setTruncated(res.truncated);
      setPreviewCanvas(res.canvas);
      setPreviewTick((t) => t + 1);
      if (final && !fastDebounce && !skipElementId) {
        canvasRef.current = res.canvas;
        setExportReady(true);
      }
    };

    const render = async () => {
      const latinId = activeTypography.latinFontId ?? 'auto';
      const resolvedFamilyMap = new Map<string, string>();
      if (activeSlideElements.length > 0) {
        const effTheme = resolveCardSurfaceTheme(
          resolveEffectiveTheme(activeTheme, resolvedBackground),
          activeTypography.cardSurface,
          activeTypography.accentOverride,
          activeTypography.inkOverride,
        );
        await preloadCanvasElements(activeSlideElements, effTheme, inlineImages);
        // Load any distinct per-element fonts used by freeform text elements and capture resolved CSS family names
        const extraFontLoads: Promise<void>[] = [];
        const seenFontIds = new Set<string>([activeFont.id]);
        for (const el of activeSlideElements) {
          if (el.kind === 'text' && el.fontId && !seenFontIds.has(el.fontId)) {
            seenFontIds.add(el.fontId);
            const targetFont = fonts.find((f) => f.id === el.fontId);
            if (targetFont?.sources?.length) {
              extraFontLoads.push(
                loadPosterFont(targetFont, el.textContent || '文字', request.signal)
                  .then((fam) => {
                    if (fam) resolvedFamilyMap.set(targetFont.id, fam);
                  })
                  .catch(() => {}),
              );
            }
          }
        }
        if (extraFontLoads.length > 0) {
          await Promise.all(extraFontLoads);
        }
        if (request.signal.aborted) return;
      }
      const syncResolvedFamilies = () => {
        if (resolvedFamilyMap.size === 0) return;
        setResolvedFamilies((prev) => {
          let changed = false;
          for (const [id, fam] of resolvedFamilyMap) {
            if (prev[id] !== fam) {
              changed = true;
              break;
            }
          }
          if (!changed) return prev;
          const next = { ...prev };
          for (const [id, fam] of resolvedFamilyMap) {
            next[id] = fam;
          }
          return next;
        });
      };
      const buildCatalog = () =>
        resolvedFamilyMap.size > 0
          ? fonts.map((f) =>
              resolvedFamilyMap.has(f.id) ? { ...f, family: resolvedFamilyMap.get(f.id)! } : f,
            )
          : fonts;
      if (!activeFont.sources?.length) {
        if (latinId !== 'auto') {
          await loadLatinFont(latinId);
          if (request.signal.aborted) return;
        }
        setLoadingFontId(null);
        syncResolvedFamilies();
        draw(activeFont, activeFont.name, true, buildCatalog());
        return;
      }
      const fallbackFont = { ...activeFont, family: activeFont.sans ? 'PingFang SC' : 'Songti SC' };
      setLoadingFontId(activeFont.id);
      fallbackTimer = window.setTimeout(() => {
        draw(fallbackFont, '系统字体', false, buildCatalog());
      }, FONT_PREVIEW_DELAY_MS);
      const sampleText = [
        activeSlide.text,
        input.attribution,
        input.kicker,
        ...activeSlideElements
          .filter((el) => el.kind === 'text' && (!el.fontId || el.fontId === activeFont.id))
          .map((el) => el.textContent ?? ''),
      ].join(' ');
      const [loadedFamily] = await Promise.all([
        loadPosterFont(activeFont, sampleText, request.signal),
        latinId !== 'auto' ? loadLatinFont(latinId) : Promise.resolve(null),
      ]);
      if (request.signal.aborted) return;
      window.clearTimeout(fallbackTimer);
      setLoadingFontId(null);
      if (loadedFamily) {
        resolvedFamilyMap.set(activeFont.id, loadedFamily);
        syncResolvedFamilies();
        draw({ ...activeFont, family: loadedFamily }, activeFont.name, true, buildCatalog());
      } else {
        syncResolvedFamilies();
        draw(fallbackFont, '系统字体', true, buildCatalog());
      }
    };

    const delay = fastDebounce || skipElementId ? 0 : 45;
    const timer =
      delay === 0
        ? window.requestAnimationFrame(() => void render())
        : window.setTimeout(() => void render(), delay);

    return () => {
      request.abort();
      if (delay === 0) window.cancelAnimationFrame(timer);
      else window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
    };
  }, [
    ready,
    input,
    activeSlide,
    activeSlideElements,
    activeTypography,
    activeTheme,
    activeFont,
    fonts,
    activeRatio,
    prefs.author,
    prefs.qrCode,
    resolvedBackground,
    avatarImage,
    photoImage,
    inlineImages,
    qrImage,
    photoMode,
    fastDebounce,
    skipElementId,
  ]);

  const resolvedFont = useMemo(
    () =>
      resolvedFamilies[activeFont.id]
        ? { ...activeFont, family: resolvedFamilies[activeFont.id]! }
        : activeFont,
    [activeFont, resolvedFamilies],
  );

  const resolvedFonts = useMemo(
    () =>
      fonts.map((f) =>
        resolvedFamilies[f.id] ? { ...f, family: resolvedFamilies[f.id]! } : f,
      ),
    [fonts, resolvedFamilies],
  );

  return {
    canvasRef,
    layoutBlocksRef,
    logicalDimensionsRef,
    resolvedFontRef,
    resolvedFont,
    resolvedFonts,
    interactiveRects,
    loadingFontId,
    previewCanvas,
    previewTick,
    previewFontName,
    exportReady,
    dimensions,
    truncated,
  };
}
