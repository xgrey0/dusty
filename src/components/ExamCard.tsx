import React from 'react';
import { Calendar, Edit3, MapPin, Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, Exam } from '../types/study';
import {
  formatReadableDate,
  formatTime,
  getExamTargetTimestampMs,
  getPassingPercentage,
  isExamUpcoming,
} from '../utils/dateUtils';
import { CountdownDisplay } from './CountdownDisplay';
import { ProgressBar } from './ProgressBar';

interface ExamCardProps {
  exam: Exam;
  isFeatured?: boolean;
  onSelectExamBlocks?: (examId: string) => void;
}

export const ExamCard: React.FC<ExamCardProps> = ({
  exam,
  isFeatured = false,
  onSelectExamBlocks,
}) => {
  const {
    data,
    nowMs,
    openEditExamModal,
    deleteExam,
    requestConfirm,
    openCreateBlockModal,
  } = useStudy();

  const upcoming = isExamUpcoming(exam, nowMs);
  const targetMs = getExamTargetTimestampMs(exam);
  const isTimeTba = !exam.startTime;

  const associatedBlocks = data.blocks.filter(
    (b) => b.examId === exam.id && ACTIVITY_META[b.activityType].isStudy && b.activityType !== 'exam'
  );
  const completedAssociated = associatedBlocks.filter((b) => b.completed).length;
  const remainingAssociated = associatedBlocks.length - completedAssociated;
  const prepPercent =
    associatedBlocks.length > 0
      ? Math.round((completedAssociated / associatedBlocks.length) * 100)
      : 0;

  const passingPct = getPassingPercentage(exam.passingMark, exam.maxMark);

  const timeLabel = exam.startTime
    ? exam.endTime
      ? `${formatTime(exam.startTime, data.settings.clockFormat)} – ${formatTime(
          exam.endTime,
          data.settings.clockFormat
        )}`
      : formatTime(exam.startTime, data.settings.clockFormat)
    : 'Time TBA';

  const handleDelete = () => {
    requestConfirm({
      title: 'Delete exam?',
      message: `Remove "${exam.name}" (${formatReadableDate(
        exam.date
      )})? Linked study blocks will remain in your schedule without an exam link.`,
      confirmLabel: 'Delete exam',
      destructive: true,
      onConfirm: () => deleteExam(exam.id),
    });
  };

  return (
    <div
      className={`rounded-2xl p-5 transition-colors ${
        isFeatured ? 'card-burgundy-hero' : 'card-burgundy'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#E5CFC2]">
            <span className="font-medium text-[#FED7B8]">{exam.subject}</span>
            <span aria-hidden="true">·</span>
            <span>{upcoming ? 'Upcoming' : 'Past / Completed'}</span>
            {exam.location && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {exam.location}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-1 font-display text-lg font-semibold text-[#FDF5EE]">
            {exam.name}
          </h3>
          <div className="mt-1 flex items-center gap-2 text-xs text-[#E5CFC2] font-mono-tabular">
            <Calendar className="h-3.5 w-3.5 text-[#FED7B8]" />
            <span>{formatReadableDate(exam.date)}</span>
            <span aria-hidden="true">·</span>
            <span>{timeLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              openCreateBlockModal({
                defaultSubject: exam.subject,
                defaultExamId: exam.id,
                defaultActivityType: 'revision',
              })
            }
            title="Add study session for this exam"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-2.5 py-1.5 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E]/60 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#FED7B8]" />
            <span>Add Prep</span>
          </button>
          <button
            type="button"
            onClick={() => openEditExamModal(exam)}
            aria-label={`Edit ${exam.name}`}
            title="Edit exam"
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E]/60 hover:text-[#FDF5EE] transition-colors"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            aria-label={`Delete ${exam.name}`}
            title="Delete exam"
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#F29B9F]/15 hover:text-[#F29B9F] transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Countdown */}
      {upcoming && (
        <div className="mt-4">
          <CountdownDisplay
            targetMs={targetMs}
            nowMs={nowMs}
            compact={!isFeatured}
            isTimeTba={isTimeTba}
          />
        </div>
      )}

      {/* Marks & Preparation Metrics */}
      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[rgba(254,215,184,0.14)] pt-4 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#E5CFC2]">Linked study sessions</span>
            <span className="font-mono-tabular text-[#FDF5EE]">
              {completedAssociated} / {associatedBlocks.length} done
            </span>
          </div>
          <div className="mt-1.5">
            <ProgressBar value={prepPercent} tone="peach" heightClass="h-1.5" />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs text-[#E5CFC2]/80">
            <span>
              {associatedBlocks.length === 0
                ? 'No study sessions linked yet'
                : `${remainingAssociated} remaining`}
            </span>
            {onSelectExamBlocks && associatedBlocks.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectExamBlocks(exam.id)}
                className="text-[#FED7B8] hover:underline"
              >
                View sessions
              </button>
            )}
          </div>
        </div>

        <div className="text-xs space-y-1">
          <div className="text-[#E5CFC2]">Grading thresholds</div>
          {passingPct !== null ? (
            <div className="font-mono-tabular text-[#FDF5EE]">
              Pass: {exam.passingMark} / {exam.maxMark} ({passingPct}%)
              {typeof exam.targetMark === 'number' && (
                <span className="text-[#FED7B8]"> · Target: {exam.targetMark}</span>
              )}
            </div>
          ) : typeof exam.maxMark === 'number' || typeof exam.targetMark === 'number' ? (
            <div className="font-mono-tabular text-[#FDF5EE]">
              {typeof exam.maxMark === 'number' ? `Max: ${exam.maxMark}` : 'Passing mark not set'}
              {typeof exam.targetMark === 'number' ? ` · Target: ${exam.targetMark}` : ''}
            </div>
          ) : (
            <div className="text-[#9E6B68]">No passing or max marks specified</div>
          )}
        </div>
      </div>

      {exam.notes && (
        <p className="mt-3 border-t border-[rgba(254,215,184,0.14)] pt-3 text-xs text-[#E5CFC2]/85 leading-relaxed whitespace-pre-line">
          {exam.notes}
        </p>
      )}
    </div>
  );
};
