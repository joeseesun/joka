/**
 * [INPUT]: depends on Studio/events and all IPC types from ../mygo (generated from studio.go),
 *          domFragmentToMarkdown/cleanPageAttribution from ../core/selectionExtract, PosterInput from ../core/types
 * [OUTPUT]: exports desktop capability wrappers (capture, area OCR, silent copy notify, multi-grab basket, single/folder export, export dir chooser/opener, window, settings, Keychain API keys, LLM/CLI AI, updater) with graceful browser fallbacks
 * [POS]: the only file of the page that talks to Go. UI & hooks call it so core/ stays free of desktop APIs.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  Studio,
  events,
  type AICompleteRequest,
  type AICompleteResult,
  type AIProviderConfig,
  type AIStreamEvent,
  type AITestResult,
  type AppInfo,
  type BasketItemPreview,
  type BasketSnapshot,
  type Capture,
  type CapturedImage,
  type Delivery,
  type FoundAgent,
  type FoundLocalServer,
  type Settings,
  type Status,
  type UnsplashPhoto,
  type UnsplashStatus,
  type UpdateCheckResult,
  type UpdateProgressEvent,
  type UpdateSnapshot,
} from '../mygo';
import {
  cleanPageAttribution,
  domFragmentToMarkdownWithMeta,
  selectPreferredCapturedText,
  type ExtractedImageRef,
} from '../core/selectionExtract';
import type { PosterInput } from '../core/types';

export type {
  AICompleteRequest,
  AICompleteResult,
  AIProviderConfig,
  AIStreamEvent,
  AITestResult,
  AppInfo,
  BasketItemPreview,
  BasketSnapshot,
  Capture,
  CapturedImage,
  Delivery,
  FoundAgent,
  FoundLocalServer,
  Settings,
  Status,
  UnsplashPhoto,
  UnsplashStatus,
  UpdateCheckResult,
  UpdateProgressEvent,
  UpdateSnapshot,
};

export function isDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { __mygo__?: unknown }).__mygo__);
}

/* ============================================================
 * 导出：Blob 以 base64 越过 IPC，由 Go 写剪贴板与文件
 * ============================================================ */

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export async function copyPngNative(png: Blob): Promise<void> {
  await Studio.copyImage(await blobToBase64(png));
}

/** 弹出系统保存面板。返回保存路径；用户取消时返回 null。 */
export async function savePngNative(filename: string, blob: Blob): Promise<string | null> {
  const path = await Studio.saveImage(filename, await blobToBase64(blob));
  return path || null;
}

/** 弹出系统目录选择面板，并在所选目录下新建文件夹写入全部图片。返回文件夹路径；用户取消时返回 null。 */
export async function saveFolderNative(
  folderName: string,
  files: Array<{ name: string; blob: Blob }>,
): Promise<string | null> {
  const payload = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      data: await blobToBase64(f.blob),
    })),
  );
  const path = await Studio.saveFolder(folderName, payload);
  return path || null;
}

export function revealNative(path: string): void {
  void Studio.reveal(path);
}

export async function chooseExportDirNative(): Promise<string | null> {
  const path = await Studio.chooseExportDir();
  return path || null;
}

export async function openFolderNative(path?: string): Promise<void> {
  await Studio.openFolder(path ?? '');
}

/* ============================================================
 * 划词：Go 抓取选区后发 captured 事件，页面再 take 一次
 * ============================================================ */

/** 订阅划词与 OCR 结果。挂载、窗口获焦及页面恢复可见时都会检查一次待取队列，防止窗口隐藏期间漏接事件。 */
export function subscribeCaptures(onDelivery: (d: Delivery) => void): () => void {
  let inflight = false;
  const take = async () => {
    if (inflight) return;
    inflight = true;
    try {
      const d = await Studio.take().catch(() => null);
      if (d) onDelivery(d);
    } finally {
      inflight = false;
    }
  };
  void take();
  const onFocus = () => void take();
  const onVis = () => {
    if (!document.hidden) void take();
  };
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVis);
  let unsub = () => {};
  try {
    unsub = events.captured.on(() => void take());
  } catch {
    unsub = () => {};
  }
  return () => {
    unsub();
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVis);
  };
}

