import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { getTodayDateString, isValidDateString, isValidTimeString, timeToMinutes } from '../utils/dateUtils';

export const ExamEditorModal: React.FC = () => {
  const { examModal, closeExamModal, saveExam, requestConfirm } = useStudy();

  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [passingMark, setPassingMark] = useState('');
  const [maxMark, setMaxMark] = useState('');
  const [targetMark, setTargetMark] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!examModal) return;
    if (examModal.mode === 'edit' && examModal.exam) {
      const e = examModal.exam;
      setName(e.name);
      setSubject(e.subject);
      setDate(e.date);
      setStartTime(e.startTime || '');
      setEndTime(e.endTime || '');
      setLocation(e.location || '');
      setPassingMark(e.passingMark !== undefined ? String(e.passingMark) : '');
      setMaxMark(e.maxMark !== undefined ? String(e.maxMark) : '');
      setTargetMark(e.targetMark !== undefined ? String(e.targetMark) : '');
      setNotes(e.notes || '');
    } else {
      setName('');
      setSubject('');
      setDate(getTodayDateString());
      setStartTime('');
      setEndTime('');
      setLocation('');
      setPassingMark('');
      setMaxMark('');
      setTargetMark('');
      setNotes('');
    }
    setError(null);
    setIsDirty(false);
  }, [examModal]);

  const attemptClose = () => {
    if (!isDirty) {
      closeExamModal();
      return;
    }
    requestConfirm({
      title: 'Discard unsaved exam edits?',
      message: 'You have unsaved changes in this exam form. Discard them?',
      confirmLabel: 'Discard changes',
      destructive: true,
      onConfirm: closeExamModal,
    });
  };

  useEffect(() => {
    if (!examModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') attemptClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!examModal) return null;

  const parseOptNum = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : NaN;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter an exam name.');
      return;
    }
    if (!subject.trim()) {
      setError('Please enter the subject.');
      return;
    }
    if (!isValidDateString(date)) {
      setError('Please enter a valid exam date.');
      return;
    }
    if (startTime && !isValidTimeString(startTime)) {
      setError('Start time format is invalid.');
      return;
    }
    if (endTime && !isValidTimeString(endTime)) {
      setError('End time format is invalid.');
      return;
    }
    if (startTime && endTime && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setError('Exam end time must be after start time.');
      return;
    }
    if (endTime && !startTime) {
      setError('Please enter a start time if specifying an end time.');
      return;
    }

    const pass = parseOptNum(passingMark);
    const max = parseOptNum(maxMark);
    const target = parseOptNum(targetMark);

    if (
      (pass !== undefined && (Number.isNaN(pass) || pass < 0)) ||
      (max !== undefined && (Number.isNaN(max) || max <= 0)) ||
      (target !== undefined && (Number.isNaN(target) || target < 0))
    ) {
      setError('Marks must be valid positive numbers (max mark must be greater than 0).');
      return;
    }
    if (pass !== undefined && max !== undefined && pass > max) {
      setError('Passing mark cannot exceed maximum mark.');
      return;
    }
    if (target !== undefined && max !== undefined && target > max) {
      setError('Personal target mark cannot exceed maximum mark.');
      return;
    }

    saveExam(
      {
        name: name.trim(),
        subject: subject.trim(),
        date,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        location: location.trim() || undefined,
        passingMark: pass,
        maxMark: max,
        targetMark: target,
        notes: notes.trim() || undefined,
      },
      examModal.mode === 'edit' ? examModal.exam?.id : undefined
    );
    closeExamModal();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#2F0C0E]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-modal-title"
    >
      <div className="card-burgundy-hero max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl">
        <div className="flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] px-6 py-4">
          <h2 id="exam-modal-title" className="font-display text-xl font-semibold text-[#FDF5EE]">
            {examModal.mode === 'edit' ? 'Edit Exam' : 'Add Exam'}
          </h2>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close exam modal"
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exm-name" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Exam name *
              </label>
              <input
                id="exm-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., Operating Systems Final"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="exm-subject" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Subject *
              </label>
              <input
                id="exm-subject"
                type="text"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., Computer Science"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="exm-date" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Date *
              </label>
              <input
                id="exm-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="exm-start" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Start time (optional)
              </label>
              <input
                id="exm-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exm-end" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                End time (optional)
              </label>
              <input
                id="exm-end"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exm-loc" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              Location or room (optional)
            </label>
            <input
              id="exm-loc"
              type="text"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setIsDirty(true);
              }}
              placeholder="e.g., Main Examination Hall B"
              className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="exm-pass" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Passing mark
              </label>
              <input
                id="exm-pass"
                type="number"
                min="0"
                step="any"
                value={passingMark}
                onChange={(e) => {
                  setPassingMark(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., 50"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exm-max" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Maximum mark
              </label>
              <input
                id="exm-max"
                type="number"
                min="1"
                step="any"
                value={maxMark}
                onChange={(e) => {
                  setMaxMark(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., 100"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exm-target" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Personal target mark
              </label>
              <input
                id="exm-target"
                type="number"
                min="0"
                step="any"
                value={targetMark}
                onChange={(e) => {
                  setTargetMark(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g., 85"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exm-notes" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              Notes & allowed materials (optional)
            </label>
            <textarea
              id="exm-notes"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Syllabus scope, formula sheet rules, seat assignment..."
              className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[rgba(254,215,184,0.16)] pt-4">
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
              {examModal.mode === 'edit' ? 'Save Exam' : 'Add Exam'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
