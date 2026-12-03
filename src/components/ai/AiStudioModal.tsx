/**
 * [INPUT]: depends on react, lucide-react, aiPrompts (builders/sanitizers/split/join/suggest), aiCompleteNative/AIProviderConfig from ../../native/bridge, Tooltip from ../ui/Tooltip, AiComposerBar from ./AiComposerBar, AiSlideDeckWorkspace from ./AiSlideDeckWorkspace, AiCaptionPanel/AiStudioFooter from ./AiStudioFooter, EditableSlide from ./AiSlideCard
 * [OUTPUT]: exports AiStudioModal for AI Xiaohongshu carousel writing, long-text splitting, polishing, custom slide count, click-to-edit cards, per-slide AI rewriting, and caption+tag generation
 * [POS]: dedicated AI workflow modal inside src/components/ai/, cleanly decoupled from App.tsx and ControlPanel.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Feather,
  Layers,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildAiPrompt,
  buildSingleSlidePrompt,
  joinSlideBlocks,
  previewSlideBlocks,
  sanitizeAiMarkdown,
  sanitizeSingleSlideMarkdown,
  splitSlideBlock,
  suggestSlideCount,
  type AiTaskMode,
  type AiTone,
  type SingleSlideAction,
} from '../../lib/aiPrompts';
import {
  aiCompleteNative,
  type AIProviderConfig,
  type FoundAgent,
  type Settings,
} from '../../native/bridge';
import { Tooltip } from '../ui/Tooltip';
import { AiComposerBar } from './AiComposerBar';
import { AiEngineSwitcher } from './AiEngineSwitcher';
import type { EditableSlide } from './AiSlideCard';
import { AiSlideDeckWorkspace } from './AiSlideDeckWorkspace';
import { AiCaptionPanel, AiStudioFooter } from './AiStudioFooter';

interface AiStudioModalProps {
  open: boolean;
  initialMode?: AiTaskMode;
  currentText: string;
  activeProvider: AIProviderConfig | null;
  engineReady: boolean;
  engineLabel: string;
  nativeSettings: Settings;
  agents: FoundAgent[];
  keyState: Record<string, boolean>;
  onSelectEngine: (providerId: string, model?: string) => void;
  onClose: () => void;
  onOpenAiSettings: () => void;
  onApplyMarkdown: (nextMarkdown: string, switchXhsRatio: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

interface ModeResultCache {
  slides: EditableSlide[];
  captionText: string;
  latencyMs: number | null;
}

const MODE_TABS: { id: AiTaskMode; label: string; icon: typeof Feather }[] = [
  { id: 'writeXhs', label: '写小红书多图', icon: Feather },
  { id: 'splitXhs', label: '长文拆多图', icon: Layers },
  { id: 'polish', label: '润色高亮', icon: Wand2 },
  { id: 'xhsCaption', label: '配文与标签', icon: Tag },
];

let nextSlideSeq = 1;
function createSlide(text: string): EditableSlide {
  return { id: `ai-slide-${nextSlideSeq++}`, text };
}

function blocksToSlides(blocks: string[]): EditableSlide[] {
  return blocks.map(createSlide);
}

function moveSlideItem(list: EditableSlide[], from: number, to: number): EditableSlide[] {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
}

export function AiStudioModal({
  open,
  initialMode = 'writeXhs',
  currentText,
  activeProvider,
  engineReady,
  engineLabel,
  nativeSettings,
  agents,
  keyState,
  onSelectEngine,
  onClose,
  onOpenAiSettings,
  onApplyMarkdown,
  onNotify,
}: AiStudioModalProps) {
  const [mode, setMode] = useState<AiTaskMode>(initialMode);
  const [topicInput, setTopicInput] = useState('');
  const [sourceInput, setSourceInput] = useState(currentText);
  const [extraInstruction, setExtraInstruction] = useState('');
  const [slideCount, setSlideCount] = useState(6);
  const [tone, setTone] = useState<AiTone>('xiaohongshu');
  const [switchXhsRatio, setSwitchXhsRatio] = useState(true);

  const [busy, setBusy] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultsByMode, setResultsByMode] = useState<
    Partial<Record<AiTaskMode, ModeResultCache>>
  >({});
  const [undoStackByMode, setUndoStackByMode] = useState<
    Partial<Record<AiTaskMode, EditableSlide[][]>>
  >({});

  const [composerCollapsed, setComposerCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'source'>('cards');
  const [rawDraft, setRawDraft] = useState('');
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [rewritingSlideId, setRewritingSlideId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const wasOpenRef = useRef(false);
  const lastSyncedCanvasRef = useRef(currentText);
  const genTokenRef = useRef(0);
  const resultsByModeRef = useRef(resultsByMode);
  resultsByModeRef.current = resultsByMode;

  const activeResult = resultsByMode[mode];
  const slides = activeResult?.slides ?? [];
  const captionText = activeResult?.captionText ?? '';
  const latencyMs = activeResult?.latencyMs ?? null;
  const undoStack = undoStackByMode[mode] ?? [];

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setMode(initialMode);
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    if (currentText !== lastSyncedCanvasRef.current) {
      setSourceInput(currentText);
      lastSyncedCanvasRef.current = currentText;
    }
    const cached = resultsByModeRef.current[initialMode];
    setComposerCollapsed(
      initialMode !== 'xhsCaption' && Boolean(cached && cached.slides.length > 0),
    );
  }, [open, initialMode, currentText]);

  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(id);
  }, [busy]);

  const commitSlides = useCallback(
    (
      targetMode: AiTaskMode,
      nextSlides: EditableSlide[],
      pushUndo = true,
      nextLatency?: number | null,
    ) => {
      const current = resultsByModeRef.current[targetMode];
      if (pushUndo && current && current.slides.length > 0) {
        setUndoStackByMode((uPrev) => {
          const stack = uPrev[targetMode] ?? [];
          return {
            ...uPrev,
            [targetMode]: [...stack.slice(-19), current.slides],
          };
        });
      }
      setResultsByMode((prev) => {
        const prevMode = prev[targetMode];
        return {
          ...prev,
          [targetMode]: {
            slides: nextSlides,
            captionText: prevMode?.captionText ?? '',
            latencyMs:
              nextLatency !== undefined ? nextLatency : (prevMode?.latencyMs ?? null),
          },
        };
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    const stack = undoStackByMode[mode];
    if (!stack || stack.length === 0) return;
    const previousSlides = stack[stack.length - 1]!;
    setUndoStackByMode((prev) => ({
      ...prev,
      [mode]: stack.slice(0, -1),
    }));
    setResultsByMode((prev) => ({
      ...prev,
      [mode]: {
        slides: previousSlides,
        captionText: prev[mode]?.captionText ?? '',
        latencyMs: prev[mode]?.latencyMs ?? null,
      },
    }));
    setEditingSlideId(null);
    if (viewMode === 'source') {
      setRawDraft(joinSlideBlocks(previousSlides.map((s) => s.text)));
    }
  }, [mode, undoStackByMode, viewMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editingSlideId !== null) {
          setEditingSlideId(null);
        } else {
          onClose();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isField =
        tag === 'input' || tag === 'textarea' || Boolean(target?.isContentEditable);
      if (
        !isField &&
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z' &&
        mode !== 'xhsCaption' &&
        viewMode === 'cards' &&
        undoStack.length > 0
      ) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, editingSlideId, mode, viewMode, undoStack.length, handleUndo, onClose]);

  const effectiveMarkdown = useMemo(() => {
    if (mode === 'xhsCaption') return captionText;
    if (viewMode === 'source') {
      return sanitizeAiMarkdown(rawDraft);
    }
    return joinSlideBlocks(slides.map((s) => s.text));
  }, [mode, captionText, viewMode, rawDraft, slides]);

  const suggestedCount = useMemo(() => {
    if (mode !== 'splitXhs' || !sourceInput.trim()) return null;
    return suggestSlideCount(sourceInput);
  }, [mode, sourceInput]);

  if (!open) return null;

  const activeInput = mode === 'writeXhs' ? topicInput : sourceInput;
  const canGenerate = Boolean(activeProvider && engineReady && activeInput.trim() && !busy);
  const hasSlideResult = mode !== 'xhsCaption' && slides.length > 0;

  const syncSourceDraftToSlides = (): EditableSlide[] => {
    if (viewMode !== 'source') return slides;
    const parsed = previewSlideBlocks(rawDraft);
    const nextSlides =
      parsed.length > 0 ? blocksToSlides(parsed) : [createSlide(rawDraft.trim())];
    const currentJoined = joinSlideBlocks(slides.map((s) => s.text));
    const nextJoined = joinSlideBlocks(nextSlides.map((s) => s.text));
    if (nextJoined !== currentJoined) {
      commitSlides(mode, nextSlides, true);
    }
    return nextSlides;
  };

  const handleSwitchViewMode = (nextView: 'cards' | 'source') => {
    if (nextView === viewMode) return;
    if (nextView === 'source') {
      setEditingSlideId(null);
      setRawDraft(joinSlideBlocks(slides.map((s) => s.text)));
      setViewMode('source');
    } else {
      syncSourceDraftToSlides();
      setViewMode('cards');
    }
  };

  const handleSwitchTab = (nextMode: AiTaskMode) => {
    if (viewMode === 'source' && mode !== 'xhsCaption') {
      syncSourceDraftToSlides();
    }
    setMode(nextMode);
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    const cached = resultsByMode[nextMode];
    setComposerCollapsed(
      nextMode !== 'xhsCaption' && Boolean(cached && cached.slides.length > 0),
    );
  };

  const handleCancelGenerate = () => {
    genTokenRef.current += 1;
    setBusy(false);
    onNotify('已取消本次 AI 生成', 'info');
  };

  const handleGenerate = async () => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    if (!activeInput.trim()) {
      setError(
        mode === 'writeXhs' ? '请先输入你想写的主题或大纲' : '请先输入或粘贴原文',
      );
      return;
    }

    const reqToken = ++genTokenRef.current;
    const targetMode = mode;
    setBusy(true);
    setError(null);
    setEditingSlideId(null);

    try {
      const prompt = buildAiPrompt({
        mode: targetMode,
        topicOrText: activeInput,
        slideCount,
        tone,
        extraInstruction,
      });
      const res = await aiCompleteNative({
        provider: activeProvider,
        system: prompt.system,
        user: prompt.user,
        maxTokens: prompt.maxTokens,
      });
      if (reqToken !== genTokenRef.current) return;

      if (targetMode === 'xhsCaption') {
        setResultsByMode((prev) => ({
          ...prev,
          xhsCaption: {
            slides: [],
            captionText: res.text.trim(),
            latencyMs: res.latencyMs,
          },
        }));
      } else {
        const cleaned = sanitizeAiMarkdown(res.text);
        const blocks = previewSlideBlocks(cleaned);
        const nextSlides =
          blocks.length > 0 ? blocksToSlides(blocks) : [createSlide(cleaned)];
        commitSlides(targetMode, nextSlides, true, res.latencyMs);
        setViewMode('cards');
        setRawDraft(joinSlideBlocks(nextSlides.map((s) => s.text)));
        setComposerCollapsed(true);
      }
    } catch (err) {
      if (reqToken !== genTokenRef.current) return;
      setError(
        err instanceof Error ? err.message : '生成失败，请检查模型配置或网络',
      );
    } finally {
      if (reqToken === genTokenRef.current) {
        setBusy(false);
      }
    }
  };

  const handleSlideTextChange = (slideId: string, nextText: string) => {
    setResultsByMode((prev) => {
      const current = prev[mode];
      if (!current) return prev;
      return {
        ...prev,
        [mode]: {
          ...current,
          slides: current.slides.map((s) =>
            s.id === slideId ? { ...s, text: nextText } : s,
          ),
        },
      };
    });
  };

  const handleDeleteSlide = (index: number) => {
    if (slides.length <= 1) return;
    const target = slides[index];
    if (target && editingSlideId === target.id) setEditingSlideId(null);
    commitSlides(mode, slides.filter((_, i) => i !== index), true);
    onNotify(`已删除第 ${index + 1} 张，可点击上方撤销恢复`, 'info');
  };

  const handleMoveSlide = (index: number, delta: -1 | 1) => {
    const nextSlides = moveSlideItem(slides, index, index + delta);
    if (nextSlides !== slides) commitSlides(mode, nextSlides, true);
  };

  const handleSplitSlide = (index: number, cursorPos?: number) => {
    const target = slides[index];
    if (!target) return;
    const parts = splitSlideBlock(target.text, cursorPos);
    if (!parts) {
      onNotify('当前卡片内容太短或缺少分段，暂不支持自动拆分', 'info');
      return;
    }
    const nextSlides = [...slides];
    nextSlides.splice(index, 1, createSlide(parts[0]), createSlide(parts[1]));
    setEditingSlideId(null);
    commitSlides(mode, nextSlides, true);
    onNotify(`已将第 ${index + 1} 张拆分为 2 张卡片`, 'success');
  };

  const handleMergeWithPrev = (index: number) => {
    if (index <= 0) return;
    const prevSlide = slides[index - 1];
    const curSlide = slides[index];
    if (!prevSlide || !curSlide) return;
    const mergedText = [prevSlide.text.trim(), curSlide.text.trim()].filter(Boolean).join('\n\n');
    const nextSlides = slides
      .map((s, i) => (i === index - 1 ? { ...s, text: mergedText } : s))
      .filter((_, i) => i !== index);
    if (editingSlideId === curSlide.id) setEditingSlideId(null);
    commitSlides(mode, nextSlides, true);
    onNotify(`已将第 ${index + 1} 张合并到第 ${index} 张`, 'info');
  };

  const handleReorderSlides = (dragId: string, targetId: string) => {
    const nextSlides = moveSlideItem(
      slides,
      slides.findIndex((s) => s.id === dragId),
      slides.findIndex((s) => s.id === targetId),
    );
    if (nextSlides !== slides) commitSlides(mode, nextSlides, true);
  };

  const handleAddSlide = () => {
    const added = createSlide('');
    commitSlides(mode, [...slides, added], true);
    setEditingSlideId(added.id);
  };

  const handleAiRewriteSlide = async (
    slideId: string,
    index: number,
    action: SingleSlideAction,
    customInstruction?: string,
  ) => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    const targetSlide = slides[index];
    if (!targetSlide) return;
    setRewritingSlideId(slideId);
    setEditingSlideId(null);
    setError(null);
    try {
      const deckOutline = slides
        .map((s, i) => `${i + 1}. ${s.text.split('\n').map((l) => l.trim()).find(Boolean)?.slice(0, 48) ?? '（空白卡片）'}`)
        .join('\n');
      const prompt = buildSingleSlidePrompt({
        action,
        slideText: targetSlide.text,
        slideIndex: index,
        totalSlides: slides.length,
        deckOutline,
        tone,
        customInstruction,
      });
      const res = await aiCompleteNative({
        provider: activeProvider,
        system: prompt.system,
        user: prompt.user,
        maxTokens: prompt.maxTokens,
      });
      const rewritten = sanitizeSingleSlideMarkdown(res.text);
      if (!rewritten) {
        onNotify('模型未返回有效文本，已保留原卡片内容', 'info');
        return;
      }
      const nextSlides = slides.map((s) =>
        s.id === slideId ? { ...s, text: rewritten } : s,
      );
      commitSlides(mode, nextSlides, true);
      onNotify(`已完成第 ${index + 1} 张卡片改写`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '单卡改写失败，请稍后重试',
        'error',
      );
    } finally {
      setRewritingSlideId(null);
    }
  };

  const copyText = async (
    text: string,
    successMsg: string,
    setFlag?: (v: boolean) => void,
    errorMsg = '复制失败，请手动选中复制',
  ) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setFlag?.(true);
      onNotify(successMsg, 'success');
      if (setFlag) window.setTimeout(() => setFlag(false), 1600);
    } catch {
      onNotify(errorMsg, 'error');
    }
  };

  const handleCopyAllSlides = () => {
    const md =
      viewMode === 'source'
        ? sanitizeAiMarkdown(rawDraft)
        : joinSlideBlocks(slides.map((s) => s.text));
    return copyText(md, '已复制全部卡片 Markdown', setCopiedAll);
  };

  const handleCopyCaption = () =>
    copyText(captionText, '已复制小红书标题与配文标签', setCopiedCaption);

  const handleGoCaptionWithCards = () => {
    const finalSlides =
      viewMode === 'source' ? syncSourceDraftToSlides() : slides;
    const md = joinSlideBlocks(finalSlides.map((s) => s.text));
    if (!md) return;
    setSourceInput(md);
    setMode('xhsCaption');
    setError(null);
    setEditingSlideId(null);
    setComposerCollapsed(false);
    onNotify('已带入当前卡片正文，点击「开始生成」即可产出配文与标签', 'info');
  };

  const handleApplyToCanvas = () => {
    const finalSlides =
      viewMode === 'source' ? syncSourceDraftToSlides() : slides;
    const md = joinSlideBlocks(finalSlides.map((s) => s.text));
    if (!md) {
      onNotify('当前卡片内容为空，请先输入内容', 'info');
      return;
    }
    onApplyMarkdown(md, switchXhsRatio);
    onClose();
  };

  const activeSlideCount =
    viewMode === 'source' ? previewSlideBlocks(rawDraft).length || 1 : slides.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Joka AI 创作工作台"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_28px_72px_-16px_rgba(24,20,38,0.40)] sm:h-[min(86vh,720px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#ECE9F5] bg-[#F7F6FC] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#7C3AED] text-white">
              <Feather size={15} />
            </span>
            <div>
              <h2 className="text-[14px] font-bold text-[#181426]">
                AI 创作与小红书拆多图
              </h2>
              <p className="text-[11px] text-[#57506E]">
                支持自定义生成张数，生成后点击任意卡片即可直接编辑、排序或局部改写
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AiEngineSwitcher
              nativeSettings={nativeSettings}
              agents={agents}
              keyState={keyState}
              engineReady={engineReady}
              engineLabel={engineLabel}
              activeProviderId={activeProvider?.id ?? null}
              onSelectEngine={onSelectEngine}
              onOpenAiSettings={onOpenAiSettings}
            />
            <Tooltip content="关闭窗口" shortcut="Esc" side="bottom" align="right">
              <button
                type="button"
                aria-label="关闭 AI 工作台"
                onClick={onClose}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F5F4FA] hover:text-[#181426]"
              >
                <X size={14} />
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-5">
          <div className="grid shrink-0 grid-cols-2 gap-1.5 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-1 sm:grid-cols-4">
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              const cachedCount = resultsByMode[tab.id]?.slides.length ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSwitchTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold transition ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'text-[#57506E] hover:bg-white hover:text-[#181426]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                  {cachedCount > 0 && !active && (
                    <span className="rounded-full bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#6D28D9]">
                      {cachedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!engineReady && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] px-4 py-3 text-[12px] text-[#3B2A6E]">
              <div>
                <p className="font-semibold">尚未连接可用的大模型或本机 AI CLI</p>
                <p className="text-[11px] text-[#57506E]">
                  可免 Key 直连已登录的 Claude Code / Codex / Antigravity CLI，或填 DeepSeek / 豆包 API Key。
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white hover:bg-[#6D28D9]"
              >
                去配置 AI 模型
              </button>
            </div>
          )}

          <AiComposerBar
            mode={mode}
            topicInput={topicInput}
            sourceInput={sourceInput}
            currentText={currentText}
            extraInstruction={extraInstruction}
            slideCount={slideCount}
            suggestedCount={suggestedCount}
            tone={tone}
            collapsed={composerCollapsed}
            hasSlideResult={hasSlideResult}
            hasCaptionResult={Boolean(captionText)}
            busy={busy}
            elapsedMs={elapsedMs}
            engineReady={engineReady}
            canGenerate={canGenerate}
            onChangeTopic={setTopicInput}
            onChangeSource={setSourceInput}
            onChangeExtra={setExtraInstruction}
            onChangeSlideCount={setSlideCount}
            onChangeTone={setTone}
            onToggleCollapsed={setComposerCollapsed}
            onGenerate={() => void handleGenerate()}
            onCancel={handleCancelGenerate}
          />

          {error && (
            <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
              {error}
            </div>
          )}

          {hasSlideResult && (
            <AiSlideDeckWorkspace
              slides={slides}
              latencyMs={latencyMs}
              canUndo={undoStack.length > 0}
              viewMode={viewMode}
              rawDraft={rawDraft}
              editingSlideId={editingSlideId}
              rewritingSlideId={rewritingSlideId}
              engineReady={engineReady}
              switchXhsRatio={switchXhsRatio}
              copiedAll={copiedAll}
              onChangeSwitchXhsRatio={setSwitchXhsRatio}
              onUndo={handleUndo}
              onSwitchViewMode={handleSwitchViewMode}
              onChangeRawDraft={setRawDraft}
              onCopyAll={() => void handleCopyAllSlides()}
              onStartEditSlide={setEditingSlideId}
              onEndEditSlide={() => setEditingSlideId(null)}
              onChangeSlideText={handleSlideTextChange}
              onDeleteSlide={handleDeleteSlide}
              onMoveSlide={handleMoveSlide}
              onSplitSlide={handleSplitSlide}
              onMergeWithPrev={handleMergeWithPrev}
              onCopySlide={(slide, idx) =>
                void copyText(slide.text, `已复制第 ${idx + 1} 张卡片内容`, undefined, '复制失败，请进入编辑手动复制')
              }
              onAiRewriteSlide={handleAiRewriteSlide}
              onReorderSlides={handleReorderSlides}
              onAddSlide={handleAddSlide}
            />
          )}

          {mode === 'xhsCaption' && captionText && (
            <AiCaptionPanel
              captionText={captionText}
              copiedCaption={copiedCaption}
              onChangeCaption={(next) =>
                setResultsByMode((prev) => ({
                  ...prev,
                  xhsCaption: {
                    slides: [],
                    captionText: next,
                    latencyMs: prev.xhsCaption?.latencyMs ?? null,
                  },
                }))
              }
              onCopyCaption={() => void handleCopyCaption()}
            />
          )}

          {!hasSlideResult && !(mode === 'xhsCaption' && captionText) && !busy && (
            <div className="flex min-h-[160px] flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E3F0] bg-[#FAF9FE] px-6 py-8 text-center">
              <Feather size={20} className="mb-2 text-[#7C3AED]/70" />
              <p className="text-[13px] font-semibold text-[#181426]">
                {mode === 'writeXhs'
                  ? '输入主题或点上方灵感胶囊，一键生成小红书多图卡片'
                  : mode === 'splitXhs'
                    ? '粘贴长文章节，自动拆分为节奏舒适的多张海报'
                    : mode === 'polish'
                      ? '保留事实前提下，梳理断行结构并智能标记金句高亮'
                      : '根据当前卡片内容，生成高互动标题、正文与话题标签'}
              </p>
              <p className="mt-1 text-[11.5px] text-[#8C85A3]">
                生成后可在下方直接点击修改单张卡片、调整顺序或一键导入画布
              </p>
            </div>
          )}
        </div>

        {hasSlideResult && (
          <AiStudioFooter
            activeSlideCount={activeSlideCount}
            canApply={Boolean(effectiveMarkdown.trim())}
            onGoCaptionWithCards={handleGoCaptionWithCards}
            onClose={onClose}
            onApplyToCanvas={handleApplyToCanvas}
          />
        )}
      </div>
    </div>
  );
}
