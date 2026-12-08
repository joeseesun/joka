# Joka - 选中任意文字，按快捷键生成文字海报与小红书多图组图的桌面工作室
Go 1.27 + MyGo 0.11（系统 WKWebView/WebView2 + 类型化 IPC，无 cgo）+ purego + React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4 + Canvas 2D

数据流：
1. 全局快捷键（主划词/剪贴板 ⌥⌘P / AI 一键生卡 ⌥⌘G / 静默复制 ⌥⇧⌘P / 区域截屏离线 OCR ⌥⇧⌘S / 加入摘录篮 ⌥⌘A）→ goroutine 中 `internal/grab` 抓取选区（无选区时回退读取剪贴板文字/HTML/图片）或调用 Apple Vision OCR 表格重建 → `Studio.deliver` 暂存并发 `captured` 事件 → 页面 `Studio.take` → ClipClassifier 智能路由、海报渲染或自动打开 AI 创作台执行卡片生成 → Go 写剪贴板或保存文件。
2. AI 工作流：`AiStudioModal` / `ContentAiBar` → `Studio.AIComplete` → 本机 CLI Agent（`ai_agents.go` 只读空目录无工具调用）或 HTTP 大模型（`ai_llm.go` + `mygo.Secrets` 钥匙串读取 API Key）→ Markdown 卡片组图（`===` 分页）一键应用并备份历史草稿。
3. 在线更新：`mygo.Updater` 读取 `updates.github` 签名清单，通过 `Studio.CheckUpdate` / `InstallUpdate` / `RelaunchApp` 完成增量或全量验证更新。

海报引擎移植自墨卡 InkCard（qiaomu-pic-share），抓取逻辑移植自乔木闪记 Jot（qiaomu-ob-helper-jot），设置与本机 CLI Agent 体系参考 SubCast。

<directory>
internal/grab/ - 划词抓取与离线 OCR：策略（grab.go）、macOS purego 实现（darwin.go，含密码管理 ConcealedType 拦截）、区域截屏直出 PNG 与离线 Vision OCR（ocr_darwin.go）与 2D 表格重建器（ocr_table.go）
src/assets/ - 工作室品牌视觉资产（logo.png、follow-qr.jpg、reward-qr.png）
src/core/ - 海报领域类型、Markdown（含表格/纯矢量 Mermaid 流程图/隐私打码/贴纸徽章）、手绘纸感引擎（roughDraw）、复古像素抖动滤镜（ditherFilter）、语法高亮、丝绸流场引擎、ClipClassifier 智能路由、零断行长图切片、Visual DNA 中西文配对、32 款主题与 Canvas 渲染器（不依赖桌面 API）
src/lib/ - kv 持久化、偏好/草稿/历史快照/配方存储、PNG iTXt 配方自还原编解码（pngRecipe）、本地字体、自定义快捷键、AI 服务商目录与小红书 Prompt 引擎、ZIP 与导出编码
src/components/ - 悬浮预览舞台、Prism Deck 控制面板（ContentTab / ContentAiBar）、灵感画廊、设置中心（settings/，含常驻版本更新日志）与 AI 创作台（ai/）
src/studio/ - 工作室页面层：App 协调者、无边框可拖拽 StudioHeader、useStudioIntegrations / useStudioKeyboard / usePosterExport / useThemeActions hooks、权限提示与划词 hook
src/native/ - 页面与 Go 的唯一接缝 bridge.ts
tests/ - Vitest 单元测试（background / typography / features / shortcuts / aiPrompts / decorCraft / fusion / wave3 / releaseNotes / exportNaming / slideIsolation）
public/fonts/ - 内置 4 款核心开源离线字体 WOFF2（霞鹜文楷/思源宋体/思源黑体常用 8,281 汉字子集 + 得意黑完整体，共约 7.2 MB）
resources/ - 应用图标 icon.png、macOS Icon Composer 矢量/图层包 AppIcon.icon（编译为 Assets.car）与菜单栏模板图标 tray.png（叠卡卷角剪影）
site/ - Joka 纯静态官网（https://joka.qiaomu.ai/），包含多端下载入口、SEO/PWA、Umami 统计与 Agent Handoff
docs/assets/ - README 与社交预览展示图片
</directory>

