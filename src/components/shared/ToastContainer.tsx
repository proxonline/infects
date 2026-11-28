import React from 'react';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import { ToastItem } from '../../types';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
            ? AlertCircle
            : t.type === 'warning'
            ? AlertTriangle
            : Info;

        const iconColor =
          t.type === 'success'
            ? 'text-emerald-500'
            : t.type === 'error'
            ? 'text-red-400'
            : t.type === 'warning'
            ? 'text-amber-400'
            : 'text-[var(--accent)]';

        return (
          <div
            key={t.id}
            className="pointer-events-auto bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3.5 shadow-xl flex items-start gap-3 animate-gentle-fade"
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">{t.title}</p>
              {t.message && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 break-words">{t.message}</p>
              )}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
