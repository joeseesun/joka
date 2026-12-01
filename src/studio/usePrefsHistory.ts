/**
 * [INPUT]: depends on UserPrefs from ../../src/core/types and DEFAULT_PREFS from ../../src/core/themes
 * [OUTPUT]: exports usePrefsHistory hook with 30-step undo/redo stack and slider-coalesced snapshots
 * [POS]: undo/redo preference state manager inside src/studio/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useRef, useState, type SetStateAction } from 'react';
import type { UserPrefs } from '../core/types';
import { DEFAULT_PREFS } from '../core/themes';

const MAX_HISTORY = 30;
const COALESCE_MS = 450;

export function usePrefsHistory() {
  const [prefs, setPrefsState] = useState<UserPrefs>(DEFAULT_PREFS);
  const [past, setPast] = useState<UserPrefs[]>([]);
  const [future, setFuture] = useState<UserPrefs[]>([]);
  const lastPushAtRef = useRef(0);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const hydratePrefs = useCallback((loaded: UserPrefs) => {
    setPrefsState(loaded);
    setPast([]);
    setFuture([]);
    lastPushAtRef.current = 0;
  }, []);

  const setPrefs = useCallback((action: SetStateAction<UserPrefs>) => {
    setPrefsState((prev) => {
      const next =
        typeof action === 'function'
          ? (action as (p: UserPrefs) => UserPrefs)(prev)
          : action;
      if (next === prev) return prev;

      const now = Date.now();
      if (now - lastPushAtRef.current > COALESCE_MS) {
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prev]);
      }
      lastPushAtRef.current = now;
      setFuture([]);
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1]!;
      const cur = prefsRef.current;
      setFuture((f) => [cur, ...f.slice(0, MAX_HISTORY - 1)]);
      setPrefsState(previous);
      lastPushAtRef.current = 0;
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0]!;
      const cur = prefsRef.current;
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cur]);
      setPrefsState(next);
      lastPushAtRef.current = 0;
      return f.slice(1);
    });
  }, []);

  return {
    prefs,
    setPrefs,
    hydratePrefs,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
  };
}
