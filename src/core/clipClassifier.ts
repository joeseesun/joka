/**
 * [INPUT]: depends on detectCodeLanguage from ./syntaxHighlight
 * [OUTPUT]: exports ClassifiedContentKind, ClipClassification, classifyCapturedContent, formatClassifiedContent, autoRedactSensitiveText
 * [POS]: Rockshot ClipClassifier port — zero-LLM deterministic scorer routing captured code, URLs, color hex palettes, and markdown, plus local regex privacy redaction inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { detectCodeLanguage } from './syntaxHighlight';

export type ClassifiedContentKind = 'code' | 'url' | 'color' | 'markdown' | 'text';

export interface ClipClassification {
  kind: ClassifiedContentKind;
  language?: string;
  url?: string;
  colors?: string[];
  score: number;
}

const CODE_IDE_BUNDLES = new Set([
  'com.microsoft.VSCode',
  'com.microsoft.VSCodeInsiders',
  'com.todesktop.230313mzl4w4u92', // Cursor
  'com.exafunction.windsurf',
  'dev.zed.Zed',
  'com.apple.dt.Xcode',
  'com.sublimetext.4',
  'com.apple.Terminal',
  'com.googlecode.iterm2',
  'com.mitchellh.ghostty',
  'dev.warp.Warp-Stable',
  'net.kovidgoyal.kitty',
  'org.alacritty',
]);

const TERMINAL_BUNDLES = new Set([
  'com.apple.Terminal',
  'com.googlecode.iterm2',
  'com.mitchellh.ghostty',
  'dev.warp.Warp-Stable',
  'net.kovidgoyal.kitty',
  'org.alacritty',
]);

const CODE_KEYWORDS = [
  'function', 'const', 'let', 'import', 'export', 'return', 'interface', 'async',
  'await', 'func', 'package', 'struct', 'def', 'class', 'SELECT', 'FROM', 'WHERE',
  'curl', 'kubectl', 'docker', 'git',
];

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB_HSL_RE = /^(?:rgba?|hsla?)\(\s*[\d.,\s%\/]+\)$/i;

function isCodeIDEBundle(bundleId?: string): boolean {
  if (!bundleId) return false;
  if (CODE_IDE_BUNDLES.has(bundleId)) return true;
  return bundleId.startsWith('com.jetbrains.');
}

/**
 * Deterministic ClipClassifier (ported from Rockshot CROSS_PLATFORM.md scoring spec):
 * Color → URL → Markdown → Code (score >= 5) → Plain text.
 */
export function classifyCapturedContent(
  rawText: string,
  sourceBundleId?: string,
): ClipClassification {
  const trimmed = rawText.trim();
  if (!trimmed) return { kind: 'text', score: 0 };

  // 1. Color swatch(es)
  const colorTokens = trimmed.split(/[\s,，;；]+/).filter(Boolean);
  if (
    colorTokens.length >= 1 &&
    colorTokens.length <= 6 &&
    trimmed.length <= 120 &&
    colorTokens.every((t) => HEX_COLOR_RE.test(t) || RGB_HSL_RE.test(t))
  ) {
    return { kind: 'color', colors: colorTokens, score: 10 };
  }

  // 2. Single URL
  if (
    !/\s/.test(trimmed) &&
    trimmed.length <= 2048 &&
    /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)
  ) {
    return { kind: 'url', url: trimmed, score: 10 };
  }

  // 3. Already structured Markdown (headings, lists, fences, tables, quotes)
  if (
    /^```/m.test(trimmed) ||
    /^#{1,3}\s+/m.test(trimmed) ||
    /^\|.+\|\s*\n\|[\s:|-]+\|/m.test(trimmed)
  ) {
    return { kind: 'markdown', score: 6 };
  }

  // 4. Deterministic code scoring (Rockshot formula + Opus 1-line terminal guard)
  const lines = trimmed.split('\n');
  const fromIDE = isCodeIDEBundle(sourceBundleId);
  const fromTerminal = Boolean(sourceBundleId && TERMINAL_BUNDLES.has(sourceBundleId));

  // Filter out 1-line unindented shell commands from Terminal
  if (fromTerminal && lines.length === 1 && !/^\s+/.test(rawText) && !/[{};()=>]/.test(trimmed)) {
    return { kind: 'text', score: 0 };
  }

  let score = 0;
  let kwHits = 0;
  for (const kw of CODE_KEYWORDS) {
    const re = new RegExp(`\\b${kw}\\b`);
    if (re.test(trimmed)) {
      kwHits += 1;
      if (kwHits >= 3) break;
    }
  }
  score += kwHits * 2;

  const symbols = (trimmed.match(/[{}()[\];=<>:=`]/g) ?? []).length;
  const density = symbols / Math.max(1, trimmed.length);
  if (density > 0.04) score += 2;
  if (density > 0.08) score += 1;

  const indented = lines.filter((l) => /^(?: {2,}|\t+)\S/.test(l)).length;
  if (lines.length >= 2 && indented >= Math.max(1, Math.floor(lines.length / 3))) {
    score += 2;
  }
  if (lines.some((l) => /[{;:]$/.test(l.trim()))) {
    score += 1;
  }
  if (fromIDE) {
    score += 3;
  }
  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount > 12 && /[。！？.]$/.test(trimmed) && !/[{};]/.test(trimmed)) {
    score -= 3;
  }

  if (score >= 5) {
    const language = detectCodeLanguage(lines);
    return { kind: 'code', language, score };
  }

  return { kind: 'text', score };
}

/** Formats classified code or color palette into clean poster Markdown when appropriate. */
export function formatClassifiedContent(
  rawText: string,
  cls: ClipClassification,
): string {
  const trimmed = rawText.trim();
  if (cls.kind === 'code' && !/^```/m.test(trimmed)) {
    const lang = cls.language ?? '';
    return `\`\`\`${lang}\n${trimmed}\n\`\`\``;
  }
  if (cls.kind === 'color' && cls.colors && cls.colors.length > 0) {
    const rows = cls.colors.map((c, idx) => `| 0${idx + 1} | \`${c.toUpperCase()}\` | 配色色板 |`);
    return `# 配色灵感卡\n\n| 序号 | 色值 | 备注 |\n| --- | --- | --- |\n${rows.join('\n')}`;
  }
  return rawText;
}

/**
 * Local zero-network privacy redactor: wraps detected API keys, phone numbers, emails,
 * and currency amounts in `||...||` redaction syntax while protecting existing `||...||` and code fences.
 */
export function autoRedactSensitiveText(rawText: string): {
  text: string;
  count: number;
} {
  let count = 0;
  const protectedRe = /(\|\|[^|\n]+?\|\|)/g;
  const parts = rawText.split(protectedRe);

  const redactSegment = (seg: string): string => {
    let out = seg;
    const rules: [RegExp, string][] = [
      [/\b(?:sk|pk|ghp|gho|xoxb|AIza)[A-Za-z0-9_-]{12,}\b/g, '||@$0||'],
      [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '||#$0||'],
      [/(?<!\d)1[3-9]\d{9}(?!\d)/g, '||#$0||'],
      [/(?:¥|\$|￥)\s?\d[\d,]*(?:\.\d{1,2})?/g, '||~$0||'],
    ];
    for (const [re, repl] of rules) {
      out = out.replace(re, (...args) => {
        count += 1;
        return repl.replace('$0', String(args[0]));
      });
    }
    return out;
  };

  const result = parts
    .map((p, idx) => (idx % 2 === 1 ? p : redactSegment(p)))
    .join('');

  return { text: result, count };
}
