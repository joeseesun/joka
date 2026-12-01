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
};

function visibleLength(text: string): number {
  return [...text.replace(/[#>*=\-:\s]/g, '')].length;
}

function isHeadingLine(block: string): boolean {
  return /^#{1,3}\s+/.test(block.trim());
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

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      continue;
    }
    if (
      /^#{1,3}\s+/.test(trimmed) ||
      /^>\s?/.test(trimmed) ||
      /^::\s+/.test(trimmed) ||
      /^[-*•]\s+/.test(trimmed) ||
      /^\d{1,2}\.\s+/.test(trimmed) ||
      /^([-*_])\1{2,}$/.test(trimmed)
    ) {
      flushPara();
      blocks.push(trimmed);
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

  // Manual `===` slide break always splits regardless of carouselMode
  if (/^\s*={3,}\s*$/m.test(trimmed)) {
    const chunks = trimmed
      .split(/^\s*={3,}\s*$/m)
      .map((c) => c.trim())
      .filter(Boolean);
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
