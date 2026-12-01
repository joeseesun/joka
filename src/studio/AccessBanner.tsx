/**
 * [INPUT]: depends on react, lucide-react icons, grantAccess, prettyShortcut and Status from ../native/bridge
 * [OUTPUT]: exports AccessBanner, the strip that asks for Accessibility or reports a taken shortcut
 * [POS]: shown by App.tsx above the studio only while capture cannot work. It disappears once Go reports trusted.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import { KeyRound, Keyboard } from 'lucide-react';
import { grantAccess, prettyShortcut, type Status } from '../native/bridge';

export function AccessBanner({ status, onChanged }: { status: Status; onChanged: () => void }) {
  const [waiting, setWaiting] = useState(false);

  if (status.shortcutError) {
    return (
      <div className="flex shrink-0 items-center gap-2 bg-rose-50 px-4 py-2 text-[12px] text-rose-800">
        <Keyboard size={14} />
        <span>快捷键 {prettyShortcut(status.shortcut || 'Alt+Shift+P')} 被占用：{status.shortcutError}</span>
      </div>
    );
  }

  const ask = async () => {
    setWaiting(true);
    try {
      await grantAccess();
    } finally {
      setWaiting(false);
      onChanged();
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-3 bg-amber-50 px-4 py-2 text-[12px] text-amber-900">
      <KeyRound size={14} className="shrink-0" />
      <span className="min-w-0 flex-1">
        开启「辅助功能」权限后，在任意 App 选中文字，按{' '}
        <kbd className="rounded bg-white/80 px-1 font-mono">{prettyShortcut(status.shortcut)}</kbd>{' '}
        即可生成海报。
      </span>
      <button
        type="button"
        onClick={() => void ask()}
        disabled={waiting}
        className="shrink-0 rounded-lg bg-amber-900 px-3 py-1 font-semibold text-white transition hover:bg-amber-800 disabled:opacity-60"
      >
        {waiting ? '等待授权…' : '去开启'}
      </button>
    </div>
  );
}
