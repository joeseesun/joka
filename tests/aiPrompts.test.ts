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
  buildContinueSlidePrompt,
  buildExpandFromOutlinePrompt,
  buildOutlinePrompt,
  buildSingleSlidePrompt,
  clampSlideCount,
  countSlideChars,
  joinSlideBlocks,
  parseOutlineItems,
  parseStreamingSlides,
  parseXhsCaptionSections,
  pickQuickAiMode,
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

  it('injects narrative structure preset guidance into buildAiPrompt', () => {
    const p = buildAiPrompt({
      mode: 'writeXhs',
      topicOrText: '为什么少即是多',
      slideCount: 6,
      tone: 'editorial',
      structure: 'contrarian',
    });
    expect(p.system).toContain('反常识洞察体');

    const autoP = buildAiPrompt({
      mode: 'writeXhs',
      topicOrText: '为什么少即是多',
      slideCount: 6,
      tone: 'editorial',
      structure: 'auto',
    });
    expect(autoP.system).not.toContain('反常识洞察体');
  });

  it('builds continue-next-slide prompt with deck outline and single-card constraint', () => {
    const p = buildContinueSlidePrompt({
      existingSlides: ['# 封面标题\n副标题', '## 第一步\n具体做法'],
      tone: 'xiaohongshu',
      extraInstruction: '举个真实职场案例',
    });
    expect(p.system).toContain('第 3 张');
    expect(p.system).toContain('严禁输出 `===` 分页符');
    expect(p.user).toContain('第 1 张：# 封面标题');
    expect(p.user).toContain('额外要求：举个真实职场案例');
  });

  it('parses structured Xiaohongshu titles, body, and #tags cleanly', () => {
    const raw = `1. 【3个备选标题】
- 为什么越记笔记，越难写出好文章？
- 停止当电子仓鼠！3 步建立输出型笔记
- 90% 的人都搞错了知识管理的顺序

2. 【笔记正文】
以前我也收藏了上千篇文章，却一篇都用不上。

后来我改成「以输出倒逼输入」，效率直接翻倍。
你平时怎么整理灵感的？评论区聊聊～

3. 【推荐标签】
#知识管理 #效率工具 #AI写作 #个人成长 #笔记方法`;

    const parsed = parseXhsCaptionSections(raw);
    expect(parsed.titles).toHaveLength(3);
    expect(parsed.titles[0]).toBe('为什么越记笔记，越难写出好文章？');
    expect(parsed.body).toContain('以前我也收藏了上千篇文章');
    expect(parsed.body).toContain('评论区聊聊');
    expect(parsed.tags).toEqual([
      '#知识管理',
      '#效率工具',
      '#AI写作',
      '#个人成长',
      '#笔记方法',
    ]);
  });

  it('builds outline & expand prompts and parses structured outline lines', () => {
    const op = buildOutlinePrompt({
      mode: 'writeXhs',
      topicOrText: '独立开发产品复盘',
      slideCount: 4,
      tone: 'editorial',
      structure: 'story',
    });
    expect(op.system).toContain('个人复盘故事体');
    expect(op.user).toContain('4 行编号大纲');

    const items = parseOutlineItems(`1. 为什么做了一堆功能没人用 | 封面抛出真实踩坑反差
2. **第一坑**：只埋头写代码不看首屏
3. 转折点 — 删掉一半按钮后转化率翻倍
4. 结尾：写给独立开发者的 1 条原则 | 收束互动问题`);
    expect(items).toHaveLength(4);
    expect(items[0]!.title).toBe('为什么做了一堆功能没人用');
    expect(items[0]!.summary).toBe('封面抛出真实踩坑反差');
    expect(items[1]!.title).toBe('第一坑');
    expect(items[2]!.title).toBe('转折点');

    const ep = buildExpandFromOutlinePrompt({
      mode: 'writeXhs',
      topicOrText: '独立开发产品复盘',
      outline: items,
      tone: 'editorial',
      structure: 'story',
    });
    expect(ep.user).toContain('已确认的 4 页大纲');
    expect(ep.user).toContain('[封面] 为什么做了一堆功能没人用');
    expect(ep.user).toContain('[结尾] 结尾');
  });

  it('parses partial in-flight Markdown streams into live slide chunks', () => {
    const partial = '```markdown\n# 封面标题\n副标题\n\n===\n\n## 第一页\n正在打字到一半';
    const chunks = parseStreamingSlides(partial);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toBe('# 封面标题\n副标题');
    expect(chunks[1]).toBe('## 第一页\n正在打字到一半');
  });

  it('picks writeXhs for short single-line topics and splitXhs for multi-line or long clipboard text', () => {
    expect(pickQuickAiMode('独立开发者如何做好冷启动')).toBe('writeXhs');
    expect(pickQuickAiMode('第一段观点\n第二段展开说明')).toBe('splitXhs');
    expect(
      pickQuickAiMode(
        '这是一段超过六十个字的剪贴板长文本内容，用来验证当用户复制了一整段文章或聊天记录时，快捷一键 AI 生卡会自动切换到拆长文多图模式而不是当成短标题处理。',
      ),
    ).toBe('splitXhs');
  });
});
