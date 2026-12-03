/**
 * [INPUT]: depends on vitest and ../src/lib/aiPrompts
 * [OUTPUT]: unit tests for Xiaohongshu AI prompt generation, custom slide count bounds/suggestions, split/join helpers, single-slide prompts, and Markdown sanitization
 * [POS]: Vitest suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_SLIDE_COUNT,
  MIN_SLIDE_COUNT,
  buildAiPrompt,
  buildSingleSlidePrompt,
  clampSlideCount,
  countSlideChars,
  joinSlideBlocks,
  previewSlideBlocks,
  sanitizeAiMarkdown,
  sanitizeSingleSlideMarkdown,
  splitSlideBlock,
  suggestSlideCount,
} from '../src/lib/aiPrompts';

describe('aiPrompts', () => {
  it('strips accidental markdown code fences and normalizes === breaks', () => {
    const raw =
      '```markdown\n# 标题\n\n第一页正文\n=====\n## 第二页\n\n==重点一句==\n```';
    const cleaned = sanitizeAiMarkdown(raw);
    expect(cleaned).not.toContain('```');
    expect(cleaned).toContain('\n\n===\n\n');
    const blocks = previewSlideBlocks(cleaned);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain('# 标题');
    expect(blocks[1]).toContain('## 第二页');
  });

  it('clamps custom slide counts within MIN..MAX and handles invalid numbers', () => {
    expect(clampSlideCount(1)).toBe(MIN_SLIDE_COUNT);
    expect(clampSlideCount(0)).toBe(MIN_SLIDE_COUNT);
    expect(clampSlideCount(2)).toBe(2);
    expect(clampSlideCount(12.4)).toBe(12);
    expect(clampSlideCount(25)).toBe(MAX_SLIDE_COUNT);
    expect(clampSlideCount(Number.NaN)).toBe(6);
  });

  it('estimates suggested slide count and counts visible characters cleanly', () => {
    expect(countSlideChars('# **重点** ==标题==\n> 引用 - 列表')).toBe(8);
    expect(suggestSlideCount('一段简短笔记，不到一百字。')).toBe(4);
    const longArticle = '这是一段很有信息密度的中文长文观点。'.repeat(40);
    const suggested = suggestSlideCount(longArticle);
    expect(suggested).toBeGreaterThanOrEqual(6);
    expect(suggested).toBeLessThanOrEqual(12);
  });

  it('round-trips slide blocks via joinSlideBlocks and previewSlideBlocks', () => {
    const blocks = ['# 封面标题\n副标题', '## 第一点\n内容一', '## 总结\n互动问题'];
    const md = joinSlideBlocks(blocks);
    expect(previewSlideBlocks(md)).toEqual(blocks);
    expect(joinSlideBlocks(['  第一张  ', '', '  第二张  '])).toBe(
      '第一张\n\n===\n\n第二张',
    );
  });

  it('splits slide blocks by cursor, paragraphs, lines, or sentences', () => {
    expect(splitSlideBlock('第一段内容\n\n第二段内容')).toEqual([
      '第一段内容',
      '第二段内容',
    ]);
    expect(splitSlideBlock('第一行要点\n第二行要点')).toEqual([
      '第一行要点',
      '第二行要点',
    ]);
    expect(splitSlideBlock('前半部分内容需要拆分。后半部分继续补充细节。', 11)).toEqual([
      '前半部分内容需要拆分。',
      '后半部分继续补充细节。',
    ]);
    const singleLongLine =
      '这是第一句核心观点表达。这是第二句具体案例展开说明。这是第三句最终落地动作建议。';
    const bySentence = splitSlideBlock(singleLongLine);
    expect(bySentence).not.toBeNull();
    expect(bySentence![0].length).toBeGreaterThan(0);
    expect(bySentence![1].length).toBeGreaterThan(0);
    expect(splitSlideBlock('太短了')).toBeNull();
  });

  it('builds structured prompts for custom slide counts and extra instructions', () => {
    const minDeck = buildAiPrompt({
      mode: 'writeXhs',
      topicOrText: '两页极简海报测试',
      slideCount: 2,
      tone: 'minimal',
      extraInstruction: '面向独立开发者',
    });
    expect(minDeck.user).toContain('2 张');
    expect(minDeck.user).toContain('1 张封面 + 1 张正文收束页');
    expect(minDeck.user).toContain('额外补充要求：面向独立开发者');

    const bigDeck = buildAiPrompt({
      mode: 'splitXhs',
      topicOrText: '长文内容',
      slideCount: 15,
      tone: 'editorial',
    });
    expect(bigDeck.user).toContain('15 张');
    expect(bigDeck.maxTokens).toBeGreaterThan(6000);

    const c = buildAiPrompt({
      mode: 'xhsCaption',
      topicOrText: '# 标题\n正文',
      slideCount: 5,
      tone: 'xiaohongshu',
    });
    expect(c.system).toContain('3个备选标题');
    expect(c.system).toContain('推荐标签');
  });

  it('builds single-slide rewrite prompts and sanitizes stray slide breaks', () => {
    const p = buildSingleSlidePrompt({
      action: 'custom',
      slideText: '## 为什么产品要克制\n功能越少越好',
      slideIndex: 0,
      totalSlides: 5,
      deckOutline: '1. 封面\n2. 正文',
      tone: 'editorial',
      customInstruction: '改成反问句开头',
    });
    expect(p.user).toContain('封面（第 1/5 张）');
    expect(p.user).toContain('改成反问句开头');
    expect(p.system).toContain('严禁输出 `===` 分页符');

    const cleaned = sanitizeSingleSlideMarkdown(
      '```markdown\n## 新标题\n==核心金句==\n===\n```',
    );
    expect(cleaned).toBe('## 新标题\n==核心金句==');
  });
});
