# Joka

**中文** | [English](#english)

![Joka 桌面工作室真实界面](docs/assets/studio-hero.png)

> **选中任意文字，按一下快捷键 ⌥⌘P，它就成了一张高清文字海报。**
> **Select any text on macOS, press `⌥⌘P`, and turn it into a publication-grade poster locally.**

[官网首页](https://joka.qiaomu.ai/) · [下载安装包](https://github.com/joeseesun/joka/releases/latest) · [Agent 安装说明](https://joka.qiaomu.ai/llms.txt) · [MIT License](LICENSE)

**已验证：** `bun run typecheck` · `bun run test`（118 项 Vitest + `go test ./...`）· `go vet ./...` · Apple Developer ID 签名与公证 · Ed25519 签名在线自动更新

---

## 这是什么

Joka 是一个轻量、零云端依赖的桌面文字海报与自由画布工作室（基于 [MyGo](https://github.com/egoist/mygo) 与系统 WebView 构建，内置 4 款核心开源离线字体，安装包仅约 12–15 MB）。

在 macOS 上，它常驻菜单栏：在浏览器、微信读书、备忘录、PDF 或编辑器里选中一段话，按下 **⌥⌘P**，工作室立即带着文本和出处弹出；挑一款版式与开源字体，微调留白或高光笔触，双击画布即可复制高清图，或导出 2× PNG / WebP / 多图 ZIP。

---

## 核心能力

| 能力 | 你能得到什么 |
| --- | --- |
| **全局划词 / 静默复制 / 摘录篮** | `⌥⌘P` 划词开窗、`⌥⇧⌘P` 静默直接复制成图进剪贴板、`⌥⌘A` 跨应用多段摘录（自动去重）一键合成多图组图 |
| **区域截屏离线 OCR & 表格重建** | 按 `⌥⇧⌘S` 框选屏幕，Apple Vision 离线识别文字并自动重建 2D Markdown 表格（支持一键切回纯文本） |
| **无边框悬浮工作室** | 去掉冗余原生标题栏，拖拽区、快捷键入口、摘录篮胶囊、设置齿轮与关闭隐藏按钮一体化融入悬浮顶栏 |
| **AI 创作 & 小红书拆多图** | 内置「写小红书多图」「长文拆多图」「润色高亮」「配文与标签」，自动按 `===` 分页并备份历史草稿 |
| **本机 AI 免 Key + 大模型** | 自动识别已登录的 Claude Code / Codex / Antigravity CLI 等免 Key 直连，并支持 DeepSeek / 豆包等 18+ API（Key 存系统钥匙串） |
| **无痕剪贴板 & 隐私打码** | 自动拦截密码管理器 `ConcealedType` 剪贴板；支持 `||#/@/~/*||` 四种不绘明文隐私打码与一键离线正则脱敏 |
| **33 款版式 × 纯净画布 × 自定义尺寸** | 覆盖 33 款精选版式（含零边框「纯净画布」与自定义画布像素尺寸/6 款社媒预设）、10 款设计背景与 4 款有机丝绸流场底板，支持从配图提取 70° 互补丝绸底板 |
| **Figma/Keynote 级自由画布交互** | 支持自由浮动图片（浮于/衬于文字、圆角/浮影/拍立得/圆形/拱窗/无框、一键本地纯色抠底）、自由浮动文本框、自由手绘涂鸦、完整 Markdown 自由文字（`T` 键直出）、50 步统一全画布撤销重做、Shift/拉框多选与 6 向对齐均分、等距智能参考线、四角对角锚点缩放、水平翻转、图层锁定与 `35%–300%` 布局级无损缩放 |
| **快捷抓图模式可配置** | 选中图片按全局快捷键默认以「自由浮动图」入画布（不覆盖原有排版，支持一键改作背景），可在通用设置自由切换「自由浮动图 / 顶部配图 / 画布背景」 |
| **4 款核心离线字体 + 磁盘永久缓存** | 随包离线内置霞鹜文楷、思源宋体、思源黑体（8,281 常用汉字 WOFF2 子集）与得意黑完整体，断网秒出；其余 8 款开源字体首次联网后自动持久化缓存至本机磁盘，后续断网永久复用；叠加 6 套 Visual DNA 西文配对与本地字体导入 |
| **8 宫格灵感画廊** | 按 `G` 键用你当前的文字同屏渲染动态美学配方，点选套用或直接复制 2× 高清图（`⇧G` 切换相册总览） |
| **Markdown、流程图、表格与徽章** | 完整保留单换行，支持纯矢量 `mermaid` 流程图、4 种有序编号、代码语法高亮（行号 + Diff `+/-`）、GFM 表格、正文单图/双列插图与矢量贴纸徽章 |
| **手绘纸感、复古滤镜与 PNG 自还原** | 一键手绘纸感笔触、初代 Mac / 复古版画 / 孔版双色 3 种复古抖动滤镜、原生区域截屏直出丝绸卡；导出 PNG 自动嵌入 `iTXt` 配方，拖回即恢复可编辑工程 |
| **零断行长图切片与出版级排版** | 盘古之白、全角标点挤压、首字下沉、多图文件夹直出，以及自适应长图零断行智能切分为 `3:4`/`4:5`/`1:1` 卡片组 |
| **签名在线更新** | 内置 Ed25519 签名验证在线检查更新与无感增量升级，无感保持最新版 |

---

## 多平台下载与兼容矩阵

| 平台 | 状态 | 签名 / 公证 | 下载地址 | 能力边界 |
| --- | --- | --- | --- | --- |
| **macOS (Apple Silicon)** | 正式版 | Developer ID 签名 + Apple 公证 | [Joka-0.8.2-arm64.dmg](https://joka.qiaomu.ai/downloads/Joka-0.8.2-arm64.dmg) | 完整能力，支持全局划词/剪贴板回退、AI 一键生卡、多图单页独立排版/配图/跨页元素复制粘贴、静默复制、离线 OCR 与流式 AI |
| **macOS (Intel x86_64)** | 正式版 | Developer ID 签名 + Apple 公证 | [Joka-0.8.2-amd64.dmg](https://joka.qiaomu.ai/downloads/Joka-0.8.2-amd64.dmg) | 完整能力，支持全局划词/剪贴板回退、AI 一键生卡、多图单页独立排版/配图/跨页元素复制粘贴、静默复制、离线 OCR 与流式 AI |
| **Windows x64** | 预览版 | 未签名（SmartScreen 需点「仍要运行」） | [Joka-0.8.2-windows-amd64.zip](https://joka.qiaomu.ai/downloads/Joka-0.8.2-windows-amd64.zip) | 完整自由画布工作室、多图单页独立隔离、Markdown 自由文字、离线核心字体、流式 AI 与本机推理探测；暂不支持全局划词 |
| **Linux x64（amd64）** | 正式版 | GTK + WebKitGTK 原生包（签名在线更新） | [.deb](https://joka.qiaomu.ai/downloads/joka_0.8.2_amd64.deb) · [.rpm](https://joka.qiaomu.ai/downloads/joka-0.8.2-1.x86_64.rpm) · [.tar.gz](https://joka.qiaomu.ai/downloads/joka-0.8.2-linux-amd64.tar.gz) | 完整自由画布工作室、多图单页独立隔离、Markdown 自由文字、4 款离线核心字体、流式 AI 与本机推理探测（暂不支持跨应用全局划词） |
| **Linux ARM64（aarch64）** | 正式版 | GTK + WebKitGTK 原生包（签名在线更新） | [.deb](https://joka.qiaomu.ai/downloads/joka_0.8.2_arm64.deb) · [.rpm](https://joka.qiaomu.ai/downloads/joka-0.8.2-1.aarch64.rpm) · [.tar.gz](https://joka.qiaomu.ai/downloads/joka-0.8.2-linux-arm64.tar.gz) | 适配 ARM64 Linux 桌面（含树莓派 / Asahi / ARM 工作站），功能同 Linux x64 |
| **Android（移动版）** | 预览版 | 直接安装 APK | [Joka-Mobile-0.1.0-android.apk](https://joka.qiaomu.ai/downloads/Joka-Mobile-0.1.0-android.apk) | 触屏海报工作室、相册批量保存与 BYOK AI |
| **iOS（TestFlight）** | 内测版 | Apple TestFlight（iOS 17+） | [加入 TestFlight 内测](https://testflight.apple.com/join/TqDYubzP) | 触屏海报工作室、相册批量保存与 BYOK AI |

> 所有历史版本与校验文件：[GitHub Releases 全版本](https://github.com/joeseesun/joka/releases) · [SHA256SUMS.txt](https://joka.qiaomu.ai/downloads/SHA256SUMS.txt)

---

## 快速开始

### 最快方式（macOS）

```bash
brew install --cask joeseesun/tap/joka
```

或者手动下载安装：

1. 下载对应芯片的 `.dmg`（Apple Silicon 选 `arm64`，Intel 选 `amd64`），打开并将 **Joka.app** 拖入 `/Applications`。
2. 首次打开后，若顶部提示授权「辅助功能」，点击 **去开启** 在「系统设置 → 隐私与安全性 → 辅助功能」中打开 Joka。
3. 在任意应用选中文字，按 **⌥⌘P** 即可生成海报。

### 最快方式（Linux）

- **Ubuntu / Debian / Mint**：下载 `.deb` 后执行 `sudo apt install ./joka_0.8.2_amd64.deb`（ARM64 选 `arm64.deb`）。
- **Fedora / RHEL / openSUSE**：下载 `.rpm` 后执行 `sudo dnf install ./joka-0.8.2-1.x86_64.rpm`。
- **Arch / Omarchy / 通用 Linux（支持用户态在线自动更新）**：下载 `joka-0.8.2-linux-amd64.tar.gz`（或 `arm64`），解压后运行 `./install.sh` 即可安装到 `~/.local` 并注册 `joka` 命令与桌面入口。

<details>
<summary>从源码构建（需要 macOS / Go 1.27+ / Bun）</summary>

```sh
git clone https://github.com/joeseesun/joka.git
cd joka
bun install
bun run dev        # 启动带热重载的开发版 Joka Dev
bun run test       # 运行 Vitest (40 项) + go test ./...
bun run build      # 打包当前平台应用（支持 -platform darwin/amd64 或 windows/amd64）
```

抓取逻辑的真机集成测试会短暂操作剪贴板，需显式开启：

```sh
JOKA_E2E=1 go test ./internal/grab
```

</details>

---

## 产品巡游与快捷键

![Joka 8 宫格灵感画廊](docs/assets/studio-lookbook.png)

| 操作 | 快捷键 |
| --- | --- |
| 从选中文字/图片生成海报（全局） | `⌥⌘P` |
| 静默划词直接成图进剪贴板（全局） | `⌥⇧⌘P` |
| 区域截屏离线 Apple Vision OCR 识别（全局） | `⌥⇧⌘S` |
| 加入多段摘录篮（全局，自动去重） | `⌥⌘A` |
| 复制高清海报 / 保存文件 | `⇧⌘C` / `⌘S`（也可双击画布复制） |
| 撤销 / 重做 / 清空画布内容（保留主题与字体） | `⌘Z` / `⇧⌘Z` / `⇧⌘⌫` |
| 插入自由文字 / 涂鸦 / 图层面板 | `T` / `D` / `L` |
| 复制对象 / 拷贝粘贴样式 / 水平翻转 / 锁定 | `⌘D`（`⌥拖`） / `⌥⌘C` `⌥⌘V` / `⇧H` / `⌘L` |
| 多选对齐均分 / 框选 | `Shift+点选` / 空白画布拉框 / `⌘A` |
| 画布无损缩放 / 复位 / 拖拽平移 | `⌘±` / `⌘0` / `Space+拖` |
| 灵感画廊 / 随机灵感 / 相册总览 | `G` / `R` / `⇧G` |
| 切换版式或调整图层 Z 序 / 组图翻页 | `[` `]` / `←` `→` |
| 粘贴剪贴板图片入画布（按设置模式） | `⌘V` |

关闭工作室窗口仅隐藏界面，Joka 会继续留在菜单栏待命；退出请点击菜单栏图标中的「退出 Joka」。

---

## 架构与隐私边界

- **无 cgo 轻量原生壳**：Go 单一二进制通过 [MyGo](https://github.com/egoist/mygo) 调用系统 WebView（macOS 为 WKWebView，Windows 为 WebView2）与类型化 IPC。
- **macOS 划词引擎**（`internal/grab/`）：通过 `purego` 调用 Accessibility / CoreGraphics / NSPasteboard（思路源自[乔木闪记 Jot](https://github.com/joeseesun/qiaomu-jot)）。遇到 1Password、Bitwarden 等密码管理器或安全输入框时自动跳过读取。
- **本地海报引擎**（`src/core/`）：移植自[墨卡 InkCard](https://github.com/joeseesun/qiaomu-pic-share) 的 Canvas 2D 排版、中文标点光学挤压与主题系统。
- **隐私承诺**：所有排版、Markdown 解析、二维码生成与图像导出全部在本机运行，不注册云账号、不上传任何文案或剪贴板数据。

---

## 关于向阳乔木

- 个人主页：[qiaomu.ai](https://qiaomu.ai/)
- 博客：[blog.qiaomu.ai](https://blog.qiaomu.ai/)
- 乔木推荐：[tuijian.qiaomu.ai](https://tuijian.qiaomu.ai/)
- X（Twitter）：[@vista8](https://x.com/vista8)
- GitHub：[@joeseesun](https://github.com/joeseesun/)
- 微信公众号：向阳乔木推荐看

---

<a name="english"></a>
## English

**Joka** is a lightweight, local-first desktop text poster studio built with Go + MyGo + React + Canvas 2D.

### What it does
- **Global Text Capture on macOS (`⌥⌘P`)**: Select text in any app (Safari, Chrome, PDF, Notes, editors), press `⌥⌘P`, and Joka opens with your selection formatted as a poster—preserving headings, bold text, lists, and page attribution while keeping your original clipboard intact.
- **32 Curated Themes, 10 Scene Backdrops & 8 Decor Mark Styles**: Includes custom 2D HSV color pickers for accent & body ink colors, 10 procedural scene backgrounds, 8 switchable or hideable decor marks, 3 card shadow levels, vertical text alignment, album grid overview, in-font size scaling, custom font import (`.ttf`/`.otf`/`.woff2`), 5 highlight brushes, bilingual `::` blocks, CJK punctuation optical kerning, pangu spacing, seals, local UTF-8 QR codes, and uncompressed multi-slide folder export with smart content-first naming.
- **Privacy First**: Zero cloud accounts, zero telemetry on your text, and automatic exclusion of password managers and secure fields.

### Downloads (`v0.8.2`)
- **macOS (Homebrew, Apple Silicon & Intel)**: `brew install --cask joeseesun/tap/joka`
- **macOS (Apple Silicon, Developer ID signed & Apple notarized)**: [Joka-0.8.2-arm64.dmg](https://joka.qiaomu.ai/downloads/Joka-0.8.2-arm64.dmg)
- **macOS (Intel x86_64, Developer ID signed & Apple notarized)**: [Joka-0.8.2-amd64.dmg](https://joka.qiaomu.ai/downloads/Joka-0.8.2-amd64.dmg)
- **Windows x64 (Preview, unsigned executable)**: [Joka-0.8.2-windows-amd64.zip](https://joka.qiaomu.ai/downloads/Joka-0.8.2-windows-amd64.zip) *(Supports the full local freeform canvas studio, per-slide isolation, Markdown text boxes, 4 bundled offline CJK fonts, streaming AI & local LLM server auto-discovery via paste/typing; global cross-app shortcut capture is macOS-only.)*
- **Linux x64 (amd64 — Ubuntu/Debian, Fedora/RPM, Arch/Universal)**: [.deb](https://joka.qiaomu.ai/downloads/joka_0.8.2_amd64.deb) · [.rpm](https://joka.qiaomu.ai/downloads/joka-0.8.2-1.x86_64.rpm) · [.tar.gz + install.sh](https://joka.qiaomu.ai/downloads/joka-0.8.2-linux-amd64.tar.gz)
- **Linux ARM64 (aarch64)**: [.deb](https://joka.qiaomu.ai/downloads/joka_0.8.2_arm64.deb) · [.rpm](https://joka.qiaomu.ai/downloads/joka-0.8.2-1.aarch64.rpm) · [.tar.gz + install.sh](https://joka.qiaomu.ai/downloads/joka-0.8.2-linux-arm64.tar.gz)
- **Android Mobile (Preview APK)**: [Joka-Mobile-0.1.0-android.apk](https://joka.qiaomu.ai/downloads/Joka-Mobile-0.1.0-android.apk)
- **iOS Mobile (TestFlight Beta)**: [Join TestFlight Beta](https://testflight.apple.com/join/TqDYubzP)
- **All Releases & Checksums**: [GitHub Releases](https://github.com/joeseesun/joka/releases) · [SHA256SUMS.txt](https://joka.qiaomu.ai/downloads/SHA256SUMS.txt)

### Build from Source

```sh
bun install
bun run typecheck
bun run test
bun run build
```

Licensed under the [MIT License](LICENSE). Maintained by **向阳乔木 (Joe)** · [@vista8](https://x.com/vista8).
