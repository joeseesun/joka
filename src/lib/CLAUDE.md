# src/lib/
> L2 | Parent: ../../CLAUDE.md

Member list
aiPrompts.ts: Joka 专属 Markdown 与小红书轮播 Prompt 引擎，含 2–18 张自定义页数限幅与推荐、6 种叙事结构模板与场景灵感模板、单卡局部改写与 AI 续写下一张 Prompt、结构化配文分块解析、卡片拆合/字数统计与围栏清洗工具
aiProviders.ts: AI 服务商预设目录、分组、本机 CLI Agent 映射与当前激活推理引擎解析
customFontsDb.ts: 基于 IndexedDB 持久化用户上传的本地字体文件（TTF/OTF/WOFF2）并注册至 FontFaceSet
draftHistory.ts: 经 kv.ts 维护最近草稿快照列表，保障 AI 改写或重新划词前的文案可随时恢复
export.ts: 基于本地日期与内容优先标题提取生成 Plan A 文件夹与 Style 2 组图命名，将 Canvas 编码为 PNG/JPEG/WebP 并交给 native/bridge 写剪贴板、单图保存或文件夹批量导出
kv.ts: JSON 键值存储的唯一入口（含返回写入结果的 kvTrySet），基于 WKWebView 持久化数据仓的 localStorage；配额与解析错误只在此文件内吞掉
mediaStorage.ts: 经 kv.ts 持久化压缩后的配图、最多 36 张配额自适应的内嵌/浮动/单页配图（`joka-img://`）、个人头像与自定义二维码图，并提供 File/DataURL 图片压缩与加载工具
pngRecipe.ts: 零依赖纯二进制 PNG `iTXt`（keyword `joka-recipe` + IEEE CRC32）配方自还原编解码器，导出 PNG 自动携带文案与完整样式，拖回/粘贴即恢复可编辑工程
releaseNotes.ts: 纯 TypeScript 更新日志 Markdown 解析（含多版本拆分 parseChangelogVersions）、语义化版本号比较与字节数格式化工具
shortcuts.ts: 工作室自定义快捷键注册表（STUDIO_ACTIONS）、按键组合与 MyGo 加速器格式互转、冲突检测及持久化
storage.ts: 经 kv.ts 读写偏好（含单页字体与排版覆盖清洗）、草稿（保留自由元素与单页配图）与收藏配方，保留旧配置迁移与字段校验；草稿最多保留 20 份
zip.ts: 纯 TypeScript 零依赖 CRC32 与 Store 模式 ZIP 打包生成器

[PROTOCOL]: Update this header on change, then check CLAUDE.md
