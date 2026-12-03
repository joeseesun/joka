/**
 * [INPUT]: depends on react and ToastMessage from ../components/ui/Toast
 * [OUTPUT]: exports useToast hook managing timed, action-aware, hover-pausable Toast state
 * [POS]: notification state hook inside src/studio/, extracted from App.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastMessage } from '../components/ui/Toast';

const DEFAULT_TOAST_MS = 3200;
const ACTION_TOAST_MS = 5500;
const RESUME_TOAST_MS = 2000;

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const dismissToast = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const scheduleDismiss = useCallback(
    (ms: number) => {
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setToast(null);
      }, ms);
    },
    [clearTimer],
  );

  const showToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'info',
      action?: { label: string; onAction: () => void },
    ) => {
      setToast({
        id: Date.now(),
        text,
        tone,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      scheduleDismiss(action ? ACTION_TOAST_MS : DEFAULT_TOAST_MS);
    },
    [scheduleDismiss],
  );

  const pauseToast = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const resumeToast = useCallback(() => {
    setToast((cur) => {
      if (cur) scheduleDismiss(RESUME_TOAST_MS);
      return cur;
    });
  }, [scheduleDismiss]);

  return { toast, showToast, dismissToast, pauseToast, resumeToast };
}
