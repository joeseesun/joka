/**
 * [INPUT]: depends on nothing
 * [OUTPUT]: exports SettingsTabId, SettingsSearchItem, SETTINGS_SEARCH_INDEX, and searchSettingsItems matcher for instant settings navigation
 * [POS]: searchable metadata index inside src/components/settings/, powering the left-rail search bar in the full-window Settings workspace
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type SettingsTabId = 'general' | 'ai' | 'shortcuts' | 'advanced' | 'about';

export interface SettingsSearchItem {
  id: string;
  tab: SettingsTabId;
  tabLabel: string;
  title: string;
  desc: string;
  keywords: string[];
}

export const SETTINGS_SEARCH_INDEX: SettingsSearchItem[] = [
  {
    id: 'login',
    tab: 'general',
    tabLabel: '常规与工作流',
    title: '开机自动启动',
    desc: '登录系统后常驻菜单栏，随时快捷键划词做海报',
    keywords: ['开机', '自启', '启动', 'login', 'startup', '菜单栏'],
  },
  {
    id: 'dock',
    tab: 'general',
    tabLabel: '常规与工作流',
    title: '程序坞（Dock）图标显示方式',
    desc: '设置仅开窗显示、始终常驻或纯菜单栏模式',
    keywords: ['dock', '程序坞', '图标', '菜单栏', 'cmd+tab'],
  },
  {
    id: 'capture-image-mode',
    tab: 'general',
    tabLabel: '常规与工作流',
    title: '快捷抓图入画布方式',
    desc: '设置选中图片按快捷键进入画布为自由浮动图、顶部配图或背景',
    keywords: ['抓图', '图片', '浮动', '背景', '顶图', 'capture', 'floating', 'hero'],
  },
  {
    id: 'export-format',
    tab: 'general',
    tabLabel: '常规与工作流',
    title: '默认下载图片格式',
    desc: '切换 PNG 无损、JPG 或 WebP 导出格式',
    keywords: ['导出', '格式', 'png', 'jpg', 'jpeg', 'webp', '下载'],
  },
  {
    id: 'export-dir',
    tab: 'general',
    tabLabel: '常规与工作流',
    title: '默认保存位置与跳过弹窗',
    desc: '配置默认导出文件夹、一键直存与访达自动高亮',
    keywords: ['保存', '目录', '文件夹', '访达', 'finder', 'export', '自动保存'],
  },
  {
    id: 'ai-cli',
    tab: 'ai',
    tabLabel: 'AI 与本机模型',
    title: '本机 AI CLI（免 Key 直连）',
    desc: '自动识别 Claude Code、Codex、Antigravity、Gemini 等本机工具',
    keywords: ['ai', 'cli', 'claude', 'codex', 'agy', 'gemini', 'kimi', '免key', 'agent'],
  },
  {
    id: 'ai-local-server',
    tab: 'ai',
    tabLabel: 'AI 与本机模型',
    title: '本机推理服务自动探测',
    desc: '识别 LM Studio、oMLX、vLLM、llama.cpp、MLX、Ollama 或探测自定义端口',
    keywords: ['本机', '本地', '推理', 'qwen', 'omlx', 'vllm', 'llama', 'mlx', 'lm studio', 'ollama', '端口', 'local'],
  },
  {
    id: 'ai-api',
    tab: 'ai',
    tabLabel: 'AI 与本机模型',
    title: '云端模型 API 与模型搜索',
    desc: '配置 DeepSeek、豆包、硅基流动、OpenRouter、OpenAI 等 API Key（钥匙串加密）',
    keywords: ['api', 'key', 'deepseek', 'doubao', '豆包', '硅基流动', 'openrouter', 'openai', 'anthropic', '模型', '搜索'],
  },
  {
    id: 'permissions',
    tab: 'shortcuts',
    tabLabel: '快捷键与权限',
    title: '辅助功能与屏幕录制权限',
    desc: '授权跨应用划词抓取与区域截屏离线 OCR',
    keywords: ['权限', '辅助功能', '屏幕录制', 'ocr', 'accessibility', 'permission'],
  },
  {
    id: 'global-shortcuts',
    tab: 'shortcuts',
    tabLabel: '快捷键与权限',
    title: '全局划词 / 剪贴板 / AI 生卡 / OCR 快捷键',
    desc: '自定义全局唤醒与 AI 一键生卡热键，支持选区与剪贴板内容',
    keywords: ['快捷键', '热键', '划词', '剪贴板', 'ai', '生卡', '静默', '摘录篮', 'shortcut', 'hotkey'],
  },
  {
    id: 'studio-shortcuts',
    tab: 'shortcuts',
    tabLabel: '快捷键与权限',
    title: '工作室内快捷键自定义',
    desc: '修改复制、下载、切换主题、AI 创作等工作室按键',
    keywords: ['自定义', '工作室快捷键', '键位', '冲突', 'keybinding'],
  },
  {
    id: 'unsplash',
    tab: 'advanced',
    tabLabel: '图库与高级网络',
    title: 'Unsplash 免费高清图库',
    desc: '配置 Unsplash Access Key 或自建代理地址，画布直接搜图',
    keywords: ['unsplash', '图库', '高清图', '素材', '搜图'],
  },
  {
    id: 'proxy',
    tab: 'advanced',
    tabLabel: '图库与高级网络',
    title: '网络代理（HTTP / SOCKS）',
    desc: '配置在线模型与更新检查代理（本机 localhost 服务自动直连绕过）',
    keywords: ['代理', 'proxy', 'clash', 'surge', '网络', 'http'],
  },
  {
    id: 'auto-update',
    tab: 'advanced',
    tabLabel: '图库与高级网络',
    title: '后台自动检查与静默下载更新',
    desc: '管理定时巡检签名清单与后台增量包静默下载开关',
    keywords: ['自动更新', '静默下载', '巡检', 'update'],
  },
  {
    id: 'about-update',
    tab: 'about',
    tabLabel: '关于与更新',
    title: '版本更新日志与立即检查更新',
    desc: '查看当前版本、最新更新记录、问题反馈与赞赏支持',
    keywords: ['关于', '版本', '更新日志', 'changelog', '赞赏', '公众号', 'about'],
  },
];

export function searchSettingsItems(query: string): SettingsSearchItem[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return [];
  return SETTINGS_SEARCH_INDEX.filter((item) => {
    const haystack = `${item.title} ${item.desc} ${item.tabLabel} ${item.keywords.join(' ')}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}
