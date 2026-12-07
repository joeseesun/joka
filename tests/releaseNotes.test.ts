/**
 * [INPUT]: depends on vitest and parseReleaseNotes/isNewerVersion/formatBytes from ../src/lib/releaseNotes
 * [OUTPUT]: unit tests for changelog Markdown parsing, semver comparison, and byte formatting
 * [POS]: Vitest suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  isNewerVersion,
  parseChangelogVersions,
  parseReleaseNotes,
} from '../src/lib/releaseNotes';

describe('releaseNotes', () => {
  it('parses headings, lead-bold bullets, and strips duplicate version header', () => {
    const md = [
      '## 0.6.0',
      '',
      '### 体验升级',
      '- **静默更新**：后台下载增量包并在退出时自动替换。',
      '- **程序坞模式**: 支持仅在开窗时显示 Dock 图标。',
      '- 修复若干排版边界情况。',
      '感谢每一位创作者的反馈。',
    ].join('\n');

    expect(parseReleaseNotes(md)).toEqual([
      { kind: 'heading', text: '体验升级' },
      {
        kind: 'bullet',
        lead: '静默更新',
        text: '后台下载增量包并在退出时自动替换。',
      },
      {
        kind: 'bullet',
        lead: '程序坞模式',
        text: '支持仅在开窗时显示 Dock 图标。',
      },
      { kind: 'bullet', text: '修复若干排版边界情况。' },
      { kind: 'paragraph', text: '感谢每一位创作者的反馈。' },
    ]);
  });

  it('compares semantic versions accurately', () => {
    expect(isNewerVersion('0.6.0', '0.5.0')).toBe(true);
    expect(isNewerVersion('v0.5.1', '0.5.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.9.9')).toBe(true);
    expect(isNewerVersion('0.5.0', '0.5.0')).toBe(false);
    expect(isNewerVersion('0.4.9', '0.5.0')).toBe(false);
    expect(isNewerVersion('', '0.5.0')).toBe(false);
    expect(isNewerVersion('0.5.0', 'invalid')).toBe(false);
  });

  it('formats download byte counts cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  it('splits multi-version CHANGELOG.md into version entries', () => {
    const md = [
      '# 更新日志',
      '',
      '## 0.6.0',
      '### 新特性',
      '- 支持离线 OCR。',
      '',
      '## 0.5.1',
      '- 支持静默增量更新。',
    ].join('\n');
    const entries = parseChangelogVersions(md);
    expect(entries).toHaveLength(2);
    expect(entries[0]?.version).toBe('0.6.0');
    expect(entries[0]?.notes).toContain('支持离线 OCR');
    expect(entries[1]?.version).toBe('0.5.1');
  });
});
