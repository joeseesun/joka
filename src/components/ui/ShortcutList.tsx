/**
 * [INPUT]: depends on nothing but JSX
 * [OUTPUT]: exports ShortcutList static keyboard cheat-sheet content
 * [POS]: pure content block inside components/ui/; StudioHeader shows it inside the "更多" Popover. The key map mirrors App keydown handlers.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['[', ']'], label: '切换版式' },
  { keys: ['G'], label: '灵感画廊' },
  { keys: ['R'], label: '随机灵感' },
  { keys: ['⌘Z', '⇧⌘Z'], label: '撤销 / 重做' },
  { keys: ['←', '→'], label: '组图翻页' },
  { keys: ['⌘V'], label: '粘贴图片为配图' },
  { keys: ['⇧⌘C'], label: '复制海报' },
  { keys: ['⌘S'], label: '下载海报' },
];

export function ShortcutList() {
  return (
    <div className="space-y-1 px-2 py-1.5">
      <p className="pb-0.5 text-[10px] font-semibold tracking-wider text-stone-400">
        快捷键
      </p>
      {SHORTCUTS.map((item) => (
        <div
          key={item.label}
          className="flex items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-stone-600">{item.label}</span>
          <span className="flex shrink-0 items-center gap-1">
            {item.keys.map((k) => (
              <kbd
                key={k}
                className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-700"
              >
                {k}
              </kbd>
            ))}
          </span>
        </div>
      ))}
      <p className="pt-1 text-[10px] text-stone-400">双击画布也可复制</p>
    </div>
  );
}
