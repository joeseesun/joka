/**
 * [INPUT]: depends on Studio/events and all IPC types from ../mygo (generated from studio.go),
 *          domFragmentToMarkdown/cleanPageAttribution from ../core/selectionExtract, PosterInput from ../core/types
 * [OUTPUT]: exports desktop capability wrappers (capture, single/folder export, export dir chooser/opener, window, settings, Keychain API keys, LLM/CLI AI, updater) with graceful browser fallbacks
 * [POS]: the only file of the page that talks to Go. UI & hooks call it so core/ stays free of desktop APIs.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  Studio,
  events,
  type AICompleteRequest,
  type AICompleteResult,
  type AIProviderConfig,
  type AITestResult,
  type AppInfo,
  type Delivery,
  type FoundAgent,
  type Settings,
  type Status,
  type UpdateCheckResult,
  type UpdateProgressEvent,
  type UpdateSnapshot,
} from '../mygo';
import { cleanPageAttribution, domFragmentToMarkdown } from '../core/selectionExtract';
import type { PosterInput } from '../core/types';

export type {
  AICompleteRequest,
  AICompleteResult,
  AIProviderConfig,
  AITestResult,
  AppInfo,
  Delivery,
  FoundAgent,
  Settings,
  Status,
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

/** 订阅划词结果。挂载时先取一次，接住页面加载前到达的那次划词。 */
export function subscribeCaptures(onDelivery: (d: Delivery) => void): () => void {
  const take = async () => {
    const d = await Studio.take().catch(() => null);
    if (d) onDelivery(d);
  };
  void take();
  try {
    return events.captured.on(() => void take());
  } catch {
    return () => {};
  }
}

function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return domFragmentToMarkdown(doc.body);
}

/** 把一次划词转成海报输入：优先用富文本（保留粗体、列表），出处取页面标题或 App 名。 */
export function deliveryToInput(
  d: Delivery,
): Pick<PosterInput, 'text' | 'attribution' | 'sourceUrl'> | null {
  const { capture } = d;
  const rich = capture.html ? htmlToMarkdown(capture.html) : '';
  const text = (rich.trim() ? rich : capture.text).trim();
  if (!text) return null;
  const { source } = capture;
  return {
    text,
    attribution: cleanPageAttribution({ title: source.title || source.app }),
    sourceUrl: source.url || undefined,
  };
}

export const NOTICE_TEXT: Record<string, string> = {
  'no-access': '需要「辅助功能」权限，才能读取其他 App 里选中的文字',
  private: '密码管理器里的内容不会被读取',
  empty: '没有读到选中的文字。先选中一段文字，再按快捷键',
};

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
    version: '0.5.1',
    openAtLogin: false,
    updaterEnabled: false,
    platform: typeof navigator !== 'undefined' && /Win/i.test(navigator.platform) ? 'windows' : 'darwin',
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

export const aiCompleteNative = (req: AICompleteRequest): Promise<AICompleteResult> =>
  Studio.aiComplete(req);

export const aiTestNative = (cfg: AIProviderConfig): Promise<AITestResult> =>
  Studio.aiTest(cfg);

/* ============================================================
 * 签名在线更新与菜单事件
 * ============================================================ */

export const checkUpdateNative = (): Promise<UpdateCheckResult> =>
  Studio.checkUpdate().catch(() => ({
    enabled: false,
    available: false,
    currentVersion: '0.5.1',
  }));

export const installUpdateNative = (): Promise<void> => Studio.installUpdate();

export const relaunchAppNative = (): void => {
  void Studio.relaunchApp().catch(() => {});
};

export const getUpdateStatusNative = (): Promise<UpdateSnapshot> =>
  Studio.getUpdateStatus().catch(() => ({
    enabled: false,
    phase: 'idle',
    currentVersion: '0.5.1',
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
