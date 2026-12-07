/**
 * [INPUT]: depends on PhotoMode from ../core/types and mediaStorage helpers from ../lib/mediaStorage
 * [OUTPUT]: exports useStudioMedia hook managing compressed hero photo, inline Markdown card images, avatar, and custom QR image assets
 * [POS]: studio media asset state & persistence hook inside src/studio/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PhotoMode } from '../core/types';
import {
  compressImageDataUrl,
  compressImageFile,
  createInlineImageRef,
  loadHtmlImage,
  loadInlineImagesMap,
  loadMediaDataUrl,
  loadPhotoMode,
  saveInlineImagesMap,
  saveMediaDataUrl,
  savePhotoMode,
} from '../lib/mediaStorage';

export function useStudioMedia(
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void,
) {
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [avatarImage, setAvatarImage] = useState<HTMLImageElement | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoImage, setPhotoImage] = useState<HTMLImageElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrImage, setQrImage] = useState<HTMLImageElement | null>(null);
  const [photoMode, setPhotoMode] = useState<PhotoMode>('none');
  const [photoOpenSignal, setPhotoOpenSignal] = useState(0);
  const [mediaLoaded, setMediaLoaded] = useState(false);

  const [inlineImageUrls, setInlineImageUrls] = useState<Record<string, string>>({});
  const [inlineImages, setInlineImages] = useState<Record<string, HTMLImageElement | null>>({});
  const inlineUrlsRef = useRef<Record<string, string>>({});
  inlineUrlsRef.current = inlineImageUrls;

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedAvatarUrl, loadedPhotoUrl, loadedQrUrl, loadedMode] = await Promise.all([
        loadMediaDataUrl('avatar'),
        loadMediaDataUrl('photo'),
        loadMediaDataUrl('qr'),
        loadPhotoMode(),
      ]);
      const savedInline = loadInlineImagesMap();
      const inlineEntries = Object.entries(savedInline);
      const [avatarImg, photoImg, qrImg, loadedInlineImgs] = await Promise.all([
        loadHtmlImage(loadedAvatarUrl),
        loadHtmlImage(loadedPhotoUrl),
        loadHtmlImage(loadedQrUrl),
        Promise.all(inlineEntries.map(async ([k, u]) => [k, await loadHtmlImage(u)] as const)),
      ]);
      if (!active) return;
      setAvatarDataUrl(loadedAvatarUrl);
      setAvatarImage(avatarImg);
      setPhotoDataUrl(loadedPhotoUrl);
      setPhotoImage(photoImg);
      setQrDataUrl(loadedQrUrl);
      setQrImage(qrImg);
      setPhotoMode(photoImg ? (loadedMode === 'none' ? 'top' : loadedMode) : 'none');

      const nextUrls: Record<string, string> = {};
      const nextImgs: Record<string, HTMLImageElement | null> = {};
      for (const [k, img] of loadedInlineImgs) {
        if (img && savedInline[k]) {
          nextUrls[k] = savedInline[k]!;
          nextImgs[k] = img;
        }
      }
      setInlineImageUrls(nextUrls);
      setInlineImages(nextImgs);
      setMediaLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const applyPhotoDataUrl = useCallback(
    async (rawDataUrl: string, notifyText?: string): Promise<boolean> => {
      try {
        const dataUrl = await compressImageDataUrl(rawDataUrl, 1280, 0.86);
        const img = await loadHtmlImage(dataUrl);
        if (!img) throw new Error('无法解析该图片');
        setPhotoDataUrl(dataUrl);
        setPhotoImage(img);
        const nextMode = photoMode === 'none' ? 'top' : photoMode;
        setPhotoMode(nextMode);
        setPhotoOpenSignal((n) => n + 1);
        await Promise.all([
          saveMediaDataUrl('photo', dataUrl),
          savePhotoMode(nextMode),
        ]);
        if (notifyText) onNotify(notifyText, 'success');
        return true;
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '加载配图失败', 'error');
        return false;
      }
    },
    [photoMode, onNotify],
  );

  const handleUploadPhoto = useCallback(
    async (file: File) => {
      try {
        const dataUrl = await compressImageFile(file, 1280, 0.86);
        const img = await loadHtmlImage(dataUrl);
        if (!img) throw new Error('无法解析该图片');
        setPhotoDataUrl(dataUrl);
        setPhotoImage(img);
        const nextMode = photoMode === 'none' ? 'top' : photoMode;
        setPhotoMode(nextMode);
        setPhotoOpenSignal((n) => n + 1);
        await Promise.all([
          saveMediaDataUrl('photo', dataUrl),
          savePhotoMode(nextMode),
        ]);
        onNotify('已加载配图，可在「内容 → 配图与氛围取色」切换样式', 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '加载配图失败', 'error');
      }
    },
    [photoMode, onNotify],
  );

  const handleClearPhoto = useCallback(async () => {
    setPhotoDataUrl(null);
    setPhotoImage(null);
    setPhotoMode('none');
    await Promise.all([saveMediaDataUrl('photo', null), savePhotoMode('none')]);
  }, []);

  const handleChangePhotoMode = useCallback((nextMode: PhotoMode) => {
    setPhotoMode(nextMode);
    void savePhotoMode(nextMode);
  }, []);

  const registerInlineImageDataUrl = useCallback(
    async (rawDataUrl: string): Promise<string | null> => {
      try {
        const dataUrl = await compressImageDataUrl(rawDataUrl, 1280, 0.86);
        const img = await loadHtmlImage(dataUrl);
        if (!img) return null;
        const ref = createInlineImageRef();
        const nextUrls = { ...inlineUrlsRef.current, [ref]: dataUrl };
        inlineUrlsRef.current = nextUrls;
        setInlineImageUrls(nextUrls);
        setInlineImages((prev) => ({ ...prev, [ref]: img }));
        saveInlineImagesMap(nextUrls);
        return ref;
      } catch {
        return null;
      }
    },
    [],
  );

  const registerInlineImageFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const dataUrl = await compressImageFile(file, 1280, 0.86);
        const img = await loadHtmlImage(dataUrl);
        if (!img) throw new Error('无法解析该图片');
        const ref = createInlineImageRef();
        const nextUrls = { ...inlineUrlsRef.current, [ref]: dataUrl };
        inlineUrlsRef.current = nextUrls;
        setInlineImageUrls(nextUrls);
        setInlineImages((prev) => ({ ...prev, [ref]: img }));
        saveInlineImagesMap(nextUrls);
        return ref;
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '插入图片失败', 'error');
        return null;
      }
    },
    [onNotify],
  );

  const removeInlineImage = useCallback((ref: string) => {
    const nextUrls = { ...inlineUrlsRef.current };
    delete nextUrls[ref];
    inlineUrlsRef.current = nextUrls;
    setInlineImageUrls(nextUrls);
    setInlineImages((prev) => {
      const next = { ...prev };
      delete next[ref];
      return next;
    });
    saveInlineImagesMap(nextUrls);
  }, []);

  const promoteInlineImageToPhoto = useCallback(
    async (ref: string) => {
      const url = inlineUrlsRef.current[ref];
      if (!url) return;
      await applyPhotoDataUrl(url, '已转为海报顶图，可在「配图与氛围取色」切换拍立得/氛围底');
    },
    [applyPhotoDataUrl],
  );

  const handleUploadAvatar = useCallback(
    async (file: File) => {
      try {
        const dataUrl = await compressImageFile(file, 256, 0.85);
        const img = await loadHtmlImage(dataUrl);
        if (!img) throw new Error('无法解析头像图片');
        setAvatarDataUrl(dataUrl);
        setAvatarImage(img);
        await saveMediaDataUrl('avatar', dataUrl);
        onNotify('已更新个人头像', 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '上传头像失败', 'error');
      }
    },
    [onNotify],
  );

  const handleClearAvatar = useCallback(async () => {
    setAvatarDataUrl(null);
    setAvatarImage(null);
    await saveMediaDataUrl('avatar', null);
  }, []);

  const handleUploadQrImage = useCallback(
    async (file: File) => {
      try {
        const dataUrl = await compressImageFile(file, 512, 0.94);
        const img = await loadHtmlImage(dataUrl);
        if (!img) throw new Error('无法解析二维码图片');
        setQrDataUrl(dataUrl);
        setQrImage(img);
        await saveMediaDataUrl('qr', dataUrl);
        onNotify('已加载二维码图片，现已嵌入海报底部', 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '上传二维码图片失败', 'error');
      }
    },
    [onNotify],
  );

  const handleClearQrImage = useCallback(async () => {
    setQrDataUrl(null);
    setQrImage(null);
    await saveMediaDataUrl('qr', null);
  }, []);

  return {
    mediaLoaded,
    avatarDataUrl,
    avatarImage,
    photoDataUrl,
    photoImage,
    qrDataUrl,
    qrImage,
    photoMode,
    photoOpenSignal,
    inlineImageUrls,
    inlineImages,
    applyPhotoDataUrl,
    registerInlineImageDataUrl,
    registerInlineImageFile,
    removeInlineImage,
    promoteInlineImageToPhoto,
    handleUploadPhoto,
    handleClearPhoto,
    handleChangePhotoMode,
    handleUploadAvatar,
    handleClearAvatar,
    handleUploadQrImage,
    handleClearQrImage,
  };
}
