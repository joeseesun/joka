/**
 * [INPUT]: depends on react, lucide-react, AiOutlineItem from ../../lib/aiPrompts, Tooltip from ../ui/Tooltip
 * [OUTPUT]: exports AiOutlineStage Gamma-style interactive outline confirmation workspace (inline title/summary editing, drag & button reorder, add/delete page, regenerate outline, and expand-to-full-deck CTA)
 * [POS]: intermediate two-stage outline editor inside src/components/ai/, rendered in AiStudioModal right stage before expanding into full Markdown slides
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Feather,
  GripVertical,
  ListTree,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { AiOutlineItem } from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';

interface AiOutlineStageProps {
  items: AiOutlineItem[];
  latencyMs: number | null;
  engineReady: boolean;
  onUpdateItem: (id: string, patch: Partial<Pick<AiOutlineItem, 'title' | 'summary'>>) => void;
  onMoveItem: (index: number, delta: -1 | 1) => void;
  onReorderItems: (fromIndex: number, toIndex: number) => void;
  onDeleteItem: (id: string) => void;
  onAddItem: () => void;
  onRegenerateOutline: () => void;
  onExpandToDeck: () => void;
}

export function AiOutlineStage({
  items,
  latencyMs,
  engineReady,
  onUpdateItem,
  onMoveItem,
  onReorderItems,
  onDeleteItem,
  onAddItem,
  onRegenerateOutline,
  onExpandToDeck,
}: AiOutlineStageProps) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const validCount = items.filter((it) => it.title.trim() || it.summary.trim()).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 顶栏 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#ECE9F5] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D28D9]">
            <ListTree size={13} />
          </span>
          <span className="text-[12.5px] font-bold text-[#181426]">
            确认分页大纲（{items.length} 页）
          </span>
          {latencyMs !== null && (
            <span className="font-mono text-[10.5px] text-[#8C85A3]">
              {(latencyMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>
        <span className="text-[11px] text-[#8C85A3]">
          先删改标题、调整顺序，再一键流式展开全文，减少返工
        </span>
      </div>

      {/* 可编辑、可拖拽排序的大纲列表 */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="space-y-2">
          {items.map((item, idx) => {
            const isCover = idx === 0;
            const isEnding = idx === items.length - 1 && items.length >= 3;
            const roleBadge = isCover
              ? '封面'
              : isEnding
                ? '结尾'
                : `第 ${String(idx + 1).padStart(2, '0')} 页`;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                  setDraggingIndex(idx);
                  setDragOverIndex(idx);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingIndex !== null && draggingIndex !== idx) {
                    onReorderItems(draggingIndex, idx);
                  }
                  setDraggingIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDraggingIndex(null);
                  setDragOverIndex(null);
                }}
                className={`flex items-start gap-2.5 rounded-xl border bg-white px-3 py-2.5 transition-colors ${
                  dragOverIndex === idx && draggingIndex !== idx
                    ? 'border-[#7C3AED] bg-[#FAF9FE] ring-2 ring-[#7C3AED]/15'
                    : 'border-[#E6E3F0] hover:border-[#C4B5FD]'
                }`}
              >
                <div className="flex shrink-0 items-center gap-1.5 pt-1">
                  <Tooltip content="拖拽调整页面顺序" side="bottom">
                    <span className="inline-flex h-5 w-4 cursor-grab items-center justify-center rounded text-[#8C85A3] hover:bg-[#F5F4FA] hover:text-[#57506E] active:cursor-grabbing">
                      <GripVertical size={12} />
                    </span>
                  </Tooltip>
                  <span
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${
                      isCover
                        ? 'bg-[#EDE9FE] text-[#6D28D9]'
                        : isEnding
                          ? 'bg-[#F5F4FA] text-[#3B2A6E]'
                          : 'bg-[#F5F4FA] text-[#57506E]'
                    }`}
                  >
                    {roleBadge}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
                    placeholder="输入本页小标题…"
                    className="w-full rounded-lg border border-transparent bg-[#FAF9FE] px-2.5 py-1 text-[12.5px] font-bold text-[#181426] outline-none transition-colors hover:border-[#ECE9F5] focus:border-[#7C3AED] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={item.summary}
                    onChange={(e) => onUpdateItem(item.id, { summary: e.target.value })}
                    placeholder="本页核心要点、论据或金句方向（可选）…"
                    className="w-full rounded-lg border border-transparent bg-transparent px-2.5 py-1 text-[11.5px] text-[#57506E] outline-none transition-colors hover:bg-[#FAF9FE] focus:border-[#7C3AED] focus:bg-white focus:text-[#181426]"
                  />
                </div>

                <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                  <Tooltip content="上移一页" side="bottom">
                    <button
                      type="button"
                      aria-label={`上移第 ${idx + 1} 页大纲`}
                      disabled={idx === 0}
                      onClick={() => onMoveItem(idx, -1)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-30"
                    >
                      <ArrowUp size={12} />
                    </button>
                  </Tooltip>
                  <Tooltip content="下移一页" side="bottom">
                    <button
                      type="button"
                      aria-label={`下移第 ${idx + 1} 页大纲`}
                      disabled={idx === items.length - 1}
                      onClick={() => onMoveItem(idx, 1)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-30"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </Tooltip>
                  <Tooltip
                    content={items.length <= 2 ? '至少保留 2 页大纲' : '删除此页'}
                    side="bottom"
                    align="right"
                  >
                    <button
                      type="button"
                      aria-label={`删除第 ${idx + 1} 页大纲`}
                      disabled={items.length <= 2}
                      onClick={() => onDeleteItem(item.id)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8C85A3] transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 size={12} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onAddItem}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D8D3E8] bg-white/80 py-2.5 text-[12px] font-semibold text-[#57506E] transition-colors hover:border-[#7C3AED] hover:bg-[#FAF9FE] hover:text-[#6D28D9]"
          >
            <Plus size={14} />
            <span>新增一页大纲</span>
          </button>
        </div>
      </div>

      {/* 底部确认展开操作栏 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#ECE9F5] bg-white px-4 py-3">
        <button
          type="button"
          disabled={!engineReady}
          onClick={onRegenerateOutline}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-45"
        >
          <RotateCcw size={12} />
          <span>重新规划大纲</span>
        </button>

        <button
          type="button"
          disabled={!engineReady || validCount === 0}
          onClick={onExpandToDeck}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white shadow-xs transition-colors hover:bg-[#6D28D9] disabled:opacity-45"
        >
          <Feather size={13} />
          <span>按此大纲流式生成全文（{validCount} 张）</span>
        </button>
      </div>
    </div>
  );
}
