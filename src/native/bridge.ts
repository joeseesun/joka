/**
 * [INPUT]: depends on Studio/events/Delivery/Status from ../mygo (generated from studio.go),
 *          domFragmentToMarkdown/cleanPageAttribution from ../core/selectionExtract, PosterInput from ../core/types
 * [OUTPUT]: exports copyPngNative, savePngNative, revealNative, subscribeCaptures, deliveryToInput,
 *           getNativeStatus, setNativeShortcut, grantAccess, prettyShortcut, NOTICE_TEXT
 * [POS]: the only file of the page that talks to Go. lib/export.ts and studio/ call it,
 *        so the poster core stays free of desktop APIs, as it was in InkCard.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { Studio, events, type Delivery, type Status } from '../mygo';
import { cleanPageAttribution, domFragmentToMarkdown } from '../core/selectionExtract';
import type { PosterInput } from '../core/types';

export type { Delivery, Status };

/* ============================================================
 * 导出：Blob 以 base64 越过 IPC，由 Go 写剪贴板与文件
 * ============================================================ */

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000; // String.fromCharCode 的参数个数有上限，分块拼接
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

export function revealNative(path: string): void {
  void Studio.reveal(path);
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
    return () => {}; // 普通浏览器里没有 MyGo 运行时：只预览，不划词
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
 * 状态：快捷键与权限
 * ============================================================ */

export const getNativeStatus = (): Promise<Status> => Studio.status();
export const setNativeShortcut = (accelerator: string): Promise<Status> =>
  Studio.setShortcut(accelerator);
export const grantAccess = (): Promise<boolean> => Studio.grantAccess();

/** "Alt+Shift+P" → "⌥⇧P"，与 tray.go 的 prettyAccelerator 一致。 */
export const prettyShortcut = (a: string): string =>
  a
    .replace(/(CmdOrCtrl|CommandOrControl|Command|Cmd)\+/g, '⌘')
    .replace(/(Control|Ctrl)\+/g, '⌃')
    .replace(/(Option|Alt)\+/g, '⌥')
    .replace(/Shift\+/g, '⇧');
