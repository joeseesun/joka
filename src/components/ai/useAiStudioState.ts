/**
 * [INPUT]: depends on react, aiPrompts (builders/sanitizers/split/join/suggest/count/outline), aiCompleteNative/cancelAiStreamNative/subscribeAiStream/AIProviderConfig from ../../native/bridge, EditableSlide from ./AiSlideCard
 * [OUTPUT]: exports useAiStudioState hook managing streaming AI generation, native cancellation, two-stage outline-first workflow, tab caches, undo history, recent topics persistence, single-slide rewrite, batch long-slide optimization, and AI continue-next-slide
 * [POS]: stateful orchestration hook inside src/components/ai/, keeping AiStudioModal focused purely on Split-Pane layout
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildAiPrompt,
  buildContinueSlidePrompt,
  buildExpandFromOutlinePrompt,
  buildOutlinePrompt,
  buildSingleSlidePrompt,
  countSlideChars,
  createOutlineItem,
  joinSlideBlocks,
  parseOutlineItems,
  previewSlideBlocks,
  sanitizeAiMarkdown,
  sanitizeSingleSlideMarkdown,
  splitSlideBlock,
  suggestSlideCount,
  type AiOutlineItem,
  type AiStarterTemplate,
  type AiStructurePreset,
  type AiTaskMode,
  type AiTone,
  type SingleSlideAction,
} from '../../lib/aiPrompts';
import {
  aiCompleteNative,
  cancelAiStreamNative,
  subscribeAiStream,
  type AIProviderConfig,
} from '../../native/bridge';
import type { EditableSlide } from './AiSlideCard';
import {
  blocksToSlides,
  createSlide,
  loadRecentTopics,
  moveListItem,
  nextStreamId,
  saveRecentTopics,
  type ModeResultCache,
  type OutlineCache,
} from './aiStudioUtils';

export type { ModeResultCache };

export interface AiQuickLaunchRequest {
  id: number;
  mode: Extract<AiTaskMode, 'writeXhs' | 'splitXhs'>;
  text: string;
  fromClipboard: boolean;
  truncated?: boolean;
}

export function useAiStudioState({
  open,
  initialMode,
  quickLaunch,
  currentText,
  activeProvider,
  engineReady,
  onClose,
  onOpenAiSettings,
  onApplyMarkdown,
  onNotify,
}: {
  open: boolean;
  initialMode: AiTaskMode;
  quickLaunch?: AiQuickLaunchRequest | null;
  currentText: string;
  activeProvider: AIProviderConfig | null;
  engineReady: boolean;
  onClose: () => void;
  onOpenAiSettings: () => void;
  onApplyMarkdown: (nextMarkdown: string, switchXhsRatio: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [mode, setMode] = useState<AiTaskMode>(initialMode);
  const [topicInput, setTopicInput] = useState('');
  const [sourceInput, setSourceInput] = useState(currentText);
  const [extraInstruction, setExtraInstruction] = useState('');
  const [slideCount, setSlideCount] = useState(6);
  const [tone, setTone] = useState<AiTone>('xiaohongshu');
  const [structure, setStructure] = useState<AiStructurePreset>('auto');
  const [outlineFirst, setOutlineFirst] = useState(false);
  const [switchXhsRatio, setSwitchXhsRatio] = useState(true);
  const [recentTopics, setRecentTopics] = useState<string[]>(() => loadRecentTopics());

  const [busy, setBusy] = useState(false);
  const [busyPhase, setBusyPhase] = useState<'deck' | 'outline' | 'caption'>('deck');
  const [streamingText, setStreamingText] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultsByMode, setResultsByMode] = useState<Partial<Record<AiTaskMode, ModeResultCache>>>({});
  const [outlinesByMode, setOutlinesByMode] = useState<Partial<Record<AiTaskMode, OutlineCache>>>({});
  const [stageOverride, setStageOverride] = useState<'deck' | 'outline'>('deck');
  const [undoStackByMode, setUndoStackByMode] = useState<Partial<Record<AiTaskMode, EditableSlide[][]>>>({});

  const [viewMode, setViewMode] = useState<'cards' | 'source'>('cards');
  const [rawDraft, setRawDraft] = useState('');
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [rewritingSlideId, setRewritingSlideId] = useState<string | null>(null);
  const [continuingSlide, setContinuingSlide] = useState(false);
  const [optimizingLongProgress, setOptimizingLongProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const wasOpenRef = useRef(false);
  const lastSyncedCanvasRef = useRef(currentText);
  const lastHandledLaunchIdRef = useRef<number | null>(null);
  const genTokenRef = useRef(0);
  const activeStreamIdRef = useRef<string | null>(null);
  const resultsByModeRef = useRef(resultsByMode);
  resultsByModeRef.current = resultsByMode;

  const activeResult = resultsByMode[mode];
  const slides = activeResult?.slides ?? [];
  const captionText = activeResult?.captionText ?? '';
  const latencyMs = activeResult?.latencyMs ?? null;
  const activeOutline = outlinesByMode[mode] ?? null;
  const outlineItems = activeOutline?.items ?? [];
  const undoStack = undoStackByMode[mode] ?? [];

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    const hasPendingQuickLaunch = Boolean(
      quickLaunch && quickLaunch.id !== lastHandledLaunchIdRef.current,
    );
    if (hasPendingQuickLaunch) return;
    setMode(initialMode);
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    setStageOverride('deck');
    if (currentText !== lastSyncedCanvasRef.current) {
      setSourceInput(currentText);
      lastSyncedCanvasRef.current = currentText;
    }
  }, [open, initialMode, currentText, quickLaunch]);

  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 100);
    return () => window.clearInterval(id);
  }, [busy]);

  // Abort any in-flight Go stream cleanly if the modal unmounts
  useEffect(() => {
    return () => {
      if (activeStreamIdRef.current) {
        cancelAiStreamNative(activeStreamIdRef.current);
        activeStreamIdRef.current = null;
      }
    };
  }, []);

  const commitSlides = useCallback(
    (
      targetMode: AiTaskMode,
      nextSlides: EditableSlide[],
      pushUndo = true,
      nextLatency?: number | null,
    ) => {
      const current = resultsByModeRef.current[targetMode];
      if (pushUndo && current && current.slides.length > 0) {
        setUndoStackByMode((uPrev) => ({
          ...uPrev,
          [targetMode]: [...(uPrev[targetMode] ?? []).slice(-19), current.slides],
        }));
      }
      setResultsByMode((prev) => {
        const prevMode = prev[targetMode];
        return {
          ...prev,
          [targetMode]: {
            slides: nextSlides,
            captionText: prevMode?.captionText ?? '',
            latencyMs: nextLatency !== undefined ? nextLatency : (prevMode?.latencyMs ?? null),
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
    setUndoStackByMode((prev) => ({ ...prev, [mode]: stack.slice(0, -1) }));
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
        if (editingSlideId !== null) setEditingSlideId(null);
        else onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isField = tag === 'input' || tag === 'textarea' || Boolean(target?.isContentEditable);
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
    if (viewMode === 'source') return sanitizeAiMarkdown(rawDraft);
    return joinSlideBlocks(slides.map((s) => s.text));
  }, [mode, captionText, viewMode, rawDraft, slides]);

  const suggestedCount = useMemo(() => {
    if (mode !== 'splitXhs' || !sourceInput.trim()) return null;
    return suggestSlideCount(sourceInput);
  }, [mode, sourceInput]);

  const activeInput = mode === 'writeXhs' ? topicInput : sourceInput;
  const canGenerate = Boolean(activeProvider && engineReady && activeInput.trim() && !busy);
  const hasSlideResult = mode !== 'xhsCaption' && slides.length > 0;
  const hasOutline = (mode === 'writeXhs' || mode === 'splitXhs') && outlineItems.length > 0;
  const showOutlineStage =
    !busy && hasOutline && (stageOverride === 'outline' || !hasSlideResult);

  const syncSourceDraftToSlides = (): EditableSlide[] => {
    if (viewMode !== 'source') return slides;
    const parsed = previewSlideBlocks(rawDraft);
    const nextSlides =
      parsed.length > 0 ? blocksToSlides(parsed) : [createSlide(rawDraft.trim())];
    if (joinSlideBlocks(nextSlides.map((s) => s.text)) !== joinSlideBlocks(slides.map((s) => s.text))) {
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
    if (viewMode === 'source' && mode !== 'xhsCaption') syncSourceDraftToSlides();
    setMode(nextMode);
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    setStageOverride('deck');
  };

  const handleCancelGenerate = () => {
    genTokenRef.current += 1;
    if (activeStreamIdRef.current) {
      cancelAiStreamNative(activeStreamIdRef.current);
      activeStreamIdRef.current = null;
    }
    setBusy(false);
    setStreamingText('');
    onNotify('已取消本次 AI 生成', 'info');
  };

  /** Unified streaming execution helper with native cancel & live delta accumulation. */
  const executeStreamingRequest = async (
    phase: 'deck' | 'outline' | 'caption',
    prompt: { system: string; user: string; maxTokens: number },
  ): Promise<{ text: string; latencyMs: number; cancelled: boolean } | null> => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return null;
    }
    const reqToken = ++genTokenRef.current;
    const streamId = nextStreamId();
    activeStreamIdRef.current = streamId;
    setBusy(true);
    setBusyPhase(phase);
    setStreamingText('');
    setError(null);
    setEditingSlideId(null);

    const unsub = subscribeAiStream(streamId, (delta) => {
      if (reqToken !== genTokenRef.current) return;
      setStreamingText((prev) => prev + delta);
    });

    try {
      const res = await aiCompleteNative({
        provider: activeProvider,
        system: prompt.system,
        user: prompt.user,
        maxTokens: prompt.maxTokens,
        streamId,
      });
      if (reqToken !== genTokenRef.current) {
        return { text: '', latencyMs: 0, cancelled: true };
      }
      return { text: res.text, latencyMs: res.latencyMs, cancelled: false };
    } catch (err) {
      if (reqToken !== genTokenRef.current) {
        return { text: '', latencyMs: 0, cancelled: true };
      }
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      unsub();
      if (activeStreamIdRef.current === streamId) {
        activeStreamIdRef.current = null;
      }
      if (reqToken === genTokenRef.current) {
        setBusy(false);
        setStreamingText('');
      }
    }
  };

  const recordRecentTopicIfNeeded = (targetMode: AiTaskMode, text: string) => {
    if (targetMode !== 'writeXhs') return;
    const clean = text.trim();
    if (!clean) return;
    setRecentTopics((prev) => {
      const next = [clean, ...prev.filter((item) => item !== clean)].slice(0, 6);
      saveRecentTopics(next);
      return next;
    });
  };

  const runGenerate = async (
    targetMode: AiTaskMode,
    inputOverride?: string,
    forceOutline = false,
    slideCountOverride?: number,
  ) => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    const textToUse =
      inputOverride !== undefined
        ? inputOverride
        : targetMode === 'writeXhs'
          ? topicInput
          : sourceInput;

    if (!textToUse.trim()) {
      setError(targetMode === 'writeXhs' ? '请先输入你想写的主题或大纲' : '请先输入或粘贴原文');
      return;
    }
    recordRecentTopicIfNeeded(targetMode, textToUse);

    const effectiveSlideCount = slideCountOverride ?? slideCount;
    const shouldOutline =
      (targetMode === 'writeXhs' || targetMode === 'splitXhs') &&
      (forceOutline || outlineFirst);

    if (shouldOutline) {
      const prompt = buildOutlinePrompt({
        mode: targetMode,
        topicOrText: textToUse,
        slideCount: effectiveSlideCount,
        tone,
        structure,
        extraInstruction,
      });
      const res = await executeStreamingRequest('outline', prompt);
      if (!res || res.cancelled) return;
      const items = parseOutlineItems(res.text);
      if (items.length === 0) {
        setError('大纲解析为空，请重试或关闭「先出大纲」直接生成。');
        return;
      }
      setOutlinesByMode((prev) => ({
        ...prev,
        [targetMode]: { items, latencyMs: res.latencyMs },
      }));
      setStageOverride('outline');
      return;
    }

    const prompt = buildAiPrompt({
      mode: targetMode,
      topicOrText: textToUse,
      slideCount: effectiveSlideCount,
      tone,
      structure,
      extraInstruction,
    });
    const res = await executeStreamingRequest(
      targetMode === 'xhsCaption' ? 'caption' : 'deck',
      prompt,
    );
    if (!res || res.cancelled) return;
    if (!res.text.trim()) {
      setError('AI 未返回有效内容，请检查模型配置或稍后重试。');
      return;
    }

    if (targetMode === 'xhsCaption') {
      setResultsByMode((prev) => ({
        ...prev,
        xhsCaption: { slides: [], captionText: res.text.trim(), latencyMs: res.latencyMs },
      }));
      return;
    }

    const cleaned = sanitizeAiMarkdown(res.text);
    const blocks = previewSlideBlocks(cleaned);
    const nextSlides = blocksToSlides(blocks.length > 0 ? blocks : [cleaned]);
    commitSlides(targetMode, nextSlides, true, res.latencyMs);
    setRawDraft(joinSlideBlocks(nextSlides.map((s) => s.text)));
    setViewMode('cards');
    setStageOverride('deck');
  };

  const runExpandFromOutline = async () => {
    if (mode !== 'writeXhs' && mode !== 'splitXhs') return;
    if (outlineItems.length === 0) return;
    const textToUse = mode === 'writeXhs' ? topicInput : sourceInput;
    const prompt = buildExpandFromOutlinePrompt({
      mode,
      topicOrText: textToUse,
      outline: outlineItems,
      tone,
      structure,
      extraInstruction,
    });
    const res = await executeStreamingRequest('deck', prompt);
    if (!res || res.cancelled) return;
    const cleaned = sanitizeAiMarkdown(res.text);
    const blocks = previewSlideBlocks(cleaned);
    if (blocks.length === 0 && !cleaned) {
      setError('展开大纲未返回有效内容，请重试。');
      return;
    }
    const nextSlides = blocksToSlides(blocks.length > 0 ? blocks : [cleaned]);
    commitSlides(mode, nextSlides, true, res.latencyMs);
    setRawDraft(joinSlideBlocks(nextSlides.map((s) => s.text)));
    setViewMode('cards');
    setStageOverride('deck');
  };

  const updateOutlineList = (updater: (prev: AiOutlineItem[]) => AiOutlineItem[]) => {
    setOutlinesByMode((prev) => {
      const cur = prev[mode];
      if (!cur) return prev;
      return { ...prev, [mode]: { ...cur, items: updater(cur.items) } };
    });
  };

  const handleUpdateOutlineItem = (
    id: string,
    patch: Partial<Pick<AiOutlineItem, 'title' | 'summary'>>,
  ) => updateOutlineList((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const handleMoveOutlineItem = (index: number, delta: -1 | 1) =>
    updateOutlineList((list) => moveListItem(list, index, index + delta));

  const handleReorderOutlineItems = (fromIndex: number, toIndex: number) =>
    updateOutlineList((list) => moveListItem(list, fromIndex, toIndex));

  const handleDeleteOutlineItem = (id: string) =>
    updateOutlineList((list) => (list.length <= 2 ? list : list.filter((it) => it.id !== id)));

  const handleAddOutlineItem = () =>
    updateOutlineList((list) => [...list, createOutlineItem('', '')]);

  const handlePickTemplate = (tpl: AiStarterTemplate) => {
    setTopicInput(tpl.topic);
    setStructure(tpl.structure);
    setTone(tpl.tone);
    setSlideCount(tpl.slideCount);
    setError(null);
  };

  const handleSlideTextChange = (slideId: string, nextText: string) =>
    commitSlides(
      mode,
      slides.map((s) => (s.id === slideId ? { ...s, text: nextText } : s)),
      false,
    );

  const handleDeleteSlide = (slideId: string) => {
    if (slides.length <= 1) return;
    if (editingSlideId === slideId) setEditingSlideId(null);
    commitSlides(mode, slides.filter((s) => s.id !== slideId), true);
  };

  const handleMoveSlide = (index: number, delta: -1 | 1) =>
    commitSlides(mode, moveListItem(slides, index, index + delta), true);

  const handleReorderSlides = (fromIndex: number, toIndex: number) =>
    commitSlides(mode, moveListItem(slides, fromIndex, toIndex), true);

  const handleSplitSlide = (index: number, cursorPos?: number) => {
    const target = slides[index];
    if (!target) return;
    const parts = splitSlideBlock(target.text, cursorPos);
    if (!parts) {
      onNotify('这张卡片字数太短，暂时无法拆成两张', 'info');
      return;
    }
    const next = [...slides];
    next.splice(index, 1, { ...target, text: parts[0] }, createSlide(parts[1]));
    setEditingSlideId(null);
    commitSlides(mode, next, true);
  };

  const handleMergeWithPrev = (index: number) => {
    if (index <= 0 || index >= slides.length) return;
    const prev = slides[index - 1]!;
    const curr = slides[index]!;
    const mergedText = [prev.text.trim(), curr.text.trim()].filter(Boolean).join('\n\n');
    const next = [...slides];
    next.splice(index - 1, 2, { ...prev, text: mergedText });
    if (editingSlideId === curr.id) setEditingSlideId(null);
    commitSlides(mode, next, true);
  };

  const handleAddSlide = () => {
    const created = createSlide('## 新卡片标题\n\n写下这一张的核心观点，用 ==金句高亮== 突出重点。');
    commitSlides(mode, [...slides, created], true);
    setEditingSlideId(created.id);
  };

  const handleAiContinueSlide = async () => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    if (continuingSlide || slides.length === 0) return;
    const targetMode = mode;
    setContinuingSlide(true);
    setError(null);
    try {
      const prompt = buildContinueSlidePrompt({
        existingSlides: slides.map((s) => s.text),
        tone,
        extraInstruction,
      });
      const res = await aiCompleteNative({
        provider: activeProvider,
        system: prompt.system,
        user: prompt.user,
        maxTokens: prompt.maxTokens,
      });
      const clean = sanitizeSingleSlideMarkdown(res.text);
      if (!clean) {
        setError('AI 未返回有效卡片内容，请重试。');
        return;
      }
      const latest = resultsByModeRef.current[targetMode]?.slides ?? slides;
      commitSlides(targetMode, [...latest, createSlide(clean)], true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setContinuingSlide(false);
    }
  };

  const handleAiRewriteSlide = async (
    slideId: string,
    action: SingleSlideAction,
    customInstruction?: string,
  ) => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    const idx = slides.findIndex((s) => s.id === slideId);
    const target = idx >= 0 ? slides[idx] : undefined;
    if (!target) return;
    const targetMode = mode;
    const deckOutline = slides
      .map((s, i) => `第${i + 1}张：${s.text.trim().split('\n')[0]?.slice(0, 36) ?? ''}`)
      .join('\n');

    setRewritingSlideId(slideId);
    setError(null);
    try {
      const prompt = buildSingleSlidePrompt({
        action,
        slideText: target.text,
        slideIndex: idx,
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
      const cleaned = sanitizeSingleSlideMarkdown(res.text);
      if (!cleaned) {
        setError('单张改写未返回有效正文，请重试。');
        return;
      }
      const latestSlides = resultsByModeRef.current[targetMode]?.slides ?? slides;
      commitSlides(
        targetMode,
        latestSlides.map((s) => (s.id === slideId ? { ...s, text: cleaned } : s)),
        true,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRewritingSlideId(null);
    }
  };

  const handleOptimizeTooLongSlides = async () => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    const targetMode = mode;
    const targets = slides
      .map((s, idx) => ({ slide: s, idx }))
      .filter(({ slide }) => countSlideChars(slide.text) > 170);
    if (targets.length === 0) return;

    setUndoStackByMode((uPrev) => ({
      ...uPrev,
      [targetMode]: [...(uPrev[targetMode] ?? []).slice(-19), slides],
    }));
    setOptimizingLongProgress({ done: 0, total: targets.length });
    setError(null);

    let working = [...slides];
    const deckOutline = working
      .map((s, i) => `第${i + 1}张：${s.text.trim().split('\n')[0]?.slice(0, 36) ?? ''}`)
      .join('\n');

    try {
      for (let i = 0; i < targets.length; i++) {
        const { slide, idx } = targets[i]!;
        setRewritingSlideId(slide.id);
        const prompt = buildSingleSlidePrompt({
          action: 'concise',
          slideText: slide.text,
          slideIndex: idx,
          totalSlides: working.length,
          deckOutline,
          tone,
        });
        const res = await aiCompleteNative({
          provider: activeProvider,
          system: prompt.system,
          user: prompt.user,
          maxTokens: prompt.maxTokens,
        });
        const cleaned = sanitizeSingleSlideMarkdown(res.text);
        if (cleaned) {
          working = working.map((s) => (s.id === slide.id ? { ...s, text: cleaned } : s));
          commitSlides(targetMode, working, false);
        }
        setOptimizingLongProgress({ done: i + 1, total: targets.length });
      }
      onNotify(`已完成 ${targets.length} 张偏长卡片的智能精简`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRewritingSlideId(null);
      setOptimizingLongProgress(null);
    }
  };

  const handleApplyToCanvas = () => {
    const finalMd = effectiveMarkdown.trim();
    if (!finalMd) return;
    onApplyMarkdown(finalMd, switchXhsRatio);
    onClose();
  };

  const copyText = async (
    text: string,
    successMsg: string,
    onFlag?: (v: boolean) => void,
    fallbackMsg = '复制失败，请手动选中复制',
  ) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      if (onFlag) {
        onFlag(true);
        window.setTimeout(() => onFlag(false), 1800);
      }
      onNotify(successMsg, 'success');
    } catch {
      onNotify(fallbackMsg, 'error');
    }
  };

  const handleGoCaptionWithCards = () => {
    const currentSlides = viewMode === 'source' ? syncSourceDraftToSlides() : slides;
    const joined = joinSlideBlocks(currentSlides.map((s) => s.text));
    if (!joined.trim()) return;
    setSourceInput(joined);
    setMode('xhsCaption');
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    void runGenerate('xhsCaption', joined);
  };

  const handleChangeCaption = (next: string) => {
    setResultsByMode((prev) => ({
      ...prev,
      xhsCaption: { slides: [], captionText: next, latencyMs: prev.xhsCaption?.latencyMs ?? null },
    }));
  };

  const activeSlideCount =
    viewMode === 'source' ? previewSlideBlocks(rawDraft).length : slides.length;

  const runGenerateRef = useRef(runGenerate);
  runGenerateRef.current = runGenerate;

  // Global shortcut (⌥⌘G) quick launch: populate composer with selection/clipboard text and auto-generate cards.
  useEffect(() => {
    if (!open || !quickLaunch) return;
    if (quickLaunch.id === lastHandledLaunchIdRef.current) return;
    lastHandledLaunchIdRef.current = quickLaunch.id;

    if (activeStreamIdRef.current) {
      genTokenRef.current += 1;
      cancelAiStreamNative(activeStreamIdRef.current);
      activeStreamIdRef.current = null;
    }

    setMode(quickLaunch.mode);
    setError(null);
    setEditingSlideId(null);
    setViewMode('cards');
    setStageOverride('deck');

    let nextSlideCount: number | undefined;
    if (quickLaunch.mode === 'writeXhs') {
      setTopicInput(quickLaunch.text);
    } else {
      setSourceInput(quickLaunch.text);
      nextSlideCount = suggestSlideCount(quickLaunch.text);
      setSlideCount(nextSlideCount);
    }

    if (!activeProvider || !engineReady) {
      setError('已自动填入内容，请先在右上角选择或配置可用的 AI 引擎，然后点击生成。');
      onNotify('已载入剪贴板内容，请先选择或配置 AI 引擎', 'info');
      return;
    }

    onNotify(
      quickLaunch.truncated
        ? '内容较长，已自动截取前 20,000 字并开始 AI 生成卡片…'
        : quickLaunch.fromClipboard
          ? '已载入剪贴板内容，AI 正在生成卡片…'
          : '已载入选区内容，AI 正在生成卡片…',
      'info',
    );
    void runGenerateRef.current(quickLaunch.mode, quickLaunch.text, false, nextSlideCount);
  }, [open, quickLaunch, activeProvider, engineReady, onNotify]);

  return {
    mode,
    topicInput,
    sourceInput,
    extraInstruction,
    slideCount,
    suggestedCount,
    tone,
    structure,
    outlineFirst,
    switchXhsRatio,
    recentTopics,
    busy,
    busyPhase,
    streamingText,
    elapsedMs,
    error,
    resultsByMode,
    slides,
    captionText,
    latencyMs,
    outlineItems,
    outlineLatencyMs: activeOutline?.latencyMs ?? null,
    hasOutline,
    showOutlineStage,
    canUndo: undoStack.length > 0,
    viewMode,
    rawDraft,
    editingSlideId,
    rewritingSlideId,
    continuingSlide,
    optimizingLongProgress,
    copiedAll,
    copiedCaption,
    canGenerate,
    hasSlideResult,
    effectiveMarkdown,
    activeSlideCount,
    setTopicInput,
    setSourceInput,
    setExtraInstruction,
    setSlideCount,
    setTone,
    setStructure,
    setOutlineFirst,
    setSwitchXhsRatio,
    setRawDraft,
    setEditingSlideId,
    setCopiedAll,
    setCopiedCaption,
    handleUndo,
    handleSwitchViewMode,
    handleSwitchTab,
    handleCancelGenerate,
    runGenerate,
    runExpandFromOutline,
    handleBackToOutline: () => setStageOverride('outline'),
    handleUpdateOutlineItem,
    handleMoveOutlineItem,
    handleReorderOutlineItems,
    handleDeleteOutlineItem,
    handleAddOutlineItem,
    handlePickTemplate,
    handleSlideTextChange,
    handleDeleteSlide,
    handleMoveSlide,
    handleReorderSlides,
    handleSplitSlide,
    handleMergeWithPrev,
    handleAddSlide,
    handleAiContinueSlide,
    handleAiRewriteSlide,
    handleOptimizeTooLongSlides,
    handleApplyToCanvas,
    handleGoCaptionWithCards,
    handleChangeCaption,
    copyText,
  };
}
