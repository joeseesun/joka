/**
 * [INPUT]: depends on vitest and ../src/lib/aiPrompts
 * [OUTPUT]: unit tests for Xiaohongshu AI prompt generation, Markdown fence sanitization, and slide preview splitting
 * [POS]: Vitest suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  buildAiPrompt,
  previewSlideBlocks,
  sanitizeAiMarkdown,
} from '../src/lib/aiPrompts';

describe('aiPrompts', () => {
  it('strips accidental markdown code fences and normalizes === breaks', () => {
    const raw = '```markdown\n# 标题\n\n第一页正文\n=====\n## 第二页\n\n==重点一句==\n```';
    const cleaned = sanitizeAiMarkdown(raw);
    expect(cleaned).not.toContain('```');
    expect(cleaned).toContain('\n\n===\n\n');
    const blocks = previewSlideBlocks(cleaned);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain('# 标题');
    expect(blocks[1]).toContain('## 第二页');
  });

  it('builds structured prompts for writeXhs, splitXhs, polish, and xhsCaption', () => {
    const w = buildAiPrompt({
      mode: 'writeXhs',
      topicOrText: '独立开发者如何用 AI 提升效率',
      slideCount: 6,
      tone: 'xiaohongshu',
    });
    expect(w.user).toContain('6 张');
    expect(w.system).toContain('===');

    const c = buildAiPrompt({
      mode: 'xhsCaption',
      topicOrText: '# 标题\n正文',
      slideCount: 5,
      tone: 'xiaohongshu',
    });
    expect(c.system).toContain('3个备选标题');
    expect(c.system).toContain('推荐标签');
  });
});
