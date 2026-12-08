/**
 * [INPUT]: depends on react, lucide-react, mergeProviders/isEngineReady/agentProviderId from ../../lib/aiProviders, FoundAgent/Settings from ../../native/bridge
 * [OUTPUT]: exports AiEngineSwitcher custom dropdown popover inside AiStudioModal for instant switching of CLI Agents, ready API providers, and provider models without leaving the modal
 * [POS]: top-right AI engine & model selector inside src/components/ai/, owned by AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu, Settings2, Terminal } from 'lucide-react';
import {
  agentProviderId,
  isEngineReady,
  mergeProviders,
} from '../../lib/aiProviders';
import type { FoundAgent, FoundLocalServer, Settings } from '../../native/bridge';

interface AiEngineSwitcherProps {
  nativeSettings: Settings;
  agents: FoundAgent[];
  localServers?: FoundLocalServer[];
  keyState: Record<string, boolean>;
  engineReady: boolean;
  engineLabel: string;
  activeProviderId: string | null;
  onSelectEngine: (providerId: string, model?: string) => void;
  onOpenAiSettings: () => void;
}

export function AiEngineSwitcher({
  nativeSettings,
  agents,
  localServers = [],
  keyState,
  engineReady,
  engineLabel,
  activeProviderId,
  onSelectEngine,
  onOpenAiSettings,
}: AiEngineSwitcherProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const providers = useMemo(
    () => mergeProviders(nativeSettings.providers, agents, localServers),
    [nativeSettings.providers, agents, localServers],
  );

  const cliProviders = useMemo(
    () =>
      agents.map((ag) => ({
        agent: ag,
        provider: providers[agentProviderId(ag.kind)]!,
        ready: ag.login !== 'needsLogin',
      })),
    [agents, providers],
  );

  const apiProviders = useMemo(
    () =>
      Object.values(providers).filter(
        (p) =>
          p.protocol !== 'cli' &&
          (isEngineReady(p, keyState, agents) || p.id === activeProviderId),
      ),
    [providers, keyState, agents, activeProviderId],
  );

  const activeProvider = activeProviderId ? providers[activeProviderId] : null;
  const activeModels = activeProvider?.models ?? [];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
          engineReady
            ? 'border-[#DFD5FA] bg-white text-[#181426] hover:border-[#7C3AED]'
            : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            engineReady ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
          }`}
        />
        <span className="max-w-[175px] truncate">{engineLabel}</span>
        <ChevronDown
          size={12}
          className={`shrink-0 text-[#7C3AED] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="切换 AI 引擎与模型"
          className="absolute right-0 top-full z-50 mt-1.5 w-[300px] overflow-hidden rounded-xl border border-[#E6E3F0] bg-white shadow-[0_18px_42px_-12px_rgba(24,20,38,0.28)]"
        >
          <div className="max-h-[340px] space-y-2.5 overflow-y-auto p-2.5">
            {cliProviders.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 px-1.5 text-[10.5px] font-semibold text-[#8C85A3]">
                  <Terminal size={10.5} />
                  <span>本机 Agent（零配置）</span>
                </div>
                <div className="space-y-0.5">
                  {cliProviders.map(({ agent, provider, ready }) => {
                    const selected = provider.id === activeProviderId;
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => {
                          onSelectEngine(provider.id, provider.model || undefined);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                          selected
                            ? 'bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                            : 'text-[#181426] hover:bg-[#F7F6FC]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              ready ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                            }`}
                          />
                          <span className="truncate">{provider.name}</span>
                          {!ready && (
                            <span className="shrink-0 rounded bg-[#FFFBEB] px-1 py-0.5 text-[9.5px] font-medium text-[#B45309]">
                              需登录
                            </span>
                          )}
                          {agent.version && ready && (
                            <span className="truncate text-[10px] font-normal text-[#8C85A3]">
                              {provider.model || '默认'}
                            </span>
                          )}
                        </span>
                        {selected && <Check size={13} className="shrink-0 text-[#7C3AED]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center gap-1 px-1.5 text-[10.5px] font-semibold text-[#8C85A3]">
                <Cpu size={10.5} />
                <span>已配置 API / 本地服务</span>
              </div>
              {apiProviders.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-[#8C85A3]">
                  暂未配置 API Key 或本地模型端点
                </p>
              ) : (
                <div className="space-y-0.5">
                  {apiProviders.map((provider) => {
                    const selected = provider.id === activeProviderId;
                    const ready = isEngineReady(provider, keyState, agents);
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => {
                          onSelectEngine(provider.id, provider.model || undefined);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                          selected
                            ? 'bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                            : 'text-[#181426] hover:bg-[#F7F6FC]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              ready ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                            }`}
                          />
                          <span className="truncate">{provider.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {provider.model && (
                            <span className="max-w-[115px] truncate rounded bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] font-normal text-[#57506E]">
                              {provider.model}
                            </span>
                          )}
                          {selected && <Check size={13} className="text-[#7C3AED]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {activeProvider && activeModels.length > 0 && (
              <div className="space-y-1.5 border-t border-[#ECE9F5] pt-2">
                <div className="px-1.5 text-[10.5px] font-semibold text-[#8C85A3]">
                  切换模型（{activeProvider.name}）
                </div>
                <div className="flex flex-wrap gap-1 px-1">
                  {activeModels.map((modelName) => {
                    const active = activeProvider.model === modelName;
                    return (
                      <button
                        key={modelName}
                        type="button"
                        onClick={() => {
                          onSelectEngine(activeProvider.id, modelName);
                          setOpen(false);
                        }}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] transition ${
                          active
                            ? 'border-[#7C3AED] bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                            : 'border-[#E6E3F0] bg-[#FAF9FE] text-[#57506E] hover:border-[#C4B5FD] hover:text-[#181426]'
                        }`}
                      >
                        {modelName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[#ECE9F5] bg-[#FAF9FE] p-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAiSettings();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#6D28D9] transition hover:bg-[#F4F0FF]"
            >
              <Settings2 size={12} />
              <span>前往设置管理 Key 与更多模型…</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
