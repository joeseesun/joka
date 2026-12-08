/**
 * [INPUT]: depends on nothing
 * [OUTPUT]: exports AI prompt builders (writeXhs, splitXhs, polish, xhsCaption, singleSlide, continueSlide, outline, expandFromOutline), structure presets, starter templates, outline & caption parsers, streaming slide parser, slide-count/density helpers, split/join/sanitize utilities
 * [POS]: Joka-specific Markdown & Xiaohongshu carousel prompt engineering layer inside src/lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type AiTaskMode = 'writeXhs' | 'splitXhs' | 'polish' | 'xhsCaption';

export type AiTone = 'xiaohongshu' | 'editorial' | 'minimal' | 'bilingual';

export type AiStructurePreset =
  | 'auto'
  | 'listicle'
  | 'contrarian'
  | 'story'
  | 'book'
  | 'compare';

export type SingleSlideAction =
  | 'rewrite'
  | 'punchy'
  | 'concise'
  | 'highlight'
  | 'expand'
  | 'custom';

export const MIN_SLIDE_COUNT = 2;
export const MAX_SLIDE_COUNT = 18;
export const PRESET_SLIDE_COUNTS = [4, 5, 6, 8] as const;
export const MAX_QUICK_AI_CHARS = 20000;

/**
 * Picks the best AI Studio mode for one-key selection/clipboard generation:
 * short single-line prompts write a carousel from topic; multi-line or long text splits into slides.
 */
export function pickQuickAiMode(raw: string): Extract<AiTaskMode, 'writeXhs' | 'splitXhs'> {
  const clean = raw.trim();
  if (!clean.includes('\n') && clean.length <= 60) {
    return 'writeXhs';
  }
  return 'splitXhs';
}

export const AI_STRUCTURE_PRESETS: {
  id: AiStructurePreset;
  label: string;
  desc: string;
  guidance: string;
}[] = [
  {
    id: 'auto',
    label: '智能结构',
    desc: '自动匹配最合适的叙事节奏',
    guidance: '',
  },
  {
    id: 'listicle',
    label: '干货清单',
    desc: '痛点开篇 → 编号要点 → 执行速查',
    guidance:
      '叙事结构采用「干货清单体」：封面抛出明确结果或痛点，中间每页只讲 1 条可执行做法（带具体动作或例子），结尾页做成一屏可收藏的「3 步速查清单」。',
  },
  {
    id: 'contrarian',
    label: '反常识观点',
    desc: '常见误区 → 底层拆解 → 新做法',
    guidance:
      '叙事结构采用「反常识洞察体」：封面用强对比指出多数人的误区，前两页拆穿表象与根因，后几页给出更本质的判断框架与替代动作，结尾留开放式思考。',
  },
  {
    id: 'story',
    label: '复盘故事',
    desc: '真实踩坑 → 关键转折 → 可复用经验',
    guidance:
      '叙事结构采用「个人复盘故事体」：封面用真实场景切入，中间按「起初踩坑 → 关键转折 → 沉淀出的原则」递进，有细节画面感，结尾收束成读者能带走的 1 句话。',
  },
  {
    id: 'book',
    label: '书摘拆解',
    desc: '核心命题 → 观点场景化 → 行动启发',
    guidance:
      '叙事结构采用「读书拆解体」：封面提炼全书最锋利的 1 个命题，中间每页用 1 条核心概念 + 1 个当代生活/工作具体场景解释，必要时用 `>` 引用原书金句，结尾给出立刻能试的微行动。',
  },
  {
    id: 'compare',
    label: '对比测评',
    desc: '核心维度对照 → 适用场景 → 选型建议',
    guidance:
      '叙事结构采用「横向对比体」：封面点出选择纠结，中间按清晰维度逐页对比优缺点与真实体验（避免空泛夸奖），结尾按不同人群给出明确「选 A 还是选 B」决策建议。',
  },
];

