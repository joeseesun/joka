/**
 * [INPUT]: depends on vitest and ../src/lib/export naming helpers
 * [OUTPUT]: Vitest suite verifying local date formatting, content-first topic extraction, single-image naming, and Plan A + Style 2 folder/slide naming
 * [POS]: unit test suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  buildFolderExportPlan,
  buildSingleExportName,
  cleanTitleSegment,
  extractSlideSubtitle,
  extractTopicTitle,
  formatLocalDate,
  sanitizeFileName,
} from '../src/lib/export';

describe('export naming (Plan A + Style 2)', () => {
  it('formats local YYYY-MM-DD date instead of UTC day', () => {
    const localLateEvening = new Date(2026, 11, 2, 23, 45, 0);
    expect(formatLocalDate(localLateEvening)).toBe('2026-12-02');
  });

  it('prioritizes content Markdown headings over capture attribution like SubCast', () => {
    expect(
      extractTopicTitle({
        text: '# ① **全局体检**：大扫除用这句\n\n这里是正文详情。',
        attribution: 'SubCast',
      }),
    ).toBe('全局体检-大扫除用这句');

    expect(
      extractTopicTitle({
        text: '==做产品不是能用就行==。而是把每个细节打磨到位。',
        attribution: 'SubCast',
      }),
    ).toBe('做产品不是能用就行');

    expect(
      extractTopicTitle({
        text: '===',
        kicker: '读书笔记',
        attribution: 'SubCast',
      }),
    ).toBe('读书笔记');

    expect(
      extractTopicTitle({
        text: '',
        kicker: '',
        attribution: 'SubCast',
      }),
    ).toBe('SubCast');

    expect(extractTopicTitle({ text: '', kicker: '', attribution: '' })).toBe('Joka海报');
  });

  it('cleans links, ordinals, and illegal path characters', () => {
    expect(cleanTitleSegment('## [产品手记](https://example.com) / v2: 测试?', 18)).toBe(
      '产品手记 v2- 测试',
    );
    expect(extractSlideSubtitle('1. **信息架构**：核心检查点')).toBe('信息架构-核心检查点');
  });

  it('builds readable single-image filename with local date and slide awareness', () => {
    const date = new Date(2026, 11, 2, 20, 15, 0);
    const input = {
      text: '# 全局体检：大扫除用这句\n\n内容正文',
      attribution: 'SubCast',
    };
    expect(buildSingleExportName(input, 'png', date)).toBe(
      '全局体检-大扫除用这句-2026-12-02.png',
    );
    expect(
      buildSingleExportName(input, 'png', date, {
        index: 0,
        total: 3,
        text: '# 全局体检：大扫除用这句',
        isCover: true,
      }),
    ).toBe('全局体检-大扫除用这句-01-封面-2026-12-02.png');
    expect(
      buildSingleExportName(input, 'png', date, {
        index: 1,
        total: 3,
        text: '## 信息架构\n检查页面层级',
        isCover: false,
      }),
    ).toBe('全局体检-大扫除用这句-02-信息架构-2026-12-02.png');
    expect(
      buildSingleExportName(input, 'png', date, {
        index: 2,
        total: 3,
        text: '   ',
        isCover: false,
      }),
    ).toBe('全局体检-大扫除用这句-03-2026-12-02.png');
    expect(sanitizeFileName('///')).toBe('Joka海报');
  });

  it('builds Plan A folder name and Style 2 inner slide filenames', () => {
    const date = new Date(2026, 11, 2, 20, 15, 0);
    const plan = buildFolderExportPlan(
      {
        text: '# 全局体检：大扫除用这句\n\n---\n\n## 信息架构\n检查页面层级',
        attribution: 'SubCast',
      },
      [
        { text: '# 全局体检：大扫除用这句', isCover: true },
        { text: '## 信息架构\n检查页面层级', isCover: false },
        { text: '   ', isCover: false },
      ],
      'png',
      date,
    );

    expect(plan.folderName).toBe('全局体检-大扫除用这句-3张-2026-12-02');
    expect(plan.fileNames).toEqual([
      '01-封面-全局体检-大扫除用这句.png',
      '02-信息架构.png',
      '03.png',
    ]);
  });
});
