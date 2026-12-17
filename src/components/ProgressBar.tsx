import React from 'react';

interface ProgressBarProps {
  value: number; // 0..100
  tone?: 'peach' | 'success' | 'clay' | 'danger';
  heightClass?: string;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  tone = 'peach',
  heightClass = 'h-2',
  label,
}) => {
  const clamped = Math.min(100, Math.max(0, value));
  const fillClass =
    tone === 'success'
      ? 'bg-[#A7B89C]'
      : tone === 'clay'
      ? 'bg-[#9E6B68]'
      : tone === 'danger'
      ? 'bg-[#F29B9F]'
      : 'progress-sheen';

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-[#2F0C0E] border border-[rgba(254,215,184,0.12)] ${heightClass}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-200 ${fillClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
