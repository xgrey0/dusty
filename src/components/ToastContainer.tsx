import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStudy();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#C2D1B8] shrink-0 mt-0.5" />
          ) : t.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-[#F29B9F] shrink-0 mt-0.5" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-[#FED7B8] shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-[#E5B999] shrink-0 mt-0.5" />
          );

        const border =
          t.type === 'error'
            ? 'border-[#F29B9F]/55'
            : t.type === 'warning'
            ? 'border-[#FED7B8]/50'
            : t.type === 'success'
            ? 'border-[#A7B89C]/50'
            : 'border-[rgba(254,215,184,0.22)]';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border ${border} bg-[#2F0C0E] px-4 py-3 shadow-2xl`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {icon}
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#FDF5EE]">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-[#E5CFC2] leading-relaxed">{t.description}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-[#9E6B68] hover:bg-[#59171B] hover:text-[#FDF5EE] transition-colors shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
