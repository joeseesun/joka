/**
 * [INPUT]: depends on window.localStorage of the app's persistent WKWebView data store
 * [OUTPUT]: exports kvGet, kvSet, kvRemove, kvKeys
 * [POS]: the single persistence backend of lib/. storage.ts and mediaStorage.ts read and write through it.
 *        It replaces InkCard's chrome.storage branches. Quota and parse errors stay inside this file.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

/* ============================================================
 * JSON 键值存储：localStorage 之上的唯一入口
 * ============================================================ */

export function kvGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export function kvSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 配额已满：放弃本次写入，界面状态不受影响 */
  }
}

export function kvRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function kvKeys(prefix: string): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) keys.push(k);
    }
  } catch {
    /* ignore */
  }
  return keys;
}
