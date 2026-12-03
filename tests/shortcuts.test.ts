/**
 * [INPUT]: depends on vitest and ../src/lib/shortcuts
 * [OUTPUT]: unit tests for combo normalization, MyGo accelerator formatting, conflict detection, and pretty display
 * [POS]: Vitest suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  acceleratorFromEvent,
  actionForCombo,
  checkShortcutConflict,
  comboOf,
  isPlainCombo,
  prettyCombo,
} from '../src/lib/shortcuts';
import { prettyShortcut } from '../src/native/bridge';

describe('studio shortcuts', () => {
  it('formats DOM KeyboardEvent combos across macOS and Windows', () => {
    const macEvent = {
      key: 'k',
      code: 'KeyK',
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    };
    expect(comboOf(macEvent, true)).toBe('Mod+K');
    expect(prettyCombo('Mod+Shift+C', true)).toBe('⌘⇧C');
    expect(prettyCombo('Mod+Shift+C', false)).toBe('Ctrl+Shift+C');
  });

  it('requires modifiers for global capture accelerators', () => {
    const plainG = {
      key: 'g',
      code: 'KeyG',
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    };
    expect(acceleratorFromEvent(plainG, true)).toBeNull();
    const optShiftP = {
      key: 'P',
      code: 'KeyP',
      metaKey: false,
      ctrlKey: false,
      altKey: true,
      shiftKey: true,
    };
    expect(acceleratorFromEvent(optShiftP, true)).toBe('Alt+Shift+P');
  });

  it('detects reserved combos and action collisions', () => {
    expect(checkShortcutConflict('Mod+W', 'lookbook').reserved).toBe(true);
    expect(checkShortcutConflict('G', 'random').takenBy).toBe('lookbook');
    expect(checkShortcutConflict('G', 'lookbook').takenBy).toBeNull();
    expect(actionForCombo('Mod+K')?.id).toBe('aiStudio');
    expect(isPlainCombo('G')).toBe(true);
    expect(isPlainCombo('Mod+K')).toBe(false);
  });

  it('formats global accelerators in Apple HIG canonical modifier order', () => {
    expect(prettyShortcut('Alt+CmdOrCtrl+P')).toBe('⌥⌘P');
    expect(prettyShortcut('CmdOrCtrl+Alt+P')).toBe('⌥⌘P');
    expect(prettyShortcut('Control+Alt+Shift+CmdOrCtrl+K')).toBe('⌃⌥⇧⌘K');
  });
});
