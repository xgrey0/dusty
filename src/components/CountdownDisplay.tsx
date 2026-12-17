import React from 'react';
import { formatCountdownParts } from '../utils/dateUtils';

interface CountdownDisplayProps {
  targetMs: number;
  nowMs: number;
  compact?: boolean;
  isTimeTba?: boolean;
}

export const CountdownDisplay: React.FC<CountdownDisplayProps> = ({
  targetMs,
  nowMs,
  compact = false,
  isTimeTba = false,
}) => {
  const { expired, days, hours, minutes, seconds } = formatCountdownParts(targetMs, nowMs);

  if (expired) {
    return (
      <span className="font-mono-tabular text-xs font-medium text-[#E5CFC2]">
        Exam time passed
      </span>
    );
  }

  if (compact) {
    return (
      <span className="font-mono-tabular text-sm font-medium text-[#FED7B8]">
        {days}d {String(hours).padStart(2, '0')}h {String(minutes).padStart(2, '0')}m{' '}
        {String(seconds).padStart(2, '0')}s
        {isTimeTba ? ' (end of day)' : ''}
      </span>
    );
  }

  const units = [
    { label: 'Days', value: String(days).padStart(2, '0') },
    { label: 'Hours', value: String(hours).padStart(2, '0') },
    { label: 'Mins', value: String(minutes).padStart(2, '0') },
    { label: 'Secs', value: String(seconds).padStart(2, '0') },
  ];

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {units.map((u) => (
          <div
            key={u.label}
            className="surface-espresso rounded-xl px-3 py-2.5 text-center"
          >
            <div className="font-mono-tabular text-xl font-semibold text-[#FED7B8] sm:text-2xl">
              {u.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[#E5CFC2]/80">{u.label}</div>
          </div>
        ))}
      </div>
      {isTimeTba && (
        <p className="mt-2 text-xs text-[#E5CFC2]/80">
          Start time not set — counting down to end of exam date.
        </p>
      )}
    </div>
  );
};