export const AI_EXTRA_CHIPS: { label: string; value: string }[] = [
  { label: '≤90字', value: '每页字数严格控制在 90 字以内，留白充足' },
  { label: '加例子', value: '每个核心观点都配 1 个具体生活或工作例子' },
  { label: '留提问', value: '最后一张结尾留 1 个自然引发评论区讨论的问题' },
  { label: '少感叹号', value: '全文克制理性，尽量不用感叹号与夸张营销词' },
];

export interface AiStarterTemplate {
  id: string;
  tag: string;
  title: string;
  topic: string;
  structure: AiStructurePreset;
  tone: AiTone;
  slideCount: number;
}

export const AI_STARTER_TEMPLATES: AiStarterTemplate[] = [
  {
    id: 'tpl-listicle',
    tag: '干货清单',
    title: 'AI 工具提效 5 个高复用工作流',
    topic: '普通人每天用 AI 省下 2 小时的 5 个高复用工作流：信息降噪、会议纪要、结构化写作、灵感卡片、睡前复盘',
    structure: 'listicle',
    tone: 'xiaohongshu',
    slideCount: 6,
  },
  {
    id: 'tpl-contrarian',
    tag: '反常识',
    title: '为什么越努力记笔记，越难产出好内容',
    topic: '为什么 90% 的知识管理最后都变成了“电子仓鼠”？真正拉开差距的是“以输出倒逼输入”的三层筛选法',
    structure: 'contrarian',
    tone: 'editorial',
    slideCount: 6,
  },
  {
    id: 'tpl-story',
    tag: '复盘故事',
    title: '独立做产品 90 天踩过的 3 个大坑',
    topic: '独立开发做桌面小工具 90 天的真实复盘：过度打磨无人用的功能、忽略首屏体验、以及怎么靠真实反馈跑通第一批忠实用户',
    structure: 'story',
    tone: 'xiaohongshu',
    slideCount: 5,
  },
  {
    id: 'tpl-book',
    tag: '书摘拆解',
    title: '《纳瓦尔宝典》普通人能用的 4 个杠杆',
    topic: '读完《纳瓦尔宝典》真正能落地的 4 条财富与幸福原则：专长、代码与媒体杠杆、用判断力而非时长换回报、保持内心平静',
    structure: 'book',
    tone: 'editorial',
    slideCount: 6,
  },
  {
    id: 'tpl-minimal',
    tag: '金句极简',
    title: '给焦虑期的 5 句清醒提醒',
    topic: '写给信息过载时代创作者的 5 句清醒提醒：慢即是快、只和昨天的自己比、把注意力当成最贵的资产',
    structure: 'auto',
    tone: 'minimal',
    slideCount: 5,
  },
  {
    id: 'tpl-bilingual',
    tag: '中英双语',
    title: '设计大师的 4 条克制美学原则',
    topic: 'Dieter Rams 与乔布斯都认同的 4 条好设计原则（少即是多、诚实材质、细节即尊严、经久耐看），配英文金句',
    structure: 'book',
    tone: 'bilingual',
    slideCount: 5,
  },
];

export interface ParsedXhsCaption {
  titles: string[];
  body: string;
  tags: string[];
}

export interface AiOutlineItem {
  id: string;
  title: string;
  summary: string;
}

export const AI_TONE_OPTIONS: { id: AiTone; label: string; desc: string }[] = [
  { id: 'xiaohongshu', label: '小红书干货', desc: '短句高节奏 · 强开篇钩子 · 易收藏' },
  { id: 'editorial', label: '乔木专栏感', desc: '克制清晰 · 有洞察 · 第一人称观察' },
  { id: 'minimal', label: '金句极简', desc: '少字留白 · 一页只讲透一件事' },
  { id: 'bilingual', label: '中英双语', desc: '核心句附 :: 英文原句排版' },
];

