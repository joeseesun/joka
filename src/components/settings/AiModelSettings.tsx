/**
 * [INPUT]: depends on react, lucide-react, aiProviders helpers, native/bridge AIProviderConfig/FoundAgent/Settings, Tooltip from ../ui/Tooltip, and AiProviderEditors
 * [OUTPUT]: exports AiModelSettings master-detail configurator for Local AI CLIs and 18+ LLM API providers
 * [POS]: Settings › AI 模型 tab modeled on SubCast's ModelSettings (zero gradients, API keys stored strictly in OS Keychain)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useState } from 'react';
import { ChevronDown, Loader2, Plus, RefreshCw, Server } from 'lucide-react';
import {
  AI_GROUPS,
  RECOMMENDED_PROVIDER_IDS,
  agentProviderId,
  isEngineReady,
  localServerToProviderConfig,
  mergeProviders,
  resolveActiveEngine,
} from '../../lib/aiProviders';
import {
  probeLocalServerNative,
  type AIProviderConfig,
  type FoundAgent,
  type FoundLocalServer,
  type Settings,
} from '../../native/bridge';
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
  localServers: FoundLocalServer[];
  localServersChecking: boolean;
  onDetectLocalServers: () => Promise<void>;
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
  localServers,
  localServersChecking,
  onDetectLocalServers,
  onNotify,
}: AiModelSettingsProps) {
  const providersMap = useMemo(
    () => mergeProviders(nativeSettings.providers, agents, localServers),
    [nativeSettings.providers, agents, localServers],
  );
  const activeEngine = useMemo(
    () => resolveActiveEngine(nativeSettings, keyState, agents, localServers),
    [nativeSettings, keyState, agents, localServers],
  );

  const [selectedId, setSelectedId] = useState<string>(
    activeEngine.provider?.id ?? 'deepseek',
  );
  const [moreProviders, setMoreProviders] = useState(false);
  const [probeOpen, setProbeOpen] = useState(false);
  const [probeTarget, setProbeTarget] = useState('');
  const [probing, setProbing] = useState(false);

  const discoveredLocalIds = useMemo(
    () => new Set(localServers.map((s) => s.id)),
    [localServers],
  );
  const savedLocalCustomProviders = useMemo(
    () =>
      Object.values(providersMap).filter(
        (p) => p.group === 'local' && p.id.startsWith('local-') && !discoveredLocalIds.has(p.id),
      ),
    [providersMap, discoveredLocalIds],
  );

  const apiProviders = useMemo(
    () =>
      Object.values(providersMap).filter(
        (p) => p.protocol !== 'cli' && !(p.group === 'local' && (discoveredLocalIds.has(p.id) || p.id.startsWith('local-'))),
      ),
    [providersMap, discoveredLocalIds],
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
    const target = providersMap[id];
    await onSaveNativeSettings({
      ...nativeSettings,
      providers: target
        ? {
            ...(nativeSettings.providers ?? {}),
            [id]: target,
          }
        : nativeSettings.providers,
      activeProvider: id,
      modelChosen: true,
    });
    onNotify(`已将「${target?.name ?? id}」设为默认 AI 引擎`, 'success');
  };

  const handleProbeCustomPort = async () => {
    const target = probeTarget.trim();
    if (!target || probing) return;
    setProbing(true);
    try {
      const found = await probeLocalServerNative(target);
      const cfg = localServerToProviderConfig(found);
      await updateProvider(cfg);
      setSelectedId(cfg.id);
      setProbeTarget('');
      setProbeOpen(false);
      await onDetectLocalServers();
      onNotify(
        found.models.length > 0
          ? `已接入 ${found.name}，发现 ${found.models.length} 个模型（${found.models[0]}）`
          : found.needsKey
            ? `已发现 ${found.name}，请填入对应 API Key`
            : `已接入 ${found.name}`,
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '未检测到可用的本机推理服务', 'error');
    } finally {
      setProbing(false);
    }
  };

  const readyEngines = useMemo(
    () =>
      Object.values(providersMap).filter((p) => {
        if (p.protocol === 'cli') {
          return isEngineReady(p, keyState, agents);
        }
        if (p.group === 'local') {
          return discoveredLocalIds.has(p.id) && (!p.needsKey || Boolean(keyState[p.id]));
        }
        return Boolean(keyState[p.id]);
      }),
    [providersMap, keyState, agents, discoveredLocalIds],
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2.5 rounded-2xl border border-[#DFD5FA] bg-[#FAF9FE] px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                activeEngine.ready ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
              }`}
            />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-[#181426]">
                当前默认引擎：{activeEngine.label}
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                {activeEngine.ready
                  ? '已就绪，可用于 AI 流式多图创作、长文拆卡、润色高亮与配文生成。'
                  : '从下方任选一个本机 AI CLI、本机推理服务，或填入云端 API Key 即可开始使用。'}
              </p>
            </div>
          </div>
          {nativeSettings.autoPicked &&
            activeEngine.provider?.id === nativeSettings.autoPicked &&
            !nativeSettings.modelChosen && (
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#047857]">
                已自动接入本机 AI
              </span>
            )}
        </div>

        {readyEngines.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#ECE9F5] pt-2.5">
            <span className="shrink-0 text-[11px] font-semibold text-[#8C85A3]">
              已就绪 · 快速切换：
            </span>
            {readyEngines.slice(0, 6).map((eng) => {
              const active = activeEngine.provider?.id === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(eng.id);
                    if (!active) void setAsDefault(eng.id);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                      : 'border-[#E6E3F0] bg-white text-[#181426] hover:border-[#C4B5FD] hover:bg-[#F4F0FF]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-white' : 'bg-[#10B981]'
                    }`}
                  />
                  <span>{eng.name}</span>
                </button>
              );
            })}
          </div>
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
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-[#57506E]">
                本机推理服务（免 Key）
              </span>
              <div className="flex items-center gap-0.5">
                <Tooltip content="探测自定义端口（如 oMLX / llama.cpp / vLLM）" side="top">
                  <button
                    type="button"
                    aria-label="探测自定义本机端口"
                    onClick={() => setProbeOpen((v) => !v)}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                      probeOpen
                        ? 'bg-[#EDE9FE] text-[#6D28D9]'
                        : 'text-[#57506E] hover:bg-white hover:text-[#181426]'
                    }`}
                  >
                    <Plus size={12} />
                  </button>
                </Tooltip>
                <Tooltip content="扫描本机推理服务（LM Studio / oMLX / vLLM / llama.cpp / Ollama）" side="top">
                  <button
                    type="button"
                    aria-label="扫描本机推理服务"
                    onClick={() => void onDetectLocalServers()}
                    disabled={localServersChecking}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#57506E] transition-colors hover:bg-white hover:text-[#181426] disabled:opacity-40"
                  >
                    {localServersChecking ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <RefreshCw size={12} />
                    )}
                  </button>
                </Tooltip>
              </div>
            </div>

            {probeOpen && (
              <div className="mb-2 space-y-1.5 rounded-lg border border-[#DFD5FA] bg-white p-2">
                <input
                  type="text"
                  value={probeTarget}
                  onChange={(e) => setProbeTarget(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleProbeCustomPort();
                    }
                  }}
                  placeholder="输入端口如 8000 / 8080"
                  spellCheck={false}
                  className="h-7 w-full rounded-md border border-[#E6E3F0] bg-[#FAF9FE] px-2 text-[11.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
                />
                <button
                  type="button"
                  disabled={!probeTarget.trim() || probing}
                  onClick={() => void handleProbeCustomPort()}
                  className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-md bg-[#7C3AED] text-[11px] font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-45"
                >
                  {probing ? <Loader2 size={11} className="animate-spin" /> : <Server size={11} />}
                  <span>{probing ? '探测中…' : '探测并自动接入'}</span>
                </button>
              </div>
            )}

            {localServers.length === 0 && savedLocalCustomProviders.length === 0 ? (
              <p className="rounded-lg bg-white/70 px-2.5 py-2 text-[11px] leading-relaxed text-[#8C85A3]">
                {localServersChecking
                  ? '正在扫描本机常用推理端口…'
                  : '未检测到运行中的 LM Studio / oMLX / vLLM / llama.cpp / Ollama。启动服务后点刷新，或点 + 探测自定义端口。'}
              </p>
            ) : (
              <div className="space-y-1">
                {localServers.map((srv) => {
                  const active = selectedId === srv.id;
                  const isDef = activeEngine.provider?.id === srv.id;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(srv.id);
                        // Persist discovered local server cleanly so it stays available everywhere
                        const cur = providersMap[srv.id];
                        if (cur && !nativeSettings.providers?.[srv.id]) {
                          void updateProvider(cur);
                        }
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#C4B5FD]'
                          : 'text-[#57506E] hover:bg-white/70 hover:text-[#181426]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          srv.needsKey && !keyState[srv.id] ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
                        }`}
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                        {srv.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#8C85A3]">
                        {isDef
                          ? '默认'
                          : srv.models.length > 0
                            ? `${srv.models.length} 模型`
                            : srv.needsKey
                              ? '需 Key'
                              : '在线'}
                      </span>
                    </button>
                  );
                })}
                {savedLocalCustomProviders.map((p) => {
                  const active = selectedId === p.id;
                  const isDef = activeEngine.provider?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#C4B5FD]'
                          : 'text-[#57506E] hover:bg-white/70 hover:text-[#181426]'
                      }`}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#CBD5E1]" />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                        {p.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-[#8C85A3]">
                        {isDef ? '默认' : '离线'}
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
