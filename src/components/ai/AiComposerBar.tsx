/**
 * [INPUT]: depends on react, lucide-react, AI_EXTRA_CHIPS/AI_STRUCTURE_PRESETS/AI_TONE_OPTIONS/AiStructurePreset/AiTaskMode/AiTone/countSlideChars from ../../lib/aiPrompts, AiSlideCountControl from ./AiSlideCountControl, Tooltip from ../ui/Tooltip
 * [OUTPUT]: exports AiComposerBar left-rail prompt & parameter studio (zero horizontal scrollbars, compact single-screen hierarchy, recent-topics popover, narrative structure grid, slide count + outline-first switch, tone pills, quick constraint chips, and pinned generate/cancel CTA)
 * [POS]: left composer rail inside src/components/ai/, paired with the right-hand output stage in AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Feather,
  FileDown,
  ListTree,
  Loader2,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  AI_EXTRA_CHIPS,
  AI_STRUCTURE_PRESETS,
  AI_TONE_OPTIONS,
  countSlideChars,
  type AiStructurePreset,
  type AiTaskMode,
  type AiTone,
} from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';
import { AiSlideCountControl } from './AiSlideCountControl';

interface AiComposerBarProps {
  mode: AiTaskMode;
  topicInput: string;
  sourceInput: string;
  currentText: string;
  extraInstruction: string;
  slideCount: number;
  suggestedCount: number | null;
  tone: AiTone;
  structure: AiStructurePreset;
  outlineFirst: boolean;
  hasOutline: boolean;
  recentTopics: string[];
  hasSlideResult: boolean;
  hasCaptionResult: boolean;
  busy: boolean;
  elapsedMs: number;
  engineReady: boolean;
  canGenerate: boolean;
  onOpenAiSettings: () => void;
  onChangeTopic: (next: string) => void;
  onChangeSource: (next: string) => void;
  onChangeExtra: (next: string) => void;
  onChangeSlideCount: (next: number) => void;
  onChangeTone: (next: AiTone) => void;
  onChangeStructure: (next: AiStructurePreset) => void;
  onChangeOutlineFirst: (next: boolean) => void;
  onGenerate: () => void;
  onCancel: () => void;
}

export function AiComposerBar({
  mode,
  topicInput,
  sourceInput,
  currentText,
  extraInstruction,
  slideCount,
  suggestedCount,
  tone,
  structure,
  outlineFirst,
  hasOutline,
  recentTopics,
  hasSlideResult,
  hasCaptionResult,
  busy,
  elapsedMs,
  engineReady,
  canGenerate,
  onOpenAiSettings,
  onChangeTopic,
  onChangeSource,
  onChangeExtra,
  onChangeSlideCount,
  onChangeTone,
  onChangeStructure,
  onChangeOutlineFirst,
  onGenerate,
  onCancel,
}: AiComposerBarProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const activeInput = mode === 'writeXhs' ? topicInput : sourceInput;
  const inputChars = countSlideChars(activeInput);
  const supportsMultiSlide = mode === 'writeXhs' || mode === 'splitXhs';
  const showTone = mode !== 'xhsCaption';
  const hasExistingResult =
    mode === 'xhsCaption' ? hasCaptionResult : hasSlideResult;

  useEffect(() => {
    if (!historyOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [historyOpen]);

  const toggleExtraChip = (chipValue: string) => {
    const trimmed = extraInstruction.trim();
    if (trimmed.includes(chipValue)) {
      const next = trimmed
        .split(/[；;\n]/)
        .map((s) => s.trim())
        .filter((s) => s && s !== chipValue)
        .join('；');
      onChangeExtra(next);
      return;
    }
    onChangeExtra(trimmed ? `${trimmed}；${chipValue}` : chipValue);
  };

  return (
    <aside className="flex max-h-[45vh] w-full shrink-0 flex-col border-b border-[#ECE9F5] bg-white md:max-h-none md:w-[348px] md:border-b-0 md:border-r">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-4 py-3.5">
        {!engineReady && (
          <div className="rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] p-3 text-[11.5px] text-[#3B2A6E]">
            <p className="font-semibold">尚未连接可用的大模型或本机 AI CLI</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#57506E]">
              可免 Key 直连本机 Claude Code / Codex / Antigravity，或填写 DeepSeek / 豆包 Key。
            </p>
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="mt-2 inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#7C3AED] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#6D28D9]"
            >
              去配置 AI 模型
            </button>
          </div>
        )}

        {/* 1. 输入区：主题或原文（历史记录收纳为右上角浮层，彻底杜绝横向滚动条） */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="truncate text-[12px] font-bold text-[#181426]">
              {mode === 'writeXhs'
                ? '创作主题或灵感要点'
                : mode === 'splitXhs'
                  ? '待拆分的长文内容'
                  : mode === 'polish'
                    ? '待润色高亮的文本'
                    : '图文卡片内容'}
            </label>

            <div className="flex shrink-0 items-center gap-1">
              {inputChars > 0 && (
                <span className="font-mono text-[10.5px] text-[#8C85A3]">
                  {inputChars} 字
                </span>
              )}

              {mode === 'writeXhs' && recentTopics.length > 0 && (
                <div ref={historyRef} className="relative">
                  <Tooltip content="最近创作主题" side="bottom" align="right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setHistoryOpen((v) => !v)}
                      className={`inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[10.5px] font-medium transition-colors disabled:opacity-45 ${
                        historyOpen
                          ? 'bg-[#EDE9FE] text-[#6D28D9]'
                          : 'text-[#57506E] hover:bg-[#F5F4FA] hover:text-[#181426]'
                      }`}
                    >
                      <Clock size={10.5} />
                      <span>历史</span>
                    </button>
                  </Tooltip>

                  {historyOpen && (
                    <div className="absolute right-0 top-full z-40 mt-1 w-[268px] overflow-hidden rounded-xl border border-[#E6E3F0] bg-white p-1.5 shadow-[0_14px_34px_-10px_rgba(24,20,38,0.24)]">
                      <p className="px-2 py-1 text-[10.5px] font-semibold text-[#8C85A3]">
                        最近使用过的主题
                      </p>
                      <div className="max-h-[180px] space-y-0.5 overflow-y-auto overflow-x-hidden">
                        {recentTopics.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => {
                              onChangeTopic(item);
                              setHistoryOpen(false);
                            }}
                            className="line-clamp-2 w-full rounded-lg px-2 py-1.5 text-left text-[11.5px] leading-snug text-[#181426] transition-colors hover:bg-[#F4F0FF] hover:text-[#6D28D9]"
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {mode !== 'writeXhs' && currentText.trim() && (
                <Tooltip content="将当前画布正文填入输入框" side="bottom">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onChangeSource(currentText)}
                    className="inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[10.5px] font-medium text-[#6D28D9] transition-colors hover:bg-[#F4F0FF] disabled:opacity-45"
                  >
                    <FileDown size={10.5} />
                    <span>带入画布</span>
                  </button>
                </Tooltip>
              )}

              {activeInput.trim() && (
                <Tooltip content="清空输入" side="bottom" align="right">
                  <button
                    type="button"
                    aria-label="清空输入"
                    disabled={busy}
                    onClick={() =>
                      mode === 'writeXhs' ? onChangeTopic('') : onChangeSource('')
                    }
                    className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[#8C85A3] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-45"
                  >
                    <Trash2 size={11} />
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          <textarea
            ref={inputRef}
            value={activeInput}
            onChange={(e) =>
              mode === 'writeXhs'
                ? onChangeTopic(e.target.value)
                : onChangeSource(e.target.value)
            }
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canGenerate) {
                e.preventDefault();
                onGenerate();
              }
            }}
            placeholder={
              mode === 'writeXhs'
                ? '输入一句话主题、观点或提纲，选好结构与页数即可流式出图…'
                : mode === 'splitXhs'
                  ? '粘贴公众号文章、读书笔记、访谈逐字稿，自动按结构拆成多张卡片…'
                  : mode === 'polish'
                    ? '粘贴一段草稿，保留原意并自动提炼 ==金句高亮== 与清晰层级…'
                    : '填入或自动带入组图内容，生成 3 个备选标题、正文与 #话题标签…'
            }
            className={`w-full resize-none rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] p-2.5 text-[12.5px] leading-relaxed text-[#181426] outline-none transition-colors focus:border-[#7C3AED] focus:bg-white ${
              mode === 'writeXhs' ? 'h-[86px]' : 'h-[126px]'
            }`}
          />
        </div>

        {/* 2. 叙事结构（3x2 紧凑矩阵） */}
        {supportsMultiSlide && (
          <div className="min-w-0 space-y-1.5">
            <span className="block text-[11.5px] font-bold text-[#181426]">
              叙事结构
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {AI_STRUCTURE_PRESETS.map((preset) => {
                const active = structure === preset.id;
                return (
                  <Tooltip
                    key={preset.id}
                    content={preset.desc}
                    side="bottom"
                    className="w-full"
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onChangeStructure(preset.id)}
                      className={`w-full shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-45 ${
                        active
                          ? 'border-[#7C3AED] bg-[#F4F0FF] text-[#6D28D9]'
                          : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD] hover:text-[#181426]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. 页数 + 两段式大纲开关 */}
        {supportsMultiSlide && (
          <div className="min-w-0 space-y-2 rounded-xl border border-[#ECE9F5] bg-[#FAF9FE] px-3 py-2">
            <AiSlideCountControl
              value={slideCount}
              onChange={onChangeSlideCount}
              suggestedCount={suggestedCount}
              disabled={busy}
            />
            <div className="flex items-center justify-between gap-2 border-t border-[#ECE9F5] pt-2">
              <Tooltip
                content="先快速生成每页标题与要点大纲，删改排序后再流式展开全文，适合 6–12 张深度内容"
                side="bottom"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] font-medium text-[#57506E]">
                  <ListTree size={12} className="shrink-0 text-[#7C3AED]" />
                  <span className="truncate">先出大纲再展开全文</span>
                </span>
              </Tooltip>
              <button
                type="button"
                role="switch"
                aria-checked={outlineFirst}
                aria-label="先出大纲再展开全文"
                disabled={busy}
                onClick={() => onChangeOutlineFirst(!outlineFirst)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-45 ${
                  outlineFirst ? 'bg-[#7C3AED]' : 'bg-[#D8D3E8]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-2xs transition-transform ${
                    outlineFirst ? 'translate-x-4.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* 4. 表达文风（紧凑 2x2 胶囊，说明通过自定义 Tooltip 悬停展示，视觉零冗余） */}
        {showTone && (
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[11.5px] font-bold text-[#181426]">
                表达文风
              </span>
              <span className="truncate text-[10.5px] text-[#8C85A3]">
                {AI_TONE_OPTIONS.find((t) => t.id === tone)?.desc}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {AI_TONE_OPTIONS.map((t) => {
                const active = tone === t.id;
                return (
                  <Tooltip
                    key={t.id}
                    content={t.desc}
                    side="bottom"
                    className="w-full"
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onChangeTone(t.id)}
                      className={`w-full shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors disabled:opacity-45 ${
                        active
                          ? 'border-[#7C3AED] bg-[#F4F0FF] text-[#6D28D9]'
                          : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD] hover:text-[#181426]'
                      }`}
                    >
                      {t.label}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. 补充要求 + 4 枚单行齐排约束胶囊 */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-[#181426]">
              补充要求
              <span className="ml-1 font-normal text-[#8C85A3]">(可选)</span>
            </span>
            {extraInstruction.trim() && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onChangeExtra('')}
                className="shrink-0 whitespace-nowrap text-[10.5px] text-[#8C85A3] transition-colors hover:text-[#181426]"
              >
                清除
              </button>
            )}
          </div>
          <input
            type="text"
            value={extraInstruction}
            disabled={busy}
            onChange={(e) => onChangeExtra(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canGenerate) {
                e.preventDefault();
                onGenerate();
              }
            }}
            placeholder="例如：面向设计师、每页带 1 个数据…"
            className="h-8 w-full rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-2.5 text-[11.5px] text-[#181426] outline-none transition-colors focus:border-[#7C3AED] focus:bg-white disabled:opacity-50"
          />
          <div className="grid grid-cols-4 gap-1">
            {AI_EXTRA_CHIPS.map((chip) => {
              const selected = extraInstruction.includes(chip.value);
              return (
                <Tooltip
                  key={chip.label}
                  content={chip.value}
                  side="top"
                  className="w-full"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleExtraChip(chip.value)}
                    className={`w-full shrink-0 whitespace-nowrap rounded-lg border py-1 text-center text-[10.5px] font-medium transition-colors disabled:opacity-45 ${
                      selected
                        ? 'border-[#7C3AED] bg-[#F4F0FF] text-[#6D28D9]'
                        : 'border-[#ECE9F5] bg-white text-[#57506E] hover:border-[#C4B5FD] hover:text-[#181426]'
                    }`}
                  >
                    {selected ? `✓${chip.label}` : `+${chip.label}`}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </div>

      {/* 固定在左栏底部的生成主按钮 */}
      <div className="shrink-0 border-t border-[#ECE9F5] bg-[#FAF9FE] px-4 py-3">
        {busy ? (
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] py-2 text-[12px] font-semibold text-[#6D28D9]">
              <Loader2 size={14} className="shrink-0 animate-spin" />
              <span className="truncate font-mono">
                生成中 · {(elapsedMs / 1000).toFixed(1)}s
              </span>
            </div>
            <Tooltip content="中止本次 AI 请求" side="top" align="right">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-rose-200 bg-rose-50 px-3 text-[12px] font-semibold text-rose-600 transition-colors hover:bg-rose-100"
              >
                <Square size={11} className="fill-current" />
                <span>取消</span>
              </button>
            </Tooltip>
          </div>
        ) : (
          <button
            type="button"
            disabled={!canGenerate}
            onClick={onGenerate}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#7C3AED] px-4 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#6D28D9] disabled:opacity-45"
          >
            {hasExistingResult ? (
              <RotateCcw size={13} />
            ) : (
              <Feather size={13} />
            )}
            <span>
              {supportsMultiSlide && outlineFirst
                ? hasOutline
                  ? `重新生成 ${slideCount} 页大纲`
                  : `先生成 ${slideCount} 页大纲`
                : hasExistingResult
                  ? mode === 'xhsCaption'
                    ? '重新生成配文'
                    : '重新生成整套'
                  : mode === 'xhsCaption'
                    ? '生成配文与标签'
                    : supportsMultiSlide
                      ? `流式生成 ${slideCount} 张卡片`
                      : '开始润色高亮'}
            </span>
            <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] leading-none">
              ⌘↵
            </kbd>
          </button>
        )}
      </div>
    </aside>
  );
}
