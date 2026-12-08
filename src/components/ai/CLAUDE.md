# src/components/ai/
> L2 | Parent: ../CLAUDE.md

Member list
AiComposerBar.tsx: AI 工作台左侧常驻创作参数栏，内置主题/原文输入、历史主题胶囊、6 种叙事结构模板、直出页数与「先出大纲再展开」开关、文风卡片、补充要求胶囊及底部固定生成/取消主按钮
AiEngineSwitcher.tsx: 模态框右上角自定义下拉引擎切换器，支持不跳出弹窗直接切换本机 Agent、已配置 API 及对应模型列表
AiOutlineStage.tsx: Gamma 风格两段式分页大纲确认舞台，支持每页标题/要点原位编辑、拖拽与上下移排序、增删页及一键按大纲流式展开全文
AiSlideCard.tsx: 可点击原位编辑的小红书单张卡片组件，含轻渲染 Markdown 预览、自动增高编辑区与轻量排版工具条、实时字数密度提示、拖拽/按钮排序、拆页/合并及内联单卡 AI 局部改写微条
AiSlideCountControl.tsx: 自定义卡片数量选择器，融合快捷预设（4/5/6/8 张）、2–18 张步进器/数字输入框与长文推荐张数胶囊
AiSlideDeckWorkspace.tsx: 右侧卡片舞台工作区，含一键精简偏长页、返回改大纲、AI 续写下一张、拖拽排序、源码双视图、实时流式卡片/大纲/配文预览（AiDeckSkeletonStage）与可点击场景模板空态（AiDeckEmptyState）
AiStudioFooter.tsx: 结构化小红书配文分块复制视图（AiCaptionPanel，支持单条备选标题/正文/#标签独立复制）与卡片导入画布操作栏（AiStudioFooter，含一键自动生成配文工作流）
AiStudioModal.tsx: Gamma 风格双栏分屏 AI 创作工作台弹窗外壳，集成顶栏 4 模式切换、左侧常驻参数栏与右侧大纲/流式/卡片结果舞台
aiStudioUtils.ts: AI 创作工作台纯辅助函数与类型定义（卡片/流 ID 生成、列表排序、最近主题本地持久化）
useAiStudioState.ts: AI 创作工作台状态与流式任务协调 hook，管理全局快捷键一键载入与自动生卡（quickLaunch）、流式事件订阅与原生取消、两段式大纲状态、跨 Tab 缓存、撤销栈、历史主题持久化、全套/单卡/续写与偏长页批量精简调用

[PROTOCOL]: Update this header on change, then check CLAUDE.md
