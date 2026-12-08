/**
 * [INPUT]: depends on react, lucide-react, aiTestNative/listProviderModelsNative/openExternalNative/setAPIKeyNative/AIProviderConfig/FoundAgent from ../../native/bridge, Tooltip from ../ui/Tooltip
 * [OUTPUT]: exports AgentDetailEditor and ApiProviderEditor subpanels
 * [POS]: right-hand detail editor panels inside src/components/settings/ keeping AiModelSettings.tsx concise (<400 lines)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import {
  aiTestNative,
  listProviderModelsNative,
  openExternalNative,
  setAPIKeyNative,
  type AIProviderConfig,
  type FoundAgent,
} from '../../native/bridge';
import { Tooltip } from '../ui/Tooltip';

export const LOGIN_BADGE: Record<string, { text: string; dot: string; pill: string }> = {
  ready: {
    text: '可用',
    dot: 'bg-[#10B981]',
    pill: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  },
  needsLogin: {
    text: '需要登录',
    dot: 'bg-[#F59E0B]',
    pill: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  unknown: {
    text: '待确认',
    dot: 'bg-[#94A3B8]',
    pill: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  },
};

export function AgentDetailEditor({
  agent,
  provider,
  isDefault,
  onSetDefault,
  onUpdateProvider,
}: {
  agent: FoundAgent;
  provider: AIProviderConfig;
  isDefault: boolean;
  onSetDefault: () => void;
  onUpdateProvider: (next: AIProviderConfig) => Promise<void>;
}) {
  const [modelDraft, setModelDraft] = useState(provider.model);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setModelDraft(provider.model);
    setTestResult(null);
  }, [agent.kind, provider.model]);

  const st = LOGIN_BADGE[agent.login] ?? LOGIN_BADGE.unknown!;

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await aiTestNative({ ...provider, model: modelDraft.trim() });
    setTesting(false);
    setTestResult(
      res.ok
        ? {
            ok: true,
            msg: `可用 ✓ ${res.reply ?? ''} (${(res.latencyMs / 1000).toFixed(1)}s)`,
          }
        : { ok: false, msg: res.error ?? '测试失败' },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-[15px] font-bold text-[#181426]">{agent.name}</h4>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${st.pill}`}
            >
              {st.text}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#57506E]">
            {agent.vendor}
            {agent.version ? ` · ${agent.version}` : ''} · {agent.plan}
          </p>
        </div>

        <button
          type="button"
          disabled={isDefault}
          onClick={onSetDefault}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-3 text-[12px] font-semibold transition ${
            isDefault
              ? 'border border-[#DDD6FE] bg-[#F4F0FF] text-[#6D28D9]'
              : 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
          }`}
        >
          {isDefault && <Check size={13} />}
          <span>{isDefault ? '当前默认' : '设为默认'}</span>
        </button>
      </div>

      {agent.login === 'needsLogin' && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12px] text-[#92400E]">
          <div className="flex items-start gap-2">
            <TerminalSquare size={15} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p>检测到尚未登录。请在终端运行下方命令完成登录后，点左侧刷新：</p>
              <div className="flex items-center justify-between rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1.5">
                <code className="font-mono text-[11.5px] text-[#181426]">
                  {agent.loginCmd}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(agent.loginCmd);
                    setCopiedCmd(true);
                    window.setTimeout(() => setCopiedCmd(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9]"
                >
                  {copiedCmd ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedCmd ? '已复制' : '复制'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-[12px] font-semibold text-[#181426]">
          指定模型（留空则跟随本机 CLI 默认模型）
        </label>
        <input
          type="text"
          value={modelDraft}
          onChange={(e) => setModelDraft(e.target.value)}
          onBlur={() =>
            void onUpdateProvider({ ...provider, model: modelDraft.trim() })
          }
          placeholder="留空推荐，如 sonnet / gpt-5"
          className="h-9 w-full rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] px-3 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
        />
        {(agent.models?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {['', ...(agent.models ?? [])].map((m) => (
              <button
                key={m || '__default'}
                type="button"
                onClick={() => {
                  setModelDraft(m);
                  void onUpdateProvider({ ...provider, model: m });
                }}
                className={`rounded-lg border px-2 py-0.5 text-[11px] transition ${
                  modelDraft === m
                    ? 'border-[#7C3AED] bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                    : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                }`}
              >
                {m || '跟随 CLI 默认'}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => void runTest()}
          disabled={testing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-semibold text-[#181426] transition hover:bg-[#F7F6FC] disabled:opacity-50"
        >
          {testing && <Loader2 size={13} className="animate-spin text-[#7C3AED]" />}
          <span>试一下（Ping）</span>
        </button>
        {testResult && (
          <span
            className={`text-[11.5px] ${
              testResult.ok ? 'text-[#047857]' : 'text-[#DC2626]'
            }`}
          >
            {testResult.msg}
          </span>
        )}
        <span className="ml-auto" />
        <button
          type="button"
          onClick={() => void openExternalNative(agent.installUrl)}
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6D28D9] hover:underline"
        >
          <span>官网说明</span>
          <ExternalLink size={11} />
        </button>
      </div>

      <p className="rounded-lg bg-[#F7F6FC] p-2.5 text-[11px] leading-relaxed text-[#8C85A3]">
        安全隔离说明：Joka 仅在系统临时空目录以只读无工具模式调用本机 CLI，不赋予读写本地项目或执行系统命令的权限。
      </p>
    </div>
  );
}

export function ApiProviderEditor({
  provider,
  hasKey,
  isDefault,
  onSetDefault,
  onUpdateProvider,
  onRefreshKeys,
  onNotify,
}: {
  provider: AIProviderConfig;
  hasKey: boolean;
  isDefault: boolean;
  onSetDefault: () => void;
  onUpdateProvider: (next: AIProviderConfig) => Promise<void>;
  onRefreshKeys: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [model, setModel] = useState(provider.model);
  const [protocol, setProtocol] = useState(provider.protocol || 'openai');
  const [liveModels, setLiveModels] = useState<string[] | null>(null);
  const [modelQuery, setModelQuery] = useState('');
  const [fetchingModels, setFetchingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(
    !provider.needsKey || provider.id === 'custom',
  );

  useEffect(() => {
    setBaseUrl(provider.baseUrl);
    setModel(provider.model);
    setProtocol(provider.protocol || 'openai');
    setKeyInput('');
    setLiveModels(null);
    setModelQuery('');
    setTestResult(null);
    setShowAdvanced(!provider.needsKey || provider.id === 'custom');
  }, [provider.id]);

  useEffect(() => {
    setModel(provider.model);
  }, [provider.model]);

  const currentCfg = (): AIProviderConfig => ({
    ...provider,
    protocol,
    baseUrl: baseUrl.trim(),
    model: model.trim(),
  });

  const syncLiveModels = async (cfg: AIProviderConfig, silentOnError = false) => {
    setFetchingModels(true);
    if (!silentOnError) setTestResult(null);
    try {
      const ids = await listProviderModelsNative(cfg);
      if (ids.length > 0) {
        setLiveModels(ids);
        const keepCurrent = cfg.model.trim() && ids.includes(cfg.model.trim());
        const nextModel = keepCurrent ? cfg.model.trim() : ids[0]!;
        setModel(nextModel);
        await onUpdateProvider({
          ...cfg,
          model: nextModel,
          models: ids,
        });
        setTestResult({
          ok: true,
          msg: `已同步 ${ids.length} 个真实可用模型${!keepCurrent ? `，已自动切换为 ${nextModel}` : ''}`,
        });
      } else if (!silentOnError) {
        setTestResult({ ok: false, msg: '接口未返回模型列表，请手动填写模型名' });
      }
    } catch (err) {
      if (!silentOnError) {
        setTestResult({
          ok: false,
          msg: err instanceof Error ? err.message : '获取模型失败',
        });
      }
    } finally {
      setFetchingModels(false);
    }
  };

  const saveKey = async (autoFetch = true) => {
    if (!keyInput.trim()) return;
    setSavingKey(true);
    try {
      await setAPIKeyNative(provider.id, keyInput.trim());
      setKeyInput('');
      await onRefreshKeys();
      onNotify('API Key 已加密存入系统钥匙串', 'success');
      if (autoFetch && (baseUrl.trim() || protocol === 'anthropic')) {
        await syncLiveModels(currentCfg(), true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存 Key 失败', 'error');
    } finally {
      setSavingKey(false);
    }
  };

  const deleteKey = async () => {
    await setAPIKeyNative(provider.id, '');
    await onRefreshKeys();
    onNotify('已从钥匙串移除 API Key', 'info');
  };

  const fetchModels = async () => {
    if (keyInput.trim()) {
      await saveKey(false);
    }
    const cfg = currentCfg();
    await onUpdateProvider(cfg);
    await syncLiveModels(cfg, false);
  };

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (keyInput.trim()) await saveKey(false);
      const cfg = currentCfg();
      await onUpdateProvider(cfg);
      const res = await aiTestNative(cfg);
      setTestResult(
        res.ok
          ? {
              ok: true,
              msg: `连接成功 ✓ ${res.reply ?? ''} (${(res.latencyMs / 1000).toFixed(1)}s)`,
            }
          : { ok: false, msg: res.error ?? '连接失败' },
      );
    } finally {
      setTesting(false);
    }
  };

  const allModels = useMemo(() => {
    // Once real live models are fetched, strictly prefer them so stale presets never linger
    const source = liveModels ?? provider.models ?? [];
    return Array.from(new Set([...source, ...(model.trim() ? [model.trim()] : [])]));
  }, [liveModels, provider.models, model]);

  const filteredModels = useMemo(() => {
    const tokens = modelQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return allModels;
    return allModels.filter((m) => {
      const lower = m.toLowerCase();
      return tokens.every((tok) => lower.includes(tok));
    });
  }, [allModels, modelQuery]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-[15px] font-bold text-[#181426]">{provider.name}</h4>
          <p className="mt-0.5 text-[11.5px] text-[#57506E]">
            {provider.needsKey
              ? '使用你自己的 API Key，加密存在系统钥匙串中（不写入配置文件）。'
              : '运行在你本机的模型服务，无需 API Key。'}
          </p>
        </div>

        <button
          type="button"
          disabled={isDefault}
          onClick={onSetDefault}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-3 text-[12px] font-semibold transition ${
            isDefault
              ? 'border border-[#DDD6FE] bg-[#F4F0FF] text-[#6D28D9]'
              : 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
          }`}
        >
          {isDefault && <Check size={13} />}
          <span>{isDefault ? '当前默认' : '设为默认'}</span>
        </button>
      </div>

      {(provider.needsKey || provider.group === 'local') && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#181426]">
              <KeyRound size={13} className="text-[#7C3AED]" />
              <span>{provider.needsKey ? 'API Key' : 'API Key（本机服务可选）'}</span>
              {hasKey && (
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                  已保存
                </span>
              )}
            </span>
            {provider.keyUrl && (
              <button
                type="button"
                onClick={() => void openExternalNative(provider.keyUrl!)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline"
              >
                <span>去官网获取</span>
                <ExternalLink size={11} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={hasKey ? '••••••••••••（已存在钥匙串，输入新 Key 可覆盖）' : 'sk-...'}
                autoComplete="off"
                spellCheck={false}
                className="h-9 w-full rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] pl-3 pr-8 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
              />
              <button
                type="button"
                aria-label={showKey ? '隐藏 Key' : '显示 Key'}
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8C85A3] hover:text-[#181426]"
              >
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            <button
              type="button"
              disabled={!keyInput.trim() || savingKey}
              onClick={() => void saveKey()}
              className="inline-flex h-9 items-center rounded-lg bg-[#181426] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2E2744] disabled:opacity-40"
            >
              {savingKey ? '保存中…' : '保存'}
            </button>
            {hasKey && (
              <Tooltip content="从钥匙串清除 Key" side="top">
                <button
                  type="button"
                  aria-label="从钥匙串清除 Key"
                  onClick={() => void deleteKey()}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#8C85A3] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 size={13} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[12px] font-semibold text-[#181426]">
            模型名称
            {allModels.length > 0 && (
              <span className="ml-1.5 font-mono text-[10.5px] font-normal text-[#8C85A3]">
                ({allModels.length} 个可用)
              </span>
            )}
          </label>
          <button
            type="button"
            onClick={() => void fetchModels()}
            disabled={fetchingModels}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#6D28D9] hover:underline disabled:opacity-50"
          >
            {fetchingModels ? (
              <Loader2 size={11} className="animate-spin" />
            ) : (
              <RefreshCw size={11} />
            )}
            <span>
              {provider.group === 'local' ? '刷新本机模型列表' : '拉取在线模型列表'}
            </span>
          </button>
        </div>
        <input
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          onBlur={() => void onUpdateProvider(currentCfg())}
          placeholder="如 deepseek-chat / qwen4-35b-a3b / gpt-4.1-mini"
          spellCheck={false}
          className="h-9 w-full rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] px-3 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
        />
        {allModels.length >= 6 && (
          <div className="relative pt-0.5">
            <Search
              size={12}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8C85A3]"
            />
            <input
              type="text"
              value={modelQuery}
              onChange={(e) => setModelQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredModels.length > 0) {
                  e.preventDefault();
                  const picked = filteredModels[0]!;
                  setModel(picked);
                  void onUpdateProvider({ ...currentCfg(), model: picked });
                }
              }}
              placeholder={`搜索 ${allModels.length} 个模型（支持多词，如 qwen 35b / deepseek）…`}
              spellCheck={false}
              className="h-8 w-full rounded-lg border border-[#E6E3F0] bg-white pl-7 pr-16 text-[11.5px] text-[#181426] outline-none focus:border-[#7C3AED]"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {modelQuery.trim() && (
                <>
                  <span className="font-mono text-[10px] text-[#8C85A3]">
                    {filteredModels.length}/{allModels.length}
                  </span>
                  <button
                    type="button"
                    aria-label="清空模型搜索"
                    onClick={() => setModelQuery('')}
                    className="inline-flex h-4 w-4 items-center justify-center rounded text-[#8C85A3] hover:bg-[#F5F4FA] hover:text-[#181426]"
                  >
                    <X size={11} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {allModels.length > 0 && (
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto overflow-x-hidden pt-1">
            {filteredModels.length > 0 ? (
              filteredModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setModel(m);
                    void onUpdateProvider({ ...currentCfg(), model: m });
                  }}
                  className={`max-w-full truncate rounded-lg border px-2 py-0.5 text-[11px] transition-colors ${
                    model === m
                      ? 'border-[#7C3AED] bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                  }`}
                >
                  {m}
                </button>
              ))
            ) : (
              <p className="py-1 text-[11px] text-[#8C85A3]">
                未找到匹配「{modelQuery.trim()}」的模型，可直接在上方输入框手动填写
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => void testConnection()}
          disabled={testing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-semibold text-[#181426] transition hover:bg-[#F7F6FC] disabled:opacity-50"
        >
          {testing && <Loader2 size={13} className="animate-spin text-[#7C3AED]" />}
          <span>测试连接</span>
        </button>
        {testResult && (
          <span
            className={`text-[11.5px] ${
              testResult.ok ? 'text-[#047857]' : 'text-[#DC2626]'
            }`}
          >
            {testResult.msg}
          </span>
        )}
        <span className="ml-auto" />
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#57506E] hover:text-[#181426]"
        >
          <span>高级配置</span>
          <ChevronDown
            size={12}
            className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {showAdvanced && (
        <div className="space-y-2.5 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block text-[11px] font-semibold text-[#57506E]">
                协议类型
              </span>
              <select
                value={protocol}
                onChange={(e) => {
                  const nextProto = e.target.value;
                  setProtocol(nextProto);
                  void onUpdateProvider({ ...currentCfg(), protocol: nextProto });
                }}
                className="h-8 w-full rounded-lg border border-[#E6E3F0] bg-white px-2 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED]"
              >
                <option value="openai">OpenAI 兼容</option>
                <option value="anthropic">Anthropic Messages</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="block text-[11px] font-semibold text-[#57506E]">
                接口地址（Base URL）
              </span>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                onBlur={() => void onUpdateProvider(currentCfg())}
                placeholder="https://api.example.com/v1"
                spellCheck={false}
                className="h-8 w-full rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
