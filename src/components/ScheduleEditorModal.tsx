import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, ActivityType } from '../types/study';
import {
  findOverlappingBlocks,
  formatDuration,
  formatTimeRange,
  getBlockDurationMinutes,
  getTodayDateString,
  isValidDateString,
  isValidTimeString,
  timeToMinutes,
} from '../utils/dateUtils';

const ACTIVITY_TYPES = Object.keys(ACTIVITY_META) as ActivityType[];

export const ScheduleEditorModal: React.FC = () => {
  const {
    blockModal,
    closeBlockModal,
    saveBlock,
    deleteBlock,
    data,
    selectedDate,
    requestConfirm,
  } = useStudy();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [crossesMidnight, setCrossesMidnight] = useState(false);
  const [activityType, setActivityType] = useState<ActivityType>('study');
  const [lectureTopic, setLectureTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [completed, setCompleted] = useState(false);
  const [examId, setExamId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [overlapAcknowledged, setOverlapAcknowledged] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!blockModal) return;
    if (blockModal.mode === 'edit' && blockModal.block) {
      const b = blockModal.block;
      setTitle(b.title);
      setSubject(b.subject);
      setDate(b.date);
      setStartTime(b.startTime);
      setEndTime(b.endTime);
      setCrossesMidnight(b.crossesMidnight);
      setActivityType(b.activityType);
      setLectureTopic(b.lectureTopic || '');
      setNotes(b.notes || '');
      setCompleted(b.completed);
      setExamId(b.examId || '');
    } else {
      setTitle('');
      setSubject(blockModal.defaultSubject || '');
      setDate(blockModal.defaultDate || selectedDate || getTodayDateString());
      const st = blockModal.defaultStartTime || '09:00';
      const et = blockModal.defaultEndTime || '10:30';
      setStartTime(st);
      setEndTime(et);
      setCrossesMidnight(timeToMinutes(et) <= timeToMinutes(st));
      setActivityType(blockModal.defaultActivityType || 'study');
      setLectureTopic('');
      setNotes('');
      setCompleted(false);
      setExamId(blockModal.defaultExamId || '');
    }
    setError(null);
    setOverlapAcknowledged(false);
    setIsDirty(false);
  }, [blockModal, selectedDate]);

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>();
    data.blocks.forEach((b) => set.add(b.subject));
    data.exams.forEach((e) => set.add(e.subject));
    return Array.from(set).sort();
  }, [data.blocks, data.exams]);

  const overlappingBlocks = useMemo(() => {
    if (!blockModal) return [];
    if (!isValidDateString(date) || !isValidTimeString(startTime) || !isValidTimeString(endTime)) {
      return [];
    }
    if (!crossesMidnight && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      return [];
    }
    return findOverlappingBlocks(
      { date, startTime, endTime, crossesMidnight },
      data.blocks,
      blockModal.mode === 'edit' ? blockModal.block?.id : undefined
    );
  }, [blockModal, date, startTime, endTime, crossesMidnight, data.blocks]);

  const attemptClose = () => {
    if (!isDirty) {
      closeBlockModal();
      return;
    }
    requestConfirm({
      title: 'Discard unsaved changes?',
      message: 'You have unsaved edits in this schedule block. Are you sure you want to discard them?',
      confirmLabel: 'Discard changes',
      destructive: true,
      onConfirm: closeBlockModal,
    });
  };

  useEffect(() => {
    if (!blockModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') attemptClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!blockModal) return null;

  const durationMinutes =
    isValidTimeString(startTime) && isValidTimeString(endTime)
      ? getBlockDurationMinutes(startTime, endTime, crossesMidnight)
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    if (!isValidDateString(date)) {
      setError('Please enter a valid date.');
      return;
    }
    if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
      setError('Please enter valid start and end times.');
      return;
    }

    const startMins = timeToMinutes(startTime);
    const endMins = timeToMinutes(endTime);
    if (!crossesMidnight && endMins <= startMins) {
      setError(
        'End time must be after start time, or enable "Crosses midnight" for overnight blocks such as sleep.'
      );
      return;
    }
    if (crossesMidnight && startTime === endTime) {
      setError('Start and end times cannot be identical.');
      return;
    }

    if (overlappingBlocks.length > 0 && !overlapAcknowledged) {
      setError(
        'This block overlaps with existing schedule items. Review the overlap warning below and check the confirmation box if this overlap is intentional.'
      );
      return;
    }

    saveBlock(
      {
        title: title.trim(),
        subject: subject.trim() || 'General',
        date,
        startTime,
        endTime,
        crossesMidnight,
        activityType,
        lectureTopic: lectureTopic.trim() || undefined,
        notes: notes.trim() || undefined,
        completed,
        examId: examId || undefined,
      },
      blockModal.mode === 'edit' ? blockModal.block?.id : undefined
    );
    closeBlockModal();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#2F0C0E]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-modal-title"
    >
      <div className="card-burgundy-hero max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl">
        <div className="flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] px-6 py-4">
          <h2 id="block-modal-title" className="font-display text-xl font-semibold text-[#FDF5EE]">
            {blockModal.mode === 'edit' ? 'Edit Schedule Block' : 'Add Schedule Block'}
          </h2>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-[#F29B9F]/50 bg-[#2F0C0E] px-3.5 py-2.5 text-sm text-[#F29B9F]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="blk-title" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              Task title *
            </label>
            <input
              id="blk-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
              placeholder="e.g., Dynamic Programming Problem Set"
              className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="blk-subject" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Subject
              </label>
              <input
                id="blk-subject"
                type="text"
                list="subject-suggestions"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., Computer Science"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
              <datalist id="subject-suggestions">
                {subjectSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="blk-type" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Activity type
              </label>
              <select
                id="blk-type"
                value={activityType}
                onChange={(e) => {
                  const nextType = e.target.value as ActivityType;
                  setActivityType(nextType);
                  if (nextType === 'sleep' && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
                    setCrossesMidnight(true);
                  }
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              >
                {ACTIVITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {ACTIVITY_META[type].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="blk-date" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Date *
              </label>
              <input
                id="blk-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setOverlapAcknowledged(false);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="blk-start" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Start time *
              </label>
              <input
                id="blk-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setOverlapAcknowledged(false);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="blk-end" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                End time *
              </label>
              <input
                id="blk-end"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setOverlapAcknowledged(false);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="surface-espresso flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
            <label className="flex items-center gap-2 text-xs text-[#FDF5EE] cursor-pointer">
              <input
                type="checkbox"
                checked={crossesMidnight}
                onChange={(e) => {
                  setCrossesMidnight(e.target.checked);
                  setOverlapAcknowledged(false);
                  setIsDirty(true);
                }}
                className="h-4 w-4 rounded accent-[#FED7B8]"
              />
              <span>Crosses midnight into next morning (e.g., sleep)</span>
            </label>
            <span className="font-mono-tabular text-xs text-[#FED7B8]">
              Duration: {durationMinutes > 0 ? formatDuration(durationMinutes) : '—'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="blk-lecture" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Lecture number or topic (optional)
              </label>
              <input
                id="blk-lecture"
                type="text"
                value={lectureTopic}
                onChange={(e) => {
                  setLectureTopic(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., Lecture 5 — Graph Traversal"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="blk-exam" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Associated exam (optional)
              </label>
              <select
                id="blk-exam"
                value={examId}
                onChange={(e) => {
                  setExamId(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              >
                <option value="">None</option>
                {data.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.date})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="blk-notes" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              Notes (optional)
            </label>
            <textarea
              id="blk-notes"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Chapters, exercises, or reminders..."
              className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
            />
          </div>

          {blockModal.mode === 'edit' && (
            <label className="flex items-center gap-2 text-sm text-[#FDF5EE] cursor-pointer">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => {
                  setCompleted(e.target.checked);
                  setIsDirty(true);
                }}
                className="h-4 w-4 rounded accent-[#A7B89C]"
              />
              <span>Mark this block as completed</span>
            </label>
          )}

          {overlappingBlocks.length > 0 && (
            <div className="rounded-xl border border-[#FED7B8]/45 bg-[#2F0C0E] p-3.5 text-xs">
              <div className="flex items-start gap-2 text-[#FED7B8] font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p>
                    Overlaps with {overlappingBlocks.length} existing{' '}
                    {overlappingBlocks.length === 1 ? 'block' : 'blocks'}:
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[#FDF5EE]/90 font-normal">
                    {overlappingBlocks.map((b) => (
                      <li key={b.id}>
                        • {b.title} (
                        {formatTimeRange(
                          b.startTime,
                          b.endTime,
                          data.settings.clockFormat,
                          b.crossesMidnight
                        )}
                        )
                      </li>
                    ))}
                  </ul>
                  <label className="mt-2.5 flex items-center gap-2 text-[#FDF5EE] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overlapAcknowledged}
                      onChange={(e) => setOverlapAcknowledged(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#FED7B8]"
                    />
                    <span>I understand and want to save this intentional overlap</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[rgba(254,215,184,0.16)] pt-4">
            <div>
              {blockModal.mode === 'edit' && blockModal.block && (
                <button
                  type="button"
                  onClick={() => {
                    const target = blockModal.block!;
                    requestConfirm({
                      title: 'Delete schedule block?',
                      message: `Remove "${target.title}" on ${target.date}? This cannot be undone.`,
                      confirmLabel: 'Delete block',
                      destructive: true,
                      onConfirm: () => {
                        deleteBlock(target.id);
                        closeBlockModal();
                      },
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F29B9F]/40 bg-[#9B1B30]/40 px-3.5 py-2 text-sm font-medium text-[#FFD6DC] hover:bg-[#9B1B30] transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={attemptClose}
                className="rounded-lg border border-[rgba(254,215,184,0.28)] px-4 py-2 text-sm font-medium text-[#FDF5EE] hover:bg-[#2F0C0E]/60 transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#FED7B8] px-4 py-2 text-sm font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
              >
                {blockModal.mode === 'edit' ? 'Save Changes' : 'Create Block'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