<config>
main.go - 组合根：单实例、菜单栏托盘与可配置 macOS Dock 显隐策略（`auto` 仅开窗进 Dock / `always` 常驻 / `never` 纯菜单栏，关闭即隐藏并按策略切换 ActivationPolicy）、无边框工作室窗口（TitleBarHidden）、快捷键 → 抓取 → 显示
studio.go - 绑定给页面的 Studio 服务：划词与选图/静默复制反馈/区域截屏离线 OCR/SHA-256 去重多段摘录篮/安全图片代理拉取（FetchImage）/单图与文件夹导出/选择与打开导出目录/窗口隐藏/设置读写/Keychain/AI 推理与测试/系统信息与外链跳转
studio_test.go - Go 单元测试（导出文件/目录名清洗、重名自动编号与批量文件夹导出、导出设置规范化）
studio_basket_test.go - Go 单元测试（Multi-Grab 摘录篮去重、移除、清空与合成多图投递）
settings.go - Go 侧设置文件 settings.json（全局快捷键、快捷抓图入画布模式 floating/hero/backdrop、macOS Dock 显隐模式 auto/always/never、后台自动检查/静默下载/跳过版本与已见版本记录、默认 AI 引擎、默认导出目录、直接保存与自动访达显示开关、代理），位于 Application Support/Joka
font_cache.go - Go 侧在线字体持久化磁盘缓存服务（FetchCachedFont），将远端 CSS 与 WOFF2/TTF 分片落盘至 UserCacheDir/Joka/fonts 实现断网永久离线复用
ai_llm.go - `mygo.Secrets` 系统钥匙串存取、代理 HTTP 客户端、OpenAI/Anthropic 兼容拉取模型与对话完成
ai_stream.go - OpenAI/Anthropic SSE 流式推理（含非流式 JSON 兜底）、本机 CLI 实时流式输出与按 StreamID 原生取消支持
ai_local.go - 本机 OpenAI 兼容推理服务自动探测（并行扫描 LM Studio / oMLX / vLLM / llama.cpp / MLX / Ollama / Jan / Magpie / KoboldCpp / EXO）与自定义端口探测
ai_agents.go - 本机 AI CLI（Claude Code / Codex / Antigravity CLI / Gemini / Qwen / Kimi / OpenCode）发现、登录态探测与只读执行（含 Windows/POSIX 构建适配 `ai_agents_*.go`）
unsplash.go - Unsplash 免费高清图库检索、1080px 下载与官方 download_location 统计回传（Access Key 存系统钥匙串，复用网络代理，无浏览器 CORS 限制）
updater.go - Ed25519 签名后台定时巡检与静默增量更新引擎（startUpdateLoop / GetUpdateStatus / SkipUpdateVersion / CheckUpdate / InstallUpdate / RelaunchApp 与 UpdateProgress / UpdateStateEvent / OpenSettingsEvent 事件）
ai_test.go - Go 单元测试（Settings 规范化、URL 拼接、OpenAI/Anthropic HTTP mock、各 CLI 输出解析）
tray.go - 菜单栏图标与菜单（划词、打开工作室、打开导出文件夹、偏好设置、动态更新状态与一键重启更新、辅助功能、退出）
mygo.config.ts - 应用名、标识符 ai.qiaomu.joka、0.8.2 版本、macOS `LSUIElement: true`（由 main.go 按 DockMode 动态切换 Regular/Accessory）、Ed25519 更新公钥与 GitHub feed、Developer ID 签名与公证配置
CHANGELOG.md - 版本更新日志（供 `mygo build` 写入在线更新 Manifest）
src/mygo.ts - `mygo generate` 从 studio.go 生成的 TypeScript 客户端，勿手改
index.html - 页面入口，挂载 src/studio/main.tsx
vite.config.ts - React 与 Tailwind 插件，端口 5173 供 mygo dev 加载
package.json - dev / build / generate / typecheck / test 脚本
tsconfig.json - 严格模式 TypeScript 配置
vitest.config.ts - Node 环境纯逻辑测试配置
LICENSE - MIT 开源协议
SECURITY.md - 隐私边界与安全漏洞反馈说明
</config>

规则：页面里的桌面能力只经 src/native/bridge.ts；Go 改动绑定后运行 `bun run generate`；抓取阻塞最长约半秒，只在 goroutine 中调用 grab.Grab；桌面 UI 禁止渐变与浏览器原生 title/alert/confirm。

[PROTOCOL]: Update this header on change, then check CLAUDE.md
