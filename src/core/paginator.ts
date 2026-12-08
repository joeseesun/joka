/**
 * [INPUT]: depends on PosterRatioId and PosterSlide from ./types
 * [OUTPUT]: exports splitTextIntoSlides for manual === and ratio-aware carousel auto-pagination
 * [POS]: pure multi-slide carousel paginator inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterRatioId, PosterSlide } from './types';

const RATIO_CHAR_BUDGET: Record<PosterRatioId, number> = {
  '16:9': 120,
  '1:1': 155,
  '4:5': 185,
  '3:4': 200,
  auto: 200,
  custom: 190,
};

function visibleLength(text: string): number {
  return [...text.replace(/[#>*=\-:\s]/g, '')].length;
}

function isHeadingLine(block: string): boolean {
  return /^#{1,6}\s+/.test(block.trim());
}

function splitLongParagraph(para: string, budget: number): string[] {
  if (visibleLength(para) <= budget * 1.15) return [para];
  const sentences = para
    .split(/(?<=[。！？!?；;])\s*|(?<=\.)\s+(?=[A-Z\u4e00-\u9fff])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) return [para];

  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    const candidate = current ? `${current} ${s}` : s;
    if (current && visibleLength(candidate) > budget) {
      chunks.push(current);
      current = s;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function extractRawBlocks(rawText: string, budget: number): string[] {
  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const blocks: string[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    const joined = paraLines.join('\n').trim();
    if (joined) {
      blocks.push(...splitLongParagraph(joined, budget));
    }
    paraLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushPara();
      continue;
    }
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      flushPara();
      const fenceChar = trimmed[0]!;
      const fenceLen = trimmed.match(/^(`{3,}|~{3,})/)![1]!.length;
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      const fenceLines = [trimmed];
      while (i + 1 < lines.length) {
        i += 1;
        fenceLines.push(lines[i]!);
        if (closeRe.test(lines[i]!.trim())) break;
      }
      blocks.push(fenceLines.join('\n'));
      continue;
    }
    if (
      /^#{1,6}\s+/.test(trimmed) ||
      /^>\s?/.test(trimmed) ||
      /^::\s+/.test(trimmed) ||
      /^(?:[-*+]|•|▪|◦)\s+\[[ xX]\]\s+/.test(trimmed) ||
      /^(?:[-*+·]\s+|[•▪◦]\s*)/.test(trimmed) ||
      /^\d{1,3}(?:[.)）]\s+|、\s*)/.test(trimmed) ||
      /^!\[[^\]]*\]\([^)\s]+\)$/.test(trimmed) ||
      /^([-*_])\1{2,}$/.test(trimmed)
    ) {
      flushPara();
      const leading = rawLine.match(/^[ \t]+/)?.[0] ?? '';
      blocks.push(leading ? `${leading.replace(/\t/g, '  ')}${trimmed}` : trimmed);
    } else {
      paraLines.push(trimmed);
    }
  }
  flushPara();
  return blocks;
}

export function splitTextIntoSlides(
  rawText: string,
  ratioId: PosterRatioId,
  carouselMode: boolean,
): PosterSlide[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [{ index: 0, total: 1, text: rawText, isCover: false }];
  }

  // Manual `===` slide break always splits regardless of carouselMode (preserving intentionally blank visual slides)
  if (/^\s*={3,}\s*$/m.test(rawText)) {
    const chunks = rawText
      .replace(/\r\n?/g, '\n')
      .split(/^\s*={3,}\s*$/m)
      .map((c) => c.trim());
    if (chunks.length > 1) {
      return chunks.map((text, idx) => ({
        index: idx,
        total: chunks.length,
        text,
        isCover: idx === 0 && /^#\s+/.test(text),
      }));
    }
  }

  if (!carouselMode || ratioId === 'auto') {
    return [{ index: 0, total: 1, text: rawText, isCover: false }];
  }

  const budget = RATIO_CHAR_BUDGET[ratioId] ?? 200;
  if (visibleLength(trimmed) <= budget) {
    return [{ index: 0, total: 1, text: rawText, isCover: false }];
  }

  const blocks = extractRawBlocks(trimmed, budget);
  if (blocks.length <= 1) {
    return [{ index: 0, total: 1, text: rawText, isCover: false }];
  }

  const slides: { text: string; isCover: boolean }[] = [];
  let cursor = 0;

  // Optional Cover Slide if opening with H1 and followed by more content
  if (/^#\s+/.test(blocks[0]!) && blocks.length >= 2) {
    const coverParts = [blocks[0]!];
    cursor = 1;
    const next = blocks[1];
    if (
      next &&
      !isHeadingLine(next) &&
      visibleLength(next) <= 48 &&
      blocks.length >= 3
    ) {
      coverParts.push(next);
      cursor = 2;
    }
    slides.push({ text: coverParts.join('\n\n'), isCover: true });
  }

  let currentBlocks: string[] = [];
  let currentLen = 0;

  const flushSlide = () => {
    if (currentBlocks.length === 0) return;
    slides.push({ text: currentBlocks.join('\n\n'), isCover: false });
    currentBlocks = [];
    currentLen = 0;
  };

  for (let i = cursor; i < blocks.length; i++) {
    const blk = blocks[i]!;
    const blkLen = visibleLength(blk);

    // Prevent orphaning a heading at the bottom of a slide
    if (isHeadingLine(blk) && i + 1 < blocks.length) {
      const nextLen = visibleLength(blocks[i + 1]!);
      if (currentBlocks.length > 0 && currentLen + blkLen + nextLen > budget) {
        flushSlide();
      }
    } else if (currentBlocks.length > 0 && currentLen + blkLen > budget) {
      flushSlide();
    }

    currentBlocks.push(blk);
    currentLen += blkLen;
  }
  flushSlide();

  if (slides.length <= 1) {
    return [{ index: 0, total: 1, text: rawText, isCover: false }];
  }

  return slides.map((s, idx) => ({
    index: idx,
    total: slides.length,
    text: s.text,
    isCover: s.isCover,
  }));
}

/** 将多张卡片正文合并为手写 `===` 分隔的长文，保留纯视觉空页避免删字时误删卡片与偏移页码。 */
export function serializeSlidesToText(slides: { text: string }[]): string {
  if (slides.length <= 1) return slides[0]?.text ?? '';
  return slides.map((s) => s.text.trim()).join('\n\n===\n\n');
}

