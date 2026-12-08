/**
 * [INPUT]: depends on react, applyLocalCutoutToDataUrl from ../core/cutout, LEGACY_PHOTO_REF/resolveSlidePhotoConfig from ../core/slideState, PhotoFilterKind/PhotoMode/PosterInput/PosterSlide/SlidePhotoConfig/UserPrefs from ../core/types, ToastMessage from ../components/ui/Toast
 * [OUTPUT]: exports useSlidePhotoActions hook providing per-slide hero/backdrop photo upload, dataUrl apply, mode/aspect/focal/filter updates, undoable delete, cutout, promote-from-inline, and optional sync-to-all slides
 * [POS]: per-slide hero/backdrop photo coordinator inside src/studio/, preventing single-card photos from leaking across all slides in multi-card mode
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { applyLocalCutoutToDataUrl } from '../core/cutout';
import { LEGACY_PHOTO_REF, resolveSlidePhotoConfig } from '../core/slideState';
import type {
  PhotoFilterKind,
  PhotoMode,
  PosterInput,
  PosterSlide,
  SlidePhotoConfig,
  UserPrefs,
} from '../core/types';
import type { ToastMessage } from '../components/ui/Toast';

interface UseSlidePhotoActionsOptions {
  inputRef: MutableRefObject<PosterInput>;
  prefsRef: MutableRefObject<UserPrefs>;
  slides: PosterSlide[];
  clampedSlideIndex: number;
  activeSlidePhotoConfig: SlidePhotoConfig | null;
  activePhotoDataUrl: string | null;
  activePhotoMode: PhotoMode;
  legacyPhotoDataUrl: string | null;
  legacyPhotoMode: PhotoMode;
  inlineImageUrls: Record<string, string>;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  setPrefs: Dispatch<SetStateAction<UserPrefs>>;
  onOpenPhotoPanel: () => void;
  clearLegacyPhoto: () => Promise<void>;
  restoreLegacyPhoto: (dataUrl: string, mode: PhotoMode) => Promise<boolean>;
  registerInlineImageFile: (file: File) => Promise<string | null>;
  registerInlineImageDataUrl: (dataUrl: string) => Promise<string | null>;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: { label: string; onAction: () => void },
  ) => void;
}

export function useSlidePhotoActions({
  inputRef,
  prefsRef,
  slides,
  clampedSlideIndex,
  activeSlidePhotoConfig,
  activePhotoDataUrl,
  activePhotoMode,
  legacyPhotoDataUrl,
  legacyPhotoMode,
  inlineImageUrls,
  setInput,
  setPrefs,
  onOpenPhotoPanel,
  clearLegacyPhoto,
  restoreLegacyPhoto,
  registerInlineImageFile,
  registerInlineImageDataUrl,
  showToast,
}: UseSlidePhotoActionsOptions) {
  const slideTotal = slides.length;

  const setSlidePhotoEntry = useCallback(
    (targetIndex: number, entry: SlidePhotoConfig | null) => {
      setInput((prev) => {
        const nextMap: Record<number, SlidePhotoConfig> = { ...(prev.slidePhotos ?? {}) };
        if (entry) {
          nextMap[targetIndex] = entry;
        } else {
          delete nextMap[targetIndex];
        }
        return {
          ...prev,
          slidePhotos: Object.keys(nextMap).length > 0 ? nextMap : undefined,
        };
      });
    },
    [setInput],
  );

  const handleSyncPhotoToAllSlides = useCallback(
    (explicitEntry?: SlidePhotoConfig | null) => {
      if (slideTotal <= 1) return;
      const source = explicitEntry ?? activeSlidePhotoConfig;
      if (!source || !source.src) return;
      void (async () => {
        let resolvedSrc = source.src;
        if (resolvedSrc === LEGACY_PHOTO_REF) {
          if (!legacyPhotoDataUrl) return;
          const ref = await registerInlineImageDataUrl(legacyPhotoDataUrl);
          if (!ref) return;
          resolvedSrc = ref;
          await clearLegacyPhoto();
        }
        const entry: SlidePhotoConfig = { ...source, src: resolvedSrc };
        setInput((prev) => {
          const nextMap: Record<number, SlidePhotoConfig> = {};
          for (let i = 0; i < slideTotal; i++) {
            nextMap[i] = { ...entry };
          }
          return { ...prev, slidePhotos: nextMap };
        });
        showToast(`已将该配图同步到全部 ${slideTotal} 张卡片`, 'success');
      })();
    },
    [
      activeSlidePhotoConfig,
      clearLegacyPhoto,
      legacyPhotoDataUrl,
      registerInlineImageDataUrl,
      setInput,
      showToast,
      slideTotal,
    ],
  );

  const commitSlidePhotoRef = useCallback(
    (
      ref: string,
      preferredMode?: PhotoMode,
      notifyText?: string,
      preserveGeometry = false,
    ) => {
      const existing = resolveSlidePhotoConfig(
        inputRef.current,
        clampedSlideIndex,
        legacyPhotoDataUrl,
        legacyPhotoMode,
      );
      const nextMode: PhotoMode =
        preferredMode && preferredMode !== 'none'
          ? preferredMode
          : existing?.mode && existing.mode !== 'none'
            ? existing.mode
            : 'top';
      const nextEntry: SlidePhotoConfig = {
        src: ref,
        mode: nextMode,
        aspectRatio: preserveGeometry ? existing?.aspectRatio : undefined,
        focalX: 0.5,
        focalY: 0.5,
        filter: existing?.filter,
      };
      setSlidePhotoEntry(clampedSlideIndex, nextEntry);
      if (clampedSlideIndex === 0 && legacyPhotoDataUrl) {
        void clearLegacyPhoto();
      }
      onOpenPhotoPanel();
      if (notifyText) {
        if (slideTotal > 1) {
          showToast(notifyText, 'success', {
            label: `应用到全部 ${slideTotal} 张`,
            onAction: () => handleSyncPhotoToAllSlides(nextEntry),
          });
        } else {
          showToast(notifyText, 'success');
        }
      } else if (slideTotal > 1) {
        showToast(`已仅对第 ${clampedSlideIndex + 1} 张卡片添加配图`, 'success', {
          label: `应用到全部 ${slideTotal} 张`,
          onAction: () => handleSyncPhotoToAllSlides(nextEntry),
        });
      }
      return nextEntry;
    },
    [
      clampedSlideIndex,
      clearLegacyPhoto,
      handleSyncPhotoToAllSlides,
      inputRef,
      legacyPhotoDataUrl,
      legacyPhotoMode,
      onOpenPhotoPanel,
      setSlidePhotoEntry,
      showToast,
      slideTotal,
    ],
  );

  const handleUploadSlidePhoto = useCallback(
    async (file: File, preferredMode?: PhotoMode) => {
      const ref = await registerInlineImageFile(file);
      if (!ref) return;
      commitSlidePhotoRef(ref, preferredMode);
    },
    [commitSlidePhotoRef, registerInlineImageFile],
  );

  const handleApplySlidePhotoDataUrl = useCallback(
    async (
      rawDataUrl: string,
      notifyText?: string,
      preferredMode?: PhotoMode,
    ): Promise<boolean> => {
      const ref = await registerInlineImageDataUrl(rawDataUrl);
      if (!ref) {
        showToast('加载配图失败', 'error');
        return false;
      }
      commitSlidePhotoRef(ref, preferredMode, notifyText);
      return true;
    },
    [commitSlidePhotoRef, registerInlineImageDataUrl, showToast],
  );

  const handleClearSlidePhoto = useCallback(async () => {
    setSlidePhotoEntry(clampedSlideIndex, null);
    if (clampedSlideIndex === 0 && legacyPhotoDataUrl) {
      await clearLegacyPhoto();
    }
    if (slideTotal <= 1) {
      setPrefs((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          photoAspectRatio: undefined,
          photoFocalX: 0.5,
          photoFocalY: 0.5,
        },
      }));
    }
  }, [
    clampedSlideIndex,
    clearLegacyPhoto,
    legacyPhotoDataUrl,
    setPrefs,
    setSlidePhotoEntry,
    slideTotal,
  ]);

  const handleDeleteHeroPhoto = useCallback(() => {
    const prevEntry = activeSlidePhotoConfig;
    const prevLegacyUrl = clampedSlideIndex === 0 ? legacyPhotoDataUrl : null;
    const prevLegacyMode = legacyPhotoMode;
    const prevGlobalAspect = prefsRef.current.typography.photoAspectRatio;
    const prevGlobalFx = prefsRef.current.typography.photoFocalX;
    const prevGlobalFy = prefsRef.current.typography.photoFocalY;
    const targetIdx = clampedSlideIndex;

    void handleClearSlidePhoto();

    if (prevEntry) {
      showToast(
        slideTotal > 1 ? `已移除第 ${targetIdx + 1} 张配图` : '已移除海报配图',
        'info',
        {
          label: '撤销',
          onAction: () => {
            if (prevEntry.src === LEGACY_PHOTO_REF && prevLegacyUrl) {
              void restoreLegacyPhoto(prevLegacyUrl, prevLegacyMode);
            } else {
              setSlidePhotoEntry(targetIdx, prevEntry);
            }
            if (slideTotal <= 1) {
              setPrefs((prev) => ({
                ...prev,
                typography: {
                  ...prev.typography,
                  photoAspectRatio: prevGlobalAspect,
                  photoFocalX: prevGlobalFx ?? 0.5,
                  photoFocalY: prevGlobalFy ?? 0.5,
                },
              }));
            }
          },
        },
      );
    }
  }, [
    activeSlidePhotoConfig,
    clampedSlideIndex,
    handleClearSlidePhoto,
    legacyPhotoDataUrl,
    legacyPhotoMode,
    prefsRef,
    restoreLegacyPhoto,
    setPrefs,
    setSlidePhotoEntry,
    showToast,
    slideTotal,
  ]);

  const handleReplaceHeroPhotoFile = useCallback(
    (file: File) => {
      void (async () => {
        const ref = await registerInlineImageFile(file);
        if (!ref) return;
        commitSlidePhotoRef(ref, activePhotoMode === 'none' ? 'top' : activePhotoMode, undefined, true);
      })();
    },
    [activePhotoMode, commitSlidePhotoRef, registerInlineImageFile],
  );

  const patchActiveSlidePhoto = useCallback(
    (patch: Partial<SlidePhotoConfig>) => {
      const existing = resolveSlidePhotoConfig(
        inputRef.current,
        clampedSlideIndex,
        legacyPhotoDataUrl,
        legacyPhotoMode,
      );
      if (!existing) return;
      setSlidePhotoEntry(clampedSlideIndex, { ...existing, ...patch });
    },
    [clampedSlideIndex, inputRef, legacyPhotoDataUrl, legacyPhotoMode, setSlidePhotoEntry],
  );

  const handleChangeSlidePhotoMode = useCallback(
    (mode: PhotoMode) => {
      patchActiveSlidePhoto({ mode });
    },
    [patchActiveSlidePhoto],
  );

  const handleChangeSlidePhotoAspectRatio = useCallback(
    (ratio: number | undefined) => {
      patchActiveSlidePhoto({ aspectRatio: ratio });
      if (slideTotal <= 1) {
        setPrefs((prev) => ({
          ...prev,
          typography: { ...prev.typography, photoAspectRatio: ratio },
        }));
      }
    },
    [patchActiveSlidePhoto, setPrefs, slideTotal],
  );

  const handleChangeSlidePhotoFocal = useCallback(
    (fx: number, fy: number) => {
      patchActiveSlidePhoto({ focalX: fx, focalY: fy });
      if (slideTotal <= 1) {
        setPrefs((prev) => ({
          ...prev,
          typography: { ...prev.typography, photoFocalX: fx, photoFocalY: fy },
        }));
      }
    },
    [patchActiveSlidePhoto, setPrefs, slideTotal],
  );

  const handleChangeSlidePhotoFilter = useCallback(
    (filter: PhotoFilterKind) => {
      patchActiveSlidePhoto({ filter });
      if (slideTotal <= 1) {
        setPrefs((prev) => ({
          ...prev,
          typography: { ...prev.typography, photoFilter: filter },
        }));
      }
    },
    [patchActiveSlidePhoto, setPrefs, slideTotal],
  );

  const handlePromoteInlineImageToSlidePhoto = useCallback(
    async (ref: string): Promise<boolean> => {
      if (!inlineImageUrls[ref]) return false;
      commitSlidePhotoRef(ref, activePhotoMode === 'none' ? 'top' : activePhotoMode);
      return true;
    },
    [activePhotoMode, commitSlidePhotoRef, inlineImageUrls],
  );

  const handleCutoutHeroPhoto = useCallback(() => {
    const prevEntry = activeSlidePhotoConfig;
    const prevUrl = activePhotoDataUrl;
    if (!prevEntry || !prevUrl) return;
    const targetIdx = clampedSlideIndex;
    void (async () => {
      const cutUrl = await applyLocalCutoutToDataUrl(prevUrl);
      if (!cutUrl) {
        showToast('该图片背景非纯色，暂无法自动抠除透明底', 'info');
        return;
      }
      const nextRef = await registerInlineImageDataUrl(cutUrl);
      if (!nextRef) return;
      setSlidePhotoEntry(targetIdx, { ...prevEntry, src: nextRef });
      if (targetIdx === 0 && legacyPhotoDataUrl) {
        void clearLegacyPhoto();
      }
      showToast('已本地一键抠除纯色背景（透明 PNG）', 'success', {
        label: '撤销',
        onAction: () => {
          setSlidePhotoEntry(targetIdx, prevEntry);
        },
      });
    })();
  }, [
    activePhotoDataUrl,
    activeSlidePhotoConfig,
    clampedSlideIndex,
    clearLegacyPhoto,
    legacyPhotoDataUrl,
    registerInlineImageDataUrl,
    setSlidePhotoEntry,
    showToast,
  ]);

  return {
    handleUploadSlidePhoto,
    handleApplySlidePhotoDataUrl,
    handleClearSlidePhoto,
    handleDeleteHeroPhoto,
    handleReplaceHeroPhotoFile,
    handleChangeSlidePhotoMode,
    handleChangeSlidePhotoAspectRatio,
    handleChangeSlidePhotoFocal,
    handleChangeSlidePhotoFilter,
    handlePromoteInlineImageToSlidePhoto,
    handleCutoutHeroPhoto,
    handleSyncPhotoToAllSlides,
  };
}
