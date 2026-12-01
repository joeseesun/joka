# Joka - 选中任意文字，按快捷键生成文字海报的 macOS 菜单栏应用
Go 1.27 + MyGo 0.11（系统 WKWebView + 类型化 IPC，无 cgo）+ purego + React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4 + Canvas 2D

数据流：全局快捷键 ⌥⇧P（主线程）→ goroutine 中 internal/grab 抓取选区 → Studio.deliver 暂存并发 captured 事件 → 页面 Studio.take → 海报渲染 → Go 写剪贴板或保存文件。
海报引擎移植自墨卡 InkCard（qiaomu-pic-share），抓取逻辑移植自乔木闪记 Jot（qiaomu-ob-helper-jot）。

<directory>
internal/grab/ - 划词抓取：策略（grab.go）与 macOS purego 实现（darwin.go）分离
src/assets/ - 工作室品牌视觉资产（裁剪后的透明叠卡 logo.png）
src/core/ - 海报领域类型、Markdown 与排版、26 款主题、字体加载与 Canvas 渲染器（来自墨卡，不依赖桌面 API）
src/lib/ - kv 持久化、偏好/草稿/配方存储、本地字体、ZIP 与导出编码
src/components/ - 悬浮预览舞台、Prism Deck 控制面板、灵感画廊等 UI 组件（ui/ 子目录为原语）
src/studio/ - 工作室页面层：App 协调者、悬浮毛玻璃顶栏、权限提示与划词订阅 hook
src/native/ - 页面与 Go 的唯一接缝 bridge.ts
tests/ - 海报引擎的 Vitest 单元测试
resources/ - 应用图标 icon.png（macOS squircle 叠卡图标）与菜单栏模板图标 tray.png（叠卡卷角剪影）
site/ - Joka 纯静态官网（https://joka.qiaomu.ai/），包含多端下载入口、SEO/PWA、Umami 统计与 Agent Handoff
docs/assets/ - README 与社交预览展示图片
</directory>

<config>
main.go - 组合根：单实例、无 Dock 图标、工作室窗口（关闭即隐藏）、快捷键 → 抓取 → 显示
studio.go - 绑定给页面的 Studio 服务：Take/Status/SetShortcut/GrantAccess/CopyImage/SaveImage/Reveal 与 captured 事件
settings.go - Go 侧设置文件 settings.json（仅快捷键），位于 Application Support/Joka
tray.go - 菜单栏图标与菜单
mygo.config.ts - 应用名、标识符 ai.qiaomu.joka、Developer ID 签名与公证配置、构建命令与 LSUIElement
src/mygo.ts - `mygo generate` 从 studio.go 生成的 TypeScript 客户端，勿手改
index.html - 页面入口，挂载 src/studio/main.tsx
vite.config.ts - React 与 Tailwind 插件，端口 5173 供 mygo dev 加载
package.json - dev / build / generate / typecheck / test 脚本
tsconfig.json - 严格模式 TypeScript 配置
vitest.config.ts - Node 环境纯逻辑测试配置
LICENSE - MIT 开源协议
SECURITY.md - 隐私边界与安全漏洞反馈说明
</config>

规则：页面里的桌面能力只经 src/native/bridge.ts；Go 改动绑定后运行 `bun run generate`；抓取阻塞最长约半秒，只在 goroutine 中调用 grab.Grab。

[PROTOCOL]: Update this header on change, then check CLAUDE.md
