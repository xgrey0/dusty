import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  ListTodo,
  Plus,
  Search,
} from 'lucide-react';
import { ImportPreviewPanel } from '../components/ImportPreviewPanel';
import { PageHeader } from '../components/PageHeader';
import { ScheduleBlockItem } from '../components/ScheduleBlockItem';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, ActivityType } from '../types/study';
import {
  addDays,
  formatDuration,
  formatReadableDate,
  getBlockDurationMinutes,
  getTodayDateString,
  getWeekDates,
  sortBlocksChronologically,
} from '../utils/dateUtils';

const ACTIVITY_TYPES = Object.keys(ACTIVITY_META) as ActivityType[];

export const ScheduleView: React.FC = () => {
  const {
    data,
    scheduleTab,
    setScheduleTab,
    selectedDate,
    setSelectedDate,
    openCreateBlockModal,
  } = useStudy();

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'incomplete' | 'completed'>('all');
  const [dateScope, setDateScope] = useState<'all' | 'day' | 'week' | 'upcoming'>('all');

  const subjects = useMemo(() => {
    const set = new Set<string>();
    data.blocks.forEach((b) => set.add(b.subject));
    return Array.from(set).sort();
  }, [data.blocks]);

  const weekDates = useMemo(
    () => getWeekDates(selectedDate, data.settings.weekStartsOn),
    [selectedDate, data.settings.weekStartsOn]
  );

  const filteredBlocks = useMemo(() => {
    const today = getTodayDateString();
    const q = searchQuery.trim().toLowerCase();

    const filtered = data.blocks.filter((b) => {
      if (dateScope === 'day' && b.date !== selectedDate) return false;
      if (dateScope === 'week' && (b.date < weekDates[0] || b.date > weekDates[6])) return false;
      if (dateScope === 'upcoming' && b.date < today) return false;

      if (subjectFilter !== 'all' && b.subject !== subjectFilter) return false;
      if (typeFilter !== 'all' && b.activityType !== typeFilter) return false;
      if (statusFilter === 'completed' && !b.completed) return false;
      if (statusFilter === 'incomplete' && b.completed) return false;

      if (q) {
        const hay = `${b.title} ${b.subject} ${b.lectureTopic || ''} ${b.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return sortBlocksChronologically(filtered);
  }, [
    data.blocks,
    dateScope,
    selectedDate,
    weekDates,
    subjectFilter,
    typeFilter,
    statusFilter,
    searchQuery,
  ]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof filteredBlocks>();
    for (const b of filteredBlocks) {
      const arr = map.get(b.date) || [];
      arr.push(b);
      map.set(b.date, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredBlocks]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schedule & Upload"
        subtitle="Create, filter, and edit individual blocks or upload a full schedule into your system."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.2)] bg-[#59171B] p-1">
              <button
                type="button"
                onClick={() => setScheduleTab('blocks')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scheduleTab === 'blocks'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                <ListTodo className="h-3.5 w-3.5" />
                <span>Schedule Blocks</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleTab('import')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scheduleTab === 'import'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#FDF5EE]/85 hover:text-[#FDF5EE]'
                }`}
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload in your system</span>
              </button>
            </div>

            {scheduleTab === 'blocks' && (
              <button
                type="button"
                onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#59171B] px-3.5 py-2 text-xs font-semibold text-[#FDF5EE] shadow-sm hover:bg-[#3A1012] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-[#FED7B8]" />
                <span>Add Block</span>
              </button>
            )}
          </div>
        }
      />

      {scheduleTab === 'import' ? (
        <ImportPreviewPanel onImportComplete={() => setScheduleTab('blocks')} />
      ) : (
        <div className="space-y-5">
          {/* Filter & Navigation Bar */}
          <div className="card-burgundy rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E6B68]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, subject, lecture, notes..."
                  aria-label="Search schedule blocks"
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] py-2 pl-9 pr-3 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filter by subject"
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                >
                  <option value="all">All subjects</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | ActivityType)}
                  aria-label="Filter by activity type"
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                >
                  <option value="all">All activity types</option>
                  {ACTIVITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ACTIVITY_META[t].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'incomplete' | 'completed')
                  }
                  aria-label="Filter by completion status"
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="incomplete">Incomplete</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(254,215,184,0.14)] pt-3">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] p-1">
                {(
                  [
                    { id: 'all', label: 'All Dates' },
                    { id: 'upcoming', label: 'From Today' },
                    { id: 'week', label: 'Selected Week' },
                    { id: 'day', label: 'Selected Day' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDateScope(tab.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      dateScope === tab.id
                        ? 'bg-[#FED7B8] text-[#3A1214]'
                        : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {(dateScope === 'day' || dateScope === 'week') && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate(addDays(selectedDate, dateScope === 'week' ? -7 : -1))
                    }
                    aria-label="Previous period"
                    className="rounded-lg border border-[rgba(254,215,184,0.22)] p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-tabular text-xs text-[#FDF5EE]">
                    {dateScope === 'week'
                      ? `${formatReadableDate(weekDates[0], false)} – ${formatReadableDate(
                          weekDates[6],
                          false
                        )}`
                      : formatReadableDate(selectedDate)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate(addDays(selectedDate, dateScope === 'week' ? 7 : 1))
                    }
                    aria-label="Next period"
                    className="rounded-lg border border-[rgba(254,215,184,0.22)] p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Grouped Blocks */}
          {groupedByDate.length === 0 ? (
            <div className="card-burgundy rounded-2xl p-10 text-center">
              <p className="text-sm text-[#E5CFC2]">
                {data.blocks.length === 0
                  ? 'No schedule blocks yet. Add a block manually or upload your schedule file.'
                  : 'No schedule blocks match your active filters.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Block</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleTab('import')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.3)] px-4 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E]/60"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#FED7B8]" />
                  <span>Upload in your system</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedByDate.map(([dateStr, blocks]) => {
                const studyMins = blocks.reduce((acc, b) => {
                  if (!ACTIVITY_META[b.activityType].isStudy) return acc;
                  return acc + getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
                }, 0);
                const doneCount = blocks.filter((b) => b.completed).length;

                return (
                  <section key={dateStr} className="card-burgundy rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(254,215,184,0.14)] pb-2.5">
                      <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
                        {formatReadableDate(dateStr)}
                        {dateStr === getTodayDateString() && (
                          <span className="ml-2 font-sans text-xs font-semibold text-[#FED7B8]">
                            · Today
                          </span>
                        )}
                      </h2>
                      <div className="font-mono-tabular text-xs text-[#E5CFC2]">
                        {doneCount}/{blocks.length} done · {formatDuration(studyMins)} study
                      </div>
                    </div>
                    <div className="space-y-2.5">
                      {blocks.map((block) => (
                        <ScheduleBlockItem key={block.id} block={block} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