/** 更新指定页的正文并返回新的完整 Markdown 文本。单页保留首尾换行与空格，避免输入法回车被吞。 */
export function updateSlideText(
  slides: PosterSlide[],
  slideIndex: number,
  nextSlideText: string,
): string {
  if (slides.length <= 1) {
    return nextSlideText;
  }
  const next = slides.map((s, i) => (i === slideIndex ? { ...s, text: nextSlideText } : s));
  return serializeSlidesToText(next);
}

/** 删除指定页（至少保留 1 页），并返回新文本及建议的选中页码与重排后的字体覆盖映射。 */
export function deleteSlideAt(
  slides: PosterSlide[],
  deleteIndex: number,
  fontOverrides?: Record<number, string>,
): { text: string; nextIndex: number; fontOverrides: Record<number, string> } {
  if (slides.length <= 1) {
    return {
      text: serializeSlidesToText(slides),
      nextIndex: 0,
      fontOverrides: { ...(fontOverrides ?? {}) },
    };
  }
  const remaining = slides.filter((_, i) => i !== deleteIndex);
  const nextOverrides: Record<number, string> = {};
  if (fontOverrides) {
    for (const [rawKey, val] of Object.entries(fontOverrides)) {
      const idx = Number(rawKey);
      if (!Number.isInteger(idx) || idx < 0 || idx === deleteIndex || !val) continue;
      nextOverrides[idx > deleteIndex ? idx - 1 : idx] = val;
    }
  }
  return {
    text: serializeSlidesToText(remaining),
    nextIndex: Math.min(deleteIndex, remaining.length - 1),
    fontOverrides: nextOverrides,
  };
}

/** 移动卡片顺序（`delta: -1 | 1`）并同步平移单页字体覆盖。 */
export function moveSlide(
  slides: PosterSlide[],
  fromIndex: number,
  toIndex: number,
  fontOverrides?: Record<number, string>,
): { text: string; nextIndex: number; fontOverrides: Record<number, string> } {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length
  ) {
    return {
      text: serializeSlidesToText(slides),
      nextIndex: fromIndex,
      fontOverrides: { ...(fontOverrides ?? {}) },
    };
  }
  const next = [...slides];
  const [moved] = next.splice(fromIndex, 1);
  if (moved) next.splice(toIndex, 0, moved);

  const fontByOldIndex = slides.map((_, idx) => fontOverrides?.[idx]);
  const [movedFont] = fontByOldIndex.splice(fromIndex, 1);
  fontByOldIndex.splice(toIndex, 0, movedFont);
  const nextOverrides: Record<number, string> = {};
  fontByOldIndex.forEach((fontId, idx) => {
    if (fontId) nextOverrides[idx] = fontId;
  });

  return {
    text: serializeSlidesToText(next),
    nextIndex: toIndex,
    fontOverrides: nextOverrides,
  };
}

/** 在末尾追加一张空白/引导卡片并返回新文本及末页索引。 */
export function appendNewSlide(
  slides: PosterSlide[],
  templateText = '# 新卡片\n\n写下一句核心洞察…',
): { text: string; nextIndex: number } {
  const next = [...slides, { text: templateText }];
  return {
    text: serializeSlidesToText(next),
    nextIndex: next.length - 1,
  };
}
