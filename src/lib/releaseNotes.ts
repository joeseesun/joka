/**
 * [INPUT]: pure string/version utilities with zero external dependencies
 * [OUTPUT]: exports ReleaseNoteBlock, ChangelogVersionEntry, parseReleaseNotes, parseChangelogVersions, isNewerVersion, and formatBytes
 * [POS]: pure release-notes & version utility inside src/lib/ shared by ReleaseNotesView, UpdatePill, AboutSupportPanel, and useStudioIntegrations
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type ReleaseNoteBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'bullet'; lead?: string; text: string }
  | { kind: 'paragraph'; text: string };

/** 解析 CHANGELOG Markdown，剥离重复的顶层版本号标题并拆分小标题与要点。 */
export function parseReleaseNotes(markdown: string): ReleaseNoteBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReleaseNoteBlock[] = [];
  let strippedTopVersion = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (!strippedTopVersion && /^##\s+\[?v?\d+\.\d+/.test(line)) {
      strippedTopVersion = true;
      continue;
    }

    if (line.startsWith('### ')) {
      const text = line.slice(4).trim();
      if (text) blocks.push({ kind: 'heading', text });
      continue;
    }

    if (line.startsWith('## ')) {
      const text = line.slice(3).trim();
      if (text) blocks.push({ kind: 'heading', text });
      continue;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      const body = (bulletMatch[1] ?? '').trim();
      const leadMatch = body.match(/^\*\*(.+?)\*\*[：:]\s*(.*)$/);
      if (leadMatch) {
        blocks.push({
          kind: 'bullet',
          lead: (leadMatch[1] ?? '').trim(),
          text: (leadMatch[2] ?? '').trim(),
        });
      } else {
        blocks.push({ kind: 'bullet', text: body });
      }
      continue;
    }

    blocks.push({ kind: 'paragraph', text: line });
  }

  return blocks;
}

function parseSemver(version: string): [number, number, number] | null {
  const clean = (version.trim().replace(/^v/i, '').split('-')[0] ?? '').trim();
  if (!clean) return null;
  const parts = clean.split('.');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < parts.length; i += 1) {
    const seg = parts[i] ?? '';
    if (!/^\d+$/.test(seg)) return null;
    nums[i] = Number(seg);
  }
  return nums;
}

/** 比较两个语义化版本号，仅当两者均合法且 next > prev 时返回 true。 */
export function isNewerVersion(next: string, prev: string): boolean {
  const a = parseSemver(next);
  const b = parseSemver(prev);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export interface ChangelogVersionEntry {
  version: string;
  notes: string;
}

/** 将完整 CHANGELOG.md 拆分为按版本号降序排列的更新日志条目数组。 */
export function parseChangelogVersions(markdown: string): ChangelogVersionEntry[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const entries: ChangelogVersionEntry[] = [];
  let currentVersion: string | null = null;
  let buf: string[] = [];

  const flush = () => {
    if (!currentVersion) return;
    const notes = buf.join('\n').trim();
    if (notes) {
      entries.push({ version: currentVersion, notes });
    }
  };

  for (const line of lines) {
    const m = line.trim().match(/^##\s+\[?v?(\d+\.\d+(?:\.\d+)?)\]?/);
    if (m?.[1]) {
      flush();
      currentVersion = m[1];
      buf = [];
      continue;
    }
    if (currentVersion) {
      buf.push(line);
    }
  }
  flush();
  return entries;
}

/** 将字节数格式化为人类可读的 B / KB / MB。 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}
