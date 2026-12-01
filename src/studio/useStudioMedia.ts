/**
 * [INPUT]: depends on PhotoMode from ../../src/core/types and mediaStorage helpers from ../../src/lib/mediaStorage
 * [OUTPUT]: exports useStudioMedia hook managing compressed photo, avatar, and custom QR image assets and upload/clear handlers
 * [POS]: studio media asset state & persistence hook inside src/studio/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useState } from 'react';
import type { PhotoMode } from '../core/types';
import {
  compressImageFile,
  loadHtmlImage,
  loadMediaDataUrl,
  loadPhotoMode,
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

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedAvatarUrl, loadedPhotoUrl, loadedQrUrl, loadedMode] = await Promise.all([
        loadMediaDataUrl('avatar'),
        loadMediaDataUrl('photo'),
        loadMediaDataUrl('qr'),
        loadPhotoMode(),
      ]);
      const [avatarImg, photoImg, qrImg] = await Promise.all([
        loadHtmlImage(loadedAvatarUrl),
        loadHtmlImage(loadedPhotoUrl),
        loadHtmlImage(loadedQrUrl),
      ]);
      if (!active) return;
      setAvatarDataUrl(loadedAvatarUrl);
      setAvatarImage(avatarImg);
      setPhotoDataUrl(loadedPhotoUrl);
      setPhotoImage(photoImg);
      setQrDataUrl(loadedQrUrl);
      setQrImage(qrImg);
      setPhotoMode(photoImg ? (loadedMode === 'none' ? 'top' : loadedMode) : 'none');
      setMediaLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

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
    handleUploadPhoto,
    handleClearPhoto,
    handleChangePhotoMode,
    handleUploadAvatar,
    handleClearAvatar,
    handleUploadQrImage,
    handleClearQrImage,
  };
}
