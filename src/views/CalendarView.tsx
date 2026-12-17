import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, ActivityType, ScheduleBlock } from '../types/study';
import {
  addDays,
  formatReadableDate,
  formatShortWeekday,
  formatTime,
  formatTimeRange,
  getTodayDateString,
  getWeekDates,
  minutesToTime,
  timeToMinutes,
} from '../utils/dateUtils';

const HOUR_HEIGHT = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const ACTIVITY_TYPES = Object.keys(ACTIVITY_META) as ActivityType[];

interface CalendarSegment {
  block: ScheduleBlock;
  startMinutes: number;
  endMinutes: number;
  isMidnightContinuation: boolean;
  colIndex: number;
  colCount: number;
}

function layoutDaySegments(
  dateStr: string,
  blocks: ScheduleBlock[]
): CalendarSegment[] {
  const prevDate = addDays(dateStr, -1);
  const raw: Omit<CalendarSegment, 'colIndex' | 'colCount'>[] = [];

  for (const b of blocks) {
    if (b.date === dateStr) {
      const startMin = timeToMinutes(b.startTime);
      const endMin = b.crossesMidnight ? 1440 : Math.max(startMin + 15, timeToMinutes(b.endTime));
      raw.push({
        block: b,
        startMinutes: startMin,
        endMinutes: Math.min(1440, endMin),
        isMidnightContinuation: false,
      });
    } else if (b.date === prevDate && b.crossesMidnight) {
      const endMin = Math.max(15, timeToMinutes(b.endTime));
      raw.push({
        block: b,
        startMinutes: 0,
        endMinutes: Math.min(1440, endMin),
        isMidnightContinuation: true,
      });
    }
  }

  raw.sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);

  const clusters: Omit<CalendarSegment, 'colIndex' | 'colCount'>[][] = [];
  for (const seg of raw) {
    const lastCluster = clusters[clusters.length - 1];
    if (
      lastCluster &&
      lastCluster.some((item) => seg.startMinutes < item.endMinutes)
    ) {
      lastCluster.push(seg);
    } else {
      clusters.push([seg]);
    }
  }

  const result: CalendarSegment[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const assigned = cluster.map((seg) => {
      let col = colEnds.findIndex((end) => end <= seg.startMinutes);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(seg.endMinutes);
      } else {
        colEnds[col] = seg.endMinutes;
      }
      return { ...seg, colIndex: col };
    });
    const colCount = Math.max(1, colEnds.length);
    for (const a of assigned) {
      result.push({ ...a, colCount });
    }
  }

  return result;
}

