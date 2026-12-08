/**
 * [INPUT]: depends on react, clipClassifier from ../core/clipClassifier, pickQuickAiMode/MAX_QUICK_AI_CHARS from ../lib/aiPrompts, and capture/basket/OCR helpers from ../native/bridge
 * [OUTPUT]: exports useNativeCapture, handling normal/clipboard capture (with ClipClassifier routing), one-key AI card launch, silent headless copy, offline area OCR (with table fallback), and Multi-Grab Collector Basket stitching
 * [POS]: the studio hook between App.tsx and Go's capture flow. It subscribes only after prefs and drafts load,
 *        so a saved draft never overwrites a fresh capture.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  classifyCapturedContent,
  formatClassifiedContent,
} from '../core/clipClassifier';
import type { PosterInput } from '../core/types';
import {
  MAX_QUICK_AI_CHARS,
  pickQuickAiMode,
  type AiTaskMode,
} from '../lib/aiPrompts';
import type { ToastMessage } from '../components/ui/Toast';
import {
  NOTICE_TEXT,
  captureToPayload,
  clearBasketNative,
  deliveryToPayload,
  fetchImageNative,
  flushBasketNative,
  getNativeStatus,
  grantScreenRecordingNative,
  notifySilentCopiedNative,
  removeBasketItemNative,
  subscribeBasketUpdated,
  subscribeCaptures,
  triggerAreaOCRNative,
  triggerAreaScreenshotNative,
  type BasketSnapshot,
  type Capture,
  type CapturedImage,
  type Status,
} from '../native/bridge';

export type CapturedImageMode = 'floating' | 'hero' | 'backdrop';

interface Options {
  ready: boolean;
  capturedImageMode?: CapturedImageMode;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  onCaptured: () => void;
  onEnableCarousel?: () => void;
  onSetQrUrl?: (url: string) => void;
  onSilentRenderAndCopy?: (silentInput: PosterInput) => Promise<boolean>;
  onApplyCapturedPhoto: (dataUrl: string, notifyText?: string) => Promise<boolean>;
  onApplyBackdropPhoto?: (dataUrl: string) => Promise<boolean>;
  onInsertFloatingImageDataUrl?: (dataUrl: string, label?: string) => Promise<string | null>;
  onRemoveFloatingElement?: (id: string) => void;
  onApplyScreenshotSilkCard?: (dataUrl: string) => Promise<void>;
  onTriggerAiGenerate?: (req: {
    text: string;
    mode: Extract<AiTaskMode, 'writeXhs' | 'splitXhs'>;
    fromClipboard: boolean;
    truncated: boolean;
  }) => void;
  onRegisterInlineImageDataUrl: (dataUrl: string) => Promise<string | null>;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: { label: string; onAction: () => void },
  ) => void;
}

function capturedImageToDataUrl(img: CapturedImage): string {
  return `data:${img.mimeType || 'image/png'};base64,${img.data}`;
}

async function resolveRemoteOrDataImage(
  src: string,
  referer: string | undefined,
  fallbackClipImage: CapturedImage | undefined,
): Promise<string | null> {
  if (src.startsWith('data:image/')) return src;
  if (/^https?:\/\//i.test(src)) {
    try {
      const fetched = await fetchImageNative(src, referer ?? '');
      if (fetched?.data) return capturedImageToDataUrl(fetched);
    } catch {
      // Fallback to clipboard bitmap if a single selected image was also placed on pasteboard
    }
  }
  if (fallbackClipImage?.data) {
    return capturedImageToDataUrl(fallbackClipImage);
  }
  return null;
}

export function useNativeCapture({
  ready,
  capturedImageMode = 'floating',
  setInput,
  onCaptured,
  onEnableCarousel,
  onSetQrUrl,
  onSilentRenderAndCopy,
  onApplyCapturedPhoto,
  onApplyBackdropPhoto,
  onInsertFloatingImageDataUrl,
  onRemoveFloatingElement,
  onApplyScreenshotSilkCard,
  onTriggerAiGenerate,
  onRegisterInlineImageDataUrl,
  showToast,
}: Options) {
  const [nativeStatus, setNativeStatus] = useState<Status | null>(null);
  const [basket, setBasket] = useState<BasketSnapshot>({ count: 0, items: [] });
  const callbacks = useRef({
    capturedImageMode,
    onCaptured,
    onEnableCarousel,
    onSetQrUrl,
    onSilentRenderAndCopy,
    onApplyCapturedPhoto,
    onApplyBackdropPhoto,
    onInsertFloatingImageDataUrl,
    onRemoveFloatingElement,
    onApplyScreenshotSilkCard,
    onTriggerAiGenerate,
    onRegisterInlineImageDataUrl,
    showToast,
  });
  callbacks.current = {
    capturedImageMode,
    onCaptured,
    onEnableCarousel,
    onSetQrUrl,
    onSilentRenderAndCopy,
    onApplyCapturedPhoto,
    onApplyBackdropPhoto,
    onInsertFloatingImageDataUrl,
    onRemoveFloatingElement,
    onApplyScreenshotSilkCard,
    onTriggerAiGenerate,
    onRegisterInlineImageDataUrl,
    showToast,
  };

  const refreshStatus = useCallback(() => {
    getNativeStatus().then(setNativeStatus, () => setNativeStatus(null));
  }, []);

  // 权限会在系统设置里变化：窗口重新获得焦点时再查一次
  useEffect(() => {
    refreshStatus();
    window.addEventListener('focus', refreshStatus);
    return () => window.removeEventListener('focus', refreshStatus);
  }, [refreshStatus]);

  useEffect(() => {
    if (!ready) return;
    return subscribeBasketUpdated((snap) => setBasket(snap));
  }, [ready]);

  const flushBasket = useCallback(async () => {
    await flushBasketNative();
  }, []);

  const clearBasket = useCallback(async () => {
    const snap = await clearBasketNative();
    setBasket(snap);
    callbacks.current.showToast('已清空多段摘录篮', 'info');
  }, []);

  const removeBasketItem = useCallback(async (id: string) => {
    const snap = await removeBasketItemNative(id);
    setBasket(snap);
  }, []);

  const triggerAreaOCR = useCallback(async () => {
    try {
      await triggerAreaOCRNative();
    } catch {
      callbacks.current.showToast('当前环境不支持原生屏幕截屏 OCR', 'error');
    }
  }, []);

  const triggerAreaScreenshot = useCallback(async () => {
    try {
      await triggerAreaScreenshotNative();
    } catch {
      callbacks.current.showToast('当前环境不支持原生区域截屏套卡', 'error');
    }
  }, []);

  useEffect(() => {
    if (!ready) return;

    const resolveCaptureTextAndImages = async (
      capture: Capture,
    ): Promise<{
      text: string;
      attribution: string;
      sourceUrl?: string;
      embeddedCount: number;
    } | null> => {
      const payload = captureToPayload(capture);
      if (!payload) return null;
      const { input, clipboardImages, htmlImages, sourceUrl } = payload;
      let finalText = input?.text ?? '';
      let embeddedCount = 0;

      if (htmlImages.length > 0) {
        const seen = new Map<string, string>();
        for (let idx = 0; idx < Math.min(4, htmlImages.length); idx++) {
          const hImg = htmlImages[idx]!;
          if (seen.has(hImg.src)) continue;
          const fallbackClip =
            htmlImages.length === 1 ? clipboardImages[0] : clipboardImages[idx];
          const dataUrl = await resolveRemoteOrDataImage(hImg.src, sourceUrl, fallbackClip);
          if (dataUrl) {
            const ref = await callbacks.current.onRegisterInlineImageDataUrl(dataUrl);
            if (ref) {
              seen.set(hImg.src, ref);
              embeddedCount += 1;
            }
          }
        }
        for (const [origSrc, localRef] of seen.entries()) {
          finalText = finalText.split(`(${origSrc})`).join(`(${localRef})`);
        }
        finalText = finalText
          .split('\n')
          .filter((line) => {
            const m = line.trim().match(/^!\[[^\]]*\]\(([^)\s]+)\)$/);
            if (!m?.[1]) return true;
            return m[1].startsWith('joka-img://');
          })
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      } else if (clipboardImages.length > 0) {
        const appended: string[] = [];
        for (const clipImg of clipboardImages.slice(0, 4)) {
          const ref = await callbacks.current.onRegisterInlineImageDataUrl(
            capturedImageToDataUrl(clipImg),
          );
          if (ref) {
            appended.push(`![${clipImg.alt ?? ''}](${ref})`);
            embeddedCount += 1;
          }
        }
        if (appended.length > 0) {
          finalText = finalText ? `${finalText}\n\n${appended.join('\n\n')}` : appended.join('\n\n');
        }
      }

      if (!finalText) return null;
      const cls = classifyCapturedContent(finalText, capture.source.bundleId);
      if (cls.kind === 'code') {
        finalText = formatClassifiedContent(finalText, cls);
      }

      return {
        text: finalText,
        attribution: input?.attribution ?? (capture.source.title || capture.source.app || ''),
        sourceUrl,
        embeddedCount,
      };
    };

    return subscribeCaptures((d) => {
      // Mode AI: Global shortcut (selection or clipboard) -> open AI Studio & auto-generate cards
      if (d.mode === 'ai') {
        if (d.notice === 'private') {
          callbacks.current.showToast(NOTICE_TEXT.private!, 'info');
          return;
        }
        const payload = deliveryToPayload(d);
        const extracted = payload?.input?.text?.trim() || d.capture.text?.trim() || '';
        if (!extracted) {
          const noticeMsg =
            (d.notice && NOTICE_TEXT[d.notice]) || NOTICE_TEXT['ai-empty']!;
          callbacks.current.showToast(noticeMsg, 'info');
          return;
        }
        const truncated = extracted.length > MAX_QUICK_AI_CHARS;
        const safeText = truncated ? extracted.slice(0, MAX_QUICK_AI_CHARS) : extracted;
        callbacks.current.onTriggerAiGenerate?.({
          text: safeText,
          mode: pickQuickAiMode(safeText),
          fromClipboard: Boolean(d.fromClipboard),
          truncated,
        });
        return;
      }

      // Mode A (#70): Headless Silent Capture-to-Clipboard
      if (d.mode === 'silent') {
        const payload = deliveryToPayload(d);
        if (!payload?.input) {
          notifySilentCopiedNative(false);
          return;
        }
        void (async () => {
          const rawText = payload.input!.text;
          const cls = classifyCapturedContent(rawText, d.capture.source.bundleId);
          const formattedText =
            cls.kind === 'code' || cls.kind === 'color'
              ? formatClassifiedContent(rawText, cls)
              : rawText;
          const ok = await callbacks.current.onSilentRenderAndCopy?.({
            text: formattedText,
            attribution: payload.input!.attribution,
            kicker: '',
            sourceUrl: payload.input!.sourceUrl,
          });
          notifySilentCopiedNative(Boolean(ok));
        })();
        return;
      }

      // Mode B (#14): Multi-Grab Collector Basket stitch -> carousel slides
      if (d.mode === 'basket' && d.basketItems && d.basketItems.length > 0) {
        void (async () => {
          const slideTexts: string[] = [];
          let firstAttribution = '';
          let firstSourceUrl: string | undefined;
          let totalImgs = 0;

          for (const item of d.basketItems!) {
            const resolved = await resolveCaptureTextAndImages(item);
            if (!resolved) continue;
            slideTexts.push(resolved.text);
            totalImgs += resolved.embeddedCount;
            if (!firstAttribution && resolved.attribution) {
              firstAttribution = resolved.attribution;
            }
            if (!firstSourceUrl && resolved.sourceUrl) {
              firstSourceUrl = resolved.sourceUrl;
            }
          }

          if (slideTexts.length === 0) return;
          const stitched = slideTexts.join('\n\n===\n\n');
          setInput((prev) => ({
            ...prev,
            text: stitched,
            attribution: firstAttribution || prev.attribution,
            sourceUrl: firstSourceUrl ?? prev.sourceUrl,
          }));
          if (slideTexts.length > 1) {
            callbacks.current.onEnableCarousel?.();
          }
          callbacks.current.onCaptured();
          callbacks.current.showToast(
            totalImgs > 0
              ? `已将 ${slideTexts.length} 条摘录合成多图组图（含 ${totalImgs} 张插图）`
              : `已将 ${slideTexts.length} 条摘录合成多图组图`,
            'success',
          );
        })();
        return;
      }

      // Mode C2 (O21): Area Screenshot -> Instant Silk Mockup Card
      if (d.mode === 'screenshot') {
        const shotImg = d.capture.images?.[0];
        if (!shotImg?.data) {
          if (d.notice === 'ocr-error' && d.errorMessage) {
            callbacks.current.showToast(`区域截屏失败：${d.errorMessage}`, 'error');
          }
          return;
        }
        const dataUrl = capturedImageToDataUrl(shotImg);
        void (async () => {
          if (callbacks.current.onApplyScreenshotSilkCard) {
            await callbacks.current.onApplyScreenshotSilkCard(dataUrl);
          } else {
            await callbacks.current.onApplyCapturedPhoto(
              dataUrl,
              '已将区域截屏装入海报配图',
            );
          }
        })();
        return;
      }

      // Mode C (#12 + R31): Offline Apple Vision Area Screenshot OCR
      if (d.mode === 'ocr') {
        if (d.notice === 'ocr-no-screen') {
          refreshStatus();
          callbacks.current.showToast(
            NOTICE_TEXT['ocr-no-screen']!,
            'info',
            {
              label: '去开启权限',
              onAction: () => {
                void grantScreenRecordingNative().then(() => refreshStatus());
              },
            },
          );
          return;
        }
        if (d.notice === 'ocr-error') {
          callbacks.current.showToast(
            d.errorMessage ? `截屏 OCR 失败：${d.errorMessage}` : NOTICE_TEXT['ocr-error']!,
            'error',
          );
          return;
        }
        if (!d.capture.text?.trim()) {
          const noticeMsg = d.notice ? NOTICE_TEXT[d.notice] : NOTICE_TEXT['ocr-empty'];
          if (noticeMsg) callbacks.current.showToast(noticeMsg, 'info');
          return;
        }
        const ocrText = d.capture.text.trim();
        const plainFallback = d.ocrPlainText?.trim();
        setInput((prev) => ({
          ...prev,
          text: ocrText,
          attribution: prev.attribution || '屏幕截图摘录',
        }));
        callbacks.current.onCaptured();
        if (d.isOcrTable && plainFallback) {
          callbacks.current.showToast(
            '已离线 OCR 识别并自动重建为 Markdown 表格',
            'success',
            {
              label: '切回纯文本',
              onAction: () => {
                setInput((prev) => ({ ...prev, text: plainFallback }));
              },
            },
          );
        } else {
          callbacks.current.showToast('已从屏幕选区离线 OCR 识别文字并更新海报', 'success');
        }
        return;
      }

      // Mode D: Standard Capture (text / HTML / mixed images / pure image + R33 ClipClassifier)
      const payload = deliveryToPayload(d);
      if (!payload) {
        if (d.notice && NOTICE_TEXT[d.notice]) {
          callbacks.current.showToast(NOTICE_TEXT[d.notice]!, 'info');
        }
        if (d.notice === 'no-access') refreshStatus();
        return;
      }

      void (async () => {
        const { input, clipboardImages, htmlImages, sourceUrl } = payload;

        // Case 1: Pure image selection (Finder / Preview / WeChat / single web image)
        const onlyHtmlImageLines =
          input !== null &&
          htmlImages.length > 0 &&
          input.text
            .split('\n')
            .every((l) => !l.trim() || /^!\[[^\]]*\]\([^)\s]+\)$/.test(l.trim()));

        if ((!input || onlyHtmlImageLines) && (clipboardImages.length > 0 || htmlImages.length > 0)) {
          const dataUrls: { url: string; alt: string }[] = [];
          if (clipboardImages.length > 0) {
            for (const clipImg of clipboardImages.slice(0, 4)) {
              dataUrls.push({
                url: capturedImageToDataUrl(clipImg),
                alt: clipImg.alt ?? '',
              });
            }
          } else {
            for (const hImg of htmlImages.slice(0, 4)) {
              const resolved = await resolveRemoteOrDataImage(hImg.src, sourceUrl, undefined);
              if (resolved) dataUrls.push({ url: resolved, alt: hImg.alt });
            }
          }

          if (dataUrls.length >= 1) {
            const mode = callbacks.current.capturedImageMode;
            // Default: Word-style floating image(s) — preserves existing text & layout!
            if (mode === 'floating' && callbacks.current.onInsertFloatingImageDataUrl) {
              const insertedIds: string[] = [];
              for (const item of dataUrls) {
                const newId = await callbacks.current.onInsertFloatingImageDataUrl(
                  item.url,
                  item.alt || '抓图',
                );
                if (newId) insertedIds.push(newId);
              }
              if (insertedIds.length === 1 && callbacks.current.onApplyBackdropPhoto) {
                const onlyId = insertedIds[0]!;
                const onlyUrl = dataUrls[0]!.url;
                callbacks.current.showToast('已以自由浮动图插入画布', 'success', {
                  label: '改作背景',
                  onAction: () => {
                    callbacks.current.onRemoveFloatingElement?.(onlyId);
                    void callbacks.current.onApplyBackdropPhoto?.(onlyUrl);
                  },
                });
              } else if (insertedIds.length > 1) {
                callbacks.current.showToast(
                  `已以自由浮动图插入 ${insertedIds.length} 张图片`,
                  'success',
                );
              } else {
                callbacks.current.showToast('读取选中图片失败，请尝试直接拖入画布', 'error');
              }
              return;
            }

            // Backdrop mode: place behind existing text editing box
            if (mode === 'backdrop' && callbacks.current.onApplyBackdropPhoto) {
              const ok = await callbacks.current.onApplyBackdropPhoto(dataUrls[0]!.url);
              if (ok) {
                callbacks.current.showToast('已将图片铺为全幅画布背景', 'success');
              } else {
                callbacks.current.showToast('读取选中图片失败，请尝试直接拖入画布', 'error');
              }
              return;
            }

            // Classic Hero mode: single -> top hero photo, multiple -> inline cards
            if (dataUrls.length === 1) {
              const ok = await callbacks.current.onApplyCapturedPhoto(
                dataUrls[0]!.url,
                '已将图片设为顶部配图',
              );
              if (!ok) {
                callbacks.current.showToast('读取选中图片失败，请尝试直接拖入画布', 'error');
              }
              return;
            }

            const mdLines: string[] = [];
            for (const item of dataUrls) {
              const ref = await callbacks.current.onRegisterInlineImageDataUrl(item.url);
              if (ref) mdLines.push(`![${item.alt}](${ref})`);
            }
            if (mdLines.length > 0) {
              callbacks.current.onCaptured();
              setInput((prev) => ({
                ...prev,
                text: prev.text.trim()
                  ? `${prev.text.trim()}\n\n${mdLines.join('\n\n')}`
                  : mdLines.join('\n\n'),
              }));
              callbacks.current.showToast(`已将选中的 ${mdLines.length} 张图片插入卡片排版`, 'success');
              return;
            }
          }
        }

        if (!input) {
          if (d.notice && NOTICE_TEXT[d.notice]) {
            callbacks.current.showToast(NOTICE_TEXT[d.notice]!, 'info');
          }
          return;
        }

        // Case 2 & 3: Text (or mixed text + images) selection
        let finalText = input.text;
        let embeddedCount = 0;

        if (htmlImages.length > 0) {
          const seen = new Map<string, string>();
          for (let idx = 0; idx < Math.min(4, htmlImages.length); idx++) {
            const hImg = htmlImages[idx]!;
            if (seen.has(hImg.src)) continue;
            const fallbackClip =
              htmlImages.length === 1 ? clipboardImages[0] : clipboardImages[idx];
            const dataUrl = await resolveRemoteOrDataImage(hImg.src, sourceUrl, fallbackClip);
            if (dataUrl) {
              const ref = await callbacks.current.onRegisterInlineImageDataUrl(dataUrl);
              if (ref) {
                seen.set(hImg.src, ref);
                embeddedCount += 1;
              }
            }
          }
          for (const [origSrc, localRef] of seen.entries()) {
            finalText = finalText.split(`(${origSrc})`).join(`(${localRef})`);
          }
          finalText = finalText
            .split('\n')
            .filter((line) => {
              const m = line.trim().match(/^!\[[^\]]*\]\(([^)\s]+)\)$/);
              if (!m?.[1]) return true;
              return m[1].startsWith('joka-img://');
            })
            .join('\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        } else if (clipboardImages.length > 0) {
          const appended: string[] = [];
          for (const clipImg of clipboardImages.slice(0, 4)) {
            const ref = await callbacks.current.onRegisterInlineImageDataUrl(
              capturedImageToDataUrl(clipImg),
            );
            if (ref) {
              appended.push(`![${clipImg.alt ?? ''}](${ref})`);
              embeddedCount += 1;
            }
          }
          if (appended.length > 0) {
            finalText = `${finalText}\n\n${appended.join('\n\n')}`;
          }
        }

        // R33: Deterministic ClipClassifier routing
        const rawUnformatted = finalText || input.text;
        const cls = embeddedCount === 0
          ? classifyCapturedContent(rawUnformatted, d.capture.source.bundleId)
          : { kind: 'text' as const, score: 0 };

        if (cls.kind === 'code') {
          const wrapped = formatClassifiedContent(rawUnformatted, cls);
          setInput((prev) => ({
            ...prev,
            ...input,
            text: wrapped,
          }));
          callbacks.current.onCaptured();
          callbacks.current.showToast(
            `识别为 ${cls.language ? cls.language.toUpperCase() : '代码'} 片段，已自动启用语法高亮与行号`,
            'success',
            {
              label: '还原纯文本',
              onAction: () => setInput((prev) => ({ ...prev, text: rawUnformatted })),
            },
          );
          return;
        }

        if (cls.kind === 'color') {
          const swatchMd = formatClassifiedContent(rawUnformatted, cls);
          setInput((prev) => ({
            ...prev,
            ...input,
            text: swatchMd,
          }));
          callbacks.current.onCaptured();
          callbacks.current.showToast(
            '检测到色值色板，已自动排版为配色灵感卡',
            'success',
            {
              label: '还原纯文本',
              onAction: () => setInput((prev) => ({ ...prev, text: rawUnformatted })),
            },
          );
          return;
        }

        setInput((prev) => ({
          ...prev,
          ...input,
          text: rawUnformatted,
        }));
        callbacks.current.onCaptured();

        if (cls.kind === 'url' && cls.url && callbacks.current.onSetQrUrl) {
          const capturedUrl = cls.url;
          callbacks.current.showToast(
            '检测到链接，已载入正文',
            'success',
            {
              label: '设为底栏二维码',
              onAction: () => callbacks.current.onSetQrUrl?.(capturedUrl),
            },
          );
          return;
        }

        const fromClipboard = Boolean(d.fromClipboard);
        callbacks.current.showToast(
          embeddedCount > 0
            ? fromClipboard
              ? `已用剪贴板图文生成海报（含 ${embeddedCount} 张插图）`
              : `已用选中的图文生成海报（含 ${embeddedCount} 张插图）`
            : fromClipboard
              ? '已用剪贴板文字生成海报'
              : '已用选中的文字生成海报',
          'success',
        );
      })();
    });
  }, [ready, setInput, refreshStatus]);

  return {
    nativeStatus,
    refreshStatus,
    basket,
    flushBasket,
    clearBasket,
    removeBasketItem,
    triggerAreaOCR,
    triggerAreaScreenshot,
  };
}
