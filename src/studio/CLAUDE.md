# src/studio/
> L2 | Parent: ../../CLAUDE.md

工作室页面层：唯一的窗口页面，由 index.html 挂载。移植自墨卡 entrypoints/studio，去掉了扩展的弹窗/独立标签页模式。

Member list
main.tsx: React 挂载入口，外包错误边界，崩溃时给出「重新加载」
App.tsx: 工作室总协调者，串起偏好、草稿、字体、预览渲染、组图与导出；采用冷瓷紫灰悬浮卡片布局，经 useNativeCapture 接收划词，经 native/bridge 在访达中显示已保存的文件
StudioHeader.tsx: 悬浮毛玻璃顶栏，含品牌 Logo、划词快捷键胶囊、撤销/重做、灵感画廊、独立随机灵感按钮、更多速查表与动态快捷键/导出忙碌态控制
usePosterExport.ts: 导出协调 hook，含防连点重入锁、单图复制/多图区分页码单图保存与多图导出为未压缩文件夹
usePosterRender.ts: 异步字体加载、降级预览与防抖 Canvas 2D 渲染及离屏 Blob 编码 hook
useToast.ts: 支持操作按钮延长停留与鼠标悬停暂停倒计时的通知状态 hook
useStudioKeyboard.ts: 工作室快捷键、⌘W 隐藏窗口、⌘Z/⇧⌘Z 撤销重做及多图左右键与 1-9 数字直达切页 hook
AccessBanner.tsx: 仅在划词不可用时出现的悬浮提示条：缺辅助功能权限时引导授权，快捷键被占用时报告原因
useNativeCapture.ts: 订阅 Go 的划词结果并填入海报；在偏好与草稿加载完成后才订阅，防止旧草稿覆盖新划词；窗口获得焦点时刷新权限状态
usePrefsHistory.ts: 样式偏好的撤销/重做栈
useSavedLooks.ts: 收藏配方的状态与分享
useSlideWorkspace.ts: 多图单页字体覆盖、卡片正文更新、排序、新增与可撤销删页 hook
useStudioMedia.ts: 配图、头像与二维码图的状态与持久化
inspirations.ts: 跨风格的精选灵感组合，供「随机灵感」轮换

[PROTOCOL]: Update this header on change, then check CLAUDE.md
