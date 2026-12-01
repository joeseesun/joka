/**
 * [INPUT]: depends on nothing
 * [OUTPUT]: exports AI prompt builders (writeXhs, splitXhs, polish, xhsCaption), sanitizeAiMarkdown, previewSlideBlocks
 * [POS]: Joka-specific Markdown & Xiaohongshu carousel prompt engineering layer inside src/lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type AiTaskMode = 'writeXhs' | 'splitXhs' | 'polish' | 'xhsCaption';

export type AiTone = 'xiaohongshu' | 'editorial' | 'minimal' | 'bilingual';

export const AI_TONE_OPTIONS: { id: AiTone; label: string; desc: string }[] = [
  { id: 'xiaohongshu', label: '小红书干货', desc: '短句高节奏 · 强开篇钩子 · 易收藏' },
  { id: 'editorial', label: '乔木专栏感', desc: '克制清晰 · 有洞察 · 第一人称观察' },
  { id: 'minimal', label: '金句极简', desc: '少字留白 · 一页只讲透一件事' },
  { id: 'bilingual', label: '中英双语', desc: '核心句附 :: 英文原句排版' },
];

const JOKA_MARKDOWN_CONTRACT = `
你正在为桌面海报工作室「Joka」创作文本。Joka 会把你的纯 Markdown 文本直接渲染成精致的图文海报卡片组图。
请严格遵守以下排版语法：
1. 分页规则：使用单独一行 \`===\` 分隔每一张图片。不要输出页码编号（如“图1:”），也不要用 \`\`\`markdown 代码块包裹结果。
2. 封面（第一张）：必须以 \`# 吸睛短标题\` 开头（8–18字），紧跟 1 句简短钩子副标题或背景痛点（≤32字）。
3. 正文页（中间各页）：每张建议 \`## 小标题\` + 2–4 个短段落或 \`- 列表项\`，单页总字数控制在 65–140 字之间，保证手机竖屏 3:4 阅读呼吸感。
4. 重点标记：每页挑选最值得记住的 1 句话用 \`==金句高亮==\` 包裹，关键短语用 \`**加粗**\`；必要时可用 \`> 金句引用\`。
5. 结尾页（最后一张）：给出一句带走总结或互动提问，收束自然。`;

function toneGuidance(tone: AiTone): string {
  switch (tone) {
    case 'xiaohongshu':
      return '语气风格：真诚口语化、有生活/工作场景画面感、少说空话、用短句制造翻页欲，适度使用精确表达。';
    case 'editorial':
      return '语气风格：理性克制、信息密度高、像高质量科技专栏笔记，避免夸张感叹号与标题党套话。';
    case 'minimal':
      return '语气风格：极简金句卡片，每张只讲透 1 个核心判断，字数更精炼（40–90 字/页）。';
    case 'bilingual':
      return '语气风格：中英双语学习卡片，在核心观点或英文原话下方用 `:: 英文句子` 单独一行标注英文。';
  }
}

export function buildAiPrompt(params: {
  mode: AiTaskMode;
  topicOrText: string;
  slideCount: number;
  tone: AiTone;
}): { system: string; user: string; maxTokens: number } {
  const count = Math.min(9, Math.max(3, Math.round(params.slideCount)));
  const cleanText = params.topicOrText.trim();

  if (params.mode === 'writeXhs') {
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}`,
      user: `请围绕下面这个主题，直接写出适合小红书发布的 ${count} 张连载图文海报内容（1 张封面 + ${count - 2} 张干货页 + 1 张收束页）：\n\n主题/想法：\n${cleanText}\n\n请直接输出可用在 Joka 中的 Markdown 内容，各页用单独一行 === 分隔。`,
      maxTokens: 3200,
    };
  }

  if (params.mode === 'splitXhs') {
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}\n忠实原文事实与核心观点，不要捏造原文不存在的数据或经历。`,
      user: `请把下面这段较长的内容提炼、重组并拆分为 ${count} 张适合小红书 3:4 竖版轮播图的卡片组图（含吸睛封面、结构化干货页和结尾总结页）：\n\n原文：\n${cleanText}\n\n请直接输出优化排版后的 Joka Markdown，各页用单独一行 === 分隔。`,
      maxTokens: 3600,
    };
  }

  if (params.mode === 'polish') {
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}\n保留用户原有核心信息，如果原文已有 \`===\` 分页则尽量保留分页结构；如果只是单张长文则润色节奏、分段、**加粗**和 ==高亮金句==。`,
      user: `请帮我润色下面这段准备做成海报的文字，提升可读性与金句质感：\n\n${cleanText}\n\n直接输出润色后的 Markdown，不要附带解释。`,
      maxTokens: 2800,
    };
  }

  // xhsCaption
  return {
    system: `你是擅长高收藏小红书图文笔记的编辑，语言真实自然、不做作，不堆砌低质营销词。直接输出整套小红书发帖文案，包含：
1. 【3个备选标题】（每条不超过 20 字，有好奇心或获得感）
2. 【笔记正文】（150–260 字，短段换行，结尾留 1 个轻量互动问题）
3. 【推荐标签】（6–8 个 #标签，用空格隔开）`,
    user: `下面是我刚刚制作好的图文卡片内容，请为它生成配套的小红书标题、正文文案和话题标签：\n\n${cleanText}`,
    maxTokens: 1600,
  };
}

export function sanitizeAiMarkdown(raw: string): string {
  let s = raw.trim();
  // Strip outer ```markdown ... ``` fence if the model included one despite instructions
  const fenced = s.match(/^```(?:markdown|md|txt)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fenced && fenced[1]) {
    s = fenced[1].trim();
  }
  // Normalize slide separators so `---===---` or spaced `===` becomes clean `\n\n===\n\n`
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(/^\s*={3,}\s*$/gm, '===');
  s = s.replace(/\n*===\n*/g, '\n\n===\n\n');
  return s.trim();
}

export function previewSlideBlocks(md: string): string[] {
  const normalized = sanitizeAiMarkdown(md);
  if (!normalized) return [];
  return normalized
    .split(/^\s*===\s*$/m)
    .map((part) => part.trim())
    .filter(Boolean);
}
