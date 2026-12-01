/**
 * [INPUT]: depends on react and subscribeCaptures/deliveryToInput/getNativeStatus/NOTICE_TEXT from ../native/bridge
 * [OUTPUT]: exports useNativeCapture, which fills the poster with each shortcut capture and tracks the native Status
 * [POS]: the studio hook between App.tsx and Go's capture flow. It subscribes only after prefs and drafts load,
 *        so a saved draft never overwrites a fresh capture.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { PosterInput } from '../core/types';
import type { ToastMessage } from '../components/ui/Toast';
import {
  NOTICE_TEXT,
  deliveryToInput,
  getNativeStatus,
  subscribeCaptures,
  type Status,
} from '../native/bridge';

interface Options {
  ready: boolean;
  setInput: Dispatch<SetStateAction<PosterInput>>;
  onCaptured: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

export function useNativeCapture({ ready, setInput, onCaptured, showToast }: Options) {
  const [nativeStatus, setNativeStatus] = useState<Status | null>(null);
  const callbacks = useRef({ onCaptured, showToast });
  callbacks.current = { onCaptured, showToast };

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
    return subscribeCaptures((d) => {
      const next = deliveryToInput(d);
      if (next) {
        setInput((prev) => ({ ...prev, ...next }));
        callbacks.current.onCaptured();
        callbacks.current.showToast('已用选中的文字生成海报', 'success');
      } else if (d.notice && NOTICE_TEXT[d.notice]) {
        callbacks.current.showToast(NOTICE_TEXT[d.notice]!, 'info');
      }
      if (d.notice === 'no-access') refreshStatus();
    });
  }, [ready, setInput, refreshStatus]);

  return { nativeStatus, refreshStatus };
}