export const CalendarView: React.FC = () => {
  const {
    data,
    nowMs,
    selectedDate,
    setSelectedDate,
    openCreateBlockModal,
    openEditBlockModal,
  } = useStudy();

  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');
  const [showCompleted, setShowCompleted] = useState(true);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollRef = useRef(false);

  useEffect(() => {
    if (!didAutoScrollRef.current && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7 * HOUR_HEIGHT - 12;
      didAutoScrollRef.current = true;
    }
  }, []);

  const today = getTodayDateString();
  const weekDates = useMemo(
    () => getWeekDates(selectedDate, data.settings.weekStartsOn),
    [selectedDate, data.settings.weekStartsOn]
  );

  const displayedDates = viewMode === 'week' ? weekDates : [selectedDate];

  const subjects = useMemo(() => {
    const set = new Set<string>();
    data.blocks.forEach((b) => set.add(b.subject));
    return Array.from(set).sort();
  }, [data.blocks]);

  const filteredBlocks = useMemo(() => {
    return data.blocks.filter((b) => {
      if (!showCompleted && b.completed) return false;
      if (subjectFilter !== 'all' && b.subject !== subjectFilter) return false;
      if (typeFilter !== 'all' && b.activityType !== typeFilter) return false;
      return true;
    });
  }, [data.blocks, showCompleted, subjectFilter, typeFilter]);

  const segmentsByDate = useMemo(() => {
    const map: Record<string, CalendarSegment[]> = {};
    for (const d of displayedDates) {
      map[d] = layoutDaySegments(d, filteredBlocks);
    }
    return map;
  }, [displayedDates, filteredBlocks]);

  const nowDate = new Date(nowMs);
  const currentMinutesOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();

  const handleSlotClick = (dateStr: string, hour: number) => {
    const startTime = minutesToTime(hour * 60);
    const endTime = hour === 23 ? '23:59' : minutesToTime((hour + 1) * 60);
    openCreateBlockModal({
      defaultDate: dateStr,
      defaultStartTime: startTime,
      defaultEndTime: endTime,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        subtitle={
          viewMode === 'week'
            ? `Week of ${formatReadableDate(weekDates[0], false)} – ${formatReadableDate(
                weekDates[6]
              )}`
            : formatReadableDate(selectedDate)
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.2)] bg-[#59171B] p-1">
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'day'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'week'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                Week
              </button>
            </div>

            <button
              type="button"
              onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#59171B] px-3.5 py-2 text-xs font-semibold text-[#FDF5EE] shadow-sm hover:bg-[#3A1012] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#FED7B8]" />
              <span>Add Block</span>
            </button>
          </div>
        }
      />

      {/* Calendar Controls & Filters */}
      <div className="card-burgundy flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className="rounded-lg border border-[#FED7B8]/40 bg-[#2F0C0E] px-3 py-1.5 text-xs font-medium text-[#FED7B8] hover:bg-[#3A1012] transition-colors whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, viewMode === 'week' ? -7 : -1))}
            aria-label="Previous"
            className="rounded-lg border border-[rgba(254,215,184,0.22)] p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, viewMode === 'week' ? 7 : 1))}
            aria-label="Next"
            className="rounded-lg border border-[rgba(254,215,184,0.22)] p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Jump to date"
            className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter calendar by subject"
            className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          >
            <option value="all">All subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | ActivityType)}
            aria-label="Filter calendar by activity type"
            className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          >
            <option value="all">All types</option>
            {ACTIVITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {ACTIVITY_META[t].label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-[#E5CFC2] cursor-pointer">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#FED7B8]"
            />
            <span>Show completed</span>
          </label>
        </div>
      </div>

      {/* Scrollable Time Grid */}
      <div className="card-burgundy rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <div className={viewMode === 'week' ? 'min-w-[820px]' : 'min-w-full'}>
            {/* Column Headers */}
            <div
              className={`grid border-b border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] ${
                viewMode === 'week'
                  ? 'grid-cols-[64px_repeat(7,minmax(0,1fr))]'
                  : 'grid-cols-[64px_minmax(0,1fr)]'
              }`}
            >
              <div className="border-r border-[rgba(254,215,184,0.14)] px-2 py-3 text-center text-[11px] text-[#9E6B68]">
                Time
              </div>
              {displayedDates.map((d) => {
                const { weekday, dayNum, monthShort } = formatShortWeekday(d);
                const isTodayCol = d === today;
                const isSelectedCol = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`border-r border-[rgba(254,215,184,0.14)] last:border-r-0 px-2 py-2.5 text-center transition-colors ${
                      isTodayCol
                        ? 'bg-[#FED7B8]/16'
                        : isSelectedCol
                        ? 'bg-[#59171B]/70'
                        : 'hover:bg-[#59171B]/40'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-medium ${
                        isTodayCol ? 'text-[#FED7B8]' : 'text-[#E5CFC2]/80'
                      }`}
                    >
                      {weekday}
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#FDF5EE]">
                      {monthShort} {dayNum}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 24-Hour Body */}
            <div
              ref={scrollContainerRef}
              className="max-h-[660px] overflow-y-auto relative bg-[#3A1012]"
            >
              <div
                className={`grid relative ${
                  viewMode === 'week'
                    ? 'grid-cols-[64px_repeat(7,minmax(0,1fr))]'
                    : 'grid-cols-[64px_minmax(0,1fr)]'
                }`}
                style={{ height: `${24 * HOUR_HEIGHT}px` }}
              >
                {/* Hour Labels Column */}
                <div className="border-r border-[rgba(254,215,184,0.14)] bg-[#2F0C0E] select-none">
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className="relative border-b border-[rgba(254,215,184,0.08)] pr-2 text-right font-mono-tabular text-[11px] text-[#E5CFC2]/75"
                      style={{ height: `${HOUR_HEIGHT}px` }}
                    >
                      <span className="relative -top-2">
                        {formatTime(`${String(h).padStart(2, '0')}:00`, data.settings.clockFormat)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Day Columns */}
                {displayedDates.map((d) => {
                  const segments = segmentsByDate[d] || [];
                  const isTodayCol = d === today;

                  return (
                    <div
                      key={d}
                      className="relative border-r border-[rgba(254,215,184,0.12)] last:border-r-0"
                    >
                      {/* Clickable Hour Slots */}
                      {HOURS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => handleSlotClick(d, h)}
                          aria-label={`Create block on ${d} at ${h}:00`}
                          className="block w-full border-b border-[rgba(254,215,184,0.08)] text-left hover:bg-[#FED7B8]/8 transition-colors"
                          style={{ height: `${HOUR_HEIGHT}px` }}
                        />
                      ))}

                      {/* Current Time Indicator */}
                      {isTodayCol && (
                        <div
                          className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                          style={{ top: `${(currentMinutesOfDay / 60) * HOUR_HEIGHT}px` }}
                        >
                          <div className="h-2 w-2 -ml-1 rounded-full bg-[#FED7B8]" />
                          <div className="h-[1.5px] flex-1 bg-[#FED7B8]" />
                        </div>
                      )}

                      {/* Rendered Schedule Block Segments */}
                      {segments.map((seg) => {
                        const meta = ACTIVITY_META[seg.block.activityType];
                        const topPx = (seg.startMinutes / 60) * HOUR_HEIGHT;
                        const heightPx = Math.max(
                          24,
                          ((seg.endMinutes - seg.startMinutes) / 60) * HOUR_HEIGHT
                        );
                        const widthPct = 100 / seg.colCount;
                        const leftPct = seg.colIndex * widthPct;

                        return (
                          <button
                            key={`${seg.block.id}_${seg.isMidnightContinuation ? 'cont' : 'main'}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditBlockModal(seg.block);
                            }}
                            title={`${seg.block.title} · ${formatTimeRange(
                              seg.block.startTime,
                              seg.block.endTime,
                              data.settings.clockFormat,
                              seg.block.crossesMidnight
                            )}`}
                            className={`absolute z-10 overflow-hidden rounded-lg border px-2 py-1 text-left backdrop-blur-xs transition-colors ${
                              meta.surfaceClass
                            } ${meta.borderClass} ${
                              seg.block.completed ? 'opacity-60' : 'hover:brightness-110'
                            }`}
                            style={{
                              top: `${topPx + 1}px`,
                              height: `${heightPx - 2}px`,
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tabular">
                              <span className={meta.textClass}>
                                {seg.isMidnightContinuation
                                  ? `↳ until ${formatTime(
                                      seg.block.endTime,
                                      data.settings.clockFormat
                                    )}`
                                  : formatTime(seg.block.startTime, data.settings.clockFormat)}
                              </span>
                              <span className="text-[#E5CFC2] truncate">{meta.shortLabel}</span>
                            </div>
                            <div
                              className={`truncate text-xs font-medium text-[#FDF5EE] ${
                                seg.block.completed ? 'line-through' : ''
                              }`}
                            >
                              {seg.block.title}
                            </div>
                            {heightPx >= 46 && (
                              <div className="truncate text-[11px] text-[#E5CFC2]/85">
                                {seg.block.subject}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-[#59171B] font-medium">
        <span>Click any empty time slot to schedule a block, or click an existing block to edit it.</span>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#59171B] px-3.5 py-2 text-[#FDF5EE]">
          {(['study', 'revision', 'practice_exam', 'exam', 'meal', 'break', 'sleep'] as ActivityType[]).map(
            (type) => (
              <span key={type} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${ACTIVITY_META[type].dotClass}`} />
                <span>{ACTIVITY_META[type].label}</span>
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
};
