# internal/grab/
> L2 | Parent: ../../CLAUDE.md

划词抓取：读取最前方 App 的选中文字与来源。策略与平台调用分离，策略可脱离窗口与权限做单元测试。

Member list
grab.go: 抓取策略。密码管理器直接拒绝；未授权辅助功能报 ErrNoAccess；先读 AX 选中文字，浏览器、邮件、备忘录等富文本来源再发 ⌘C 取 HTML，并等待快捷键修饰键松开；剪贴板快照在读取后恢复，⌘C 无应答时释放。另含浏览器标题清洗 CleanTitle
darwin.go: macOS 的 System 实现，纯 purego 无 cgo。AX 读选区、窗口标题与网页 AXWebArea 的 URL；CGEvent 发 ⌘C；NSPasteboard 逐项逐类型备份与恢复，恢复时打 org.nspasteboard.TransientType 标记
other.go: 其他平台的空实现，Grab 报 ErrNoAccess，工作室照常打开
grab_test.go: 用假 System 测试抓取策略与标题清洗
darwin_test.go: 真实框架上的集成测试，JOKA_E2E=1 时运行，会短暂替换剪贴板

[PROTOCOL]: Update this header on change, then check CLAUDE.md
