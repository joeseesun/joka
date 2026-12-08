# src/core/
> L2 | Parent: ../../CLAUDE.md

Member list
types.ts: 定义海报、光影叠层、高亮笔触、个人印章署名（含 customDate）、底部二维码、多图分页、单页配图与排版覆盖（SlidePhotoConfig / SlideTypographyOverride）、配图与配方契约；网络字体可有多个独立来源
slideState.ts: 多图单页隔离状态纯函数引擎（按 slideIndex 过滤/标记/层内重排自由元素、单页顶图/底图与旧版图解析、单页排版覆盖合并与删页/移页索引重映射）
dateFormat.ts: 本地日历日期解析与 YYYY-MM-DD 格式化器（防 UTC 时区偏移）
aspectSnap.ts: 配图宽高比预设（21:9/16:9/3:2/4:3/1:1/3:4）、限幅、磁吸吸附及 2–4 张多图自适应宽度分割（Google Photos Justified 算法）纯函数
assetPack.ts: 移植自 qiaomu-cover-design 的离线 3,100+ 商用免费素材库（1,200+ Fluent Emoji MIT 贴纸与 1,900+ Lucide ISC 线性图标 + 中英文搜索）
vectorShapes.ts: 22 款矢量图形与 19 款随主题色板自动变色的出版级矢量装饰元素库
canvasElements.ts: 零污染 Canvas 2D 自由元素渲染器（共享 computeElementDrawSize 保证细长手绘笔迹 100% 所见即所得、独立多行自由文字支持纯文本与完整 Markdown 排版并保持精确 boxHeight/glass/card/dark 卡片底板、浮动图片圆角/浮影/拍立得/圆形/拱窗蒙版/无框、水平镜像翻转 flipX、贴纸/图标/图形/装饰/艺术字、浮于/衬于文字双层渲染、reorderCanvasElement Z序重排与 LRU 缓存）
freeTextMarkdown.ts: 自由画布文字块的 Markdown 排版渲染桥接（复用 parseMarkdownBlocks / layoutMarkdownBlocks / drawTokensLine 渲染标题、列点、有序编号、待办、加粗、高亮、引用、代码块与表格）
fontCache.ts: CSS @font-face unicode-range 分片解析器与桌面端 Go 磁盘字体缓存加载器（联网首次拉取后永久离线复用）
smartGuides.ts: Apple Keynote/Figma 式智能对齐磁吸与多选排版引擎（computeSmartSnap 含画布中心/安全边距/对象边中心对齐与 3+ 对象等距间距检测 spacingGuides；alignNormalizedBoxes 6 向对齐；distributeNormalizedBoxes 横竖等距均分；boxesIntersect 框选命中）
textPresets.ts: 移植自 qiaomu-cover-design 的 41 款短视频字幕、艺术字、胶囊角标与手账重点预设（Canvas 2D 原生描边/投影/渐变/霓虹/居中胶囊绘制）
cutout.ts: 移植自 qiaomu-cover-design 的零模型本地纯色抠图与透明边缘裁切引擎（cutoutFlatBackground / opaqueBounds / applyLocalCutoutToDataUrl）
inlineImageOps.ts: 正文内嵌图片 Markdown 纯函数操作集（删图、换图、并排加图、换序与拆回纵向）
palettes.ts: 定义 8 款流光背板、12 款纯色、12 款渐变、10 款精选设计背景、7 款点睛色、5 款正文墨色与 5 款一键质感氛围预设（由 themes.ts 重导出）
sceneBackgrounds.ts: 10 款程序化设计师背景（丝绸流体/建筑蓝图/等高地形/日蚀光环/孔版双色/窗畔柔光/星际地平/美术馆水磨/远山墨韵/玻璃折光）Canvas 2D 绘制器
color.ts: 纯函数色彩空间转换（HEX/RGB/HSV）、线性渐变几何坐标与基于 WCAG 相对亮度的主题对比度自适应（含点睛色与正文文字色派生）
markdown.ts: 出版级 Markdown 块级与行内解析器（保留单换行、H1-H3 标题、合并多行引用、> [!TIP] 提示块、:: 双语、嵌套无序/有序/中文序号/任务清单、围栏代码块、纯矢量 Mermaid 流程图块、GFM 表格、隐私打码 ||#/@/~/*||、行内/角落贴纸徽章 ::badge[...] / ::badge-corner[...]、正文内嵌图片 ![alt](src)、--- 分割线、**加粗**、*斜体*、~~删除线~~、==高亮==、`代码` 与纯净链接）
roughDraw.ts: 零依赖确定性双遍手绘纸感笔触引擎（roughLine / roughRoundedRect / roughEllipse / roughHighlightBand），支持边框、高光、提示框、表格、分隔符与流程图无闪烁 2x 导出
diagram.ts: 零依赖纯 Canvas Mermaid 流程图解析器（TD/LR、5 种节点形状、虚实粗带标签连线）、DAG 分层排版器与主题色板/手绘纸感双模式矢量绘制器
ditherFilter.ts: 零依赖纯像素 Ditherpunk（Atkinson 1984 初代 Mac / Floyd-Steinberg 复古版画）与 Risograph 双色孔版抖动滤镜（含 LRU 离屏画布缓存）
syntaxHighlight.ts: 零依赖多语言代码语法高亮分词器（JS/TS/Python/Go/Rust/Swift/Shell/JSON/Diff，含明暗双套色板与 Diff +/- 行识别）
silkBackdrop.ts: 双域扭曲 fBm 有机丝绸流场底板引擎（4 套预设 + 1/4 分辨率 LRU 缓存）与 70° 互补色/明暗反转色板派生器
clipClassifier.ts: 零 LLM 确定性内容路由器（IDE Bundle ID + 符号密度/关键词/缩进打分 + 1 行终端过滤、URL、色板、Markdown 识别）与离线正则敏感信息自动脱敏器
smartSlicer.ts: 基于 RenderResult.layoutBlocks 块间隙的零断行长图智能切片引擎（3:4 / 4:5 / 1:1 同心圆角外框 + 毛玻璃 1/N 页码胶囊）
fonts.ts: 12 款开源中文字体（含霞鹜文楷/思源宋体/思源黑体/得意黑 4 款离线内置 WOFF2 子集与完整体）与 6 套 Visual DNA 西文配对字体栈，结合 fontCache.ts 支持其余 8 款在线字体首次拉取后永久磁盘离线复用；支持单页字体解析 resolveSlideFont
typography.ts: 纯函数中英混排引擎，支持显式单换行保留、粗体/斜体/删除线/链接/代码测宽、连续全角标点光学挤压、首字下沉行缩进、盘古之白、中文避头尾禁则、按段防孤字平衡与自动字号测算
themes.ts: 定义画布比例、自定义比例解析器（resolvePosterRatio / CUSTOM_RATIO_PRESETS）、8 款精选主推 ID、33 款主题目录（含纯净无框画布 pure-canvas、大刊封面/包豪斯/酸性刊物/灵感小票/黑金典藏/苹果发布会）、默认署名/二维码及背景解析器
lookbookGenerator.ts: 灵感画廊智能美学组合生成器，按明暗与主题气质动态混搭主题、底板、字体与光影肌理（支持换一批防重）
qrcode.ts: 基于 uqr 的零外网二维码矩阵编码、URL 追踪参数清洗、字节可读性评估与随主题明暗自适应 Canvas 2D 圆角码绘制器
paginator.ts: 支持手动 === 分页符（保留纯视觉空页）与按画布比例智能拆页的多图组图分页引擎（含封面卡、防孤立标题及相册增删改移动纯函数）
imagePalette.ts: 纯像素色彩量化与配图主色/辅助色/强调色提取引擎
goldenSentence.ts: 启发式金句提取器与点句切换 ==高亮== 工具
smartPolish.ts: 一键智能排版引擎，执行 PDF 硬断行合并、URL/代码外中文标点与弯引号/括号规整、短标题提升与金句高光提取
recipeCode.ts: 零依赖 UTF-8 配方分享码 INKCARD:v1:... 编解码器（含色彩/装饰标/阴影/对齐/页码/纸纹/圆角/装裱状态）
selectionExtract.ts: 网页/富文本选区 DOM 转语义 Markdown（保留单换行、嵌套/有序/任务列表、代码块、行内格式与内嵌 `<img>` 提取，含纯文本换行回退保护）与标题/作者/站点出处清洗器
textures.ts: 纯 Canvas 2D 程序化纸纹噪点、4 种可切换纸面肌理（棉纸/亚麻/微格/半调网点）、弥散极光、7 种光影叠层、玻璃高光边、朱文/白文方印与配图裁切绘制
decorMarks.ts: 统一卡片三档阴影（平铺/柔影/深影）、8 种装饰标样式解析与绘制（含三色窗点/星芒/角标）、以及 4 种多图页码指示器渲染器
stageExtras.ts: 纸页叠层、丝带书签、巨字淡影水印、单向历（防眉标与刊头重叠，支持自定义日期）/文艺票根/美术馆展签及顶图/拍立得条幅舞台绘制器
stageEditorial.ts: 大刊封面、包豪斯海报、酸性刊物、灵感小票、黑金典藏、苹果发布会 6 套高冲击力杂志/海报舞台绘制器
stageShowcase.ts: 倾斜展陈/博物馆卡纸装裱变换、黑胶唱片/对话气泡/极客终端 3 套特种舞台与电影字幕配图底板绘制器
stagePrimitives.ts: 画布舞台几何矩形、阴影卡片与三档留白边距缩放基础原语（含 StagePaintOptions / ContentFrame 契约）
backgrounds.ts: 33 套海报舞台背景绘制器（含零边框纯净画布 pure-canvas、任意宽画布自适应、4 种纸纹、3 档圆角与阴影、倾斜/装裱展陈、电影字幕底图、透明悬浮卡、纯色/渐变/流光换底与 3 档留白边距）
verticalLayout.ts: 古籍右起竖排（朱丝栏）排版引擎，实现竖排标点光学偏移、括号旋转、连续竖向高亮与墨圈、暗底金线适配、个人方印与左下角二维码落款
rendererDecor.ts: 跨字合并连续高亮笔触引擎（胶囊/马克笔/半高带/底线/墨圈）、行内代码/斜体/删除线/链接、提示卡片框、连续标点挤压、主题化印刷分隔符、悬挂标点、首字下沉提取与专栏署名/二维码底栏绘制模块
rendererMedia.ts: 4 种有序编号徽章（下划线/极简出版/胶囊/描边圆环）、分级圆点、矢量待办复选框、带语法高亮与行号/Diff 底色的围栏代码块盒、出版级表格绘制、4 种不绘明文的隐私打码条（骨架/安全锁/撕纸胶带/马赛克）、模切白边矢量贴纸徽章与单图/双列拼图正文插图绘制模块
rendererBlocks.ts: Markdown 块级测宽与高度预算引擎（PositionedBlock、computeListMarkerColumn 与 layoutMarkdownBlocks），动态测量有序标号列宽、GFM 表格比例列宽、代码块行号槽、贴纸徽章与单图/双列拼图
renderer.ts: 高清海报 Canvas 2D 主渲染器，支持纯视觉无字模式、Word/Canva 式自由浮动文本框（resolveFloatingTextBoxRect 框内重排与自适应缩字 + 透明/磨砂/白卡/深卡底板）、衬于文字下方/浮于文字上方双遍浮动元素渲染、Visual DNA 中西文配对与多图系列封面锁定、角落贴纸徽章、GFM 表格、语法高亮代码块、隐私打码、丝绸流场底板、垂直对齐、嵌套/有序/任务列表、正文插图、8 种装饰标、4 种多图页码、5 种高亮笔触、专栏署名/自适应二维码底栏，并输出 layoutBlocks 供零断行智能切片使用

[PROTOCOL]: Update this header on change, then check CLAUDE.md
