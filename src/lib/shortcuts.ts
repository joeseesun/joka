/**
 * [INPUT]: depends on ../lib/kv
 * [OUTPUT]: exports studio shortcut registry (STUDIO_ACTIONS), combo/accelerator converters, conflict checker, and persistence helpers
 * [POS]: SubCast-inspired customizable shortcut engine inside src/lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { kvGet, kvSet } from './kv';

export type StudioActionId =
  | 'aiStudio'
  | 'lookbook'
  | 'random'
  | 'prevTheme'
  | 'nextTheme'
  | 'copy'
  | 'download'
  | 'downloadZip'
  | 'settings';

export interface StudioActionDef {
  id: StudioActionId;
  label: string;
  group: string;
  keys: string[];
  global?: boolean;
}

export type ShortcutMap = Partial<Record<StudioActionId, string[]>>;

const SHORTCUTS_KV_KEY = 'joka_studio_shortcuts_v1';

export const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

export const STUDIO_ACTIONS: StudioActionDef[] = [
  { id: 'aiStudio', label: 'AI 创作 / 小红书拆图', group: '创作与灵感', keys: ['Mod+K'], global: true },
  { id: 'lookbook', label: '打开灵感画廊', group: '创作与灵感', keys: ['G'] },
  { id: 'random', label: '随机搭配灵感', group: '创作与灵感', keys: ['R'] },
  { id: 'prevTheme', label: '切换上一款版式', group: '创作与灵感', keys: ['['] },
  { id: 'nextTheme', label: '切换下一款版式', group: '创作与灵感', keys: [']'] },
  { id: 'copy', label: '复制当前海报', group: '导出与系统', keys: ['Mod+Shift+C'], global: true },
  { id: 'download', label: '保存当前海报', group: '导出与系统', keys: ['Mod+S'], global: true },
  { id: 'downloadZip', label: '导出全部多图 ZIP', group: '导出与系统', keys: ['Mod+Shift+S'], global: true },
  { id: 'settings', label: '打开偏好设置', group: '导出与系统', keys: ['Mod+,'], global: true },
];

const RESERVED_COMBOS = new Set([
  'Mod+Q',
  'Mod+W',
  'Mod+H',
  'Mod+M',
  'Mod+C',
  'Mod+V',
  'Mod+X',
  'Mod+A',
  'Mod+Z',
  'Mod+Shift+Z',
  'Mod+Tab',
  'Alt+F4',
  'Escape',
  'Tab',
  'Enter',
]);

const KEY_ALIASES: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  Esc: 'Escape',
};

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

export function keyFromKeyboardEvent(e: Pick<KeyboardEvent, 'key' | 'code'>): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  let key = e.code?.startsWith('Key')
    ? e.code.slice(3)
    : e.code?.startsWith('Digit')
      ? e.code.slice(5)
      : KEY_ALIASES[e.key] ?? e.key;
  if (e.code === 'Comma') key = ',';
  else if (e.code === 'Period') key = '.';
  else if (e.code === 'Slash') key = '/';
  else if (e.code === 'Backslash') key = '\\';
  else if (e.code === 'BracketLeft') key = '[';
  else if (e.code === 'BracketRight') key = ']';
  else if (e.code === 'Minus') key = '-';
  else if (e.code === 'Equal') key = '=';
  else if (key.length === 1) key = key.toUpperCase();
  return key;
}

export function comboOf(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>,
  mac = IS_MAC,
): string | null {
  const key = keyFromKeyboardEvent(e);
  if (!key) return null;
  const mod = mac ? e.metaKey : e.ctrlKey;
  const parts = [
    mod ? 'Mod' : '',
    !mac && e.metaKey ? 'Meta' : '',
    mac && e.ctrlKey ? 'Ctrl' : '',
    e.altKey ? 'Alt' : '',
    e.shiftKey ? 'Shift' : '',
    key,
  ].filter(Boolean);
  return parts.join('+');
}

/** Converts a DOM KeyboardEvent into a MyGo GlobalShortcut accelerator (e.g. "Alt+Shift+P" or "CmdOrCtrl+Shift+J"). Requires at least one modifier key. */
export function acceleratorFromEvent(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>,
  mac = IS_MAC,
): string | null {
  const key = keyFromKeyboardEvent(e);
  if (!key) return null;
  const mod = mac ? e.metaKey : e.ctrlKey;
  if (!mod && !e.altKey && !e.ctrlKey) return null;
  const parts: string[] = [];
  if (mod) parts.push('CmdOrCtrl');
  if (mac && e.ctrlKey) parts.push('Control');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(key === 'Space' ? 'Space' : key);
  return parts.join('+');
}

const SYMBOLS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Space',
  Escape: 'Esc',
  Backspace: '⌫',
};

export function prettyCombo(combo: string, mac = IS_MAC): string {
  const parts = combo
    .split('+')
    .filter((p, i, all) => p !== '' || i === all.length - 1)
    .map((p) => p || '+');
  if (mac) {
    return parts
      .map((p) => ({ Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' }[p] ?? SYMBOLS[p] ?? p))
      .join('');
  }
  return parts
    .map((p) => ({ Mod: 'Ctrl', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift' }[p] ?? SYMBOLS[p] ?? p))
    .join('+');
}

export function resolveShortcutMap(custom?: ShortcutMap): Record<StudioActionId, string[]> {
  const map = {} as Record<StudioActionId, string[]>;
  for (const def of STUDIO_ACTIONS) {
    const userKeys = custom?.[def.id];
    map[def.id] = Array.isArray(userKeys) ? userKeys : def.keys;
  }
  return map;
}

export function actionForCombo(
  combo: string,
  custom?: ShortcutMap,
): StudioActionDef | null {
  const map = resolveShortcutMap(custom);
  return STUDIO_ACTIONS.find((a) => map[a.id].includes(combo)) ?? null;
}

export function checkShortcutConflict(
  combo: string,
  forAction: StudioActionId,
  custom?: ShortcutMap,
): { reserved: boolean; takenBy: StudioActionId | null } {
  if (RESERVED_COMBOS.has(combo)) {
    return { reserved: true, takenBy: null };
  }
  const map = resolveShortcutMap(custom);
  const taken = STUDIO_ACTIONS.find((a) => a.id !== forAction && map[a.id].includes(combo));
  return { reserved: false, takenBy: taken?.id ?? null };
}

export const isPlainCombo = (combo: string): boolean =>
  !/(^|\+)(Mod|Ctrl|Alt|Meta)\+/.test(combo);

export async function loadCustomShortcuts(): Promise<ShortcutMap> {
  const saved = await kvGet<ShortcutMap>(SHORTCUTS_KV_KEY);
  return saved && typeof saved === 'object' ? saved : {};
}

export async function saveCustomShortcuts(next: ShortcutMap): Promise<void> {
  await kvSet(SHORTCUTS_KV_KEY, next);
}
