/**
 * [INPUT]: depends on lucide-react icons
 * [OUTPUT]: exports ToastMessage interface and Toast floating notification component
 * [POS]: non-blocking bottom toast feedback component inside components/ui/, replacing native alerts
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'error' | 'info';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const tone = toast.tone ?? 'info';
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  const iconColor =
    tone === 'success'
      ? 'text-emerald-400'
      : tone === 'error'
        ? 'text-amber-400'
        : 'text-sky-400';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-stone-900/95 px-4 py-2 text-[13px] font-medium text-stone-50 shadow-xl ring-1 ring-white/15 backdrop-blur-md"
    >
      <Icon size={15} className={iconColor} />
      <span>{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.();
            onDismiss();
          }}
          className="ml-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-semibold text-amber-200 transition hover:bg-white/25"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}
