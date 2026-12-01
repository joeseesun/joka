# src/lib/
> L2 | Parent: ../../CLAUDE.md

Member list
kv.ts: JSON 键值存储的唯一入口，基于 WKWebView 持久化数据仓的 localStorage；取代墨卡的 chrome.storage 分支，配额与解析错误只在此文件内吞掉
storage.ts: 经 kv.ts 读写偏好、草稿（含来源链接）与收藏配方，保留旧配置迁移与排版/二维码字段校验；草稿最多保留 20 份
mediaStorage.ts: 经 kv.ts 持久化压缩后的配图、个人头像与自定义二维码图，并提供图片压缩与加载工具
zip.ts: 纯 TypeScript 零依赖 CRC32 与 Store 模式 ZIP 打包生成器
customFontsDb.ts: 基于 IndexedDB 持久化用户上传的本地字体文件（TTF/OTF/WOFF2）并注册至 FontFaceSet
export.ts: Canvas 编码为 PNG/JPEG/WebP 与组图 ZIP，再交给 native/bridge 写剪贴板或弹出保存面板；保存返回路径，取消返回 null

[PROTOCOL]: Update this header on change, then check CLAUDE.md
