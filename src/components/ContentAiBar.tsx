/**
 * [INPUT]: depends on react, lucide-react, AiTaskMode from ../lib/aiPrompts, DraftSnapshot from ../lib/draftHistory
 * [OUTPUT]: exports ContentAiBar whisper-clean AI action strip (write XHS, split multi-slide, caption+tags) and recent-drafts history picker
 * [POS]: compact AI & history toolbar above the Markdown syntax bar inside ControlPanel Content tab
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import { Feather, History, Layers, Tag, Trash2 } from 'lucide-react';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';

interface ContentAiBarProps {
  draftHistory: DraftSnapshot[];
  onOpenAiStudio: (mode: AiTaskMode) => void;
  onRestoreDraft: (snap: DraftSnapshot) => void;
  onDeleteDraft: (id: string) => void;
}

export function ContentAiBar({
  draftHistory,
  onOpenAiStudio,
  onRestoreDraft,
  onDeleteDraft,
}: ContentAiBarProps) {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1 rounded-xl border border-[#DFD5FA] bg-[#F7F5FF] p-1.5">
        <button
          type="button"
          onClick={() => onOpenAiStudio('writeXhs')}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#7C3AED] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#6D28D9]"
        >
          <Feather size={11} className="shrink-0" />
          <span>AI 写多图</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenAiStudio('splitXhs')}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDD6FE] bg-white px-2 py-1 text-[11px] font-medium text-[#6D28D9] transition hover:bg-[#F4F0FF]"
        >
          <Layers size={11} className="shrink-0" />
          <span>拆小红书多图</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenAiStudio('xhsCaption')}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:text-[#181426]"
        >
          <Tag size={11} className="shrink-0" />
          <span>配文标签</span>
        </button>

        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className={`ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            historyOpen
              ? 'border-[#7C3AED] bg-white text-[#6D28D9]'
              : 'border-[#E6E3F0] bg-white text-[#57506E] hover:text-[#181426]'
          }`}
        >
          <History size={11} className="shrink-0" />
          <span>草稿{draftHistory.length > 0 ? ` (${draftHistory.length})` : ''}</span>
        </button>
      </div>

      {historyOpen && (
        <div className="rounded-xl border border-[#E6E3F0] bg-white p-2 shadow-xs">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[10.5px] font-semibold text-[#57506E]">
              最近草稿备份（AI 覆盖或重新划词前自动保留）
            </span>
          </div>
          {draftHistory.length === 0 ? (
            <p className="px-1 py-2 text-[11px] text-[#8C85A3]">
              暂无历史草稿。使用 AI 改写或重新划词会自动为你备份上一版。
            </p>
          ) : (
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {draftHistory.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center gap-1.5 rounded-lg border border-[#ECE9F5] bg-[#FAF9FE] px-2 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreDraft(snap);
                      setHistoryOpen(false);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[11.5px] font-medium text-[#181426] hover:text-[#6D28D9]">
                      {snap.title}
                    </p>
                    <p className="text-[10px] text-[#8C85A3]">
                      {snap.label} ·{' '}
                      {new Date(snap.savedAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label="删除此草稿备份"
                    onClick={() => onDeleteDraft(snap.id)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#8C85A3] hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
