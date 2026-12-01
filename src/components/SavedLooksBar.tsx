/**
 * [INPUT]: depends on SavedLook from ../core/types
 * [OUTPUT]: exports SavedLooksBar component for 1-click personal recipe save, apply, share code copy, recipe import, and delete
 * [POS]: progressive-disclosure saved looks strip inside components/, hidden until looks exist or user clicks save/import
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import { Bookmark, Check, Download, Share2, X } from 'lucide-react';
import type { SavedLook } from '../core/types';

interface SavedLooksBarProps {
  looks: SavedLook[];
  activeLookId?: string | null;
  savingOpen: boolean;
  importingOpen: boolean;
  defaultName: string;
  onCloseSave: () => void;
  onCloseImport: () => void;
  onSaveCurrent: (name: string) => Promise<void>;
  onImportCode: (code: string) => Promise<boolean>;
  onShareLook: (look: SavedLook) => void;
  onApplyLook: (look: SavedLook) => void;
  onDeleteLook: (id: string) => Promise<void>;
}

export function SavedLooksBar({
  looks,
  activeLookId,
  savingOpen,
  importingOpen,
  defaultName,
  onCloseSave,
  onCloseImport,
  onSaveCurrent,
  onImportCode,
  onShareLook,
  onApplyLook,
  onDeleteLook,
}: SavedLooksBarProps) {
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);

  if (looks.length === 0 && !savingOpen && !importingOpen) return null;

  const submitSave = async () => {
    const clean = (nameInput.trim() || defaultName).slice(0, 18);
    setBusy(true);
    try {
      await onSaveCurrent(clean);
      setNameInput('');
      onCloseSave();
    } finally {
      setBusy(false);
    }
  };

  const submitImport = async () => {
    if (!codeInput.trim()) return;
    setBusy(true);
    try {
      const ok = await onImportCode(codeInput);
      if (ok) {
        setCodeInput('');
        onCloseImport();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-2.5">
      {savingOpen && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={nameInput}
            maxLength={18}
            placeholder={`配方名称（默认：${defaultName}）`}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void submitSave();
              } else if (e.key === 'Escape') {
                onCloseSave();
              }
            }}
            className="min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] text-[#181426] outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void submitSave()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#181426] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#2C2444] disabled:opacity-50"
          >
            <Check size={11} />
            <span>保存</span>
          </button>
          <button
            type="button"
            aria-label="取消收藏配方"
            onClick={onCloseSave}
            className="rounded-lg p-1 text-[#8C85A3] hover:bg-[#EAE6F6] hover:text-[#181426]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {importingOpen && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={codeInput}
            placeholder="粘贴朋友分享的 INKCARD:v1:... 配方码"
            onChange={(e) => setCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void submitImport();
              } else if (e.key === 'Escape') {
                onCloseImport();
              }
            }}
            className="min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 font-mono text-[11px] text-[#181426] outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12"
          />
          <button
            type="button"
            disabled={busy || !codeInput.trim()}
            onClick={() => void submitImport()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#181426] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#2C2444] disabled:opacity-50"
          >
            <Download size={11} />
            <span>导入</span>
          </button>
          <button
            type="button"
            aria-label="取消导入配方"
            onClick={onCloseImport}
            className="rounded-lg p-1 text-[#8C85A3] hover:bg-[#EAE6F6] hover:text-[#181426]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {looks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8C85A3]">
            <Bookmark size={10} />
            我的配方
          </span>
          {looks.map((look) => {
            const active = activeLookId === look.id;
            return (
              <div
                key={look.id}
                className={`group inline-flex items-center overflow-hidden rounded-full border text-[11px] transition ${
                  active
                    ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                    : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#D4CEE6]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyLook(look)}
                  className="px-2.5 py-0.5 font-medium"
                >
                  {look.name}
                </button>
                <button
                  type="button"
                  aria-label={`分享配方码 ${look.name}`}
                  onClick={() => onShareLook(look)}
                  className="px-1 text-[#8C85A3] transition hover:text-[#7C3AED]"
                >
                  <Share2 size={10} />
                </button>
                <button
                  type="button"
                  aria-label={`删除配方 ${look.name}`}
                  onClick={() => void onDeleteLook(look.id)}
                  className="pr-1.5 text-[#8C85A3] transition hover:text-rose-600"
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
