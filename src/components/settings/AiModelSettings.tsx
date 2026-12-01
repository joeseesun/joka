/**
 * [INPUT]: depends on react, lucide-react, aiProviders helpers, native/bridge AIProviderConfig/FoundAgent/Settings, Tooltip from ../ui/Tooltip, and AiProviderEditors
 * [OUTPUT]: exports AiModelSettings master-detail configurator for Local AI CLIs and 18+ LLM API providers
 * [POS]: Settings › AI 模型 tab modeled on SubCast's ModelSettings (zero gradients, API keys stored strictly in OS Keychain)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useState } from 'react';
import { ChevronDown, Loader2, RefreshCw } from 'lucide-react';
import {
  AI_GROUPS,
  RECOMMENDED_PROVIDER_IDS,
  agentProviderId,
  mergeProviders,
  resolveActiveEngine,
} from '../../lib/aiProviders';
import type { AIProviderConfig, FoundAgent, Settings } from '../../native/bridge';
import { Tooltip } from '../ui/Tooltip';
import {
  AgentDetailEditor,
  ApiProviderEditor,
  LOGIN_BADGE,
} from './AiProviderEditors';

interface AiModelSettingsProps {
  nativeSettings: Settings;
  onSaveNativeSettings: (next: Settings) => Promise<void>;
  keyState: Record<string, boolean>;
  onRefreshKeys: () => Promise<void>;
  agents: FoundAgent[];
  agentsChecking: boolean;
  onDetectAgents: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function AiModelSettings({
  nativeSettings,
  onSaveNativeSettings,
  keyState,
  onRefreshKeys,
  agents,
  agentsChecking,
  onDetectAgents,
  onNotify,
}: AiModelSettingsProps) {
  const providersMap = useMemo(
    () => mergeProviders(nativeSettings.providers, agents),
    [nativeSettings.providers, agents],
  );
  const activeEngine = useMemo(
    () => resolveActiveEngine(nativeSettings, keyState, agents),
    [nativeSettings, keyState, agents],
  );

  const [selectedId, setSelectedId] = useState<string>(
    activeEngine.provider?.id ?? 'deepseek',
  );
  const [moreProviders, setMoreProviders] = useState(false);

  const apiProviders = useMemo(
    () => Object.values(providersMap).filter((p) => p.protocol !== 'cli'),
    [providersMap],
  );
  const featuredApis = useMemo(() => {
    const picked = apiProviders.filter(
      (p) =>
        p.id !== 'custom' &&
        (p.id === activeEngine.provider?.id ||
          keyState[p.id] ||
          RECOMMENDED_PROVIDER_IDS.includes(p.id) ||
          p.id === selectedId),
    );
    return picked.slice(0, 5);
  }, [apiProviders, activeEngine.provider?.id, keyState, selectedId]);
  const restApis = useMemo(
    () => apiProviders.filter((p) => p.id !== 'custom' && !featuredApis.includes(p)),
    [apiProviders, featuredApis],
  );

  const currentProvider = providersMap[selectedId] ?? providersMap.deepseek!;
  const isDefault = activeEngine.provider?.id === currentProvider.id;
  const matchedAgent =
    currentProvider.protocol === 'cli'
      ? agents.find((a) => agentProviderId(a.kind) === currentProvider.id)
      : undefined;

  const updateProvider = async (nextCfg: AIProviderConfig) => {
    await onSaveNativeSettings({
      ...nativeSettings,
      providers: {
        ...(nativeSettings.providers ?? {}),
        [nextCfg.id]: nextCfg,
      },
    });
  };

  const setAsDefault = async (id: string) => {
    await onSaveNativeSettings({
      ...nativeSettings,
      activeProvider: id,
      modelChosen: true,
    });
    onNotify(`已将「${providersMap[id]?.name ?? id}」设为默认 AI 引擎`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-[#181426]">
            当前默认引擎：{activeEngine.label}
          </p>
          <p className="text-[11px] text-[#57506E]">
            {activeEngine.ready
              ? '已就绪，可用于「AI 创作」、长文拆小红书多图、金句润色和配文生成。'
              : '请从下方选择已登录的本机 AI CLI，或填写任意服务商 API Key。'}
          </p>
        </div>
        {nativeSettings.autoPicked &&
          activeEngine.provider?.id === nativeSettings.autoPicked &&
          !nativeSettings.modelChosen && (
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-medium text-[#047857]">
              已自动接入本机 AI
            </span>
          )}
      </div>

      <div className="grid min-h-[380px] grid-cols-1 gap-4 md:grid-cols-[235px_minmax(0,1fr)]">
        <aside className="space-y-3 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-2.5">
          <div>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-[#57506E]">
                本机 AI（免 Key）
              </span>
              <Tooltip content="重新扫描本机 CLI 工具" side="top">
                <button
                  type="button"
                  aria-label="重新扫描本机 CLI 工具"
                  onClick={() => void onDetectAgents()}
                  disabled={agentsChecking}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition hover:bg-white hover:text-[#181426] disabled:opacity-40"
                >
                  {agentsChecking ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <RefreshCw size={12} />
                  )}
                </button>
              </Tooltip>
            </div>
            {agents.length === 0 ? (
              <p className="rounded-lg bg-white/70 px-2.5 py-2 text-[11px] leading-relaxed text-[#8C85A3]">
                {agentsChecking
                  ? '正在扫描本机 CLI…'
                  : '未检测到 Claude Code、Codex、Antigravity CLI 等工具。安装登录后点右上角刷新即可免 Key 使用。'}
              </p>
            ) : (
              <div className="space-y-1">
                {agents.map((ag) => {
                  const id = agentProviderId(ag.kind);
                  const active = selectedId === id;
                  const isDef = activeEngine.provider?.id === id;
                  const st = LOGIN_BADGE[ag.login] ?? LOGIN_BADGE.unknown!;
                  return (
                    <button
                      key={ag.kind}
                      type="button"
                      onClick={() => setSelectedId(id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                        active
                          ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#C4B5FD]'
                          : 'text-[#57506E] hover:bg-white/70 hover:text-[#181426]'
                      }`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                        {ag.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#8C85A3]">
                        {isDef ? '默认' : st.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[#E6E3F0] pt-2.5">
            <p className="mb-1.5 px-1 text-[11px] font-bold text-[#57506E]">
              API 大模型（Key 存钥匙串）
            </p>
            <div className="space-y-1">
              {featuredApis.map((p) => {
                const active = selectedId === p.id;
                const ready = !p.needsKey || Boolean(keyState[p.id]);
                const isDef = activeEngine.provider?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                      active
                        ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#C4B5FD]'
                        : 'text-[#57506E] hover:bg-white/70 hover:text-[#181426]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        ready ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                      {p.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-[#8C85A3]">
                      {isDef ? '默认' : ready ? '已填 Key' : ''}
                    </span>
                  </button>
                );
              })}

              {providersMap.custom && (
                <button
                  type="button"
                  onClick={() => setSelectedId('custom')}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                    selectedId === 'custom'
                      ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#C4B5FD]'
                      : 'text-[#57506E] hover:bg-white/70 hover:text-[#181426]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      keyState.custom ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'
                    }`}
                  />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                    {providersMap.custom.name}
                  </span>
                </button>
              )}
            </div>

            {restApis.length > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setMoreProviders((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11px] font-medium text-[#6D28D9] transition hover:bg-[#F4F0FF]"
                >
                  <span>
                    {moreProviders
                      ? '收起更多服务商'
                      : `更多服务商 (${restApis.length})`}
                  </span>
                  <ChevronDown
                    size={12}
                    className={`transition-transform ${moreProviders ? 'rotate-180' : ''}`}
                  />
                </button>
                {moreProviders && (
                  <div className="mt-1.5 max-h-48 space-y-2 overflow-y-auto pr-0.5">
                    {AI_GROUPS.map((g) => {
                      const items = restApis.filter((x) => x.group === g.id);
                      if (!items.length) return null;
                      return (
                        <div key={g.id} className="space-y-0.5">
                          <p className="px-1.5 text-[10px] font-semibold text-[#8C85A3]">
                            {g.name}
                          </p>
                          {items.map((x) => (
                            <button
                              key={x.id}
                              type="button"
                              onClick={() => setSelectedId(x.id)}
                              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11.5px] transition ${
                                selectedId === x.id
                                  ? 'bg-white font-semibold text-[#181426] ring-1 ring-[#C4B5FD]'
                                  : 'text-[#57506E] hover:bg-white/70'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  !x.needsKey || keyState[x.id]
                                    ? 'bg-[#10B981]'
                                    : 'bg-[#CBD5E1]'
                                }`}
                              />
                              <span className="truncate">{x.name}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        <div className="rounded-xl border border-[#ECE9F5] bg-white p-4">
          {matchedAgent ? (
            <AgentDetailEditor
              agent={matchedAgent}
              provider={currentProvider}
              isDefault={isDefault}
              onSetDefault={() => void setAsDefault(currentProvider.id)}
              onUpdateProvider={updateProvider}
            />
          ) : (
            <ApiProviderEditor
              key={currentProvider.id}
              provider={currentProvider}
              hasKey={Boolean(keyState[currentProvider.id])}
              isDefault={isDefault}
              onSetDefault={() => void setAsDefault(currentProvider.id)}
              onUpdateProvider={updateProvider}
              onRefreshKeys={onRefreshKeys}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
    </div>
  );
}