export const SINGLE_SLIDE_ACTIONS: {
  id: Exclude<SingleSlideAction, 'custom'>;
  label: string;
  desc: string;
}[] = [
  { id: 'rewrite', label: '换个说法', desc: '保留原意，重新组织更流畅的表达' },
  { id: 'punchy', label: '更吸睛', desc: '强化开头钩子与情绪张力，提升翻页欲' },
  { id: 'concise', label: '精简留白', desc: '压短句子与篇幅，适配 3:4 竖屏呼吸感' },
  { id: 'highlight', label: '强化金句', desc: '提炼 1 句 ==金句高亮== 与关键词加粗' },
  { id: 'expand', label: '补充细节', desc: '补齐具体场景、例子或可执行动作' },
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

export function clampSlideCount(value: number): number {
  if (!Number.isFinite(value)) return 6;
  return Math.min(MAX_SLIDE_COUNT, Math.max(MIN_SLIDE_COUNT, Math.round(value)));
}

export function countSlideChars(text: string): number {
  const cleaned = text.replace(/[#*= >`\-:\s]/g, '');
  return [...cleaned].length;
}

export function suggestSlideCount(text: string): number {
  const chars = countSlideChars(text);
  if (chars < 180) return 4;
  return clampSlideCount(Math.min(12, Math.max(3, Math.ceil(chars / 115) + 1)));
}

export function joinSlideBlocks(blocks: string[]): string {
  return blocks
    .map((b) => b.trim())
    .filter(Boolean)
    .join('\n\n===\n\n');
}

function findBalancedSplitIndex(parts: string[]): number {
  if (parts.length < 2) return -1;
  const weights = parts.map((p) => Math.max(1, countSlideChars(p)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let bestIdx = 1;
  let bestDiff = Infinity;
  let prefix = 0;
  for (let i = 0; i < parts.length - 1; i++) {
    prefix += weights[i]!;
    const diff = Math.abs(total / 2 - prefix);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i + 1;
    }
  }
  return bestIdx;
}

export function splitSlideBlock(
  text: string,
  cursorPos?: number,
): [string, string] | null {
  if (
    typeof cursorPos === 'number' &&
    Number.isFinite(cursorPos) &&
    cursorPos > 0 &&
    cursorPos < text.length
  ) {
    const left = text.slice(0, cursorPos).trim();
    const right = text.slice(cursorPos).trim();
    if (left && right) {
      return [left, right];
    }
  }

  const trimmed = text.trim();
  if (!trimmed) return null;

  const paragraphs = trimmed
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length >= 2) {
    const idx = findBalancedSplitIndex(paragraphs);
    if (idx > 0) {
      return [
        paragraphs.slice(0, idx).join('\n\n'),
        paragraphs.slice(idx).join('\n\n'),
      ];
    }
  }

  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    const idx = findBalancedSplitIndex(lines);
    if (idx > 0) {
      return [lines.slice(0, idx).join('\n'), lines.slice(idx).join('\n')];
    }
  }

  if (countSlideChars(trimmed) >= 24) {
    const sentences = trimmed
      .split(/(?<=[。！？!?；;])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length >= 2) {
      const idx = findBalancedSplitIndex(sentences);
      if (idx > 0) {
        return [
          sentences.slice(0, idx).join(' '),
          sentences.slice(idx).join(' '),
        ];
      }
    }
  }

  return null;
}

export function buildAiPrompt(params: {
  mode: AiTaskMode;
  topicOrText: string;
  slideCount: number;
  tone: AiTone;
  structure?: AiStructurePreset;
  extraInstruction?: string;
}): { system: string; user: string; maxTokens: number } {
  const count = clampSlideCount(params.slideCount);
  const cleanText = params.topicOrText.trim();
  const extra = params.extraInstruction?.trim();
  const extraSuffix = extra ? `\n\n额外补充要求：${extra}` : '';
  const structureInfo = AI_STRUCTURE_PRESETS.find(
    (s) => s.id === (params.structure ?? 'auto'),
  );
  const structureGuidance = structureInfo?.guidance
    ? `\n${structureInfo.guidance}`
    : '';

  if (params.mode === 'writeXhs') {
    const structureNote =
      count === 2
        ? '1 张封面 + 1 张正文收束页'
        : `1 张封面 + ${count - 2} 张干货页 + 1 张收束页`;
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}${structureGuidance}`,
      user: `请围绕下面这个主题，直接写出适合小红书发布的 ${count} 张连载图文海报内容（${structureNote}）：\n\n主题/想法：\n${cleanText}\n\n请直接输出可用在 Joka 中的 Markdown 内容，各页用单独一行 === 分隔。${extraSuffix}`,
      maxTokens: Math.min(8000, Math.max(3200, count * 460 + 500)),
    };
  }

  if (params.mode === 'splitXhs') {
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}${structureGuidance}\n忠实原文事实与核心观点，不要捏造原文不存在的数据或经历。`,
      user: `请把下面这段较长的内容提炼、重组并拆分为 ${count} 张适合小红书 3:4 竖版轮播图的卡片组图（含吸睛封面、结构化干货页和结尾总结页）：\n\n原文：\n${cleanText}\n\n请直接输出优化排版后的 Joka Markdown，各页用单独一行 === 分隔。${extraSuffix}`,
      maxTokens: Math.min(8000, Math.max(3600, count * 480 + 600)),
    };
  }

  if (params.mode === 'polish') {
    return {
      system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}\n保留用户原有核心信息，如果原文已有 \`===\` 分页则尽量保留分页结构；如果只是单张长文则润色节奏、分段、**加粗**和 ==高亮金句==。`,
      user: `请帮我润色下面这段准备做成海报的文字，提升可读性与金句质感：\n\n${cleanText}\n\n直接输出润色后的 Markdown，不要附带解释。${extraSuffix}`,
      maxTokens: 2800,
    };
  }

  // xhsCaption
  return {
    system: `你是擅长高收藏小红书图文笔记的编辑，语言真实自然、不做作，不堆砌低质营销词。直接输出整套小红书发帖文案，包含：
1. 【3个备选标题】（每条不超过 20 字，有好奇心或获得感）
2. 【笔记正文】（150–260 字，短段换行，结尾留 1 个轻量互动问题）
3. 【推荐标签】（6–8 个 #标签，用空格隔开）`,
    user: `下面是我刚刚制作好的图文卡片内容，请为它生成配套的小红书标题、正文文案和话题标签：\n\n${cleanText}${extraSuffix}`,
    maxTokens: 1600,
  };
}

