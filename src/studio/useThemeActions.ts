/**
 * [INPUT]: depends on react, core/types, core/themes, core/fonts, core/imagePalette, ./inspirations, components/LookbookModal
 * [OUTPUT]: exports useThemeActions hook providing handleRandomInspiration, cycleTheme, handleApplyRecipe, handleExtractPaletteFromPhoto, handleExtractSilkFromPhoto
 * [POS]: theme, photo palette/silk extraction & inspiration handler hook inside src/studio/, keeping App.tsx modular (<800 lines)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef } from 'react';
import type { BackgroundMode, PosterThemeId, UserPrefs } from '../core/types';
import { POSTER_FONTS } from '../core/fonts';
import { extractPaletteFromImage } from '../core/imagePalette';
import { POSTER_THEMES } from '../core/themes';
import { CURATED_INSPIRATIONS } from './inspirations';
import type { LookbookRecipe } from '../components/LookbookModal';
import type { ToastMessage } from '../components/ui/Toast';

function prependRecentTheme(recent: PosterThemeId[] | undefined, themeId: PosterThemeId): PosterThemeId[] {
  return [themeId, ...(recent ?? []).filter((id) => id !== themeId)].slice(0, 8);
}

export function useThemeActions({
  themeId,
  setPrefs,
  setActiveLookId,
  showToast,
}: {
  themeId: string;
  setPrefs: (updater: (prev: UserPrefs) => UserPrefs) => void;
  setActiveLookId: (id: string | null) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}) {
  const inspirationIdxRef = useRef(0);

  const handleRandomInspiration = useCallback(() => {
    inspirationIdxRef.current =
      (inspirationIdxRef.current + 1) % CURATED_INSPIRATIONS.length;
    const pick = CURATED_INSPIRATIONS[inspirationIdxRef.current]!;
    const bgMode: BackgroundMode = pick.bgMode ?? 'theme';
    const presetId = bgMode === 'theme' ? undefined : pick.presetId;
    setActiveLookId(null);
    setPrefs((prev) => ({
      ...prev,
      themeId: pick.themeId,
      fontId: pick.fontId,
      recentThemes: prependRecentTheme(prev.recentThemes, pick.themeId),
      slideFontOverrides: {},
      typography: {
        ...prev.typography,
        ambientGradientId: bgMode === 'mesh' && presetId ? presetId : 'theme',
        background: {
          ...prev.typography.background,
          mode: bgMode,
          presetId,
        },
      },
    }));
    const th = POSTER_THEMES.find((t) => t.id === pick.themeId);
    const ft = POSTER_FONTS.find((f) => f.id === pick.fontId);
    if (th && ft) {
      showToast(`已切换灵感搭配：${th.name} × ${ft.name}`, 'info');
    }
  }, [setActiveLookId, setPrefs, showToast]);

  const cycleTheme = useCallback(
    (delta: 1 | -1) => {
      const idx = POSTER_THEMES.findIndex((t) => t.id === themeId);
      const safeIdx = idx === -1 ? 0 : idx;
      const nextTheme =
        POSTER_THEMES[(safeIdx + delta + POSTER_THEMES.length) % POSTER_THEMES.length]!;
      setActiveLookId(null);
      setPrefs((prev) => ({
        ...prev,
        themeId: nextTheme.id,
        recentThemes: prependRecentTheme(prev.recentThemes, nextTheme.id),
        typography: {
          ...prev.typography,
          ambientGradientId: 'theme',
          background: {
            ...prev.typography.background,
            mode: 'theme',
            presetId: undefined,
          },
        },
      }));
      showToast(`已切换版式：${nextTheme.name}`, 'info');
    },
    [themeId, setActiveLookId, setPrefs, showToast],
  );

  const handleApplyRecipe = useCallback(
    (recipe: LookbookRecipe) => {
      setActiveLookId(null);
      setPrefs((prev) => ({
        ...prev,
        themeId: recipe.themeId,
        fontId: recipe.fontId,
        recentThemes: prependRecentTheme(prev.recentThemes, recipe.themeId),
        slideFontOverrides: {},
        typography: {
          ...prev.typography,
          background: recipe.background,
          ambientGradientId:
            recipe.background.mode === 'mesh' && recipe.background.presetId
              ? recipe.background.presetId
              : 'theme',
          lightOverlay: recipe.lightOverlay,
          highlightStyle: recipe.highlightStyle,
          dropCap: Boolean(recipe.dropCap),
          cardSurface: recipe.cardSurface ?? 'theme',
          paperStack: Boolean(recipe.paperStack),
          bookmarkRibbon: Boolean(recipe.bookmarkRibbon),
          watermarkGlyph: Boolean(recipe.watermarkGlyph),
          paperTexture: recipe.paperTexture ?? 'auto',
          cardRadius: recipe.cardRadius ?? 'theme',
          framePresentation: recipe.framePresentation ?? 'flat',
          accentOverride: '',
        },
      }));
      showToast(`已应用方案「${recipe.title}」`, 'success');
    },
    [setActiveLookId, setPrefs, showToast],
  );

  const handleExtractPaletteFromPhoto = useCallback(
    (photoImage: HTMLImageElement | null) => {
      if (!photoImage) return;
      const palette = extractPaletteFromImage(photoImage);
      setPrefs((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          ambientGradientId: 'theme',
          background: {
            ...prev.typography.background,
            mode: 'gradient',
            presetId: undefined,
            gradientFrom: palette.dominantHex,
            gradientVia: palette.secondaryHex,
            gradientTo: palette.accentHex,
            gradientAngle: 135,
          },
        },
      }));
      showToast('已从配图提取氛围渐变配色', 'success');
    },
    [setPrefs, showToast],
  );

  const handleExtractSilkFromPhoto = useCallback(
    (photoImage: HTMLImageElement | null) => {
      if (!photoImage) return;
      const palette = extractPaletteFromImage(photoImage);
      const silk = palette.silk;
      setPrefs((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          ambientGradientId: 'theme',
          background: {
            ...prev.typography.background,
            mode: 'silk',
            presetId: undefined,
            gradientFrom: silk?.colorA ?? palette.dominantHex,
            gradientVia: silk?.colorB ?? palette.secondaryHex,
            gradientTo: silk?.colorC ?? palette.accentHex,
            gradientAngle: 42,
          },
        },
      }));
      showToast('已提取配图互补色并生成有机丝绸流场底板', 'success');
    },
    [setPrefs, showToast],
  );

  return {
    handleRandomInspiration,
    cycleTheme,
    handleApplyRecipe,
    handleExtractPaletteFromPhoto,
    handleExtractSilkFromPhoto,
  };
}
