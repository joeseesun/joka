/**
 * [INPUT]: none (pure syntax tokenizer & language detector)
 * [OUTPUT]: exports SyntaxKind, SyntaxSpan, CodePalette, detectCodeLanguage, tokenizeCodeLine, getCodePalette
 * [POS]: zero-dependency syntax highlighting tokenizer (JS/TS/Python/Go/Rust/Swift/Shell/JSON/CSS/HTML/Diff) for Canvas 2D code cards inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type SyntaxKind =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'number'
  | 'comment'
  | 'type'
  | 'fn'
  | 'operator'
  | 'diff-add'
  | 'diff-del';

export interface SyntaxSpan {
  text: string;
  kind: SyntaxKind;
}

export interface CodePalette {
  bg: string;
  gutterText: string;
  gutterRule: string;
  plain: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  type: string;
  fn: string;
  operator: string;
  diffAddBg: string;
  diffAddText: string;
  diffDelBg: string;
  diffDelText: string;
}

const DARK_CODE_PALETTE: CodePalette = {
  bg: 'rgba(255, 255, 255, 0.065)',
  gutterText: 'rgba(226, 232, 240, 0.36)',
  gutterRule: 'rgba(226, 232, 240, 0.14)',
  plain: '#E5E7EB',
  keyword: '#C084FC',
  string: '#86EFAC',
  number: '#FDBA74',
  comment: '#94A3B8',
  type: '#67E8F9',
  fn: '#93C5FD',
  operator: '#CBD5E1',
  diffAddBg: 'rgba(34, 197, 94, 0.18)',
  diffAddText: '#86EFAC',
  diffDelBg: 'rgba(239, 68, 68, 0.18)',
  diffDelText: '#FCA5A5',
};

const LIGHT_CODE_PALETTE: CodePalette = {
  bg: 'rgba(24, 24, 27, 0.042)',
  gutterText: 'rgba(24, 24, 27, 0.34)',
  gutterRule: 'rgba(24, 24, 27, 0.12)',
  plain: '#1F2937',
  keyword: '#7C3AED',
  string: '#047857',
  number: '#C2410C',
  comment: '#6B7280',
  type: '#0369A1',
  fn: '#2563EB',
  operator: '#4B5563',
  diffAddBg: 'rgba(22, 163, 74, 0.12)',
  diffAddText: '#15803D',
  diffDelBg: 'rgba(220, 38, 38, 0.12)',
  diffDelText: '#B91C1C',
};

export function getCodePalette(dark: boolean): CodePalette {
  return dark ? DARK_CODE_PALETTE : LIGHT_CODE_PALETTE;
}

const KEYWORDS = new Set([
  // JS / TS
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'switch',
  'case', 'break', 'continue', 'import', 'export', 'from', 'default', 'async', 'await',
  'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends', 'implements', 'interface',
  'type', 'enum', 'public', 'private', 'protected', 'readonly', 'true', 'false', 'null',
  'undefined', 'typeof', 'instanceof', 'void', 'as', 'in', 'of',
  // Go / Rust / Swift
  'func', 'package', 'struct', 'defer', 'go', 'chan', 'select', 'range', 'map', 'nil',
  'fn', 'pub', 'mod', 'use', 'match', 'impl', 'trait', 'mut', 'self', 'Self', 'crate',
  'guard', 'protocol', 'actor', 'final', 'override', 'some', 'any',
  // Python / Shell
  'def', 'lambda', 'with', 'yield', 'pass', 'raise', 'elif', 'and', 'or', 'not', 'is',
  'None', 'True', 'False', 'fi', 'then', 'done', 'do', 'echo', 'local', 'set',
]);

export function detectCodeLanguage(lines: string[], explicitLang = ''): string {
  const clean = explicitLang.trim().toLowerCase();
  if (clean) return clean;
  const joined = lines.join('\n');
  if (lines.some((l) => /^[+-][^+-]/.test(l)) && lines.some((l) => /^@@|^[+-]\s*\S/.test(l))) {
    return 'diff';
  }
  if (/^\s*\{[\s\S]*\}\s*$/.test(joined) && /"[^"]+"\s*:/.test(joined)) return 'json';
  if (/\b(?:package\s+\w+|func\s+\w+\(|:=)\b/.test(joined)) return 'go';
  if (/\b(?:def\s+\w+\(|import\s+\w+|elif\b|print\()/.test(joined)) return 'python';
  if (/\b(?:interface\s+\w+|type\s+\w+\s*=|:\s*(?:string|number|boolean|Record<))/.test(joined)) {
    return 'ts';
  }
  if (/\b(?:const|let|function|=>|console\.log)\b/.test(joined)) return 'js';
  if (/\b(?:fn\s+\w+|let\s+mut\b|impl\s+\w+|println!)/.test(joined)) return 'rust';
  if (/^\s*(?:\$\s+|curl\s+|git\s+|bun\s+|npm\s+|pnpm\s+|brew\s+)/m.test(joined)) return 'bash';
  return '';
}

const TOKEN_RE =
  /(\/\/.*$|#(?![0-9a-fA-F]{3,8}\b).*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?(?:px|ms|s|%|n)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[a-zA-Z_$][A-Za-z0-9_$]*(?=\s*\()|\b[a-zA-Z_$][A-Za-z0-9_$]*\b|[=<>!+\-*/%&|^~?:]+)/gm;

export function tokenizeCodeLine(line: string, lang: string): {
  spans: SyntaxSpan[];
  diffKind?: 'add' | 'del';
} {
  if (lang === 'diff') {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      return { spans: [{ text: line, kind: 'diff-add' }], diffKind: 'add' };
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      return { spans: [{ text: line, kind: 'diff-del' }], diffKind: 'del' };
    }
    if (line.startsWith('@@')) {
      return { spans: [{ text: line, kind: 'keyword' }] };
    }
  }

  const isHashCommentLang = lang === 'python' || lang === 'py' || lang === 'bash' || lang === 'sh' || lang === 'zsh' || lang === 'yaml' || lang === 'toml';
  const spans: SyntaxSpan[] = [];
  let last = 0;
  TOKEN_RE.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    const token = m[0];
    if (token.startsWith('#') && !isHashCommentLang) {
      continue;
    }
    if (m.index > last) {
      spans.push({ text: line.slice(last, m.index), kind: 'plain' });
    }

    let kind: SyntaxKind = 'plain';
    if (token.startsWith('//') || (token.startsWith('#') && isHashCommentLang)) {
      kind = 'comment';
    } else if (
      (token.startsWith('"') && token.endsWith('"')) ||
      (token.startsWith("'") && token.endsWith("'")) ||
      (token.startsWith('`') && token.endsWith('`'))
    ) {
      kind = 'string';
    } else if (/^\d/.test(token)) {
      kind = 'number';
    } else if (KEYWORDS.has(token)) {
      kind = 'keyword';
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(token)) {
      kind = 'type';
    } else if (/^[a-zA-Z_$]/.test(token)) {
      const after = line.slice(m.index + token.length);
      kind = /^\s*\(/.test(after) ? 'fn' : 'plain';
    } else {
      kind = 'operator';
    }

    spans.push({ text: token, kind });
    last = m.index + token.length;
    if (kind === 'comment') break;
  }

  if (last < line.length) {
    spans.push({ text: line.slice(last), kind: 'plain' });
  }
  return { spans: spans.length > 0 ? spans : [{ text: line, kind: 'plain' }] };
}
