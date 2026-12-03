# src/components/ui/
> L2 | Parent: ../CLAUDE.md

Member list
ColorPickerPopover.tsx: 自定义 HSV 二维色板、色相条、十六进制输入框与快捷色卡，不依赖系统原生取色弹窗
DisclosureCard.tsx: 渐进式折叠容器组件，支持受控/非受控展开、实时状态胶囊与平滑箭头旋转
Popover.tsx: 通用锚定浮层原语，触发按钮 + 面板，支持点外关闭与捕获阶段 Esc（只关浮层不关工作室）；宿主须处于抬高的层叠上下文
ReleaseNotesView.tsx: 结构化更新日志渲染原语，将 CHANGELOG Markdown 解析为小标题、要点列表与行内代码标签
ShortcutList.tsx: 纯展示快捷键速查表，键位与 App 键盘处理一一对应，放在顶栏「更多」浮层内
Toast.tsx: 顶栏下方右上角轻量反馈提示条，支持带快捷动作按钮、悬停暂停与随时关闭，不遮挡画布底部操作栏
ToggleSwitch.tsx: 自定义无原生勾选框的纯色紫胶囊开关原语，支持键盘焦点环与禁用态
Tooltip.tsx: 自定义轻量悬浮提示胶囊，支持可选快捷键徽标与方向对齐，disabled 时让位给已展开的 Popover，替代浏览器原生 title

[PROTOCOL]: Update this header on change, then check CLAUDE.md
