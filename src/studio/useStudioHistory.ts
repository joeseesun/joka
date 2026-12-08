/**
 * [INPUT]: depends on react, PosterInput/UserPrefs from ../core/types, DEFAULT_PREFS/SAMPLE_POSTER_INPUT from ../core/themes
 * [OUTPUT]: exports StudioSnapshot, StudioHistoryStack, pushStudioSnapshot, undoStudioSnapshot, redoStudioSnapshot, and useStudioHistory hook unifying 50-step prefs + canvas elements + text Undo/Redo with smart coalescing and atomic transactions
 * [POS]: unified document-level undo/redo state engine inside src/studio/, following Figma/Excalidraw structural-sharing memento best practices
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef, useState, type SetStateAction } from 'react';
import type { PosterInput, UserPrefs } from '../core/types';
import { DEFAULT_PREFS, SAMPLE_POSTER_INPUT } from '../core/themes';

export interface StudioSnapshot {
  prefs: UserPrefs;
  input: PosterInput;
}

export type HistoryChannel = 'prefs' | 'input-text' | 'input-element' | 'batch';

export interface StudioHistoryStack {
  present: StudioSnapshot;
  past: StudioSnapshot[];
  future: StudioSnapshot[];
  lastChannel: HistoryChannel | null;
  lastPushAt: number;
}

export const MAX_STUDIO_HISTORY = 50;
export const HISTORY_COALESCE_MS = 450;

/**
 * Classifies an input transition so rapid typing or arrow-nudges coalesce smoothly,
 * while discrete structural changes (add/duplicate/delete elements) always record a distinct step.
 */
export function classifyInputChange(
  prev: PosterInput,
  next: PosterInput,
): { channel: HistoryChannel; forceDiscrete: boolean } {
  const prevEls = prev.elements ?? [];
  const nextEls = next.elements ?? [];
  if (prevEls.length !== nextEls.length) {
    return { channel: 'input-element', forceDiscrete: true };
  }
  if (prev.elements !== next.elements) {
    // Reorder or style/transform mutation on elements
    const sameOrder = prevEls.every((el, idx) => el.id === nextEls[idx]?.id);
    if (!sameOrder) {
      return { channel: 'input-element', forceDiscrete: true };
    }
    return { channel: 'input-element', forceDiscrete: false };
  }
  if (prev.slidePhotos !== next.slidePhotos) {
    const prevKeys = Object.keys(prev.slidePhotos ?? {});
    const nextKeys = Object.keys(next.slidePhotos ?? {});
    if (prevKeys.length !== nextKeys.length) {
      return { channel: 'input-element', forceDiscrete: true };
    }
    const srcOrModeChanged = nextKeys.some((k) => {
      const idx = Number(k);
      const a = prev.slidePhotos?.[idx];
      const b = next.slidePhotos?.[idx];
      return a?.src !== b?.src || a?.mode !== b?.mode;
    });
    return { channel: 'input-element', forceDiscrete: srcOrModeChanged };
  }
  return { channel: 'input-text', forceDiscrete: false };
}

export function createStudioHistoryStack(initial?: Partial<StudioSnapshot>): StudioHistoryStack {
  return {
    present: {
      prefs: initial?.prefs ?? DEFAULT_PREFS,
      input: initial?.input ?? SAMPLE_POSTER_INPUT,
    },
    past: [],
    future: [],
    lastChannel: null,
    lastPushAt: 0,
  };
}

export function pushStudioSnapshot(
  stack: StudioHistoryStack,
  next: StudioSnapshot,
  channel: HistoryChannel,
  now: number,
  forceDiscrete = false,
): StudioHistoryStack {
  if (next.prefs === stack.present.prefs && next.input === stack.present.input) {
    return stack;
  }
  const canCoalesce =
    !forceDiscrete &&
    channel !== 'batch' &&
    stack.lastChannel === channel &&
    now - stack.lastPushAt <= HISTORY_COALESCE_MS;

  const past = canCoalesce
    ? stack.past
    : [...stack.past.slice(-(MAX_STUDIO_HISTORY - 1)), stack.present];

  return {
    present: next,
    past,
    future: [],
    lastChannel: channel,
    lastPushAt: now,
  };
}

export function undoStudioSnapshot(stack: StudioHistoryStack): StudioHistoryStack {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1]!;
  return {
    present: previous,
    past: stack.past.slice(0, -1),
    future: [stack.present, ...stack.future.slice(0, MAX_STUDIO_HISTORY - 1)],
    lastChannel: null,
    lastPushAt: 0,
  };
}

export function redoStudioSnapshot(stack: StudioHistoryStack): StudioHistoryStack {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0]!;
  return {
    present: next,
    past: [...stack.past.slice(-(MAX_STUDIO_HISTORY - 1)), stack.present],
    future: stack.future.slice(1),
    lastChannel: null,
    lastPushAt: 0,
  };
}

export function useStudioHistory() {
  const [stack, setStack] = useState<StudioHistoryStack>(() => createStudioHistoryStack());
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const hydrateStudio = useCallback((loadedPrefs: UserPrefs, loadedInput?: PosterInput) => {
    setStack((cur) => ({
      present: {
        prefs: loadedPrefs,
        input: loadedInput ?? cur.present.input,
      },
      past: [],
      future: [],
      lastChannel: null,
      lastPushAt: 0,
    }));
  }, []);

  const setPrefs = useCallback((action: SetStateAction<UserPrefs>) => {
    setStack((cur) => {
      const nextPrefs =
        typeof action === 'function'
          ? (action as (p: UserPrefs) => UserPrefs)(cur.present.prefs)
          : action;
      if (nextPrefs === cur.present.prefs) return cur;
      return pushStudioSnapshot(
        cur,
        { prefs: nextPrefs, input: cur.present.input },
        'prefs',
        Date.now(),
      );
    });
  }, []);

  const setInput = useCallback((action: SetStateAction<PosterInput>) => {
    setStack((cur) => {
      const nextInput =
        typeof action === 'function'
          ? (action as (i: PosterInput) => PosterInput)(cur.present.input)
          : action;
      if (nextInput === cur.present.input) return cur;
      const { channel, forceDiscrete } = classifyInputChange(cur.present.input, nextInput);
      return pushStudioSnapshot(
        cur,
        { prefs: cur.present.prefs, input: nextInput },
        channel,
        Date.now(),
        forceDiscrete,
      );
    });
  }, []);

  /** Atomic multi-field transaction (e.g. restoring PNG recipe or clearing text + textBox as 1 undo step) */
  const setStudioState = useCallback((updater: (prev: StudioSnapshot) => StudioSnapshot) => {
    setStack((cur) => {
      const next = updater(cur.present);
      return pushStudioSnapshot(cur, next, 'batch', Date.now(), true);
    });
  }, []);

  const undo = useCallback(() => {
    setStack((cur) => undoStudioSnapshot(cur));
  }, []);

  const redo = useCallback(() => {
    setStack((cur) => redoStudioSnapshot(cur));
  }, []);

  return {
    prefs: stack.present.prefs,
    input: stack.present.input,
    setPrefs,
    setInput,
    setStudioState,
    hydrateStudio,
    canUndo: stack.past.length > 0,
    canRedo: stack.future.length > 0,
    undo,
    redo,
  };
}