export interface CapturedPayload {
  input: Pick<PosterInput, 'text' | 'attribution' | 'sourceUrl'> | null;
  clipboardImages: CapturedImage[];
  htmlImages: ExtractedImageRef[];
  sourceUrl?: string;
}

export function fetchImageNative(rawURL: string, referer = ''): Promise<CapturedImage> {
  return Studio.fetchImage(rawURL, referer);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/** Fetches a remote font CSS/WOFF2/TTF via Go's durable ~/Library/Caches/Joka/fonts disk cache. */
export async function fetchCachedFontBytesNative(rawURL: string): Promise<ArrayBuffer | null> {
  if (!isDesktopRuntime()) return null;
  try {
    const res = await Studio.fetchCachedFont(rawURL);
    if (!res?.data) return null;
    return base64ToUint8Array(res.data).buffer as ArrayBuffer;
  } catch {
    return null;
  }
}

/** Fetches a remote font CSS stylesheet as UTF-8 text via Go's durable disk cache. */
export async function fetchCachedFontTextNative(rawURL: string): Promise<string | null> {
  const buf = await fetchCachedFontBytesNative(rawURL);
  if (!buf) return null;
  return new TextDecoder('utf-8').decode(buf);
}

export function htmlToMarkdownResult(html: string, baseUrl?: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return domFragmentToMarkdownWithMeta(doc.body, baseUrl);
}

/** 把单次 Capture 转成海报输入（兼容纯文本、富文本与图文/纯图选区），严格保留原文换行。 */
export function captureToPayload(capture: Capture): CapturedPayload | null {
  const sourceUrl = capture.source.url || undefined;
  const rich = capture.html ? htmlToMarkdownResult(capture.html, sourceUrl) : null;
  const text = selectPreferredCapturedText(capture.text ?? '', rich);
  const clipboardImages = capture.images ?? [];
  const htmlImages = rich?.images ?? [];

  if (!text && clipboardImages.length === 0 && htmlImages.length === 0) {
    return null;
  }

  const { source } = capture;
  return {
    input: text
      ? {
          text,
          attribution: cleanPageAttribution({ title: source.title || source.app }),
          sourceUrl,
        }
      : null,
    clipboardImages,
    htmlImages,
    sourceUrl,
  };
}

/** 把一次划词转成海报输入（兼容纯文本、富文本与图文/纯图选区），严格保留原文换行。 */
export function deliveryToPayload(d: Delivery): CapturedPayload | null {
  return captureToPayload(d.capture);
}

/** 兼容旧签名：仅提取文本与出处。 */
export function deliveryToInput(
  d: Delivery,
): Pick<PosterInput, 'text' | 'attribution' | 'sourceUrl'> | null {
  return deliveryToPayload(d)?.input ?? null;
}

export const NOTICE_TEXT: Record<string, string> = {
  'no-access': '需要「辅助功能」权限，才能读取其他 App 里选中的文字或图片',
  private: '密码管理器里的内容不会被读取',
  empty: '没有读到选中的内容或新的剪贴板内容。先选中或复制后，再按快捷键',
  'ai-empty': '剪贴板和当前选区没有可用文字。先选中或复制一段文字，再按快捷键',
  'ocr-empty': '未在截图区域识别到文字，请尝试放大选区或更换清晰区域',
  'ocr-no-screen': '截屏 OCR 需要「屏幕录制」权限才能读取其他窗口文字（开启后请重启 Joka）',
  'ocr-error': '离线截屏 OCR 识别失败，请重试',
};

export const grantScreenRecordingNative = (): Promise<boolean> =>
  Studio.grantScreenRecording();

/* ============================================================
 * 静默成图反馈、离线区域 OCR 与多段摘录篮
 * ============================================================ */

export function triggerAreaOCRNative(): Promise<void> {
  return Studio.triggerAreaOCR();
}

export function triggerAreaScreenshotNative(): Promise<void> {
  return Studio.triggerAreaScreenshot();
}

export function notifySilentCopiedNative(ok: boolean): void {
  void Studio.notifySilentCopied(ok).catch(() => {});
}

export const getBasketStatusNative = (): Promise<BasketSnapshot> =>
  Studio.basketStatus().catch(() => ({ count: 0, items: [] }));

export const flushBasketNative = (): Promise<number> =>
  Studio.flushBasketToStudio().catch(() => 0);

export const clearBasketNative = (): Promise<BasketSnapshot> =>
  Studio.clearBasket().catch(() => ({ count: 0, items: [] }));

export const removeBasketItemNative = (id: string): Promise<BasketSnapshot> =>
  Studio.removeBasketItem(id).catch(() => ({ count: 0, items: [] }));

export function subscribeBasketUpdated(
  onBasket: (snap: BasketSnapshot) => void,
): () => void {
  void getBasketStatusNative().then(onBasket);
  try {
    return events.basketUpdated.on(onBasket);
  } catch {
    return () => {};
  }
}

/* ============================================================
 * 窗口、快捷键与系统状态
 * ============================================================ */

export function hideWindowNative(): void {
  void Studio.hideWindow().catch(() => {});
}

export const getNativeStatus = (): Promise<Status> => Studio.status();
export const setNativeShortcut = (accelerator: string): Promise<Status> =>
  Studio.setShortcut(accelerator);
export const grantAccess = (): Promise<boolean> => Studio.grantAccess();

export const getAppInfoNative = (): Promise<AppInfo> =>
  Studio.appInfo().catch(() => ({
    version: '0.7.0',
    openAtLogin: false,
    updaterEnabled: false,
    platform:
      typeof navigator !== 'undefined' && /Win/i.test(navigator.platform)
        ? 'windows'
        : typeof navigator !== 'undefined' && /Linux/i.test(navigator.platform)
          ? 'linux'
          : 'darwin',
    defaultExportDir: '',
  }));

export const setOpenAtLoginNative = (enabled: boolean): Promise<boolean> =>
  Studio.setOpenAtLogin(enabled);

export async function openExternalNative(url: string): Promise<void> {
  try {
    await Studio.openExternal(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

/** 按 Apple HIG 规范序输出快捷键（⌃⌥⇧⌘ + 按键），与 tray.go 的 prettyAccelerator 一致。 */
export function prettyShortcut(a: string): string {
  let ctrl = false;
  let alt = false;
  let shift = false;
  let cmd = false;
  const rest: string[] = [];
  for (const raw of a.split('+')) {
    const part = raw.trim();
    if (!part) continue;
    if (part === 'Control' || part === 'Ctrl') ctrl = true;
    else if (part === 'Option' || part === 'Alt') alt = true;
    else if (part === 'Shift') shift = true;
    else if (
      part === 'CmdOrCtrl' ||
      part === 'CommandOrControl' ||
      part === 'Command' ||
      part === 'Cmd' ||
      part === 'Super'
    ) {
      cmd = true;
    } else {
      rest.push(part);
    }
  }
  return `${ctrl ? '⌃' : ''}${alt ? '⌥' : ''}${shift ? '⇧' : ''}${cmd ? '⌘' : ''}${rest.join('+')}`;
}

/* ============================================================
 * 设置、Keychain API Key、AI 推理与本机 Agent
 * ============================================================ */

export const getNativeSettings = (): Promise<Settings> =>
  Studio.getSettings().catch(() => ({
    shortcut: 'Alt+CmdOrCtrl+P',
    aiShortcut: 'Alt+CmdOrCtrl+G',
    silentShortcut: 'Alt+Shift+CmdOrCtrl+P',
    ocrShortcut: 'Alt+Shift+CmdOrCtrl+S',
    basketShortcut: 'Alt+CmdOrCtrl+A',
    dockMode: 'auto',
    autoCheckUpdate: true,
    autoDownloadUpdate: true,
    skippedVersion: '',
    lastSeenVersion: '',
    providers: {},
    exportDir: '',
    autoSaveToDefault: false,
    autoRevealExport: false,
  }));

export const saveNativeSettings = (next: Settings): Promise<Settings> =>
  Studio.saveSettings(next);

export const hasAPIKeysNative = (ids: string[]): Promise<Record<string, boolean>> =>
  Studio.hasAPIKeys(ids).catch(() => ({}));

export const setAPIKeyNative = (providerId: string, key: string): Promise<void> =>
  Studio.setAPIKey(providerId, key);

export const listProviderModelsNative = (cfg: AIProviderConfig): Promise<string[]> =>
  Studio.listProviderModels(cfg);

export const detectLocalAgentsNative = (): Promise<FoundAgent[]> =>
  Studio.detectAgents().catch(() => []);

export const detectLocalServersNative = (): Promise<FoundLocalServer[]> =>
  Studio.detectLocalServers().catch(() => []);

export const probeLocalServerNative = (
  target: string,
  apiKey = '',
): Promise<FoundLocalServer> => Studio.probeLocalServer(target, apiKey);

export const aiCompleteNative = (req: AICompleteRequest): Promise<AICompleteResult> =>
  Studio.aiComplete(req);

export const cancelAiStreamNative = (streamId: string): void => {
  if (!streamId) return;
  void Studio.cancelAIStream(streamId).catch(() => {});
};

export function subscribeAiStream(
  streamId: string,
  onDelta: (delta: string) => void,
): () => void {
  if (!streamId) return () => {};
  try {
    return events.aiStream.on((ev: AIStreamEvent) => {
      if (ev.streamId === streamId && ev.delta) {
        onDelta(ev.delta);
      }
    });
  } catch {
    return () => {};
  }
}

export const aiTestNative = (cfg: AIProviderConfig): Promise<AITestResult> =>
  Studio.aiTest(cfg);

/* ============================================================
 * Unsplash 免费图库搜索、下载与配置
 * ============================================================ */

export const getUnsplashStatusNative = (): Promise<UnsplashStatus> =>
  Studio.getUnsplashStatus().catch(() => ({
    configured: false,
    hasKey: false,
    proxy: '',
  }));

export const saveUnsplashConfigNative = (
  key: string,
  clearKey: boolean,
  proxy: string,
): Promise<UnsplashStatus> => Studio.saveUnsplashConfig(key, clearKey, proxy);

export const searchUnsplashNative = (
  query: string,
  page = 1,
): Promise<UnsplashPhoto[]> => Studio.searchUnsplash(query, page);

export const downloadUnsplashPhotoNative = (
  photo: UnsplashPhoto,
): Promise<CapturedImage> => Studio.downloadUnsplashPhoto(photo);

/* ============================================================
 * 签名在线更新与菜单事件
 * ============================================================ */

export const checkUpdateNative = (): Promise<UpdateCheckResult> =>
  Studio.checkUpdate().catch(() => ({
    enabled: false,
    available: false,
    currentVersion: '0.7.0',
  }));

export const installUpdateNative = (): Promise<void> => Studio.installUpdate();

export const relaunchAppNative = (): void => {
  void Studio.relaunchApp().catch(() => {});
};

export const getUpdateStatusNative = (): Promise<UpdateSnapshot> =>
  Studio.getUpdateStatus().catch(() => ({
    enabled: false,
    phase: 'idle',
    currentVersion: '0.7.0',
  }));

export const skipUpdateVersionNative = (version: string): Promise<void> =>
  Studio.skipUpdateVersion(version);

export function subscribeUpdateProgress(
  onProgress: (ev: UpdateProgressEvent) => void,
): () => void {
  try {
    return events.updateProgress.on(onProgress);
  } catch {
    return () => {};
  }
}

export function subscribeUpdateState(
  onState: (snap: UpdateSnapshot) => void,
): () => void {
  try {
    return events.updateState.on(onState);
  } catch {
    return () => {};
  }
}

export function subscribeOpenSettings(onOpen: (tab: string) => void): () => void {
  try {
    return events.openSettings.on(onOpen);
  } catch {
    return () => {};
  }
}
