/**
 * [INPUT]: none (pure text and Markdown highlight segment analyzer)
 * [OUTPUT]: exports HighlightSentence, hasHighlightMarkers, splitHighlightSentences, toggleSentenceHighlight, autoHighlightGoldenSentence
 * [POS]: pure heuristic golden-sentence picker and 1-click sentence highlight helper inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export interface HighlightSentence {
  id: number;
  text: string;
  highlighted: boolean;
  start: number;
  end: number;
}

const HIGHLIGHT_RE = /==[^=\n]+?==/;

export function hasHighlightMarkers(text: string): boolean {
  return HIGHLIGHT_RE.test(text);
}

export function splitHighlightSentences(text: string): HighlightSentence[] {
  const sentences: HighlightSentence[] = [];
  const lineRegex = /[^\n]+/g;
  let lineMatch: RegExpExecArray | null;

  while ((lineMatch = lineRegex.exec(text)) !== null) {
    const line = lineMatch[0];
    const lineStart = lineMatch.index;
    const trimmed = line.trim();
    if (
      !trimmed ||
      /^#{1,3}\s+/.test(trimmed) ||
      /^([-*_=])\1{2,}$/.test(trimmed)
    ) {
      continue;
    }

    const prefixMatch = line.match(/^(\s*(?:>\s?|::\s+|[-*•]\s+|\d{1,2}\.\s+)?)/);
    const prefixLen = prefixMatch?.[1]?.length ?? 0;
    const bodyStart = lineStart + prefixLen;
    const body = line.slice(prefixLen);

    const segRegex = /[^。！？!?\n]+/g;
    let segMatch: RegExpExecArray | null;
    while ((segMatch = segRegex.exec(body)) !== null) {
      const rawSeg = segMatch[0];
      const leadingWs = rawSeg.match(/^\s*/)?.[0].length ?? 0;
      const trailingWs = rawSeg.match(/\s*$/)?.[0].length ?? 0;
      const cleanStart = bodyStart + segMatch.index + leadingWs;
      const cleanEnd = bodyStart + segMatch.index + rawSeg.length - trailingWs;
      if (cleanEnd <= cleanStart) continue;

      const slice = text.slice(cleanStart, cleanEnd);
      const isWholeWrapped =
        slice.startsWith('==') &&
        slice.endsWith('==') &&
        slice.length > 4 &&
        !slice.slice(2, -2).includes('==');
      const hasInner = HIGHLIGHT_RE.test(slice);
      const plain = slice.replace(/==/g, '').trim();
      if ([...plain].length < 2) continue;

      sentences.push({
        id: sentences.length,
        text: plain,
        highlighted: isWholeWrapped || hasInner,
        start: cleanStart,
        end: cleanEnd,
      });
    }
  }

  return sentences;
}

export function toggleSentenceHighlight(text: string, index: number): string {
  const list = splitHighlightSentences(text);
  const target = list[index];
  if (!target) return text;

  const replacement = target.highlighted ? target.text : `==${target.text}==`;
  return (
    text.slice(0, target.start) + replacement + text.slice(target.end)
  );
}

const QUOTABLE_WORDS_RE =
  /(不是|而是|真正|从来|所有|唯一|懂得|其实|往往|永远|本质|秩序|自由|时间|生活|设计|写作|思考|留白|意义|世界|人生|热爱|温柔)/;

function hasBalancedBold(seg: string): boolean {
  const matches = seg.match(/\*\*/g);
  return !matches || matches.length % 2 === 0;
}

export function autoHighlightGoldenSentence(text: string): string {
  if (!text.trim() || hasHighlightMarkers(text)) return text;

  const candidates: { start: number; end: number; score: number }[] = [];
  const sentences = splitHighlightSentences(text);

  for (const s of sentences) {
    const rawSlice = text.slice(s.start, s.end);
    const plain = rawSlice.replace(/\*\*/g, '');
    const len = [...plain].length;

    if (len >= 8 && len <= 44 && hasBalancedBold(rawSlice)) {
      let score = 18 - Math.abs(22 - len) * 0.4;
      if (QUOTABLE_WORDS_RE.test(plain)) score += 14;
      if (!rawSlice.includes('**')) score += 3;
      candidates.push({ start: s.start, end: s.end, score });
      continue;
    }

    // For longer sentences, score comma-separated clauses cleanly
    const clauseRe = /[^，,；;\n]+/g;
    let cm: RegExpExecArray | null;
    while ((cm = clauseRe.exec(rawSlice)) !== null) {
      const cRaw = cm[0];
      const lead = cRaw.match(/^\s*/)?.[0].length ?? 0;
      const trail = cRaw.match(/\s*$/)?.[0].length ?? 0;
      const cStart = s.start + cm.index + lead;
      const cEnd = s.start + cm.index + cRaw.length - trail;
      if (cEnd <= cStart) continue;
      const cSlice = text.slice(cStart, cEnd);
      if (!hasBalancedBold(cSlice)) continue;
      const cLen = [...cSlice.replace(/\*\*/g, '')].length;
      if (cLen < 8 || cLen > 40) continue;
      let score = 15 - Math.abs(20 - cLen) * 0.4;
      if (QUOTABLE_WORDS_RE.test(cSlice)) score += 12;
      candidates.push({ start: cStart, end: cEnd, score });
    }
  }

  if (candidates.length === 0) return text;
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0]!;
  return (
    text.slice(0, best.start) +
    `==${text.slice(best.start, best.end)}==` +
    text.slice(best.end)
  );
}
