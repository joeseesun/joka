# Joka

**选中任意文字，按一下快捷键，它就成了一张海报。**

Joka 是一个常驻 macOS 菜单栏的小工具。在浏览器、备忘录、微信读书、PDF、编辑器里选中一段话，按 **⌥⇧P**，工作室窗口立即打开，选中的文字已经排成一张文字海报。挑版式、换字体，然后复制图片或保存 PNG。

| 功能 | 说明 |
| --- | --- |
| 全局划词 | 任意 App 选中文字，按 ⌥⇧P。浏览器里会保留粗体、列表等格式，并带上页面标题与网址作为出处 |
| 不弄脏剪贴板 | 先用辅助功能直接读选区；需要模拟 ⌘C 时，读完立即恢复原剪贴板，并标记为临时写入 |
| 26 款版式 | 纸感、极简、流光、黑胶、终端等；12 款开源中文字体，可导入本地字体 |
| 排版 | 留白、行高、字距、对齐、高亮笔触、纸纹、光影、印章、二维码 |
| 分享 | 复制高清海报到剪贴板，或保存 PNG / JPEG / WebP；长文自动分页并打包成 ZIP |
| 隐私 | 全部在本机完成；1Password 等密码管理器里的内容不读取 |

## 使用

1. 打开 Joka。菜单栏出现图标，工作室窗口自动弹出。
2. 顶部出现黄色提示条时，点「去开启」，在「系统设置 → 隐私与安全性 → 辅助功能」里打开 Joka。读取其他 App 的选中文字需要这个权限。
3. 在任意 App 选中文字，按 **⌥⇧P**。

| 操作 | 快捷键 |
| --- | --- |
| 从选中文字生成海报（全局） | ⌥⇧P |
| 复制图片 / 保存 | ⇧⌘C / ⌘S |
| 撤销 / 重做样式 | ⌘Z / ⇧⌘Z |
| 灵感画廊 / 随机灵感 | G / R |

关闭窗口只是隐藏，Joka 继续在菜单栏待命。退出请用菜单栏图标里的「退出 Joka」。

## 从源码构建

需要 macOS、[Go](https://go.dev/dl/) 1.27+ 与 [Bun](https://bun.sh)。

```sh
bun install
bun run dev        # 开发版 Joka Dev，带热重载
bun run test       # Vitest + go test
bun run build      # 打包 .app 与 .dmg 到 build/
```

抓取逻辑的真机集成测试会短暂替换剪贴板，需要手动开启：

```sh
JOKA_E2E=1 go test ./internal/grab
```

## 技术

- 外壳：[MyGo](https://github.com/egoist/mygo)。Go 单一二进制，页面跑在系统 WKWebView，Go ↔ TypeScript 类型化 IPC，全程无 cgo。
- 划词：`internal/grab` 用 purego 调用 Accessibility、CoreGraphics 与 NSPasteboard，思路来自[乔木闪记 Jot](https://github.com/joeseesun/qiaomu-jot)。
- 海报引擎：移植自[墨卡 InkCard](https://github.com/joeseesun/qiaomu-pic-share) 的 Canvas 2D 排版与主题系统。

维护者：向阳乔木 · [网站](https://qiaomu.ai/) · [X](https://x.com/vista8)
