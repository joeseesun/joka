# src/studio/
> L2 | Parent: ../../CLAUDE.md

工作室页面层：唯一的窗口页面，由 index.html 挂载。移植自墨卡 entrypoints/studio，去掉了扩展的弹窗/独立标签页模式。

Member list
main.tsx: React 挂载入口，外包错误边界，崩溃时给出「重新加载」
App.tsx: 工作室总协调者，串起偏好、草稿、字体、预览渲染、组图与导出；采用冷瓷紫灰悬浮卡片布局，经 useNativeCapture 接收划词，经 native/bridge 在访达中显示已保存的文件
StudioHeader.tsx: 悬浮毛玻璃顶栏，含品牌 Logo、划词快捷键胶囊、多段摘录篮状态与一键合成组图/清空、撤销/重做、灵感画廊、随机灵感按钮、更多菜单（含区域截屏离线 OCR）与导出忙碌态控制
usePosterExport.ts: 导出协调 hook，含防连点重入锁、单图复制/保存、多图文件夹导出、零断行长图智能切片导出（handleSmartSliceExport）与后台静默渲染复制（renderSilentAndCopy）
usePosterRender.ts: 异步中西文字体加载（含 Visual DNA 西文配对与已加载字体族 resolvedFont/resolvedFonts 输出供画布原位编辑同步）、降级预览、1×交互降采样直绘 `<canvas>` 零 PNG 编码（含浮动元素图片预加载与 skipElementId 隐藏）与 layoutBlocksRef 输出 hook
useToast.ts: 支持操作按钮延长停留与鼠标悬停暂停倒计时的通知状态 hook
useStudioKeyboard.ts: 工作室快捷键、⌘W 隐藏窗口、⌘Z/⇧⌘Z 撤销重做及多图左右键与 1-9 数字直达切页 hook
AccessBanner.tsx: 仅在划词不可用时出现的悬浮提示条：缺辅助功能权限时引导授权，快捷键被占用时报告原因
useNativeCapture.ts: 订阅 Go 的划词/剪贴板回退/AI 一键生卡（⌥⌘G）/静默复制/离线区域 OCR（带表格一键切回纯文本）/多段摘录篮合成投递与摘录篮实时状态，并经 ClipClassifier 执行代码自动高亮、色板建表与 URL 一键设二维码
useThemeActions.ts: 主题切换、随机灵感、画廊方案应用以及配图氛围渐变与互补丝绸底板提取 hook
useCanvasActions.ts: 画布直接操控协调 hook（按当前页 slideIndex 隔离浮动图/自由文字/素材/涂鸦的增删改复制、层内重排与批量操作、顶图/插图转自由浮动图、顶图转并排双图、多图换序/拆行与 Unsplash 插入）
useSlidePhotoActions.ts: 多图单页顶图/拍立得/底图/字幕配图协调 hook（上传、替换、可撤销删除、模式/比例/焦点/滤镜、本地抠透明底及可选同步到全部卡片）
useStudioHistory.ts: 统一文档级 50 步撤销/重做栈（同时覆盖 prefs 样式偏好 + input 正文与全部画布元素，支持连续输入/滑动合并与离散增删/多选批处理原子事务）
usePrefsHistory.ts: 轻量偏好历史栈（保留兼容）
useSavedLooks.ts: 收藏配方的状态与分享
useSlideWorkspace.ts: 多图单页字体与排版覆盖（slideFontOverrides / slideOverrides）、卡片正文更新、排序、新增与可撤销删页（同步重映射单页元素/配图/覆盖）hook
useStudioMedia.ts: 顶图配图、正文内嵌图片（joka-img://）、头像与二维码图的状态、压缩、顶图提升与持久化
inspirations.ts: 跨风格的精选灵感组合，供「随机灵感」轮换

[PROTOCOL]: Update this header on change, then check CLAUDE.md
