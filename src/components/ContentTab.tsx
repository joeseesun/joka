/**
 * [INPUT]: depends on react, lucide-react, extractInlineImageRefs from ../core/markdown, goldenSentence helpers, AuthorPanel, ContentAiBar, core/types, htmlToMarkdownResult/selectPreferredCapturedText from ../native/bridge & ../core/selectionExtract, aiPrompts, draftHistory
 * [OUTPUT]: exports ContentTab editor & Markdown toolbar (with ordered/task lists, inline image insertion, paste-image/rich-HTML, Tab indent, smart Enter list continuation, and embedded images manager) inside ControlPanel
 * [POS]: Content tab extracted from ControlPanel.tsx to keep ControlPanel cleanly under 700 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import {
  ArrowUpToLine,
  Bold,
  ChevronDown,
  ClipboardPaste,
  Code,
  Code2,
  Eraser,
  EyeOff,
  GitBranch,
  Heading1,
  Highlighter,
  ImagePlus,
  Languages,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Maximize2,
  Minimize2,
  PenLine,
  Quote,
  ScanText,
  Scissors,
  Shield,
  Table2,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  AuthorProfile,
  InlineImageLayout,
  PhotoMode,
  PosterInput,
  PosterTypography,
  UserPrefs,
} from '../core/types';
import {
  extractInlineImageEntries,
  formatInlineImageSource,
  parseInlineImageSource,
} from '../core/markdown';
import {
  splitHighlightSentences,
  toggleSentenceHighlight,
} from '../core/goldenSentence';
import { autoRedactSensitiveText } from '../core/clipClassifier';
import { selectPreferredCapturedText } from '../core/selectionExtract';
import { htmlToMarkdownResult } from '../native/bridge';
import type { AiTaskMode } from '../lib/aiPrompts';
import type { DraftSnapshot } from '../lib/draftHistory';
import { AuthorPanel } from './AuthorPanel';
import { ContentAiBar } from './ContentAiBar';

interface ContentTabProps {
  input: PosterInput;
  prefs: UserPrefs;
  slideIndex?: number;
  slideTotal?: number;
  activeSlideText?: string;
  activeSlideTypography?: PosterTypography;
  avatarDataUrl: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string | null;
  photoMode: PhotoMode;
  photoOpenSignal: number;
  inlineImageUrls: Record<string, string>;
  draftHistory: DraftSnapshot[];
  onChangeInput: (updater: (prev: PosterInput) => PosterInput) => void;
  onEditSlideText?: (slideIndex: number, nextText: string) => void;
  onChangePrefs: (updater: (prev: UserPrefs) => UserPrefs) => void;
  onUpdateTypo: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onAutoHighlight: (slideOnly?: boolean) => void;
  onPolishText: (slideOnly?: boolean) => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onClearPhoto: () => Promise<void>;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onChangePhotoAspectRatio?: (ratio: number | undefined) => void;
  onChangePhotoFilter?: (filter: import('../core/types').PhotoFilterKind) => void;
  onSyncPhotoToAllSlides?: () => void;
  onExtractPaletteFromPhoto: () => void;
  onExtractSilkFromPhoto?: () => void;
  onTriggerAreaOCR?: () => void;
  onTriggerAreaScreenshot?: () => void;
  onRegisterInlineImageFile: (file: File) => Promise<string | null>;
  onPromoteInlineImageToPhoto: (ref: string) => Promise<void>;
  onRemoveInlineImage: (ref: string) => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenAiStudio: (mode: AiTaskMode) => void;
  onRestoreDraft: (snap: DraftSnapshot) => void;
  onDeleteDraft: (id: string) => void;
}

const INLINE_IMAGE_LAYOUTS: { id: InlineImageLayout; label: string }[] = [
  { id: 'contain', label: '原比例' },
  { id: 'wide', label: '16:9' },
  { id: 'card', label: '4:3' },
  { id: 'grid', label: '双列' },
];

const STRIP_LINE_PREFIX_RE =
  /^(#{1,6}\s+|>\s?|::\s+|(?:[-*+]|•|▪|◦)\s+\[[ xX]\]\s+|(?:[-*+·]\s+|[•▪◦]\s*)|\d{1,3}(?:[.)）]\s+|、\s*))/;

export function ContentTab({
  input,
  prefs,
  slideIndex = 0,
  slideTotal = 1,
  activeSlideText,
  activeSlideTypography,
  avatarDataUrl,
  photoDataUrl,
  qrDataUrl,
  photoMode,
  photoOpenSignal,
  inlineImageUrls,
  draftHistory,
  onChangeInput,
  onEditSlideText,
  onChangePrefs,
  onUpdateTypo,
  onAutoHighlight,
  onPolishText,
  onUploadPhoto,
  onClearPhoto,
  onChangePhotoMode,
  onChangePhotoAspectRatio,
  onChangePhotoFilter,
  onSyncPhotoToAllSlides,
  onExtractPaletteFromPhoto,
  onExtractSilkFromPhoto,
  onTriggerAreaOCR,
  onTriggerAreaScreenshot,
  onRegisterInlineImageFile,
  onPromoteInlineImageToPhoto,
  onRemoveInlineImage,
  onUploadAvatar,
  onClearAvatar,
  onUploadQrImage,
  onClearQrImage,
  onNotify,
  onOpenAiStudio,
  onRestoreDraft,
  onDeleteDraft,
}: ContentTabProps) {
  const [editScope, setEditScope] = useState<'slide' | 'all'>('slide');
  const [moreSyntaxOpen, setMoreSyntaxOpen] = useState(false);
  const [sentencePickerOpen, setSentencePickerOpen] = useState(false);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

  const isMultiSlide = slideTotal > 1;
  const editingSingleSlide = Boolean(isMultiSlide && editScope === 'slide' && onEditSlideText);
  const currentText = editingSingleSlide ? (activeSlideText ?? '') : input.text;

  const commitText = (nextText: string) => {
    if (editingSingleSlide && onEditSlideText) {
      onEditSlideText(slideIndex, nextText);
    } else {
      onChangeInput((prev) => ({ ...prev, text: nextText }));
    }
  };

  const highlightSentences = useMemo(
    () => (sentencePickerOpen ? splitHighlightSentences(currentText) : []),
    [sentencePickerOpen, currentText],
  );

  const activeInlineEntries = useMemo(
    () =>
      extractInlineImageEntries(currentText).filter(
        (entry) => entry.src.startsWith('joka-img://') && Boolean(inlineImageUrls[entry.src]),
      ),
    [currentText, inlineImageUrls],
  );

  const applyTextareaEdit = (
    nextText: string,
    selStart: number,
    selEnd: number = selStart,
  ) => {
    commitText(nextText);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const insertAtCursor = (snippet: string, surroundWithBlankLines = false) => {
    const el = textareaRef.current;
    const text = currentText;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    if (surroundWithBlankLines) {
      const before = text.slice(0, start).trimEnd();
      const after = text.slice(end).trimStart();
      const parts = [before, snippet, after].filter(Boolean);
      const nextText = parts.join('\n\n');
      const cursor = before ? before.length + 2 + snippet.length : snippet.length;
      applyTextareaEdit(nextText, cursor);
      return;
    }
    const nextText = text.slice(0, start) + snippet + text.slice(end);
    applyTextareaEdit(nextText, start + snippet.length);
  };

  const wrapSelection = (marker: string, emptyHint: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const text = currentText;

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
    applyTextareaEdit(nextText, start, start + replacement.length);
  };

  const getSelectedLineRange = () => {
    const el = textareaRef.current;
    const text = currentText;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? start;
    const blockStart = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const endAnchor = end > start && text[end - 1] === '\n' ? end - 1 : end;
    const nextNl = text.indexOf('\n', endAnchor);
    const blockEnd = nextNl === -1 ? text.length : nextNl;
    return { text, blockStart, blockEnd };
  };

  const toggleLinePrefix = (prefix: string) => {
    const { text, blockStart, blockEnd } = getSelectedLineRange();
    const lines = text.slice(blockStart, blockEnd).split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allHavePrefix =
      nonEmpty.length > 0 && nonEmpty.every((l) => l.trimStart().startsWith(prefix));

    const updated = lines
      .map((line) => {
        if (!line.trim()) return line;
        const indent = line.match(/^[ \t]*/)?.[0] ?? '';
        const body = line.slice(indent.length);
        if (allHavePrefix) {
          return indent + (body.startsWith(prefix) ? body.slice(prefix.length) : body);
        }
        return `${indent}${prefix}${body.replace(STRIP_LINE_PREFIX_RE, '')}`;
      })
      .join('\n');

    const nextText = text.slice(0, blockStart) + updated + text.slice(blockEnd);
    applyTextareaEdit(nextText, blockStart, blockStart + updated.length);
  };

  const toggleOrderedList = () => {
    const { text, blockStart, blockEnd } = getSelectedLineRange();
    const lines = text.slice(blockStart, blockEnd).split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allOrdered =
      nonEmpty.length > 0 &&
      nonEmpty.every((l) => /^\d{1,3}(?:[.)）]\s+|、\s*)/.test(l.trimStart()));

    let num = 1;
    const updated = lines
      .map((line) => {
        if (!line.trim()) return line;
        const indent = line.match(/^[ \t]*/)?.[0] ?? '';
        const body = line.slice(indent.length);
        if (allOrdered) {
          return indent + body.replace(/^\d{1,3}(?:[.)）]\s+|、\s*)/, '');
        }
        const cleaned = body.replace(STRIP_LINE_PREFIX_RE, '');
        return `${indent}${num++}. ${cleaned}`;
      })
      .join('\n');

    const nextText = text.slice(0, blockStart) + updated + text.slice(blockEnd);
    applyTextareaEdit(nextText, blockStart, blockStart + updated.length);
  };

  const insertSlideBreak = () => {
    insertAtCursor('===', true);
  };

  const insertCalloutBlock = () => {
    insertAtCursor('> [!TIP] 灵感提示\n> 在这里写下你的核心洞察', true);
  };

  const insertCodeBlock = () => {
    insertAtCursor('```ts\nconst clarity = "less, but better";\n```', true);
  };

  const insertDiagramBlock = () => {
    insertAtCursor(
      '```mermaid\nflowchart LR\n  A([灵感捕获]) --> B[AI 提炼]\n  B --> C{视觉排版}\n  C -->|单图| D[高清导出]\n  C -->|长文| E[零断行切片]\n```',
      true,
    );
  };

  const insertTableBlock = () => {
    insertAtCursor(
      '| 维度 | 方案 A | 方案 B |\n| :--- | :---: | ---: |\n| 体验 | 极简清晰 | 参数丰富 |\n| 效率 | 1 秒出图 | 3 分钟调校 |',
      true,
    );
  };

  const insertBadgeToken = () => {
    insertAtCursor(' ::badge[干货|purple] ', false);
  };

  const handleWrapRedact = () => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    if (start === end) {
      insertAtCursor('||#敏感信息||', false);
      onNotify('已插入隐私打码占位，支持 ||#骨架|| / ||@安全锁|| / ||~撕纸|| / ||*马赛克||');
      return;
    }
    const text = currentText;
    const selected = text.slice(start, end);
    const wrapped = `||#${selected}||`;
    applyTextareaEdit(text.slice(0, start) + wrapped + text.slice(end), start, start + wrapped.length);
  };

  const handleAutoRedact = () => {
    const res = autoRedactSensitiveText(currentText);
    if (res.count === 0) {
      onNotify('未检测到手机号、邮箱、密钥或金额等常见敏感信息');
      return;
    }
    commitText(res.text);
    onNotify(`已离线脱敏 ${res.count} 处敏感信息（底层绝不绘制明文）`);
  };

  const handleInsertInlineImageFile = async (file: File) => {
    const ref = await onRegisterInlineImageFile(file);
    if (!ref) return;
    const cleanName = file.name
      ? file.name.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '').trim()
      : '';
    const alt = cleanName && !/^(image|screenshot|img)/i.test(cleanName) ? cleanName : '';
    insertAtCursor(`![${alt}](${ref})`, true);
    onNotify(
      editingSingleSlide
        ? `已插入图片到第 ${slideIndex + 1} 张卡片正文`
        : '已插入图片到卡片正文参与排版',
    );
  };

  const handleChangeInlineImageLayout = (ref: string, nextLayout: InlineImageLayout) => {
    const nextTarget = formatInlineImageSource(ref, nextLayout);
    const nextText = currentText
      .split('\n')
      .map((line) => {
        const m = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (!m?.[2]) return line;
        const parsed = parseInlineImageSource(m[2]);
        if (parsed.src !== ref) return line;
        return `![${m[1] ?? ''}](${nextTarget})`;
      })
      .join('\n');
    commitText(nextText);
  };

  const handleRemoveInlineImageFromText = (ref: string) => {
    const nextText = currentText
      .split('\n')
      .filter((line) => {
        const m = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (!m?.[2]) return true;
        return parseInlineImageSource(m[2]).src !== ref;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    commitText(nextText);
    onRemoveInlineImage(ref);
    onNotify('已从卡片移除该插图');
  };

  const handlePromoteInlineImage = async (ref: string) => {
    await onPromoteInlineImageToPhoto(ref);
    const nextText = currentText
      .split('\n')
      .filter((line) => {
        const m = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (!m?.[2]) return true;
        return parseInlineImageSource(m[2]).src !== ref;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    commitText(nextText);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;

    // Tab / Shift+Tab: indent or outdent lines for nested Markdown lists
    if (e.key === 'Tab') {
      e.preventDefault();
      const { text, blockStart, blockEnd } = getSelectedLineRange();
      const lines = text.slice(blockStart, blockEnd).split('\n');
      const updated = lines
        .map((line) => {
          if (e.shiftKey) {
            if (line.startsWith('  ')) return line.slice(2);
            if (line.startsWith('\t') || line.startsWith(' ')) return line.slice(1);
            return line;
          }
          return `  ${line}`;
        })
        .join('\n');
      const nextText = text.slice(0, blockStart) + updated + text.slice(blockEnd);
      if (lines.length === 1 && !e.shiftKey) {
        const cur = (e.currentTarget.selectionStart ?? 0) + 2;
        applyTextareaEdit(nextText, cur);
      } else {
        applyTextareaEdit(nextText, blockStart, blockStart + updated.length);
      }
      return;
    }

    // Smart Enter: auto-continue list markers (-, *, 1., - [ ]) or exit empty list item
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const el = e.currentTarget;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? start;
      if (start !== end) return;

      const text = currentText;
      const lineStart = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineBeforeCursor = text.slice(lineStart, start);

      const taskMatch = lineBeforeCursor.match(/^([ \t]*)([-*+])\s+\[([ xX])\]\s+(.*)$/);
      if (taskMatch) {
        e.preventDefault();
        const [, indent, bullet, , content] = taskMatch;
        if (!content?.trim()) {
          const nextText = text.slice(0, lineStart) + text.slice(start);
          applyTextareaEdit(nextText, lineStart);
        } else {
          const insert = `\n${indent}${bullet} [ ] `;
          const nextText = text.slice(0, start) + insert + text.slice(end);
          applyTextareaEdit(nextText, start + insert.length);
        }
        return;
      }

      const orderedMatch = lineBeforeCursor.match(/^([ \t]*)(\d{1,3})([.)）]\s+|、\s*)(.*)$/);
      if (orderedMatch) {
        e.preventDefault();
        const [, indent, numStr, sep, content] = orderedMatch;
        if (!content?.trim()) {
          const nextText = text.slice(0, lineStart) + text.slice(start);
          applyTextareaEdit(nextText, lineStart);
        } else {
          const nextNum = parseInt(numStr!, 10) + 1;
          const insert = `\n${indent}${nextNum}${sep}`;
          const nextText = text.slice(0, start) + insert + text.slice(end);
          applyTextareaEdit(nextText, start + insert.length);
        }
        return;
      }

      const unorderedMatch = lineBeforeCursor.match(/^([ \t]*)([-*+•])\s+(.*)$/);
      if (unorderedMatch) {
        e.preventDefault();
        const [, indent, bullet, content] = unorderedMatch;
        if (!content?.trim()) {
          const nextText = text.slice(0, lineStart) + text.slice(start);
          applyTextareaEdit(nextText, lineStart);
        } else {
          const insert = `\n${indent}${bullet} `;
          const nextText = text.slice(0, start) + insert + text.slice(end);
          applyTextareaEdit(nextText, start + insert.length);
        }
      }
    }
  };

  const handleTextareaPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const dt = e.clipboardData;
    if (!dt) return;

    // 1. Direct image paste inside editor → insert as inline card image at cursor
    const imgItem = [...dt.items].find((it) => it.type.startsWith('image/'));
    const imgFile = imgItem?.getAsFile();
    const plain = dt.getData('text/plain');
    const html = dt.getData('text/html');

    if (imgFile && !plain.trim()) {
      e.preventDefault();
      void handleInsertInlineImageFile(imgFile);
      return;
    }

    // 2. Rich HTML paste (e.g. copied formatted article/list from browser/Notes)
    if (html && plain) {
      const rich = htmlToMarkdownResult(html);
      if (rich.hasRichFormatting && rich.images.length === 0) {
        const preferred = selectPreferredCapturedText(plain, rich);
        if (preferred && preferred !== plain.trim()) {
          e.preventDefault();
          insertAtCursor(preferred, false);
        }
      }
    }
  };

  const handlePasteText = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        onNotify('剪贴板里还没有文字');
        return;
      }
      commitText(clip.replace(/\r\n?/g, '\n').trim());
      onNotify(
        editingSingleSlide
          ? `已粘贴到第 ${slideIndex + 1} 张卡片并保留原始换行`
          : '已粘贴剪贴板文字并保留原始换行',
      );
    } catch {
      onNotify('请直接在输入框按 Cmd/Ctrl + V 粘贴文字或图片');
      textareaRef.current?.focus();
    }
  };

  const handleClearText = () => {
    commitText('');
    textareaRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="shrink-0 whitespace-nowrap text-[12px] font-semibold text-[#181426]">
            正文内容
          </label>
          <div className="flex shrink-0 items-center gap-1">
            {onTriggerAreaOCR && (
              <button
                type="button"
                onClick={onTriggerAreaOCR}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:bg-[#F5F0FF] hover:text-[#6D28D9]"
              >
                <ScanText size={11} className="shrink-0" />
                <span>截屏OCR</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPolishText(editingSingleSlide)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2 py-1 text-[11px] font-medium text-[#6D28D9] transition hover:bg-[#EDE9FE]"
            >
              <PenLine size={11} className="shrink-0" />
              <span>润色</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePasteText()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
            >
              <ClipboardPaste size={11} className="shrink-0" />
              <span>粘贴</span>
            </button>
            <button
              type="button"
              onClick={handleClearText}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#8C85A3] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
            >
              <Eraser size={11} className="shrink-0" />
              <span>清空</span>
            </button>
          </div>
        </div>

        {isMultiSlide && onEditSlideText && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2F0F9] p-1">
            <button
              type="button"
              onClick={() => setEditScope('slide')}
              className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                editScope === 'slide'
                  ? 'bg-white text-[#6D28D9] shadow-2xs ring-1 ring-[#DDD6FE]'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              仅编辑第 {slideIndex + 1} / {slideTotal} 张
            </button>
            <button
              type="button"
              onClick={() => setEditScope('all')}
              className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                editScope === 'all'
                  ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#E6E3F0]'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              全部 {slideTotal} 张原文 (===)
            </button>
          </div>
        )}

        <ContentAiBar
          draftHistory={draftHistory}
          onOpenAiStudio={onOpenAiStudio}
          onRestoreDraft={onRestoreDraft}
          onDeleteDraft={onDeleteDraft}
        />

        <input
          ref={inlineImgInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleInsertInlineImageFile(file);
          }}
        />

        <div className="space-y-1.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-1.5">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => toggleLinePrefix('# ')}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <Heading1 size={11} className="shrink-0" />
              <span>标题</span>
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('**', '请先选中需要加粗的词句')}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <Bold size={11} className="shrink-0" />
              <span>加粗</span>
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('==', '请先选中需要荧光高亮的词句')}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg bg-[#F4F0FF] px-1.5 py-1 text-[11px] font-semibold text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EAE2FF]"
            >
              <Highlighter size={11} className="shrink-0" />
              <span>高亮</span>
            </button>
            <button
              type="button"
              onClick={() => toggleLinePrefix('- ')}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <List size={11} className="shrink-0" />
              <span>列点</span>
            </button>
            <button
              type="button"
              onClick={toggleOrderedList}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <ListOrdered size={11} className="shrink-0" />
              <span>序号</span>
            </button>
            <button
              type="button"
              onClick={() => inlineImgInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-white hover:shadow-2xs"
            >
              <ImagePlus size={11} className="shrink-0" />
              <span>插图</span>
            </button>
            <button
              type="button"
              onClick={() => setMoreSyntaxOpen((v) => !v)}
              className="ml-auto inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#57506E] hover:bg-white hover:text-[#181426]"
            >
              <span>更多</span>
              <ChevronDown
                size={11}
                className={`shrink-0 transition-transform ${moreSyntaxOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {moreSyntaxOpen && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E3F0] pt-1.5">
              <button
                type="button"
                onClick={() => toggleLinePrefix('- [ ] ')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <ListChecks size={12} />
                <span>待办清单</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLinePrefix('> ')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Quote size={12} />
                <span>引用</span>
              </button>
              <button
                type="button"
                onClick={() => setSentencePickerOpen((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium ring-1 transition ${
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
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Languages size={12} />
                <span>双语原文 (::)</span>
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('`', '请先选中需要标为代码的词句')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Code size={12} />
                <span>行内代码</span>
              </button>
              <button
                type="button"
                onClick={insertCodeBlock}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Code2 size={12} />
                <span>代码块</span>
              </button>
              <button
                type="button"
                onClick={insertDiagramBlock}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <GitBranch size={12} />
                <span>流程图</span>
              </button>
              <button
                type="button"
                onClick={insertTableBlock}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Table2 size={12} />
                <span>表格</span>
              </button>
              <button
                type="button"
                onClick={handleWrapRedact}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <EyeOff size={12} />
                <span>隐私打码</span>
              </button>
              <button
                type="button"
                onClick={handleAutoRedact}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#6D28D9] ring-1 ring-[#DDD6FE] hover:bg-[#F5F0FF]"
              >
                <Shield size={12} />
                <span>一键脱敏</span>
              </button>
              <button
                type="button"
                onClick={insertBadgeToken}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Tag size={12} />
                <span>贴纸徽章</span>
              </button>
              <button
                type="button"
                onClick={insertCalloutBlock}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
              >
                <Lightbulb size={12} />
                <span>提示卡片</span>
              </button>
              <button
                type="button"
                onClick={insertSlideBreak}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] hover:bg-[#F9F8FD]"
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
                onClick={() => onAutoHighlight(editingSingleSlide)}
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
                  onClick={() => commitText(toggleSentenceHighlight(currentText, idx))}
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
            value={currentText}
            onChange={(e) => commitText(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            onPaste={handleTextareaPaste}
            placeholder="输入或粘贴文字与图片：支持保留单换行、1. 序号、- 列点、- [ ] 待办、Tab 缩进嵌套、Cmd+V 粘贴正文插图…"
            className={`w-full resize-y rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none transition focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/12 ${
              editorExpanded ? 'min-h-[340px]' : 'min-h-[180px]'
            }`}
          />
          <div className="flex items-center justify-between px-0.5 text-[10.5px] text-[#8C85A3]">
            <span>Tab 缩进嵌套 · Cmd+V 可粘贴正文插图</span>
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

        {activeInlineEntries.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#57506E]">
              <span>正文内嵌插图（{activeInlineEntries.length}）</span>
              <span className="text-[10px] text-[#8C85A3]">相邻两张选「双列」自动并排</span>
            </div>
            <div className="space-y-1.5">
              {activeInlineEntries.map((entry, idx) => (
                <div
                  key={entry.src}
                  className="space-y-1.5 rounded-lg border border-[#E6E3F0] bg-white p-1.5"
                >
                  <div className="flex items-center gap-2">
                    <img
                      src={inlineImageUrls[entry.src]}
                      alt={`正文插图 ${idx + 1}`}
                      className="h-9 w-12 shrink-0 rounded-md border border-[#ECE9F5] object-cover"
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-[#181426]">
                      {entry.alt || `插图 #${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePromoteInlineImage(entry.src)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6E3F0] bg-[#F7F6FC] px-2 py-1 text-[10.5px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:text-[#6D28D9]"
                    >
                      <ArrowUpToLine size={10} />
                      <span>设为顶图</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`移除插图 ${idx + 1}`}
                      onClick={() => handleRemoveInlineImageFromText(entry.src)}
                      className="rounded-md p-1 text-[#8C85A3] transition hover:bg-[#F7F6FC] hover:text-rose-600"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {INLINE_IMAGE_LAYOUTS.map((mode) => {
                      const active = entry.layout === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => handleChangeInlineImageLayout(entry.src, mode.id)}
                          className={`rounded-md border py-0.5 text-[10px] font-medium transition ${
                            active
                              ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                              : 'border-[#E6E3F0] bg-[#FAF9FE] text-[#57506E] hover:bg-white'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <AuthorPanel
        input={input}
        typography={activeSlideTypography ?? prefs.typography}
        author={prefs.author}
        qrCode={prefs.qrCode}
        slideIndex={slideIndex}
        slideTotal={slideTotal}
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
        onChangePhotoAspectRatio={onChangePhotoAspectRatio}
        onChangePhotoFilter={onChangePhotoFilter}
        onSyncPhotoToAllSlides={onSyncPhotoToAllSlides}
        onExtractPaletteFromPhoto={onExtractPaletteFromPhoto}
        onExtractSilkFromPhoto={onExtractSilkFromPhoto}
        onTriggerAreaScreenshot={onTriggerAreaScreenshot}
        onUploadAvatar={onUploadAvatar}
        onClearAvatar={onClearAvatar}
        onUploadQrImage={onUploadQrImage}
        onClearQrImage={onClearQrImage}
      />
    </div>
  );
}
