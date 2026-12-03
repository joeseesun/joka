/**
 * [INPUT]: depends on react, lucide-react icons, grantAccess, prettyShortcut and Status from ../native/bridge
 * [OUTPUT]: exports AccessBanner, the floating strip that asks for Accessibility or reports a taken shortcut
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
      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-2 text-[12px] text-rose-800 shadow-2xs">
        <Keyboard size={14} className="shrink-0 text-rose-600" />
        <span>
          快捷键 <kbd className="rounded bg-white/80 px-1 font-mono">{prettyShortcut(status.shortcut || 'Alt+CmdOrCtrl+P')}</kbd> 被占用：{status.shortcutError}
        </span>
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
    <div className="flex shrink-0 items-center gap-3 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] px-3.5 py-2 text-[12px] text-[#3B2A6E] shadow-2xs">
      <KeyRound size={14} className="shrink-0 text-[#7C3AED]" />
      <span className="min-w-0 flex-1">
        开启「辅助功能」权限后，在任意 App 选中文字，按{' '}
        <kbd className="rounded-md border border-[#DFD5FA] bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#181426]">
          {prettyShortcut(status.shortcut)}
        </kbd>{' '}
        即可生成海报。
      </span>
      <button
        type="button"
        onClick={() => void ask()}
        disabled={waiting}
        className="shrink-0 rounded-lg bg-[#7C3AED] px-3 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-[#6D28D9] disabled:opacity-60"
      >
        {waiting ? '等待授权…' : '去开启'}
      </button>
    </div>
  );
}