export function buildSingleSlidePrompt(params: {
  action: SingleSlideAction;
  slideText: string;
  slideIndex: number;
  totalSlides: number;
  deckOutline?: string;
  tone: AiTone;
  customInstruction?: string;
}): { system: string; user: string; maxTokens: number } {
  const roleLabel =
    params.slideIndex === 0 && params.totalSlides > 1
      ? `封面（第 1/${params.totalSlides} 张）`
      : params.slideIndex === params.totalSlides - 1 && params.totalSlides >= 3
        ? `结尾页（第 ${params.slideIndex + 1}/${params.totalSlides} 张）`
        : `正文第 ${params.slideIndex + 1}/${params.totalSlides} 张`;

  let goal = '';
  switch (params.action) {
    case 'rewrite':
      goal = '保留核心意思与事实，用更流畅、有节奏感的表达重写这一张卡片。';
      break;
    case 'punchy':
      goal = '强化这一张的开头钩子与观点张力，让读者一眼想继续往后翻，但不要夸张标题党。';
      break;
    case 'concise':
      goal = '大幅精简冗余字词、压短句子长度，控制在 50–100 字左右，保留 3:4 卡片呼吸感。';
      break;
    case 'highlight':
      goal = '提炼出本张最值得记住的 1 句话用 ==金句高亮== 包裹，关键短语用 **加粗** 突出层次。';
      break;
    case 'expand':
      goal = '在不偏离原意的前提下，补充 1 个具体场景、对比细节或可执行动作（总字数仍控制在 140 字内）。';
      break;
    case 'custom':
      goal =
        params.customInstruction?.trim() ||
        '按更适合小红书卡片阅读的方式优化这一张内容。';
      break;
  }

  const outlineBlock = params.deckOutline?.trim()
    ? `\n\n整套组图结构参考（仅供保持上下文连贯，不要输出其他页）：\n${params.deckOutline.trim()}`
    : '';

  return {
    system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}\n注意：你当前只改写「单张卡片」，请严格只输出这一张卡片的 Markdown 正文。严禁输出 \`===\` 分页符、页码编号、代码块围栏或任何解释说明。`,
    user: `当前卡片定位：${roleLabel}\n改写目标：${goal}${outlineBlock}\n\n当前卡片原文：\n${params.slideText.trim()}\n\n请直接输出改写后的这张卡片 Markdown：`,
    maxTokens: 1200,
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

export function sanitizeSingleSlideMarkdown(raw: string): string {
  let s = raw.trim();
  const fenced = s.match(/^```(?:markdown|md|txt)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fenced && fenced[1]) {
    s = fenced[1].trim();
  }
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(/^\s*={3,}\s*$/gm, '');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

export function buildContinueSlidePrompt(params: {
  existingSlides: string[];
  tone: AiTone;
  extraInstruction?: string;
}): { system: string; user: string; maxTokens: number } {
  const total = params.existingSlides.length;
  const outline = params.existingSlides
    .map((s, idx) => `第 ${idx + 1} 张：${s.trim().slice(0, 140)}`)
    .join('\n\n');
  const extra = params.extraInstruction?.trim();
  const extraSuffix = extra ? `\n额外要求：${extra}` : '';

  return {
    system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}\n注意：你正在为这套组图「续写下一张新卡片」（第 ${total + 1} 张）。请延续前文语境与递进节奏，补充一个尚未讲过的高价值要点、案例或自然收束页，不要重复前文已有要点。严格只输出这一张卡片的 Markdown 正文，严禁输出 \`===\` 分页符或多余说明。`,
    user: `已有组图内容（共 ${total} 张）：\n${outline}${extraSuffix}\n\n请直接写出顺承而下的第 ${total + 1} 张卡片 Markdown：`,
    maxTokens: 1200,
  };
}

export function parseXhsCaptionSections(raw: string): ParsedXhsCaption {
  const normalized = raw.replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return { titles: [], body: '', tags: [] };
  }

  const lines = normalized.split('\n');
  const titles: string[] = [];
  const bodyLines: string[] = [];
  const tagSet = new Set<string>();
  let section: 'none' | 'titles' | 'body' | 'tags' = 'none';

  const collectTags = (line: string) => {
    const matches = line.match(/#[^\s#，。！？、；：,.!?;:]+/g);
    if (matches) {
      for (const m of matches) tagSet.add(m);
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (section === 'body' && bodyLines.length > 0) bodyLines.push('');
      continue;
    }

    if (/^(?:\d+[.、]\s*)?(?:【|\[|\*\*|#{1,3}\s*)?(?:3个)?(?:备选)?标题/.test(trimmed)) {
      section = 'titles';
      const inlineAfter = trimmed.replace(/^.*?(?:标题[】\]*]*)[:：]\s*/, '');
      if (inlineAfter && inlineAfter !== trimmed) {
        titles.push(inlineAfter.replace(/^[-*•\d.)、\s]+/, '').trim());
      }
      continue;
    }
    if (/^(?:\d+[.、]\s*)?(?:【|\[|\*\*|#{1,3}\s*)?(?:笔记)?正文/.test(trimmed)) {
      section = 'body';
      const inlineAfter = trimmed.replace(/^.*?(?:正文[】\]*]*)[:：]\s*/, '');
      if (inlineAfter && inlineAfter !== trimmed) {
        bodyLines.push(inlineAfter);
      }
      continue;
    }
    if (/^(?:\d+[.、]\s*)?(?:【|\[|\*\*|#{1,3}\s*)?(?:推荐|话题)?标签/.test(trimmed)) {
      section = 'tags';
      collectTags(trimmed);
      continue;
    }

    if (section === 'titles') {
      const cleaned = trimmed
        .replace(/^(?:[-*•]|\d+[.、)])\s*/, '')
        .replace(/^[“"「『]|[”"」』]$/g, '')
        .trim();
      if (cleaned) titles.push(cleaned);
    } else if (section === 'tags') {
      collectTags(trimmed);
    } else {
      // If a standalone line is predominantly #tags, extract them cleanly
      const tagMatches = trimmed.match(/#[^\s#，。！？、；：,.!?;:]+/g);
      if (tagMatches && tagMatches.length >= 2 && trimmed.replace(/#[^\s#]+/g, '').trim().length <= 6) {
        collectTags(trimmed);
      } else {
        bodyLines.push(rawLine);
      }
    }
  }

  return {
    titles: titles.slice(0, 6),
    body: bodyLines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    tags: [...tagSet],
  };
}

export function buildOutlinePrompt(params: {
  mode: Extract<AiTaskMode, 'writeXhs' | 'splitXhs'>;
  topicOrText: string;
  slideCount: number;
  tone: AiTone;
  structure?: AiStructurePreset;
  extraInstruction?: string;
}): { system: string; user: string; maxTokens: number } {
  const count = clampSlideCount(params.slideCount);
  const cleanText = params.topicOrText.trim();
  const extra = params.extraInstruction?.trim();
  const extraSuffix = extra ? `\n额外补充要求：${extra}` : '';
  const structureInfo = AI_STRUCTURE_PRESETS.find(
    (s) => s.id === (params.structure ?? 'auto'),
  );
  const structureGuidance = structureInfo?.guidance
    ? `\n${structureInfo.guidance}`
    : '';
  const taskLine =
    params.mode === 'splitXhs'
      ? `请把下面原文规划为 ${count} 张小红书图文卡片的分页大纲（忠实原文事实与观点，不捏造）：`
      : `请围绕下面主题规划 ${count} 张小红书连载图文卡片的分页大纲：`;

  return {
    system: `你是擅长高节奏小红书图文组图策划的内容主编。${toneGuidance(params.tone)}${structureGuidance}
请严格按以下格式逐行输出 ${count} 行大纲（第 1 行为封面，中间为干货页，最后 1 行为收束页），不要输出代码块围栏、前言或额外解释：
1. 页面短标题（6–16字） | 本页核心要点、论据或金句方向（15–38字）`,
    user: `${taskLine}\n\n${cleanText}${extraSuffix}\n\n请直接输出 ${count} 行编号大纲（每行用 \`|\` 分隔标题与本页要点）：`,
    maxTokens: Math.min(2400, Math.max(900, count * 140 + 240)),
  };
}

let outlineSeq = 1;
export function createOutlineItem(title = '', summary = ''): AiOutlineItem {
  return {
    id: `ai-outline-${outlineSeq++}`,
    title,
    summary,
  };
}

export function parseOutlineItems(raw: string): AiOutlineItem[] {
  let s = raw.replace(/\r\n?/g, '\n').trim();
  const fenced = s.match(/^```(?:markdown|md|txt)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fenced && fenced[1]) {
    s = fenced[1].trim();
  }
  if (!s) return [];

  const items: AiOutlineItem[] = [];
  for (const rawLine of s.split('\n')) {
    const line = rawLine.trim();
    if (!line || /^={3,}$/.test(line) || /^-{3,}$/.test(line)) continue;

    // Strip leading numbering / bullets / headings
    const stripped = line
      .replace(/^(?:第\s*\d+\s*[张页卡][:：.\s]*|#{1,3}\s+|\d{1,2}[.)、]\s+|[-*•]\s+)/, '')
      .trim();
    if (!stripped) continue;

    // Prefer explicit `|` separator, fallback to `：` / `:` / `—` / ` - `
    const pipeIdx = stripped.indexOf('|');
    let title = '';
    let summary = '';
    if (pipeIdx > 0) {
      title = stripped.slice(0, pipeIdx).trim();
      summary = stripped.slice(pipeIdx + 1).trim();
    } else {
      const sepMatch = stripped.match(/^(.{2,28}?)(?:\s*[：:—–]\s*|\s+-\s+)(.+)$/);
      if (sepMatch) {
        title = sepMatch[1]!.trim();
        summary = sepMatch[2]!.trim();
      } else {
        title = stripped;
      }
    }

    title = title
      .replace(/^\*\*(.+?)\*\*$/, '$1')
      .replace(/^【(?:封面|正文|结尾|第\d+张)[】]\s*/, '')
      .trim();
    summary = summary.replace(/^\*\*(.+?)\*\*$/, '$1').trim();

    if (title) {
      items.push(createOutlineItem(title, summary));
    }
  }
  return items;
}

export function buildExpandFromOutlinePrompt(params: {
  mode: Extract<AiTaskMode, 'writeXhs' | 'splitXhs'>;
  topicOrText: string;
  outline: AiOutlineItem[];
  tone: AiTone;
  structure?: AiStructurePreset;
  extraInstruction?: string;
}): { system: string; user: string; maxTokens: number } {
  const validOutline = params.outline.filter(
    (item) => item.title.trim() || item.summary.trim(),
  );
  const count = clampSlideCount(validOutline.length || 6);
  const extra = params.extraInstruction?.trim();
  const extraSuffix = extra ? `\n\n额外补充要求：${extra}` : '';
  const structureInfo = AI_STRUCTURE_PRESETS.find(
    (s) => s.id === (params.structure ?? 'auto'),
  );
  const structureGuidance = structureInfo?.guidance
    ? `\n${structureInfo.guidance}`
    : '';
  const outlineLines = validOutline
    .map((item, idx) => {
      const role =
        idx === 0
          ? '封面'
          : idx === validOutline.length - 1 && validOutline.length >= 3
            ? '结尾'
            : `第 ${idx + 1} 张`;
      return `${idx + 1}. [${role}] ${item.title.trim()}${item.summary.trim() ? ` —— ${item.summary.trim()}` : ''}`;
    })
    .join('\n');
  const sourceBlock = params.topicOrText.trim()
    ? `\n\n原始素材/主题参考：\n${params.topicOrText.trim()}`
    : '';
  const fidelityRule =
    params.mode === 'splitXhs'
      ? '\n忠实原文事实与核心观点，不要捏造原文不存在的数据或经历。'
      : '';

  return {
    system: `${JOKA_MARKDOWN_CONTRACT}\n${toneGuidance(params.tone)}${structureGuidance}${fidelityRule}\n必须严格按照用户确认的大纲顺序与页数（共 ${validOutline.length} 张）逐页展开，不要增减页数或打乱顺序。`,
    user: `请严格按照以下已确认的 ${validOutline.length} 页大纲，逐页写出完整的小红书图文海报 Markdown（各页用单独一行 === 分隔）：\n\n已确认大纲：\n${outlineLines}${sourceBlock}${extraSuffix}\n\n请直接输出完整 Joka Markdown：`,
    maxTokens: Math.min(8000, Math.max(3200, count * 480 + 500)),
  };
}

/** Parses partial in-flight Markdown stream into live slide chunks without waiting for completion. */
export function parseStreamingSlides(raw: string): string[] {
  let s = raw.replace(/\r\n?/g, '\n');
  s = s.replace(/^\s*```(?:markdown|md|txt)?\s*\n?/i, '');
  s = s.replace(/\n?```\s*$/, '');
  if (!s.trim()) return [];
  return s
    .split(/^\s*={3,}\s*$/m)
    .map((chunk) => chunk.trim())
    .filter((chunk, idx, arr) => chunk.length > 0 || idx === arr.length - 1)
    .filter(Boolean);
}

export function previewSlideBlocks(md: string): string[] {
  const normalized = sanitizeAiMarkdown(md);
  if (!normalized) return [];
  return normalized
    .split(/^\s*===\s*$/m)
    .map((part) => part.trim())
    .filter(Boolean);
}
