/**
 * [INPUT]: depends on SavedLook and PosterFont from ../core/types, POSTER_THEMES from ../core/themes, POSTER_FONTS from ../core/fonts, and ThemeThumbnail
 * [OUTPUT]: exports SavedLooksBar visual card list with miniature previews, metadata tags, 1-click recipe code copy feedback, save/import forms, and delete
 * [POS]: saved looks manager inside ControlPanel and MobileInspector
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import { Bookmark, Check, Copy, Download, Trash2, X } from 'lucide-react';
import type { PosterFont, SavedLook } from '../core/types';
import { POSTER_THEMES } from '../core/themes';
import { POSTER_FONTS } from '../core/fonts';
import { ThemeThumbnail } from './ThemeThumbnail';

interface SavedLooksBarProps {
  looks: SavedLook[];
  fonts?: PosterFont[];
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
  fonts,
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
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fontCatalog = fonts?.length ? fonts : POSTER_FONTS;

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

  const handleCopyShare = (look: SavedLook) => {
    onShareLook(look);
    setCopiedId(look.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === look.id ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-2.5">
      {savingOpen && (
        <div className="flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white p-2">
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
            className="min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-2.5 py-1 text-[11.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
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
        <div className="flex items-center gap-1.5 rounded-xl border border-[#E6E3F0] bg-white p-2">
          <input
            type="text"
            value={codeInput}
            placeholder="粘贴 INKCARD:v1:... 配方码"
            onChange={(e) => setCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void submitImport();
              } else if (e.key === 'Escape') {
                onCloseImport();
              }
            }}
            className="min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-2.5 py-1 font-mono text-[11px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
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

      {looks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DFD5FA] bg-white/75 px-4 py-5 text-center">
          <Bookmark size={16} className="mb-1.5 text-[#7C3AED]/70" />
          <p className="text-[12px] font-medium text-[#57506E]">还没有收藏个人配方</p>
          <p className="mt-0.5 text-[11px] text-[#8C85A3]">
            点上方「收藏当前风格」可随时保存并生成缩略卡片与分享码
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {looks.map((look) => {
            const active = activeLookId === look.id;
            const theme = POSTER_THEMES.find((t) => t.id === look.themeId) ?? POSTER_THEMES[0]!;
            const fontName =
              fontCatalog.find((f) => f.id === look.fontId)?.name ?? '霞鹜文楷';
            const copied = copiedId === look.id;
            return (
              <div
                key={look.id}
                className={`flex items-center gap-2.5 rounded-xl border p-2 transition ${
                  active
                    ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/15'
                    : 'border-[#E6E3F0] bg-white hover:border-[#C4B5FD]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyLook(look)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <ThemeThumbnail
                    theme={theme}
                    compact
                    backgroundOverride={look.background}
                    accentOverride={look.accentOverride}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-[#181426]">
                      {look.name}
                    </p>
                    <p className="truncate text-[10.5px] text-[#8C85A3]">
                      {theme.name} · {fontName} · {look.ratioId}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopyShare(look)}
                    className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition ${
                      copied
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-[#E6E3F0] bg-[#FAF9FE] text-[#57506E] hover:border-[#C4B5FD] hover:text-[#6D28D9]'
                    }`}
                  >
                    {copied ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copied ? '已复制' : '复制分享码'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`删除配方 ${look.name}`}
                    onClick={() => void onDeleteLook(look.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#8C85A3] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
