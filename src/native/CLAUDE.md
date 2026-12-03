# src/native/
> L2 | Parent: ../../CLAUDE.md

页面与 Go 的唯一接缝。core/ 与 components/ 不依赖任何桌面 API，桌面能力只经此目录进入页面。

Member list
bridge.ts: 包装生成的 src/mygo.ts。Blob 以 base64 越过 IPC 交给 Go 写剪贴板、单图文件或批量文件夹，并提供选择/打开默认导出目录包装；captured 事件到达后调用 Studio.take 取划词，挂载时先取一次以接住页面加载前的划词；把选区 HTML 经 DOMParser 与 domFragmentToMarkdown 转成 Markdown；普通浏览器里无 MyGo 运行时时降级为纯预览

[PROTOCOL]: Update this header on change, then check CLAUDE.md
