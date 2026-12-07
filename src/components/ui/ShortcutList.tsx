/**
 * [INPUT]: depends on prettyCombo/resolveShortcutMap/STUDIO_ACTIONS/ShortcutMap from ../../lib/shortcuts
 * [OUTPUT]: exports ShortcutList dynamic keyboard cheat-sheet content grouped by Canvas Creation & Studio Actions
 * [POS]: pure content block inside components/ui/; StudioHeader shows it inside the "更多" Popover reflecting custom bindings
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  IS_MAC,
  prettyCombo,
  resolveShortcutMap,
  STUDIO_ACTIONS,
  type ShortcutMap,
} from '../../lib/shortcuts';

const MOD = IS_MAC ? '⌘' : 'Ctrl+';
const ALT = IS_MAC ? '⌥' : 'Alt+';

export function ShortcutList({ customShortcuts }: { customShortcuts?: ShortcutMap }) {
  const map = resolveShortcutMap(customShortcuts);

  const canvasItems = [
    { label: '插入自由文字', keys: ['T'] },
    { label: '手绘涂鸦 / 返回选移', keys: ['D', 'V'] },
    { label: '画布图层面板', keys: ['L'] },
    { label: '多选对齐 / 框选对象', keys: ['⇧点选', `${MOD}A`] },
    { label: '复制选中对象', keys: [`${MOD}D`, `${ALT}拖`] },
    { label: '拷贝 / 粘贴元素', keys: [`${MOD}C`, `${MOD}V`] },
    { label: '拷贝 / 粘贴样式', keys: [`${ALT}${MOD}C`, `${ALT}${MOD}V`] },
    { label: '水平镜像翻转', keys: ['⇧H'] },
    { label: '锁定选中图层', keys: [`${MOD}L`] },
    { label: '调整图层（加⌘置顶/底）', keys: ['[', ']'] },
    { label: '删除选中对象', keys: ['Del'] },
    { label: '画布缩放 / 复位', keys: [`${MOD}±`, `${MOD}0`] },
  ];

  const studioItems = [
    ...STUDIO_ACTIONS.slice(0, 7).map((a) => ({
      label: a.label,
      keys: (map[a.id] ?? a.keys).map((k) => prettyCombo(k)),
    })),
    { label: '相册总览', keys: ['⇧G'] },
    { label: '全局撤销 / 重做（含元素）', keys: [`${MOD}Z`, `⇧${MOD}Z`] },
    { label: '隐藏到菜单栏', keys: [`${MOD}W`] },
  ];

  const renderGroup = (title: string, items: Array<{ label: string; keys: string[] }>) => (
    <div className="space-y-1">
      <p className="pb-0.5 text-[10px] font-semibold tracking-wider text-[#8C85A3]">{title}</p>
      {items.map((item) => (
        <div
          key={item.label}
          className="flex items-center justify-between gap-3 text-[11px]"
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
    </div>
  );

  return (
    <div className="space-y-2.5 px-2 py-1.5">
      {renderGroup('画布与对象（Figma 手感）', canvasItems)}
      <div className="h-px bg-[#F0EDF8]" />
      {renderGroup('工作室与导出', studioItems)}
    </div>
  );
}
