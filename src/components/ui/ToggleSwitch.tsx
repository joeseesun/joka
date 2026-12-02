/**
 * [INPUT]: depends on react
 * [OUTPUT]: exports ToggleSwitch custom accessible switch primitive using native button[role="switch"]
 * [POS]: custom solid-violet pill switch control inside components/ui/ used across TypographyTab, AuthorPanel, QrCodeCard, AiStudioModal, GeneralSettingsPanel, and AboutSupportPanel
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
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/40 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'border-[#7C3AED] bg-[#7C3AED] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_8px_-2px_rgba(124,58,237,0.4)]'
          : 'border-[#DCD7EB] bg-[#ECE9F6]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0.5 left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}
