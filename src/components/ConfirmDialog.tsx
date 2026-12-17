import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';

export const ConfirmDialog: React.FC = () => {
  const { confirmState, closeConfirm } = useStudy();

  useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmState, closeConfirm]);

  if (!confirmState) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2F0C0E]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="card-burgundy-hero w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                confirmState.destructive
                  ? 'border-[#F29B9F]/40 bg-[#2F0C0E] text-[#F29B9F]'
                  : 'border-[#FED7B8]/40 bg-[#2F0C0E] text-[#FED7B8]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="font-display text-lg font-semibold text-[#FDF5EE]"
              >
                {confirmState.title}
              </h2>
              <p className="mt-2 text-sm text-[#E5CFC2] leading-relaxed whitespace-pre-line">
                {confirmState.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            aria-label="Close confirmation"
            className="rounded-lg p-1 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-lg border border-[rgba(254,215,184,0.28)] bg-transparent px-4 py-2 text-sm font-medium text-[#FDF5EE] hover:bg-[#2F0C0E]/60 transition-colors whitespace-nowrap"
          >
            {confirmState.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = confirmState.onConfirm;
              closeConfirm();
              fn();
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              confirmState.destructive
                ? 'bg-[#F29B9F] text-[#2F0C0E] hover:bg-[#F7B2B6]'
                : 'bg-[#FED7B8] text-[#3A1214] hover:bg-[#E5B999]'
            }`}
          >
            {confirmState.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
