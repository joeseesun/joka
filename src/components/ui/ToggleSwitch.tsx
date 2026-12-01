/**
 * [INPUT]: depends on react
 * [OUTPUT]: exports ToggleSwitch custom accessible switch primitive replacing native browser checkboxes
 * [POS]: custom solid-violet pill switch control inside components/ui/ used across TypographyTab, AuthorPanel, and QrCodeCard
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: ToggleSwitchProps) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 rounded-full border transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#7C3AED]/40 peer-focus-visible:ring-offset-1 peer-disabled:opacity-50 ${
          checked
            ? 'border-[#7C3AED] bg-[#7C3AED] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_8px_-2px_rgba(124,58,237,0.4)]'
            : 'border-[#DCD7EB] bg-[#ECE9F6]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </span>
  );
}
