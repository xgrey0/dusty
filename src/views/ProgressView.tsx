import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Clock } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META } from '../types/study';
import {
  addDays,
  formatDuration,
  formatReadableDate,
  getBlockDurationMinutes,
  getExamTargetTimestampMs,
  getTodayDateString,
  getWeekDates,
  isExamUpcoming,
  toLocalDateString,
} from '../utils/dateUtils';

export const ProgressView: React.FC = () => {
  const { data, nowMs, setSubjectConfidence } = useStudy();
  const today = getTodayDateString();
  const currentWeek = useMemo(
    () => getWeekDates(today, data.settings.weekStartsOn),
    [today, data.settings.weekStartsOn]
  );

  const [rangePreset, setRangePreset] = useState<'week' | '30d' | 'all' | 'custom'>('week');
  const [customStart, setCustomStart] = useState(currentWeek[0]);
  const [customEnd, setCustomEnd] = useState(currentWeek[6]);
  const [subjectFilter, setSubjectFilter] = useState('all');

  const dateBounds = useMemo(() => {
    if (rangePreset === 'week') return { start: currentWeek[0], end: currentWeek[6] };
    if (rangePreset === '30d') return { start: addDays(today, -29), end: addDays(today, 30) };
    if (rangePreset === 'custom') {
      return {
        start: customStart <= customEnd ? customStart : customEnd,
        end: customStart <= customEnd ? customEnd : customStart,
      };
    }
    return null;
  }, [rangePreset, currentWeek, today, customStart, customEnd]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    data.blocks.forEach((b) => {
      if (ACTIVITY_META[b.activityType].isStudy) set.add(b.subject);
    });
    data.exams.forEach((e) => set.add(e.subject));
    data.focusSessions.forEach((s) => {
      if (s.subject) set.add(s.subject);
    });
    return Array.from(set).sort();
  }, [data.blocks, data.exams, data.focusSessions]);

  const filteredStudyBlocks = useMemo(() => {
    return data.blocks.filter((b) => {
      if (!ACTIVITY_META[b.activityType].isStudy) return false;
      if (subjectFilter !== 'all' && b.subject !== subjectFilter) return false;
      if (dateBounds && (b.date < dateBounds.start || b.date > dateBounds.end)) return false;
      return true;
    });
  }, [data.blocks, subjectFilter, dateBounds]);

  const filteredFocusSessions = useMemo(() => {
    return data.focusSessions.filter((s) => {
      if (s.mode !== 'focus') return false;
      if (subjectFilter !== 'all' && s.subject !== subjectFilter) return false;
      if (dateBounds) {
        const localDate = toLocalDateString(new Date(s.completedAt));
        if (localDate < dateBounds.start || localDate > dateBounds.end) return false;
      }
      return true;
    });
  }, [data.focusSessions, subjectFilter, dateBounds]);

  const totals = useMemo(() => {
    let plannedMins = 0;
    let completedBlockMins = 0;
    const tasksTotal = filteredStudyBlocks.length;
    let tasksDone = 0;

    for (const b of filteredStudyBlocks) {
      const mins = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
      plannedMins += mins;
      if (b.completed) {
        completedBlockMins += mins;
        tasksDone += 1;
      }
    }

    const focusRecordedMins = filteredFocusSessions.reduce((acc, s) => acc + s.actualMinutes, 0);
    const completionPct =
      plannedMins > 0 ? Math.round((completedBlockMins / plannedMins) * 100) : 0;

    return {
      plannedMins,
      completedBlockMins,
      tasksTotal,
      tasksDone,
      focusRecordedMins,
      focusCount: filteredFocusSessions.length,
      completionPct,
    };
  }, [filteredStudyBlocks, filteredFocusSessions]);

  const weeklySummary = useMemo(() => {
    return currentWeek.map((d) => {
      const dayStudyBlocks = data.blocks.filter(
        (b) =>
          b.date === d &&
          ACTIVITY_META[b.activityType].isStudy &&
          (subjectFilter === 'all' || b.subject === subjectFilter)
      );
      const planned = dayStudyBlocks.reduce(
        (acc, b) => acc + getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight),
        0
      );
      const completed = dayStudyBlocks
        .filter((b) => b.completed)
        .reduce(
          (acc, b) => acc + getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight),
          0
        );
      const focusMins = data.focusSessions
        .filter(
          (s) =>
            s.mode === 'focus' &&
            toLocalDateString(new Date(s.completedAt)) === d &&
            (subjectFilter === 'all' || s.subject === subjectFilter)
        )
        .reduce((acc, s) => acc + s.actualMinutes, 0);

      return { date: d, planned, completed, focusMins };
    });
  }, [currentWeek, data.blocks, data.focusSessions, subjectFilter]);

  const maxWeeklyMinutes = useMemo(() => {
    return Math.max(...weeklySummary.map((d) => Math.max(d.planned, d.focusMins)), 60);
  }, [weeklySummary]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { plannedMins: number; completedMins: number; tasksTotal: number; tasksDone: number; focusMins: number }
    >();

    const ensure = (sub: string) => {
      if (!map.has(sub)) {
        map.set(sub, { plannedMins: 0, completedMins: 0, tasksTotal: 0, tasksDone: 0, focusMins: 0 });
      }
      return map.get(sub)!;
    };

    for (const b of filteredStudyBlocks) {
      const entry = ensure(b.subject);
      const mins = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
      entry.plannedMins += mins;
      entry.tasksTotal += 1;
      if (b.completed) {
        entry.completedMins += mins;
        entry.tasksDone += 1;
      }
    }

    for (const s of filteredFocusSessions) {
      const sub = s.subject || 'Unassigned';
      const entry = ensure(sub);
      entry.focusMins += s.actualMinutes;
    }

    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredStudyBlocks, filteredFocusSessions]);

  const lectureTopics = useMemo(() => {
    return filteredStudyBlocks
      .filter((b) => Boolean(b.lectureTopic))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredStudyBlocks]);

  const upcomingExams = useMemo(() => {
    return data.exams
      .filter((e) => isExamUpcoming(e, nowMs) && (subjectFilter === 'all' || e.subject === subjectFilter))
      .sort((a, b) => getExamTargetTimestampMs(a) - getExamTargetTimestampMs(b));
  }, [data.exams, nowMs, subjectFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Progress Tracker"
        subtitle="Measured directly from your saved schedule blocks and recorded Focus Timer sessions."
      />

      {/* Filters */}
      <div className="card-burgundy flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'week', label: 'Current Week' },
              { id: '30d', label: '±30 Days' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom Range' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRangePreset(r.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                rangePreset === r.id
                  ? 'bg-[#FED7B8] text-[#3A1214]'
                  : 'border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] text-[#E5CFC2] hover:text-[#FDF5EE]'
              }`}
            >
              {r.label}
            </button>
          ))}

          {rangePreset === 'custom' && (
            <div className="flex items-center gap-2 ml-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
              />
              <span className="text-xs text-[#E5CFC2]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
              />
            </div>
          )}
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filter progress by subject"
          className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-1.5 text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
        >
          <option value="all">All subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Distinct Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card-burgundy rounded-2xl p-5">
          <div className="text-xs text-[#E5CFC2]">Planned study duration</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#FDF5EE]">
            {formatDuration(totals.plannedMins)}
          </div>
          <div className="mt-1 text-xs text-[#E5CFC2]/80">
            Scheduled Study, Revision, Practice, Exam
          </div>
        </div>

        <div className="card-burgundy rounded-2xl p-5">
          <div className="text-xs text-[#E5CFC2]">Completed schedule blocks</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#C2D1B8]">
            {formatDuration(totals.completedBlockMins)}
          </div>
          <div className="mt-2">
            <ProgressBar value={totals.completionPct} tone="success" heightClass="h-1.5" />
          </div>
          <div className="mt-1 text-xs font-mono-tabular text-[#E5CFC2]/80">
            {totals.completionPct}% of planned block duration
          </div>
        </div>

        <div className="card-burgundy rounded-2xl p-5">
          <div className="text-xs text-[#E5CFC2]">Study tasks completed</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#FDF5EE]">
            {totals.tasksDone} / {totals.tasksTotal}
          </div>
          <div className="mt-1 text-xs text-[#E5CFC2]/80">
            {totals.tasksTotal - totals.tasksDone} remaining in range
          </div>
        </div>

        <div className="card-burgundy-hero rounded-2xl p-5">
          <div className="text-xs font-semibold text-[#FED7B8]">Actual Focus Timer recorded</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#FED7B8]">
            {formatDuration(totals.focusRecordedMins)}
          </div>
          <div className="mt-1 text-xs text-[#E5CFC2]/85">
            {totals.focusCount} {totals.focusCount === 1 ? 'session' : 'sessions'} · Tracked separately (never double-counted)
          </div>
        </div>
      </div>

      {/* Weekly Summary Chart */}
      <section className="card-burgundy rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(254,215,184,0.16)] pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
              Current Week Study Summary
            </h2>
            <p className="text-xs text-[#E5CFC2]/85">
              Daily planned vs completed study blocks and recorded Focus Timer minutes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#E5CFC2]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#9E6B68]" /> Planned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#A7B89C]" /> Completed Blocks
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#FED7B8]" /> Focus Timer
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-4 items-end h-44">
          {weeklySummary.map((day) => {
            const plannedH = Math.round((day.planned / maxWeeklyMinutes) * 100);
            const focusH = Math.round((day.focusMins / maxWeeklyMinutes) * 100);
            const isToday = day.date === today;

            return (
              <div key={day.date} className="flex flex-col items-center h-full justify-end gap-2">
                <div className="w-full flex items-end justify-center gap-1 h-32">
                  <div
                    className="w-2.5 sm:w-4 rounded-t bg-[#9E6B68]/65 relative overflow-hidden"
                    style={{ height: `${Math.max(4, plannedH)}%` }}
                    title={`Planned: ${formatDuration(day.planned)} | Completed: ${formatDuration(
                      day.completed
                    )}`}
                  >
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-[#A7B89C]"
                      style={{
                        height:
                          day.planned > 0
                            ? `${Math.min(100, Math.round((day.completed / day.planned) * 100))}%`
                            : '0%',
                      }}
                    />
                  </div>
                  <div
                    className="w-2.5 sm:w-4 rounded-t progress-sheen"
                    style={{ height: `${day.focusMins > 0 ? Math.max(4, focusH) : 0}%` }}
                    title={`Focus Timer: ${formatDuration(day.focusMins)}`}
                  />
                </div>
                <div className="text-center">
                  <div
                    className={`text-[11px] font-medium ${
                      isToday ? 'text-[#FED7B8]' : 'text-[#E5CFC2]'
                    }`}
                  >
                    {formatReadableDate(day.date, false).split(',')[0]}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[#E5CFC2]/75">
                    {formatDuration(day.completed)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subject Breakdown + Self-Reported Understanding */}
      <section className="card-burgundy rounded-2xl p-6 space-y-4">
        <div className="border-b border-[rgba(254,215,184,0.16)] pb-3">
          <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
            Progress by Subject
          </h2>
          <p className="mt-0.5 text-xs text-[#E5CFC2]/85">
            Task completion tracks schedule execution only. Use the optional self-reported understanding rating (1–5) to reflect your actual mastery.
          </p>
        </div>

        {subjectBreakdown.length === 0 ? (
          <p className="text-sm text-[#E5CFC2]">
            No study data recorded in this range yet.
          </p>
        ) : (
          <div className="space-y-4">
            {subjectBreakdown.map(([sub, info]) => {
              const pct =
                info.plannedMins > 0
                  ? Math.round((info.completedMins / info.plannedMins) * 100)
                  : 0;
              const confidence = data.settings.subjectConfidence[sub] || 0;

              return (
                <div
                  key={sub}
                  className="surface-espresso rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[#FDF5EE]">{sub}</h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#E5CFC2] font-mono-tabular">
                        <span>
                          Blocks: {formatDuration(info.completedMins)} /{' '}
                          {formatDuration(info.plannedMins)} ({pct}%)
                        </span>
                        <span>·</span>
                        <span>
                          Tasks: {info.tasksDone}/{info.tasksTotal}
                        </span>
                        <span>·</span>
                        <span className="text-[#FED7B8]">
                          Focus timer: {formatDuration(info.focusMins)}
                        </span>
                      </div>
                    </div>

                    {sub !== 'Unassigned' && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[#E5CFC2] mr-1">Understanding:</span>
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setSubjectConfidence(sub, lvl)}
                            title={`Self-rate understanding ${lvl}/5`}
                            className={`h-6 w-6 rounded-md border font-mono-tabular text-xs transition-colors ${
                              confidence >= lvl
                                ? 'border-[#FED7B8] bg-[#FED7B8] text-[#3A1214] font-semibold'
                                : 'border-[rgba(254,215,184,0.2)] bg-[#59171B]/40 text-[#E5CFC2] hover:text-[#FDF5EE]'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <ProgressBar value={pct} tone="peach" heightClass="h-1.5" />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Lectures/Topics & Upcoming Deadlines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-burgundy rounded-2xl p-6">
          <div className="flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] pb-3">
            <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
              Lectures & Topics
            </h2>
            <span className="font-mono-tabular text-xs text-[#E5CFC2]">
              {lectureTopics.filter((b) => b.completed).length} / {lectureTopics.length} done
            </span>
          </div>
          <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
            {lectureTopics.length === 0 ? (
              <p className="text-xs text-[#E5CFC2]/85">
                Add a lecture number or topic to any study block to track syllabus coverage here.
              </p>
            ) : (
              lectureTopics.map((b) => (
                <div
                  key={b.id}
                  className="surface-espresso flex items-start justify-between gap-3 rounded-xl px-3 py-2 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {b.completed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#C2D1B8] shrink-0 mt-0.5" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 text-[#FED7B8] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`font-medium truncate ${
                          b.completed ? 'line-through text-[#E5CFC2]/70' : 'text-[#FDF5EE]'
                        }`}
                      >
                        {b.lectureTopic}
                      </div>
                      <div className="text-[#E5CFC2]/80 truncate">
                        {b.subject} · {formatReadableDate(b.date, false)}
                      </div>
                    </div>
                  </div>
                  <span className="text-[#FED7B8] shrink-0">
                    {b.completed ? 'Done' : 'Remaining'}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="card-burgundy rounded-2xl p-6">
          <div className="flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] pb-3">
            <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
              Upcoming Exam Deadlines
            </h2>
            <span className="font-mono-tabular text-xs text-[#E5CFC2]">
              {upcomingExams.length} upcoming
            </span>
          </div>
          <div className="mt-4 space-y-2.5">
            {upcomingExams.length === 0 ? (
              <p className="text-xs text-[#E5CFC2]/85">
                No upcoming exams scheduled.
              </p>
            ) : (
              upcomingExams.map((ex) => {
                const daysLeft = Math.max(
                  0,
                  Math.ceil((getExamTargetTimestampMs(ex) - nowMs) / 86400000)
                );
                return (
                  <div
                    key={ex.id}
                    className="surface-espresso flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#FDF5EE] truncate">{ex.name}</div>
                      <div className="text-[#E5CFC2]/80">
                        {ex.subject} · {formatReadableDate(ex.date)}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono-tabular font-medium text-[#FED7B8] shrink-0">
                      <Clock className="h-3.5 w-3.5" />
                      {daysLeft}d left
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
