/**
 * [INPUT]: depends on lucide-react icons
 * [OUTPUT]: exports ToastMessage interface and Toast top-right floating notification component with hover-pause, action button, and always-available dismiss control
 * [POS]: non-blocking top-right toast feedback component below StudioHeader inside components/ui/, replacing native alerts without occluding the canvas footer controls
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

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
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function Toast({ toast, onDismiss, onMouseEnter, onMouseLeave }: ToastProps) {
  if (!toast) return null;

  const tone = toast.tone ?? 'info';
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  const iconColor =
    tone === 'success'
      ? 'text-emerald-400'
      : tone === 'error'
        ? 'text-rose-400'
        : 'text-[#22D3EE]';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed top-[60px] right-4 z-50 flex max-w-[360px] items-center gap-2 rounded-xl bg-[#1B1530]/95 px-3.5 py-2.5 text-[12.5px] font-medium text-white shadow-[0_14px_34px_-8px_rgba(24,20,38,0.45)] ring-1 ring-white/15 backdrop-blur-md"
    >
      <Icon size={15} className={`shrink-0 ${iconColor}`} />
      <span className="leading-snug">{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.();
            onDismiss();
          }}
          className="ml-1 shrink-0 rounded-full bg-[#7C3AED]/30 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#E9D5FF] ring-1 ring-[#A855F7]/35 transition hover:bg-[#7C3AED]/45"
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label="关闭提示"
        onClick={onDismiss}
        className="ml-0.5 shrink-0 rounded-full p-0.5 text-white/55 transition hover:bg-white/10 hover:text-white"
      >
        <X size={13} />
      </button>
    </div>
  );
}
