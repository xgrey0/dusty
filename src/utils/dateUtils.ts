import { BlockRuntimeStatus, Exam, ScheduleBlock } from '../types/study';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(): string {
  return toLocalDateString(new Date());
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTimeString(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime(timeStr: string, clockFormat: '12h' | '24h'): string {
  if (!isValidTimeString(timeStr)) return timeStr;
  if (clockFormat === '24h') return timeStr;
  const [h, m] = timeStr.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimeRange(
  startTime: string,
  endTime: string,
  clockFormat: '12h' | '24h',
  crossesMidnight?: boolean
): string {
  const start = formatTime(startTime, clockFormat);
  const end = formatTime(endTime, clockFormat);
  return crossesMidnight ? `${start} – ${end} (+1d)` : `${start} – ${end}`;
}

export function getBlockDurationMinutes(
  startTime: string,
  endTime: string,
  crossesMidnight: boolean
): number {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (crossesMidnight) {
    return 1440 - start + end;
  }
  return Math.max(0, end - start);
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatHoursDecimal(minutes: number): string {
  return (Math.max(0, minutes) / 60).toFixed(1);
}

export function getBlockIntervalMs(block: {
  date: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
}): { startMs: number; endMs: number } {
  const startDate = parseLocalDate(block.date);
  const [sh, sm] = block.startTime.split(':').map(Number);
  startDate.setHours(sh || 0, sm || 0, 0, 0);

  const endDateStr = block.crossesMidnight ? addDays(block.date, 1) : block.date;
  const endDate = parseLocalDate(endDateStr);
  const [eh, em] = block.endTime.split(':').map(Number);
  endDate.setHours(eh || 0, em || 0, 0, 0);

  return {
    startMs: startDate.getTime(),
    endMs: endDate.getTime(),
  };
}

export function blocksOverlap(
  a: { date: string; startTime: string; endTime: string; crossesMidnight: boolean },
  b: { date: string; startTime: string; endTime: string; crossesMidnight: boolean }
): boolean {
  const intA = getBlockIntervalMs(a);
  const intB = getBlockIntervalMs(b);
  return intA.startMs < intB.endMs && intB.startMs < intA.endMs;
}

export function findOverlappingBlocks(
  candidate: { date: string; startTime: string; endTime: string; crossesMidnight: boolean },
  blocks: ScheduleBlock[],
  ignoreId?: string
): ScheduleBlock[] {
  const prevDay = addDays(candidate.date, -1);
  const nextDay = addDays(candidate.date, 1);
  return blocks.filter((b) => {
    if (ignoreId && b.id === ignoreId) return false;
    if (b.date !== candidate.date && b.date !== prevDay && b.date !== nextDay) return false;
    return blocksOverlap(candidate, b);
  });
}

export function getBlockRuntimeStatus(
  block: ScheduleBlock,
  nowMs: number
): BlockRuntimeStatus {
  if (block.completed) return 'completed';
  const { startMs, endMs } = getBlockIntervalMs(block);
  if (nowMs >= startMs && nowMs < endMs) return 'active';
  if (nowMs >= endMs) return 'overdue';
  return 'upcoming';
}

export function sortBlocksChronologically(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return [...blocks].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const diff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title);
  });
}

export function getWeekDates(anchorDateStr: string, weekStartsOn: 0 | 1): string[] {
  const d = parseLocalDate(anchorDateStr);
  const dayOfWeek = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (dayOfWeek - weekStartsOn + 7) % 7;
  const startOfWeek = addDays(anchorDateStr, -diff);
  return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek, i));
}

export function formatReadableDate(dateStr: string, includeYear = true): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

export function formatFullDateHeading(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortWeekday(dateStr: string): { weekday: string; dayNum: string; monthShort: string } {
  const d = parseLocalDate(dateStr);
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: 'short' }),
    dayNum: String(d.getDate()),
    monthShort: d.toLocaleDateString(undefined, { month: 'short' }),
  };
}

export function getGreeting(now: Date, userName: string): string {
  const hour = now.getHours();
  let timeGreeting = 'Good evening';
  if (hour < 12) timeGreeting = 'Good morning';
  else if (hour < 17) timeGreeting = 'Good afternoon';

  const trimmed = userName.trim();
  return trimmed ? `${timeGreeting}, ${trimmed}` : timeGreeting;
}

export function getExamTargetTimestampMs(exam: Exam): number {
  const d = parseLocalDate(exam.date);
  if (exam.startTime && isValidTimeString(exam.startTime)) {
    const [h, m] = exam.startTime.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  // When time is TBA, target end of exam day so it remains upcoming on that date
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function getExamEndTimestampMs(exam: Exam): number {
  const d = parseLocalDate(exam.date);
  if (exam.endTime && isValidTimeString(exam.endTime)) {
    const [h, m] = exam.endTime.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  if (exam.startTime && isValidTimeString(exam.startTime)) {
    const [h, m] = exam.startTime.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function isExamUpcoming(exam: Exam, nowMs: number): boolean {
  return getExamEndTimestampMs(exam) > nowMs;
}

export function formatCountdownParts(targetMs: number, nowMs: number): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { expired: false, days, hours, minutes, seconds };
}

export function getPassingPercentage(passingMark?: number, maxMark?: number): number | null {
  if (
    typeof passingMark !== 'number' ||
    typeof maxMark !== 'number' ||
    !Number.isFinite(passingMark) ||
    !Number.isFinite(maxMark) ||
    maxMark <= 0 ||
    passingMark < 0 ||
    passingMark > maxMark
  ) {
    return null;
  }
  return Math.round((passingMark / maxMark) * 1000) / 10;
}
