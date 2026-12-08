/**
 * [INPUT]: depends on AIProviderConfig and FoundAgent from ../native/bridge
 * [OUTPUT]: exports AI_PRESETS, AI_GROUPS, agentProviderId, agentToProviderConfig, mergeProviders, resolveActiveEngine
 * [POS]: SubCast-style provider catalogue & resolution layer inside src/lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  AIProviderConfig,
  FoundAgent,
  FoundLocalServer,
  Settings,
} from '../native/bridge';

export const RECOMMENDED_PROVIDER_IDS = ['deepseek', 'doubao', 'siliconflow', 'openrouter'];

export const AI_GROUPS: { id: 'relay' | 'provider' | 'local'; name: string; note: string }[] = [
  { id: 'provider', name: '模型厂商', note: '官方直连接口' },
  { id: 'relay', name: '聚合平台', note: '一个 Key 用多家模型' },
  { id: 'local', name: '本机服务', note: '本地部署免 Key' },
];

const openaiPreset = (
  id: string,
  name: string,
  group: 'provider' | 'relay' | 'local',
  baseUrl: string,
  keyUrl: string | undefined,
  models: string[] = [],
  needsKey = group !== 'local',
): AIProviderConfig => ({
  id,
  name,
  group,
  protocol: 'openai',
  baseUrl,
  model: models[0] ?? '',
  models,
  needsKey,
  keyUrl,
});

export const AI_PRESETS: AIProviderConfig[] = [
  openaiPreset(
    'deepseek',
    'DeepSeek',
    'provider',
    'https://api.deepseek.com/v1',
    'https://platform.deepseek.com/api_keys',
    ['deepseek-chat', 'deepseek-reasoner'],
  ),
  openaiPreset(
    'doubao',
    '豆包（火山方舟）',
    'provider',
    'https://ark.cn-beijing.volces.com/api/v3',
    'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
    ['doubao-seed-1-6-251015', 'doubao-seed-1-6-flash-250828'],
  ),
  openaiPreset(
    'siliconflow',
    '硅基流动',
    'relay',
    'https://api.siliconflow.cn/v1',
    'https://cloud.siliconflow.cn/account/ak',
    ['deepseek-ai/DeepSeek-V3.2', 'Qwen/Qwen3-235B-A22B-Instruct-2507'],
  ),
  openaiPreset(
    'openrouter',
    'OpenRouter',
    'relay',
    'https://openrouter.ai/api/v1',
    'https://openrouter.ai/settings/keys',
    ['anthropic/claude-sonnet-4.5', 'openai/gpt-4.1', 'google/gemini-2.5-flash'],
  ),
  {
    id: 'anthropic',
    name: 'Claude（Anthropic）',
    group: 'provider',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-5',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'],
    needsKey: true,
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  openaiPreset(
    'openai',
    'OpenAI',
    'provider',
    'https://api.openai.com/v1',
    'https://platform.openai.com/api-keys',
    ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o'],
  ),
  openaiPreset(
    'google-gemini',
    'Google Gemini',
    'provider',
    'https://generativelanguage.googleapis.com/v1beta/openai',
    'https://aistudio.google.com/app/apikey',
    ['gemini-2.5-flash', 'gemini-2.5-pro'],
  ),
  openaiPreset(
    'moonshot',
    'Kimi（月之暗面）',
    'provider',
    'https://api.moonshot.cn/v1',
    'https://platform.moonshot.cn/console/api-keys',
    ['kimi-k2-0905-preview', 'moonshot-v1-8k'],
  ),
  openaiPreset(
    'zhipu',
    '智谱 GLM',
    'provider',
    'https://open.bigmodel.cn/api/paas/v4',
    'https://open.bigmodel.cn/usercenter/apikeys',
    ['glm-4.5-air', 'glm-4.5'],
  ),
  openaiPreset(
    'qwen-cn',
    '通义千问（百炼）',
    'provider',
    'https://dashscope.aliyuncs.com/compatible-mode/v1',
    'https://bailian.console.aliyun.com/?apiKey=1',
    ['qwen-plus', 'qwen-max', 'qwen-turbo'],
  ),
  openaiPreset(
    'minimax-cn',
    'MiniMax',
    'provider',
    'https://api.minimaxi.com/v1',
    'https://platform.minimaxi.com/user-center/basic-information/interface-key',
    ['MiniMax-M2'],
  ),
  openaiPreset(
    'stepfun',
    '阶跃星辰',
    'provider',
    'https://api.stepfun.com/v1',
    'https://platform.stepfun.com/interface-key',
    ['step-2-16k'],
  ),
  openaiPreset(
    'groq',
    'Groq',
    'provider',
    'https://api.groq.com/openai/v1',
    'https://console.groq.com/keys',
    ['llama-3.3-70b-versatile'],
  ),
  openaiPreset(
    'xai',
    'xAI（Grok）',
    'provider',
    'https://api.x.ai/v1',
    'https://console.x.ai',
    ['grok-3-mini', 'grok-3'],
  ),
  openaiPreset(
    'tokendance',
    'TokenDance',
    'relay',
    'https://tokendance.space/gateway/v1',
    'https://tokendance.space/keys',
    ['deepseek-chat', 'claude-sonnet-4-5'],
  ),
  openaiPreset(
    'opencode-go',
    'OpenCode Go',
    'relay',
    'https://opencode.ai/zen/go/v1',
    'https://opencode.ai/auth',
    ['deepseek-chat'],
  ),
  openaiPreset(
    'ollama',
    'Ollama',
    'local',
    'http://127.0.0.1:11434/v1',
    undefined,
    ['qwen3:8b', 'gemma3:12b'],
  ),
  openaiPreset(
    'lmstudio',
    'LM Studio',
    'local',
    'http://127.0.0.1:1234/v1',
    undefined,
    [],
  ),
  openaiPreset(
    'magpie',
    'Magpie',
    'local',
    'http://127.0.0.1:3425/v1',
    'https://github.com/yetone/magpie',
    [],
  ),
  openaiPreset(
    'custom',
    '自定义（OpenAI 兼容）',
    'provider',
    '',
    undefined,
    [],
    true,
  ),
];

export const agentProviderId = (kind: string): string => `cli-${kind}`;

export function agentToProviderConfig(agent: FoundAgent): AIProviderConfig {
  return {
    id: agentProviderId(agent.kind),
    name: agent.name,
    group: 'cli',
    protocol: 'cli',
    baseUrl: 'local',
    model: '',
    models: agent.models ?? [],
    needsKey: false,
    keyUrl: agent.installUrl,
  };
}

export function localServerToProviderConfig(srv: FoundLocalServer): AIProviderConfig {
  return {
    id: srv.id,
    name: srv.name,
    group: 'local',
    protocol: 'openai',
    baseUrl: srv.baseUrl,
    model: srv.models[0] ?? '',
    models: srv.models ?? [],
    needsKey: srv.needsKey,
  };
}

export function mergeProviders(
  saved?: Record<string, AIProviderConfig>,
  agents: FoundAgent[] = [],
  localServers: FoundLocalServer[] = [],
): Record<string, AIProviderConfig> {
  const merged: Record<string, AIProviderConfig> = {};
  for (const preset of AI_PRESETS) {
    const existing = saved?.[preset.id];
    merged[preset.id] = existing
      ? {
          ...preset,
          ...existing,
          models: existing.models?.length ? existing.models : preset.models,
        }
      : { ...preset };
  }
  // Preserve any custom/discovered local inference servers already persisted in settings.json
  if (saved) {
    for (const [id, cfg] of Object.entries(saved)) {
      if (!merged[id] && cfg.protocol !== 'cli') {
        merged[id] = { ...cfg };
      }
    }
  }
  // Overlay live discovered local inference servers (LM Studio, oMLX, vLLM, llama.cpp, MLX, Ollama, etc.)
  for (const srv of localServers) {
    const base = localServerToProviderConfig(srv);
    const existing = merged[srv.id];
    const liveModels = srv.models?.length ? srv.models : (existing?.models ?? []);
    const chosenModel =
      existing?.model && (!liveModels.length || liveModels.includes(existing.model))
        ? existing.model
        : (liveModels[0] ?? existing?.model ?? '');
    merged[srv.id] = {
      ...base,
      ...(existing ?? {}),
      name: srv.name || existing?.name || base.name,
      baseUrl: existing?.baseUrl?.trim() ? existing.baseUrl : srv.baseUrl,
      models: liveModels,
      model: chosenModel,
      needsKey: srv.needsKey,
    };
  }
  for (const ag of agents) {
    const id = agentProviderId(ag.kind);
    const base = agentToProviderConfig(ag);
    const existing = saved?.[id];
    merged[id] = existing
      ? {
          ...base,
          ...existing,
          models: existing.models?.length ? existing.models : base.models,
        }
      : base;
  }
  return merged;
}

export function isEngineReady(
  provider: AIProviderConfig | undefined,
  keyState: Record<string, boolean>,
  agents: FoundAgent[],
): boolean {
  if (!provider) return false;
  if (provider.protocol === 'cli') {
    const kind = provider.id.replace(/^cli-/, '');
    const found = agents.find((a) => a.kind === kind);
    return Boolean(found && found.login !== 'needsLogin');
  }
  if (!provider.needsKey) {
    return provider.group === 'local' ? Boolean(provider.baseUrl.trim()) : true;
  }
  return Boolean(keyState[provider.id]);
}

export function resolveActiveEngine(
  settings: Settings,
  keyState: Record<string, boolean>,
  agents: FoundAgent[],
  localServers: FoundLocalServer[] = [],
): { provider: AIProviderConfig | null; ready: boolean; label: string } {
  const providers = mergeProviders(settings.providers, agents, localServers);
  const chosenId = settings.activeProvider;
  if (chosenId && providers[chosenId]) {
    const p = providers[chosenId]!;
    const ready = isEngineReady(p, keyState, agents);
    const label = p.model ? `${p.name} · ${p.model}` : p.name;
    return { provider: p, ready, label };
  }
  const readyAgent = agents.find((a) => a.login === 'ready') ?? agents[0];
  if (readyAgent) {
    const p = providers[agentProviderId(readyAgent.kind)]!;
    return {
      provider: p,
      ready: readyAgent.login !== 'needsLogin',
      label: p.model ? `${p.name} · ${p.model}` : p.name,
    };
  }
  const withKey = Object.values(providers).find(
    (p) => p.protocol !== 'cli' && p.needsKey && keyState[p.id],
  );
  if (withKey) {
    return {
      provider: withKey,
      ready: true,
      label: withKey.model ? `${withKey.name} · ${withKey.model}` : withKey.name,
    };
  }
  const fallback = providers.deepseek ?? AI_PRESETS[0]!;
  return { provider: fallback, ready: false, label: '未配置 AI 引擎' };
}
