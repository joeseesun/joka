/**
 * [INPUT]: depends on prettyCombo/resolveShortcutMap/STUDIO_ACTIONS/ShortcutMap from ../../lib/shortcuts
 * [OUTPUT]: exports ShortcutList dynamic keyboard cheat-sheet content
 * [POS]: pure content block inside components/ui/; StudioHeader shows it inside the "更多" Popover reflecting custom bindings
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  prettyCombo,
  resolveShortcutMap,
  STUDIO_ACTIONS,
  type ShortcutMap,
} from '../../lib/shortcuts';

export function ShortcutList({ customShortcuts }: { customShortcuts?: ShortcutMap }) {
  const map = resolveShortcutMap(customShortcuts);
  const items = [
    ...STUDIO_ACTIONS.slice(0, 7).map((a) => ({
      label: a.label,
      keys: (map[a.id] ?? a.keys).map((k) => prettyCombo(k)),
    })),
    { label: '撤销 / 重做', keys: ['⌘Z', '⇧⌘Z'] },
    { label: '隐藏到菜单栏', keys: ['⌘W'] },
  ];

  return (
    <div className="space-y-1.5 px-2 py-1.5">
      <p className="pb-0.5 text-[10px] font-semibold tracking-wider text-[#8C85A3]">
        快捷键
      </p>
      {items.map((item) => (
        <div
          key={item.label}
          className="flex items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-[#57506E]">{item.label}</span>
          <span className="flex shrink-0 items-center gap-1">
            {item.keys.length > 0 ? (
              item.keys.map((k) => (
                <kbd
                  key={k}
                  className="rounded-md border border-[#E6E3F0] bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#181426]"
                >
                  {k}
                </kbd>
              ))
            ) : (
              <span className="text-[10px] text-[#8C85A3]">未设置</span>
            )}
          </span>
        </div>
      ))}
      <p className="pt-1 text-[10px] text-[#8C85A3]">双击画布也可复制</p>
    </div>
  );
}
