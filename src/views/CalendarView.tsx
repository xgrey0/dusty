import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, ActivityType, ScheduleBlock } from '../types/study';
import {
  addDays,
  formatReadableDate,
  formatShortWeekday,
  formatTime,
  formatTimeRange,
  getBlockDurationMinutes,
  getTodayDateString,
  getWeekDates,
  minutesToTime,
  timeToMinutes,
} from '../utils/dateUtils';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const ACTIVITY_TYPES = Object.keys(ACTIVITY_META) as ActivityType[];
const MIN_CARD_HEIGHT_PX = 24;

const DENSITY_OPTIONS: { id: 'compact' | 'comfortable' | 'spacious'; label: string; hourHeight: number }[] = [
  { id: 'compact', label: 'Compact', hourHeight: 68 },
  { id: 'comfortable', label: 'Standard', hourHeight: 96 },
  { id: 'spacious', label: 'Spacious', hourHeight: 120 },
];

interface CalendarSegment {
  block: ScheduleBlock;
  startMinutes: number;
  endMinutes: number;
  visualEndMinutes: number;
  isMidnightContinuation: boolean;
  colIndex: number;
  colCount: number;
}

function layoutDaySegments(
  dateStr: string,
  blocks: ScheduleBlock[],
  hourHeight: number
): CalendarSegment[] {
  const prevDate = addDays(dateStr, -1);
  const minVisualMinutes = Math.ceil((MIN_CARD_HEIGHT_PX / hourHeight) * 60);
  const raw: Omit<CalendarSegment, 'colIndex' | 'colCount'>[] = [];

  for (const b of blocks) {
    if (b.date === dateStr) {
      const startMin = timeToMinutes(b.startTime);
      const endMin = b.crossesMidnight ? 1440 : Math.max(startMin + 5, timeToMinutes(b.endTime));
      const clampedEnd = Math.min(1440, endMin);
      const visualEnd = Math.min(1440, Math.max(clampedEnd, startMin + minVisualMinutes));
      raw.push({
        block: b,
        startMinutes: startMin,
        endMinutes: clampedEnd,
        visualEndMinutes: visualEnd,
        isMidnightContinuation: false,
      });
    } else if (b.date === prevDate && b.crossesMidnight) {
      const endMin = Math.max(5, timeToMinutes(b.endTime));
      const clampedEnd = Math.min(1440, endMin);
      const visualEnd = Math.min(1440, Math.max(clampedEnd, minVisualMinutes));
      raw.push({
        block: b,
        startMinutes: 0,
        endMinutes: clampedEnd,
        visualEndMinutes: visualEnd,
        isMidnightContinuation: true,
      });
    }
  }

  raw.sort((a, b) => a.startMinutes - b.startMinutes || a.visualEndMinutes - b.visualEndMinutes);

  const clusters: Omit<CalendarSegment, 'colIndex' | 'colCount'>[][] = [];
  for (const seg of raw) {
    const lastCluster = clusters[clusters.length - 1];
    if (
      lastCluster &&
      lastCluster.some((item) => seg.startMinutes < item.visualEndMinutes)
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
        colEnds.push(seg.visualEndMinutes);
      } else {
        colEnds[col] = seg.visualEndMinutes;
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
    saveBlock,
    deleteBlock,
    requestConfirm,
  } = useStudy();

  const [viewMode, setViewMode] = useState<'day' | '3days' | 'week'>('week');
  const [density, setDensity] = useState<'compact' | 'comfortable' | 'spacious'>('comfortable');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');
  const [showCompleted, setShowCompleted] = useState(true);

  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    date: string;
    startMinutes: number;
    durationMinutes: number;
    title: string;
  } | null>(null);

  const hourHeight =
    DENSITY_OPTIONS.find((d) => d.id === density)?.hourHeight ?? 96;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollRef = useRef(false);

  useEffect(() => {
    if (!didAutoScrollRef.current && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7 * hourHeight - 12;
      didAutoScrollRef.current = true;
    }
  }, [hourHeight]);

  const today = getTodayDateString();
  const weekDates = useMemo(
    () => getWeekDates(selectedDate, data.settings.weekStartsOn),
    [selectedDate, data.settings.weekStartsOn]
  );

  const threeDayDates = useMemo(
    () => [selectedDate, addDays(selectedDate, 1), addDays(selectedDate, 2)],
    [selectedDate]
  );

  const displayedDates =
    viewMode === 'week'
      ? weekDates
      : viewMode === '3days'
      ? threeDayDates
      : [selectedDate];

  const stepDays = viewMode === 'week' ? 7 : viewMode === '3days' ? 3 : 1;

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
      map[d] = layoutDaySegments(d, filteredBlocks, hourHeight);
    }
    return map;
  }, [displayedDates, filteredBlocks, hourHeight]);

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

  const handleDeleteBlock = (e: React.MouseEvent, block: ScheduleBlock) => {
    e.stopPropagation();
    requestConfirm({
      title: 'Delete schedule block?',
      message: `Remove "${block.title}" on ${formatReadableDate(block.date)} (${formatTimeRange(
        block.startTime,
        block.endTime,
        data.settings.clockFormat,
        block.crossesMidnight
      )})? This cannot be undone.`,
      confirmLabel: 'Delete block',
      destructive: true,
      onConfirm: () => deleteBlock(block.id),
    });
  };

  const getSnappedMinutesFromDrag = (e: React.DragEvent<HTMLDivElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetY = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
    const rawMins = (offsetY / hourHeight) * 60;
    return Math.max(0, Math.min(1440 - 15, Math.round(rawMins / 15) * 15));
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLDivElement>, dateStr: string) => {
    if (!draggedBlockId) return;
    const dragged = data.blocks.find((b) => b.id === draggedBlockId);
    if (!dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const snappedStart = getSnappedMinutesFromDrag(e);
    const durationMinutes = getBlockDurationMinutes(
      dragged.startTime,
      dragged.endTime,
      dragged.crossesMidnight
    );
    setDropPreview((prev) => {
      if (prev && prev.date === dateStr && prev.startMinutes === snappedStart) return prev;
      return {
        date: dateStr,
        startMinutes: snappedStart,
        durationMinutes,
        title: dragged.title,
      };
    });
  };

  const handleColumnDrop = (e: React.DragEvent<HTMLDivElement>, dateStr: string) => {
    e.preventDefault();
    const sourceId = draggedBlockId || e.dataTransfer.getData('text/plain');
    const block = data.blocks.find((b) => b.id === sourceId);
    setDraggedBlockId(null);
    setDropPreview(null);
    if (!block) return;

    const snappedStart = getSnappedMinutesFromDrag(e);
    const durationMinutes = getBlockDurationMinutes(
      block.startTime,
      block.endTime,
      block.crossesMidnight
    );
    const endTotal = snappedStart + durationMinutes;
    const crossesMidnight = endTotal >= 1440;
    const newStartTime = minutesToTime(snappedStart);
    const newEndTime = minutesToTime(endTotal % 1440);

    if (
      block.date === dateStr &&
      block.startTime === newStartTime &&
      block.endTime === newEndTime
    ) {
      return;
    }

    saveBlock(
      {
        title: block.title,
        subject: block.subject,
        date: dateStr,
        startTime: newStartTime,
        endTime: newEndTime,
        crossesMidnight,
        activityType: block.activityType,
        lectureTopic: block.lectureTopic,
        notes: block.notes,
        completed: block.completed,
        examId: block.examId,
      },
      block.id
    );
  };

  const gridColumnsClass =
    viewMode === 'week'
      ? 'grid-cols-[72px_repeat(7,minmax(0,1fr))]'
      : viewMode === '3days'
      ? 'grid-cols-[72px_repeat(3,minmax(0,1fr))]'
      : 'grid-cols-[72px_minmax(0,1fr)]';

  const headerSubtitle =
    viewMode === 'week'
      ? `Week of ${formatReadableDate(weekDates[0], false)} – ${formatReadableDate(weekDates[6])}`
      : viewMode === '3days'
      ? `${formatReadableDate(threeDayDates[0], false)} – ${formatReadableDate(threeDayDates[2])}`
      : formatReadableDate(selectedDate);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        subtitle={headerSubtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.28)] bg-[#59171B] p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'day'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3days')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === '3days'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                3 Days
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FED7B8] px-3.5 py-2 text-xs font-semibold text-[#3A1214] shadow-sm hover:bg-[#E5B999] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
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
            className="rounded-lg border border-[#FED7B8]/50 bg-[#2B0A0C] px-3 py-1.5 text-xs font-semibold text-[#FED7B8] hover:bg-[#3E0F12] transition-colors whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, -stepDays))}
            aria-label="Previous"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, stepDays))}
            aria-label="Next"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Jump to date"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          />

          {/* Row Density Zoom */}
          <div
            className="flex items-center gap-0.5 rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2B0A0C] p-0.5"
            role="group"
            aria-label="Hour row height"
          >
            {DENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDensity(opt.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  density === opt.id
                    ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                    : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter calendar by subject"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-2.5 py-1.5 text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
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
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-2.5 py-1.5 text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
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
          <div
            className={
              viewMode === 'week'
                ? 'min-w-[860px]'
                : viewMode === '3days'
                ? 'min-w-[540px]'
                : 'min-w-full'
            }
          >
            {/* Column Headers */}
            <div
              className={`grid border-b border-[rgba(254,215,184,0.2)] bg-[#3E0F12] ${gridColumnsClass}`}
            >
              <div className="border-r border-[rgba(254,215,184,0.16)] px-2 py-3 text-center text-[11px] font-medium text-[#E5CFC2]">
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
                    className={`border-r border-[rgba(254,215,184,0.16)] last:border-r-0 px-2 py-2.5 text-center transition-colors ${
                      isTodayCol
                        ? 'bg-[#FED7B8]/20'
                        : isSelectedCol
                        ? 'bg-[#6E1C22]'
                        : 'hover:bg-[#59171B]/70'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold ${
                        isTodayCol ? 'text-[#FED7B8]' : 'text-[#E5CFC2]'
                      }`}
                    >
                      {weekday}
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#FDF5EE]">
                      {monthShort} {dayNum}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 24-Hour Body */}
            <div
              ref={scrollContainerRef}
              className="max-h-[680px] overflow-y-auto relative bg-[#2B0A0C]"
            >
              <div
                className={`grid relative ${gridColumnsClass}`}
                style={{ height: `${24 * hourHeight}px` }}
              >
                {/* Hour Labels Column */}
                <div className="border-r border-[rgba(254,215,184,0.16)] bg-[#350D10] select-none">
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className="relative border-b border-[rgba(254,215,184,0.1)] pr-2.5 text-right font-mono-tabular text-[11px] text-[#E5CFC2]"
                      style={{ height: `${hourHeight}px` }}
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
                  const columnPreview =
                    dropPreview && dropPreview.date === d ? dropPreview : null;

                  return (
                    <div
                      key={d}
                      onDragOver={(e) => handleColumnDragOver(e, d)}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDropPreview((prev) => (prev?.date === d ? null : prev));
                        }
                      }}
                      onDrop={(e) => handleColumnDrop(e, d)}
                      className="relative border-r border-[rgba(254,215,184,0.14)] last:border-r-0"
                    >
                      {/* Clickable Hour Slots */}
                      {HOURS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => handleSlotClick(d, h)}
                          aria-label={`Create block on ${d} at ${h}:00`}
                          className="block w-full border-b border-[rgba(254,215,184,0.1)] text-left hover:bg-[#FED7B8]/10 transition-colors"
                          style={{ height: `${hourHeight}px` }}
                        />
                      ))}

                      {/* Live Drag-and-Drop Ghost Preview */}
                      {columnPreview && (
                        <div
                          className="pointer-events-none absolute left-1 right-1 z-30 rounded-lg border-2 border-dashed border-[#FED7B8] bg-[#FED7B8]/25 px-2.5 py-1 text-left shadow-md"
                          style={{
                            top: `${(columnPreview.startMinutes / 60) * hourHeight}px`,
                            height: `${Math.max(
                              MIN_CARD_HEIGHT_PX,
                              Math.min(
                                ((1440 - columnPreview.startMinutes) / 60) * hourHeight,
                                (columnPreview.durationMinutes / 60) * hourHeight
                              )
                            )}px`,
                          }}
                        >
                          <div className="truncate font-mono-tabular text-[10px] font-bold text-[#FDF5EE]">
                            {formatTime(
                              minutesToTime(columnPreview.startMinutes),
                              data.settings.clockFormat
                            )}{' '}
                            · {columnPreview.title}
                          </div>
                        </div>
                      )}

                      {/* Current Time Indicator */}
                      {isTodayCol && (
                        <div
                          className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                          style={{ top: `${(currentMinutesOfDay / 60) * hourHeight}px` }}
                        >
                          <div className="h-2.5 w-2.5 -ml-1.5 rounded-full bg-[#FED7B8] shadow-sm" />
                          <div className="h-[2px] flex-1 bg-[#FED7B8] shadow-sm" />
                        </div>
                      )}

                      {/* Rendered Schedule Block Segments */}
                      {segments.map((seg) => {
                        const meta = ACTIVITY_META[seg.block.activityType];
                        const topPx = (seg.startMinutes / 60) * hourHeight;
                        const rawHeightPx = ((seg.endMinutes - seg.startMinutes) / 60) * hourHeight;
                        const heightPx = Math.max(MIN_CARD_HEIGHT_PX, rawHeightPx);
                        const boxHeight = Math.max(20, heightPx - 2);
                        const widthPct = 100 / seg.colCount;
                        const leftPct = seg.colIndex * widthPct;
                        const isCompactRow = boxHeight < 38;
                        const showSubjectRow = boxHeight >= 66;
                        const isDraggingThis = draggedBlockId === seg.block.id;

                        const timeLabel = seg.isMidnightContinuation
                          ? `↳ ${formatTime(seg.block.endTime, data.settings.clockFormat)}`
                          : formatTime(seg.block.startTime, data.settings.clockFormat);

                        return (
                          <div
                            key={`${seg.block.id}_${seg.isMidnightContinuation ? 'cont' : 'main'}`}
                            role="button"
                            tabIndex={0}
                            draggable={!seg.isMidnightContinuation}
                            onDragStart={(e) => {
                              if (seg.isMidnightContinuation) return;
                              setDraggedBlockId(seg.block.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', seg.block.id);
                            }}
                            onDragEnd={() => {
                              setDraggedBlockId(null);
                              setDropPreview(null);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditBlockModal(seg.block);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openEditBlockModal(seg.block);
                              }
                            }}
                            title={`${seg.block.title} (${seg.block.subject}) · ${formatTimeRange(
                              seg.block.startTime,
                              seg.block.endTime,
                              data.settings.clockFormat,
                              seg.block.crossesMidnight
                            )} — Drag to reschedule or click to edit`}
                            className={`group absolute z-10 overflow-hidden rounded-lg border text-left shadow-sm transition-all cursor-grab active:cursor-grabbing ${
                              meta.surfaceClass
                            } ${meta.borderClass} ${
                              seg.block.completed
                                ? 'opacity-60 saturate-75'
                                : 'hover:brightness-110 hover:z-20'
                            } ${isDraggingThis ? 'opacity-40' : ''} ${
                              isCompactRow
                                ? 'px-2 py-0.5 flex items-center justify-between gap-1.5'
                                : 'px-2.5 py-1.5 flex flex-col justify-start'
                            }`}
                            style={{
                              top: `${topPx + 1}px`,
                              height: `${boxHeight}px`,
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                            }}
                          >
                            {isCompactRow ? (
                              <>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`font-mono-tabular text-[10px] font-bold shrink-0 ${meta.textClass}`}
                                  >
                                    {timeLabel}
                                  </span>
                                  <span
                                    className={`truncate text-[11px] font-semibold text-[#FDF5EE] ${
                                      seg.block.completed ? 'line-through' : ''
                                    }`}
                                  >
                                    {seg.block.title}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span
                                    className={`text-[10px] font-semibold ${meta.textClass} group-hover:hidden`}
                                  >
                                    {meta.shortLabel}
                                  </span>
                                  <button
                                    type="button"
                                    draggable={false}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => handleDeleteBlock(e, seg.block)}
                                    title={`Delete ${seg.block.title}`}
                                    aria-label={`Delete ${seg.block.title}`}
                                    className="hidden group-hover:inline-flex items-center justify-center rounded p-0.5 text-[#FFD6DC] hover:bg-[#9B1B30]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tabular leading-tight">
                                  <span className={`font-bold ${meta.textClass}`}>{timeLabel}</span>
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span className={`font-sans font-semibold truncate ${meta.textClass}`}>
                                      {meta.shortLabel}
                                    </span>
                                    <button
                                      type="button"
                                      draggable={false}
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => handleDeleteBlock(e, seg.block)}
                                      title={`Delete ${seg.block.title}`}
                                      aria-label={`Delete ${seg.block.title}`}
                                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-0.5 text-[#FFD6DC] hover:bg-[#9B1B30] transition-opacity shrink-0"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                                <div
                                  className={`mt-0.5 truncate text-xs font-semibold text-[#FDF5EE] leading-snug ${
                                    seg.block.completed ? 'line-through' : ''
                                  }`}
                                >
                                  {seg.block.title}
                                </div>
                                {showSubjectRow && (
                                  <div className="mt-0.5 truncate text-[11px] text-[#FDF5EE]/85 leading-tight">
                                    {seg.block.subject}
                                    {seg.block.lectureTopic ? ` · ${seg.block.lectureTopic}` : ''}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-[#3A1214] font-semibold">
        <span>
          Click an empty slot to add, drag any block to reschedule (15-min snap), click to edit, or hover to delete.
        </span>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#59171B] px-3.5 py-2 text-[#FDF5EE] shadow-sm">
          {(['study', 'revision', 'practice_exam', 'exam', 'meal', 'break', 'sleep', 'personal'] as ActivityType[]).map(
            (type) => (
              <span key={type} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${ACTIVITY_META[type].dotClass}`} />
                <span>{ACTIVITY_META[type].label}</span>
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
};
