import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, ScheduleBlock } from '../types/study';
import {
  formatDuration,
  formatReadableDate,
  formatTimeRange,
  getBlockDurationMinutes,
  getBlockRuntimeStatus,
} from '../utils/dateUtils';

interface ScheduleBlockItemProps {
  block: ScheduleBlock;
  showDate?: boolean;
  compact?: boolean;
}

export const ScheduleBlockItem: React.FC<ScheduleBlockItemProps> = ({
  block,
  showDate = false,
  compact = false,
}) => {
  const {
    data,
    nowMs,
    toggleBlockComplete,
    openEditBlockModal,
    duplicateBlock,
    deleteBlock,
    requestConfirm,
    setTimerContext,
    setTimerMode,
    setActiveSection,
  } = useStudy();

  const [expanded, setExpanded] = useState(false);

  const meta = ACTIVITY_META[block.activityType];
  const status = getBlockRuntimeStatus(block, nowMs);
  const durationMins = getBlockDurationMinutes(
    block.startTime,
    block.endTime,
    block.crossesMidnight
  );
  const linkedExam = block.examId
    ? data.exams.find((e) => e.id === block.examId)
    : undefined;

  const statusBadge = (() => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C2D1B8]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Completed</span>
        </span>
      );
    }
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#FED7B8]">
          <Clock className="h-3.5 w-3.5" />
          <span>Active now</span>
        </span>
      );
    }
    if (status === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F29B9F]">
          <AlertCircle className="h-3.5 w-3.5" />
          <span>Overdue</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[#E5CFC2]/80">
        <Clock className="h-3.5 w-3.5" />
        <span>Upcoming</span>
      </span>
    );
  })();

  const handleDelete = () => {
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

  const handleFocusLaunch = () => {
    setTimerMode('focus');
    setTimerContext(block.subject, block.id);
    setActiveSection('timer');
  };

  return (
    <div
      className={`group rounded-xl border transition-colors ${
        status === 'active'
          ? 'border-[#FED7B8]/60 bg-[#3A1012] shadow-md'
          : status === 'completed'
          ? 'border-[rgba(254,215,184,0.1)] bg-[#2F0C0E]/85 opacity-85'
          : status === 'overdue'
          ? 'border-[#F29B9F]/40 bg-[#2F0C0E]'
          : 'border-[rgba(254,215,184,0.15)] bg-[#2F0C0E] hover:border-[rgba(254,215,184,0.3)]'
      } ${compact ? 'px-3.5 py-3' : 'px-4 py-3.5'}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        {/* Left: Checkbox + Time & Title */}
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => toggleBlockComplete(block.id)}
            aria-label={block.completed ? `Reopen ${block.title}` : `Complete ${block.title}`}
            title={block.completed ? 'Reopen task' : 'Mark complete'}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
              block.completed
                ? 'border-[#A7B89C] bg-[#A7B89C] text-[#2F0C0E]'
                : 'border-[#9E6B68] bg-[#59171B]/50 text-transparent hover:border-[#FED7B8]'
            }`}
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-mono-tabular text-xs font-medium text-[#FED7B8]">
                {formatTimeRange(
                  block.startTime,
                  block.endTime,
                  data.settings.clockFormat,
                  block.crossesMidnight
                )}
              </span>
              {showDate && (
                <>
                  <span className="text-[#9E6B68]" aria-hidden="true">·</span>
                  <span className="text-xs text-[#E5CFC2]">
                    {formatReadableDate(block.date)}
                  </span>
                </>
              )}
              <span className="text-[#9E6B68]" aria-hidden="true">·</span>
              {statusBadge}
            </div>

            <button
              type="button"
              onClick={() =>
                block.notes || linkedExam ? setExpanded((v) => !v) : openEditBlockModal(block)
              }
              className={`mt-1 text-left text-sm font-medium transition-colors hover:text-[#FED7B8] ${
                block.completed ? 'line-through text-[#E5CFC2]/65' : 'text-[#FDF5EE]'
              }`}
            >
              {block.title}
            </button>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#E5CFC2]/85">
              <span className={`inline-flex items-center gap-1.5 font-medium ${meta.textClass}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                {meta.label}
              </span>
              <span className="text-[#9E6B68]" aria-hidden="true">·</span>
              <span>{block.subject}</span>
              <span className="text-[#9E6B68]" aria-hidden="true">·</span>
              <span className="font-mono-tabular">{formatDuration(durationMins)}</span>
              {block.lectureTopic && (
                <>
                  <span className="text-[#9E6B68]" aria-hidden="true">·</span>
                  <span className="text-[#FDF5EE]/90">{block.lectureTopic}</span>
                </>
              )}
              {linkedExam && (
                <>
                  <span className="text-[#9E6B68]" aria-hidden="true">·</span>
                  <span className="text-[#FED7B8]">Exam: {linkedExam.name}</span>
                </>
              )}
            </div>

            {(expanded || !compact) && block.notes && (
              <p className="mt-2 border-t border-[rgba(254,215,184,0.12)] pt-2 text-xs text-[#E5CFC2]/80 leading-relaxed whitespace-pre-line">
                {block.notes}
              </p>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
          {meta.isStudy && !block.completed && (
            <button
              type="button"
              onClick={handleFocusLaunch}
              title="Start Focus Timer for this block"
              aria-label={`Focus timer for ${block.title}`}
              className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#59171B] hover:text-[#FED7B8] transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleBlockComplete(block.id)}
            title={block.completed ? 'Reopen block' : 'Mark complete'}
            aria-label={block.completed ? `Reopen ${block.title}` : `Mark ${block.title} complete`}
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#59171B] hover:text-[#FDF5EE] transition-colors"
          >
            {block.completed ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => openEditBlockModal(block)}
            title="Edit block"
            aria-label={`Edit ${block.title}`}
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#59171B] hover:text-[#FDF5EE] transition-colors"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => duplicateBlock(block)}
            title="Duplicate block"
            aria-label={`Duplicate ${block.title}`}
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#59171B] hover:text-[#FDF5EE] transition-colors"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            title="Delete block"
            aria-label={`Delete ${block.title}`}
            className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#F29B9F]/15 hover:text-[#F29B9F] transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
