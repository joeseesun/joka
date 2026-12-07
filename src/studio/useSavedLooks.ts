/**
 * [INPUT]: depends on SavedLook, UserPrefs from ../core/types, recipeCode helpers, and storage helpers
 * [OUTPUT]: exports useSavedLooks hook encapsulating saved recipe CRUD, clipboard share, and recipe code import
 * [POS]: saved visual-recipe state & sharing hook inside src/studio/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useState, type SetStateAction } from 'react';
import type { SavedLook, UserPrefs } from '../core/types';
import { decodeRecipeCode, encodeRecipeCode } from '../core/recipeCode';
import { createDraftId, deleteSavedLook, saveLook } from '../lib/storage';

export function useSavedLooks(
  prefs: UserPrefs,
  setPrefs: (action: SetStateAction<UserPrefs>) => void,
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void,
) {
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [activeLookId, setActiveLookId] = useState<string | null>(null);

  const handleSaveLook = useCallback(
    async (name: string) => {
      const newLook: SavedLook = {
        id: createDraftId(),
        name,
        createdAt: Date.now(),
        themeId: prefs.themeId,
        fontId: prefs.fontId,
        ratioId: prefs.ratioId,
        background: prefs.typography.background,
        highlightStyle: prefs.typography.highlightStyle,
        lightOverlay: prefs.typography.lightOverlay,
        paddingPreset: prefs.typography.paddingPreset,
        align: prefs.typography.align,
        dropCap: prefs.typography.dropCap,
        accentOverride: prefs.typography.accentOverride,
        inkOverride: prefs.typography.inkOverride,
        decorMarkStyle: prefs.typography.decorMarkStyle,
        cardSurface: prefs.typography.cardSurface,
        cardElevation: prefs.typography.cardElevation,
        verticalAlign: prefs.typography.verticalAlign,
        slideNumberStyle: prefs.typography.slideNumberStyle,
        orderedListStyle: prefs.typography.orderedListStyle,
        latinFontId: prefs.typography.latinFontId,
        seriesDnaLock: prefs.typography.seriesDnaLock,
        stampBadge: prefs.typography.stampBadge,
        sketchStyle: prefs.typography.sketchStyle,
        photoFilter: prefs.typography.photoFilter,
        paperTexture: prefs.typography.paperTexture,
        cardRadius: prefs.typography.cardRadius,
        framePresentation: prefs.typography.framePresentation,
        paperStack: prefs.typography.paperStack,
        bookmarkRibbon: prefs.typography.bookmarkRibbon,
        watermarkGlyph: prefs.typography.watermarkGlyph,
      };
      const next = await saveLook(newLook);
      setSavedLooks(next);
      setActiveLookId(newLook.id);
      onNotify(`已收藏配方「${name}」`, 'success');
    },
    [prefs, onNotify],
  );

  const handleApplyLook = useCallback(
    (look: SavedLook) => {
      setActiveLookId(look.id);
      setPrefs((prev) => ({
        ...prev,
        themeId: look.themeId,
        fontId: look.fontId,
        ratioId: look.ratioId,
        recentThemes: [look.themeId, ...(prev.recentThemes ?? []).filter((id) => id !== look.themeId)].slice(0, 8),
        slideFontOverrides: {},
        typography: {
          ...prev.typography,
          background: look.background,
          ambientGradientId:
            look.background.mode === 'mesh' && look.background.presetId
              ? look.background.presetId
              : 'theme',
          highlightStyle: look.highlightStyle,
          lightOverlay: look.lightOverlay,
          paddingPreset: look.paddingPreset,
          align: look.align,
          dropCap: look.dropCap,
          accentOverride: look.accentOverride ?? '',
          inkOverride: look.inkOverride ?? '',
          decorMarkStyle: look.decorMarkStyle ?? 'theme',
          showDecorMark: (look.decorMarkStyle ?? 'theme') !== 'none',
          cardSurface: look.cardSurface ?? 'theme',
          cardElevation: look.cardElevation ?? 'soft',
          verticalAlign: look.verticalAlign ?? 'center',
          slideNumberStyle: look.slideNumberStyle ?? 'padded',
          orderedListStyle: look.orderedListStyle ?? 'underline',
          latinFontId: look.latinFontId ?? 'auto',
          seriesDnaLock: look.seriesDnaLock ?? true,
          stampBadge: look.stampBadge ?? '',
          sketchStyle: Boolean(look.sketchStyle),
          photoFilter: look.photoFilter ?? 'none',
          paperTexture: look.paperTexture ?? 'auto',
          cardRadius: look.cardRadius ?? 'theme',
          framePresentation: look.framePresentation ?? 'flat',
          paperStack: Boolean(look.paperStack),
          bookmarkRibbon: Boolean(look.bookmarkRibbon),
          watermarkGlyph: Boolean(look.watermarkGlyph),
        },
      }));
      onNotify(`已应用我的配方「${look.name}」`, 'info');
    },
    [setPrefs, onNotify],
  );

  const handleDeleteLook = useCallback(
    async (id: string) => {
      const next = await deleteSavedLook(id);
      setSavedLooks(next);
      if (activeLookId === id) setActiveLookId(null);
    },
    [activeLookId],
  );

  const handleShareLook = useCallback(
    async (look: SavedLook) => {
      const { id: _id, createdAt: _c, ...payload } = look;
      const code = encodeRecipeCode(payload);
      try {
        await navigator.clipboard.writeText(code);
        onNotify(`已复制「${look.name}」配方码，发给朋友即可一键导入`, 'success');
      } catch {
        onNotify('当前页面限制剪贴板写入，请在独立标签页中分享配方码', 'error');
      }
    },
    [onNotify],
  );

  const handleImportLookCode = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const decoded = decodeRecipeCode(rawCode);
      if (!decoded) {
        onNotify('配方码格式无效，请确认以 INKCARD:v1: 开头', 'error');
        return false;
      }
      const newLook: SavedLook = {
        ...decoded,
        id: createDraftId(),
        createdAt: Date.now(),
      };
      const next = await saveLook(newLook);
      setSavedLooks(next);
      handleApplyLook(newLook);
      onNotify(`已导入并应用配方「${newLook.name}」`, 'success');
      return true;
    },
    [handleApplyLook, onNotify],
  );

  return {
    savedLooks,
    setSavedLooks,
    activeLookId,
    setActiveLookId,
    handleSaveLook,
    handleApplyLook,
    handleDeleteLook,
    handleShareLook,
    handleImportLookCode,
  };
}
