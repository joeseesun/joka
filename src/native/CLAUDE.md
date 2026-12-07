# src/native/
> L2 | Parent: ../../CLAUDE.md

页面与 Go 的唯一接缝。core/ 与 components/ 不依赖任何桌面 API，桌面能力只经此目录进入页面。

Member list
bridge.ts: 包装生成的 src/mygo.ts。Blob 以 base64 越过 IPC 交给 Go 写剪贴板、单图文件或批量文件夹，提供选择/打开默认导出目录、`fetchImageNative` 安全拉图、区域截屏 OCR（`triggerAreaOCRNative`）、屏幕录制权限引导（`grantScreenRecordingNative`）、静默复制反馈（`notifySilentCopiedNative`）及多段摘录篮读写订阅；`subscribeCaptures` 在窗口获焦/恢复可见时额外防漏取待投递队列；`captureToPayload`/`deliveryToPayload` 保留原始换行并解析富文本与图片；普通浏览器无 MyGo 运行时时降级为纯预览

[PROTOCOL]: Update this header on change, then check CLAUDE.md
