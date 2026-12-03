/**
 * [INPUT]: depends on react, lucide-react, Tooltip from ../ui/Tooltip, SINGLE_SLIDE_ACTIONS/SingleSlideAction/countSlideChars from ../../lib/aiPrompts
 * [OUTPUT]: exports AiSlideCard and EditableSlide for click-to-edit Markdown slides, drag/button reordering, split/merge, and per-slide AI rewriting
 * [POS]: individual interactive slide card inside src/components/ai/, rendered in AiStudioModal card grid
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bold,
  Check,
  Copy,
  CornerLeftUp,
  GripVertical,
  Heading1,
  Heading2,
  Highlighter,
  List,
  Loader2,
  Quote,
  Scissors,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  SINGLE_SLIDE_ACTIONS,
  countSlideChars,
  type SingleSlideAction,
} from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';

export interface EditableSlide {
  id: string;
  text: string;
}

interface AiSlideCardProps {
  slide: EditableSlide;
  index: number;
  total: number;
  editing: boolean;
  rewriting: boolean;
  engineReady: boolean;
  isDragOver: boolean;
  onStartEdit: () => void;
  onEndEdit: () => void;
  onChange: (nextText: string) => void;
  onDelete: () => void;
  onMove: (delta: -1 | 1) => void;
  onSplit: (cursorPos?: number) => void;
  onMergePrev: () => void;
  onCopy: () => void;
  onAiRewrite: (
    action: SingleSlideAction,
    customInstruction?: string,
  ) => Promise<void>;
  onDragStart: () => void;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDrop: () => void;
  onDragEnd: () => void;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(==.+?==|\*\*.+?\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('==') && token.endsWith('==') && token.length > 4) {
      tokens.push(
        <mark
          key={`m-${keyIdx++}`}
          className="rounded bg-[#EDE9FE] px-1 py-0.5 font-medium text-[#5B21B6]"
        >
          {token.slice(2, -2)}
        </mark>,
      );
    } else if (
      token.startsWith('**') &&
      token.endsWith('**') &&
      token.length > 4
    ) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-[#181426]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (
      token.startsWith('`') &&
      token.endsWith('`') &&
      token.length > 2
    ) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded bg-[#F0EEF8] px-1 py-0.5 font-mono text-[11px] text-[#4C1D95]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      tokens.push(token);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }
  return tokens;
}

function SlideMarkdownPreview({ text }: { text: string }) {
  const trimmed = text.trim();
  if (!trimmed) {
    return (
      <p className="py-5 text-center text-[12px] text-[#8C85A3]">
        点击输入这张卡片的内容…
      </p>
    );
  }

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return (
    <div className="space-y-1.5 text-[12px] leading-relaxed text-[#181426]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (/^#\s+/.test(line)) {
          return (
            <p
              key={idx}
              className="text-[13.5px] font-bold leading-snug text-[#181426]"
            >
              {renderInlineMarkdown(line.replace(/^#\s+/, ''))}
            </p>
          );
        }
        if (/^#{2,3}\s+/.test(line)) {
          return (
            <p
              key={idx}
              className="text-[12.5px] font-semibold leading-snug text-[#181426]"
            >
              {renderInlineMarkdown(line.replace(/^#{2,3}\s+/, ''))}
            </p>
          );
        }
        if (/^>\s?/.test(line)) {
          return (
            <blockquote
              key={idx}
              className="rounded-r-md border-l-2 border-[#7C3AED] bg-[#F7F6FC] py-1 pl-2 pr-1.5 text-[11.5px] text-[#3B2A6E]"
            >
              {renderInlineMarkdown(line.replace(/^>\s?/, ''))}
            </blockquote>
          );
        }
        if (/^::\s+/.test(line)) {
          return (
            <p key={idx} className="text-[11px] italic text-[#57506E]">
              {renderInlineMarkdown(line.replace(/^::\s+/, ''))}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-1.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
              <span className="min-w-0 flex-1">
                {renderInlineMarkdown(line.replace(/^[-*•]\s+/, ''))}
              </span>
            </div>
          );
        }
        const ordered = line.match(/^(\d{1,2}\.)\s+(.*)$/);
        if (ordered) {
          return (
            <div key={idx} className="flex items-start gap-1.5">
              <span className="shrink-0 font-mono text-[11px] font-semibold text-[#6D28D9]">
                {ordered[1]}
              </span>
              <span className="min-w-0 flex-1">
                {renderInlineMarkdown(ordered[2] ?? '')}
              </span>
            </div>
          );
        }
        return (
          <p key={idx} className="break-words">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

export function AiSlideCard({
  slide,
  index,
  total,
  editing,
  rewriting,
  engineReady,
  isDragOver,
  onStartEdit,
  onEndEdit,
  onChange,
  onDelete,
  onMove,
  onSplit,
  onMergePrev,
  onCopy,
  onAiRewrite,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: AiSlideCardProps) {
  const [aiBarOpen, setAiBarOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const aiInputRef = useRef<HTMLInputElement | null>(null);

  const charCount = countSlideChars(slide.text);
  const isTooLong = charCount > 170;
  const isCover = index === 0 && total > 1;
  const isEnding = index === total - 1 && total >= 3;
  const roleLabel = isCover
    ? '封面 · 第 1 张'
    : isEnding
      ? `结尾 · 第 ${index + 1} 张`
      : `第 ${index + 1} 张`;

  useEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [editing]);

  useLayoutEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(120, el.scrollHeight)}px`;
  }, [editing, slide.text]);

  useEffect(() => {
    if (aiBarOpen) {
      aiInputRef.current?.focus();
    }
  }, [aiBarOpen]);

  const wrapSelection = (marker: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const text = slide.text;

    if (start === end) {
      const placeholder = marker === '==' ? '高亮金句' : '加粗重点';
      const inserted = `${marker}${placeholder}${marker}`;
      const next = text.slice(0, start) + inserted + text.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(
          start + marker.length,
          start + marker.length + placeholder.length,
        );
      });
      return;
    }

    const selected = text.slice(start, end);
    const len = marker.length;
    const isWrapped =
      selected.startsWith(marker) &&
      selected.endsWith(marker) &&
      selected.length > len * 2;
    const replacement = isWrapped
      ? selected.slice(len, -len)
      : `${marker}${selected}${marker}`;
    onChange(text.slice(0, start) + replacement + text.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + replacement.length);
    });
  };

  const toggleLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? 0;
    const text = slide.text;
    const lineStart = text.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    const lineEndIdx = text.indexOf('\n', pos);
    const lineEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
    const line = text.slice(lineStart, lineEnd);

    const updated = line.startsWith(prefix)
      ? line.slice(prefix.length)
      : `${prefix}${line.replace(/^(#{1,3}\s+|>\s?|::\s+|[-*•]\s+)/, '')}`;

    onChange(text.slice(0, lineStart) + updated + text.slice(lineEnd));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = lineStart + updated.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (
      e.key === 'Escape' ||
      ((e.metaKey || e.ctrlKey) && e.key === 'Enter')
    ) {
      e.preventDefault();
      e.stopPropagation();
      onEndEdit();
    }
  };

  const triggerPresetRewrite = (action: SingleSlideAction) => {
    setAiBarOpen(false);
    void onAiRewrite(action);
  };

  const submitCustomRewrite = () => {
    const trimmed = customPrompt.trim();
    if (!trimmed || rewriting) return;
    setCustomPrompt('');
    setAiBarOpen(false);
    void onAiRewrite('custom', trimmed);
  };

  const draggable = !editing && !aiBarOpen && !rewriting;

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', slide.id);
        onDragStart();
      }}
      onDragOver={onDragOver}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
      className={`group relative flex flex-col rounded-xl border bg-white transition ${
        editing
          ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/15'
          : isDragOver
            ? 'border-[#7C3AED] bg-[#FAF9FE] ring-2 ring-[#7C3AED]/20'
            : 'border-[#E6E3F0] hover:border-[#C4B5FD]'
      }`}
    >
      {/* 卡片头部 */}
      <div className="flex items-center justify-between gap-1.5 border-b border-[#F1EEF8] px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Tooltip content="拖拽调整卡片顺序" side="bottom">
            <span
              className={`inline-flex h-5 w-4 items-center justify-center rounded text-[#8C85A3] ${
                draggable
                  ? 'cursor-grab hover:bg-[#F5F4FA] hover:text-[#57506E] active:cursor-grabbing'
                  : 'opacity-35'
              }`}
            >
              <GripVertical size={12} />
            </span>
          </Tooltip>

          <span
            className={`truncate text-[11px] font-bold ${
              isCover ? 'text-[#6D28D9]' : 'text-[#181426]'
            }`}
          >
            {roleLabel}
          </span>

          <span
            className={`rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none ${
              isTooLong
                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                : 'border-[#ECE9F5] bg-[#F7F6FC] text-[#8C85A3]'
            }`}
          >
            {isTooLong ? `${charCount} 字 · 偏长` : `${charCount} 字`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip
            content={engineReady ? 'AI 局部改写这一张' : '请先配置 AI 模型'}
            side="bottom"
          >
            <button
              type="button"
              aria-label={`AI 改写第 ${index + 1} 张`}
              disabled={!engineReady || rewriting}
              onClick={() => setAiBarOpen((v) => !v)}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition disabled:opacity-35 ${
                aiBarOpen
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#6D28D9] hover:bg-[#F4F0FF]'
              }`}
            >
              <Sparkles size={12} />
            </button>
          </Tooltip>

          {slide.text.trim().length >= 12 && (
            <Tooltip content="拆分成两张卡片" side="bottom">
              <button
                type="button"
                aria-label={`拆分第 ${index + 1} 张`}
                disabled={rewriting}
                onClick={() => onSplit()}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
              >
                <Scissors size={12} />
              </button>
            </Tooltip>
          )}

          {index > 0 && (
            <Tooltip content="合并到上一张卡片" side="bottom">
              <button
                type="button"
                aria-label={`将第 ${index + 1} 张合并到上一张`}
                disabled={rewriting}
                onClick={onMergePrev}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
              >
                <CornerLeftUp size={12} />
              </button>
            </Tooltip>
          )}

          <Tooltip content="前移一位" side="bottom">
            <button
              type="button"
              aria-label={`前移第 ${index + 1} 张`}
              disabled={index === 0 || rewriting}
              onClick={() => onMove(-1)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-30"
            >
              <ArrowLeft size={12} />
            </button>
          </Tooltip>

          <Tooltip content="后移一位" side="bottom">
            <button
              type="button"
              aria-label={`后移第 ${index + 1} 张`}
              disabled={index === total - 1 || rewriting}
              onClick={() => onMove(1)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-30"
            >
              <ArrowRight size={12} />
            </button>
          </Tooltip>

          <Tooltip content="复制本张内容" side="bottom">
            <button
              type="button"
              aria-label={`复制第 ${index + 1} 张`}
              onClick={onCopy}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
            >
              <Copy size={12} />
            </button>
          </Tooltip>

          <Tooltip
            content={total <= 1 ? '至少保留 1 张卡片' : '删除本张卡片'}
            side="bottom"
            align="right"
          >
            <button
              type="button"
              aria-label={`删除第 ${index + 1} 张`}
              disabled={total <= 1 || rewriting}
              onClick={onDelete}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8C85A3] transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
            >
              <Trash2 size={12} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* 单卡 AI 局部改写内联微条 */}
      {aiBarOpen && (
        <div className="space-y-1.5 border-b border-[#ECE9F5] bg-[#FAF9FE] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {SINGLE_SLIDE_ACTIONS.map((act) => (
              <Tooltip key={act.id} content={act.desc} side="bottom">
                <button
                  type="button"
                  onClick={() => triggerPresetRewrite(act.id)}
                  className="rounded-md border border-[#DFD5FA] bg-white px-2 py-0.5 text-[11px] font-medium text-[#6D28D9] transition hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
                >
                  {act.label}
                </button>
              </Tooltip>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={aiInputRef}
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitCustomRewrite();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setAiBarOpen(false);
                }
              }}
              placeholder="输入改写要求，如：改成反问句、更口语化…"
              className="h-7 min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-white px-2 text-[11.5px] text-[#181426] outline-none focus:border-[#7C3AED]"
            />
            <button
              type="button"
              disabled={!customPrompt.trim() || rewriting}
              onClick={submitCustomRewrite}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#7C3AED] px-2.5 text-[11px] font-semibold text-white transition hover:bg-[#6D28D9] disabled:opacity-45"
            >
              <Send size={11} />
              <span>改写</span>
            </button>
          </div>
        </div>
      )}

      {/* 卡片主体：预览态 vs 直接编辑态 */}
      <div className="relative flex-1">
        {editing ? (
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-1 border-b border-[#F1EEF8] bg-[#FAF9FE] px-2 py-1.5">
              <Tooltip content={isCover ? '一级标题 (#)' : '小标题 (##)'} side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleLinePrefix(isCover ? '# ' : '## ')}
                  className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-[#181426] hover:bg-white"
                >
                  {isCover ? <Heading1 size={12} /> : <Heading2 size={12} />}
                </button>
              </Tooltip>

              <Tooltip content="加粗 (**)" side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => wrapSelection('**')}
                  className="inline-flex h-6 items-center rounded px-1.5 text-[#181426] hover:bg-white"
                >
                  <Bold size={12} />
                </button>
              </Tooltip>

              <Tooltip content="金句高亮 (==)" side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => wrapSelection('==')}
                  className="inline-flex h-6 items-center gap-1 rounded bg-[#F4F0FF] px-1.5 text-[11px] font-semibold text-[#6D28D9] ring-1 ring-[#DDD6FE] hover:bg-[#EDE9FE]"
                >
                  <Highlighter size={11} />
                  <span>高亮</span>
                </button>
              </Tooltip>

              <Tooltip content="引用块 (>)" side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleLinePrefix('> ')}
                  className="inline-flex h-6 items-center rounded px-1.5 text-[#181426] hover:bg-white"
                >
                  <Quote size={12} />
                </button>
              </Tooltip>

              <Tooltip content="列表 (-)" side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleLinePrefix('- ')}
                  className="inline-flex h-6 items-center rounded px-1.5 text-[#181426] hover:bg-white"
                >
                  <List size={12} />
                </button>
              </Tooltip>

              <Tooltip content="在光标位置拆分成两张" side="bottom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSplit(textareaRef.current?.selectionStart)}
                  className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-[#57506E] hover:bg-white hover:text-[#181426]"
                >
                  <Scissors size={11} />
                  <span>拆页</span>
                </button>
              </Tooltip>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onEndEdit}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-md bg-[#7C3AED] px-2 text-[11px] font-semibold text-white transition hover:bg-[#6D28D9]"
              >
                <Check size={11} />
                <span>完成</span>
                <kbd className="rounded bg-white/20 px-1 font-mono text-[9.5px] leading-none">
                  ⌘↵
                </kbd>
              </button>
            </div>

            <textarea
              ref={textareaRef}
              value={slide.text}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="输入卡片内容，支持 # 标题、**加粗**、==金句高亮==、> 引用、- 列表…"
              className="min-h-[120px] w-full resize-none rounded-b-xl bg-white p-3 font-sans text-[12.5px] leading-relaxed text-[#181426] outline-none"
            />
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label={`点击编辑第 ${index + 1} 张卡片`}
            onClick={onStartEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onStartEdit();
              }
            }}
            className="min-h-[112px] cursor-text rounded-b-xl p-3 pb-7 outline-none transition hover:bg-[#FAF9FE]/70 focus-visible:ring-2 focus-visible:ring-[#7C3AED]/30"
          >
            <SlideMarkdownPreview text={slide.text} />
            <span className="pointer-events-none absolute bottom-2 right-2.5 rounded-md bg-[#F4F0FF] px-1.5 py-0.5 text-[10px] font-medium text-[#6D28D9] opacity-0 transition group-hover:opacity-100">
              点击直接编辑
            </span>
          </div>
        )}

        {rewriting && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-b-xl bg-white/85 text-[12px] font-semibold text-[#6D28D9] backdrop-blur-[1px]">
            <Loader2 size={15} className="animate-spin" />
            <span>AI 正在改写本张…</span>
          </div>
        )}
      </div>
    </div>
  );
}
