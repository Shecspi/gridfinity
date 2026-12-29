import { X } from 'lucide-react';
import type { ToastMessage } from '@/state/usePlanner';

interface ToastsProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-9 z-[100] flex flex-col items-center gap-2 px-4"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          data-testid="toast"
          className="pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 text-foreground shadow-md"
        >
          <div className="min-w-0">
            <p className="text-[13px] font-medium leading-snug">{toast.title}</p>
            {toast.description ? (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{toast.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Закрыть уведомление"
            onClick={() => onDismiss(toast.id)}
            className="-mr-1 mt-0.5 flex size-6 flex-none items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
