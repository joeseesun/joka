/**
 * [INPUT]: depends on react, lucide-react, goldenSentence helpers, AuthorPanel, ContentAiBar, core/types, aiPrompts, draftHistory
 * [OUTPUT]: exports ContentTab editor & Markdown toolbar inside ControlPanel
 * [POS]: Content tab extracted from ControlPanel.tsx to keep ControlPanel cleanly under 600 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useRef, useState } from 'react';
import {
  Bold,
  ChevronDown,
  ClipboardPaste,
  Code,
  Eraser,
  Heading1,
  Highlighter,
  Languages,
  Lightbulb,
  List,
  Maximize2,
  Minimize2,
  Quote,
  Scissors,
  Wand2,
} from 'lucide-react';
import type {
  AuthorProfile,
  PhotoMode,
  PosterInput,
  PosterTypography,
  UserPrefs,
} from '../core/types';
import {
  splitHighlightSentences,
  toggleSentenceHighlight,
} from '../core/goldenSentence';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';
import { AuthorPanel } from './AuthorPanel';
import { ContentAiBar } from './ContentAiBar';

interface ContentTabProps {
  input: PosterInput;
  prefs: UserPrefs;
  avatarDataUrl: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string | null;
  photoMode: PhotoMode;
  photoOpenSignal: number;
  draftHistory: DraftSnapshot[];
  onChangeInput: (updater: (prev: PosterInput) => PosterInput) => void;
  onChangePrefs: (updater: (prev: UserPrefs) => UserPrefs) => void;
  onUpdateTypo: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onAutoHighlight: () => void;
  onPolishText: () => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onClearPhoto: () => Promise<void>;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onExtractPaletteFromPhoto: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenAiStudio: (mode: AiTaskMode) => void;
  onRestoreDraft: (snap: DraftSnapshot) => void;
  onDeleteDraft: (id: string) => void;
}

export function ContentTab({
  input,
  prefs,
  avatarDataUrl,
  photoDataUrl,
  qrDataUrl,
  photoMode,
  photoOpenSignal,
  draftHistory,
  onChangeInput,
  onChangePrefs,
  onUpdateTypo,
  onAutoHighlight,
  onPolishText,
  onUploadPhoto,
  onClearPhoto,
  onChangePhotoMode,
  onExtractPaletteFromPhoto,
  onUploadAvatar,
  onClearAvatar,
  onUploadQrImage,
  onClearQrImage,
  onNotify,
  onOpenAiStudio,
  onRestoreDraft,
  onDeleteDraft,
}: ContentTabProps) {
  const [moreSyntaxOpen, setMoreSyntaxOpen] = useState(false);
  const [sentencePickerOpen, setSentencePickerOpen] = useState(false);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const highlightSentences = useMemo(
    () => (sentencePickerOpen ? splitHighlightSentences(input.text) : []),
    [sentencePickerOpen, input.text],
  );

  const wrapSelection = (marker: string, emptyHint: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const text = input.text;

    if (start === end) {
      onNotify(emptyHint);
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

    const nextText = text.slice(0, start) + replacement + text.slice(end);
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + replacement.length);
    });
  };

  const toggleLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? 0;
    const text = input.text;
    const lineStart = text.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    const lineEndIdx = text.indexOf('\n', pos);
    const lineEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
    const line = text.slice(lineStart, lineEnd);

    const updated = line.startsWith(prefix)
      ? line.slice(prefix.length)
      : `${prefix}${line.replace(/^(#{1,3}\s+|>\s?|::\s+|[-*•]\s+)/, '')}`;

    const nextText = text.slice(0, lineStart) + updated + text.slice(lineEnd);
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = lineStart + updated.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const insertSlideBreak = () => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? input.text.length;
    const before = input.text.slice(0, pos).trimEnd();
    const after = input.text.slice(pos).trimStart();
    const nextText = `${before}\n\n===\n\n${after}`.trim();
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => el.focus());
  };

  const insertCalloutBlock = () => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? input.text.length;
    const before = input.text.slice(0, pos).trimEnd();
    const after = input.text.slice(pos).trimStart();
    const snippet = '> [!TIP] 灵感提示\n> 在这里写下你的核心洞察';
    const nextText = [before, snippet, after].filter(Boolean).join('\n\n');
    onChangeInput((prev) => ({ ...prev, text: nextText }));
    requestAnimationFrame(() => el?.focus());
  };

  const handlePasteText = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        onNotify('剪贴板里还没有文字');
        return;
      }
      onChangeInput((prev) => ({ ...prev, text: clip.trim() }));
      onNotify('已粘贴剪贴板文字并重新排版');
    } catch {
      onNotify('请直接在输入框按 Cmd/Ctrl + V 粘贴');
      textareaRef.current?.focus();
    }
  };

  const handleClearText = () => {
    onChangeInput((prev) => ({ ...prev, text: '' }));
    textareaRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[12px] font-semibold text-[#181426]">
            直接输入 / Markdown 排版
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPolishText}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2 py-1 text-[11px] font-medium text-[#6D28D9] transition hover:bg-[#EDE9FE]"
            >
              <Wand2 size={11} />
              <span>润色</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePasteText()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
            >
              <ClipboardPaste size={11} />
              <span>粘贴</span>
            </button>
            <button
              type="button"
              onClick={handleClearText}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#8C85A3] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
            >
              <Eraser size={11} />
              <span>清空</span>
            </button>
          </div>
        </div>

        <ContentAiBar
          draftHistory={draftHistory}
          onOpenAiStudio={onOpenAiStudio}
          onRestoreDraft={onRestoreDraft}
          onDeleteDraft={onDeleteDraft}
        />

        <div className="space-y-1.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => toggleLinePrefix('# ')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <Heading1 size={12} />
              <span>标题</span>
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('**', '请先选中需要加粗的词句')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <Bold size={12} />
              <span>加粗</span>
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('==', '请先选中需要荧光高亮的词句')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F4F0FF] px-2 py-1 text-[11px] font-semibold text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EAE2FF]"
            >
              <Highlighter size={12} />
              <span>高亮</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLinePrefix('> ')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <Quote size={12} />
              <span>引用</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLinePrefix('- ')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <List size={12} />
              <span>列表</span>
            </button>
            <button
              type="button"
              onClick={() => setMoreSyntaxOpen((v) => !v)}
              className="ml-auto inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[#57506E] hover:bg-white hover:text-[#181426]"
            >
              <span>更多</span>
              <ChevronDown
                size={11}
                className={`transition-transform ${moreSyntaxOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {moreSyntaxOpen && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E3F0] pt-1.5">
              <button
                type="button"
                onClick={() => setSentencePickerOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ring-1 transition ${
                  sentencePickerOpen
                    ? 'bg-[#F5F0FF] text-[#6D28D9] ring-[#C4B5FD]'
                    : 'bg-white text-[#57506E] ring-[#E6E3F0] hover:bg-[#F9F8FD]'
                }`}
              >
                <Highlighter size={12} />
                <span>点句划重点</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLinePrefix(':: ')}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Languages size={12} />
                <span>双语原文 (::)</span>
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('`', '请先选中需要标为代码的词句')}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Code size={12} />
                <span>行内代码</span>
              </button>
              <button
                type="button"
                onClick={insertCalloutBlock}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Lightbulb size={12} />
                <span>提示卡片</span>
              </button>
              <button
                type="button"
                onClick={insertSlideBreak}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Scissors size={12} />
                <span>插入分页 (===)</span>
              </button>
            </div>
          )}
        </div>

        {sentencePickerOpen && highlightSentences.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-[#DDD6FE] bg-[#F7F4FF] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#6D28D9]">
              <span className="font-semibold">点击句子切换 ==高亮==</span>
              <button
                type="button"
                onClick={onAutoHighlight}
                className="font-medium underline"
              >
                智能选一句
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {highlightSentences.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    onChangeInput((prev) => ({
                      ...prev,
                      text: toggleSentenceHighlight(prev.text, idx),
                    }))
                  }
                  className={`max-w-full truncate rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                    s.highlighted
                      ? 'border-[#7C3AED] bg-[#EDE9FE] font-semibold text-[#4C1D95]'
                      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                  }`}
                >
                  {s.text}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <textarea
            ref={textareaRef}
            rows={editorExpanded ? 16 : 9}
            value={input.text}
            onChange={(e) =>
              onChangeInput((prev) => ({ ...prev, text: e.target.value }))
            }
            placeholder="直接输入或粘贴任意文字，支持 # 标题、**加粗**、==高亮==、> 引用、- 列表、=== 多图分页…"
            className={`w-full resize-y rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none transition focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/12 ${
              editorExpanded ? 'min-h-[340px]' : 'min-h-[180px]'
            }`}
          />
          <div className="flex items-center justify-between px-0.5 text-[10.5px] text-[#8C85A3]">
            <span>可拖拽右下角调整输入框高度</span>
            <button
              type="button"
              onClick={() => setEditorExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[#57506E] transition hover:bg-[#F3F1FA] hover:text-[#6D28D9]"
            >
              {editorExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
              <span>{editorExpanded ? '收起高度' : '展开编辑区'}</span>
            </button>
          </div>
        </div>
      </div>

      <AuthorPanel
        input={input}
        typography={prefs.typography}
        author={prefs.author}
        qrCode={prefs.qrCode}
        avatarDataUrl={avatarDataUrl}
        photoDataUrl={photoDataUrl}
        qrDataUrl={qrDataUrl}
        photoMode={photoMode}
        photoOpenSignal={photoOpenSignal}
        onChangeInput={onChangeInput}
        onChangeTypography={onUpdateTypo}
        onChangeAuthor={(nextAuthor: AuthorProfile) =>
          onChangePrefs((prev) => ({ ...prev, author: nextAuthor }))
        }
        onChangeQrCode={(nextQr) =>
          onChangePrefs((prev) => ({ ...prev, qrCode: nextQr }))
        }
        onUploadPhoto={onUploadPhoto}
        onClearPhoto={onClearPhoto}
        onChangePhotoMode={onChangePhotoMode}
        onExtractPaletteFromPhoto={onExtractPaletteFromPhoto}
        onUploadAvatar={onUploadAvatar}
        onClearAvatar={onClearAvatar}
        onUploadQrImage={onUploadQrImage}
        onClearQrImage={onClearQrImage}
      />
    </div>
  );
}
