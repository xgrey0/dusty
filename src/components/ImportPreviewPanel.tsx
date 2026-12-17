import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileJson,
  FileText,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import {
  ACTIVITY_META,
  ActivityType,
  ParsedDraftBlock,
  UnparsedLine,
} from '../types/study';
import {
  addDays,
  blocksOverlap,
  formatDuration,
  formatReadableDate,
  generateId,
  getBlockDurationMinutes,
  getTodayDateString,
  isValidDateString,
  isValidTimeString,
  timeToMinutes,
} from '../utils/dateUtils';
import { parseJsonScheduleImport, parseScheduleText } from '../utils/scheduleParser';

const ACTIVITY_TYPES = Object.keys(ACTIVITY_META) as ActivityType[];

interface ImportPreviewPanelProps {
  onImportComplete: () => void;
}

export const ImportPreviewPanel: React.FC<ImportPreviewPanelProps> = ({
  onImportComplete,
}) => {
  const {
    data,
    importBlocks,
    openCreateBlockModal,
    requestConfirm,
    pushToast,
  } = useStudy();

  const [step, setStep] = useState<'input' | 'preview'>('input');
  const [inputMode, setInputMode] = useState<'text' | 'json'>('text');
  const [rawText, setRawText] = useState('');
  const [anchorDate, setAnchorDate] = useState(getTodayDateString());
  const [drafts, setDrafts] = useState<ParsedDraftBlock[]>([]);
  const [unparsedLines, setUnparsedLines] = useState<UnparsedLine[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [replaceRangeStart, setReplaceRangeStart] = useState('');
  const [replaceRangeEnd, setReplaceRangeEnd] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);

  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const dropZoneInputRef = useRef<HTMLInputElement | null>(null);

  const recomputeChecks = (items: ParsedDraftBlock[]): ParsedDraftBlock[] => {
    return items.map((d, idx) => {
      const warnings: string[] = [];
      if (!d.subject.trim() || d.subject.trim() === 'General') {
        if (ACTIVITY_META[d.activityType].isStudy) {
          warnings.push('Subject defaulted to General — verify if needed');
        }
      }
      if (d.crossesMidnight) {
        warnings.push('Crosses midnight into the next day');
      }
      if (!isValidDateString(d.date)) {
        warnings.push('Invalid date');
      }
      if (!isValidTimeString(d.startTime) || !isValidTimeString(d.endTime)) {
        warnings.push('Invalid start or end time');
      } else if (!d.crossesMidnight && timeToMinutes(d.endTime) <= timeToMinutes(d.startTime)) {
        warnings.push('End time must be after start time (or mark crosses midnight)');
      }

      const isDuplicate = data.blocks.some(
        (b) =>
          b.date === d.date &&
          b.startTime === d.startTime &&
          b.endTime === d.endTime &&
          b.title.trim().toLowerCase() === d.title.trim().toLowerCase()
      );

      const overlappingExisting =
        isValidDateString(d.date) && isValidTimeString(d.startTime) && isValidTimeString(d.endTime)
          ? data.blocks
              .filter((b) => blocksOverlap(d, b))
              .map((b) => `${b.title} (${b.startTime}–${b.endTime})`)
          : [];

      const overlappingDrafts =
        isValidDateString(d.date) && isValidTimeString(d.startTime) && isValidTimeString(d.endTime)
          ? items
              .filter((other, oIdx) => oIdx !== idx && blocksOverlap(d, other))
              .map((other) => `${other.title} (draft ${other.startTime}–${other.endTime})`)
          : [];

      return {
        ...d,
        warnings,
        isDuplicate,
        overlappingBlockTitles: [...overlappingExisting, ...overlappingDrafts],
      };
    });
  };

  const runParseAndPreview = (textToParse: string, modeToUse: 'text' | 'json') => {
    setParseError(null);
    if (!textToParse.trim()) {
      setParseError('Paste a schedule or upload a .txt / .json file before parsing.');
      return;
    }

    if (modeToUse === 'json') {
      const res = parseJsonScheduleImport(textToParse, data.blocks);
      if (res.error) {
        setParseError(res.error);
        return;
      }
      const checked = recomputeChecks(res.drafts);
      setDrafts(checked);
      setUnparsedLines([]);
      const dates = checked.map((d) => d.date).sort();
      if (dates.length > 0) {
        setReplaceRangeStart(dates[0]);
        setReplaceRangeEnd(dates[dates.length - 1]);
      }
      setStep('preview');
      return;
    }

    if (!isValidDateString(anchorDate)) {
      setParseError('Please choose a valid schedule start date.');
      return;
    }

    const res = parseScheduleText(textToParse, anchorDate, data.blocks);
    if (res.drafts.length === 0 && res.unparsedLines.length === 0) {
      setParseError('No schedule entries could be found in the provided text.');
      return;
    }

    setDrafts(res.drafts);
    setUnparsedLines(res.unparsedLines);
    const dates = res.drafts.map((d) => d.date).sort();
    setReplaceRangeStart(dates[0] || anchorDate);
    setReplaceRangeEnd(dates[dates.length - 1] || anchorDate);
    setStep('preview');
  };

  const processUploadedFile = (file: File) => {
    const lowerName = file.name.toLowerCase();
    const isJson = lowerName.endsWith('.json') || file.type === 'application/json';
    const isTxt = lowerName.endsWith('.txt') || file.type === 'text/plain';

    if (!isTxt && !isJson) {
      setParseError('Unsupported file type. Please upload a .txt schedule file or a .json schedule file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) {
        setParseError(`"${file.name}" appears to be empty.`);
        return;
      }
      const nextMode: 'text' | 'json' = isJson ? 'json' : 'text';
      setInputMode(nextMode);
      setRawText(text);
      setUploadedFilename(file.name);
      runParseAndPreview(text, nextMode);
    };
    reader.onerror = () => {
      setParseError(`Could not read "${file.name}".`);
    };
    reader.readAsText(file);
  };

  const handleDropZoneDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const handleDropZoneSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
    e.target.value = '';
  };

  const insertSampleText = () => {
    const d1 = anchorDate || getTodayDateString();
    const d2 = addDays(d1, 1);
    setUploadedFilename(null);
    setRawText(
      `Monday, ${formatReadableDate(d1)}\n` +
        `08:00 AM - 08:45 AM: Breakfast\n` +
        `09:00 AM - 11:00 AM | Algorithms — Lecture 5: Dynamic Programming\n` +
        `- Review memoization vs bottom-up tabulation\n` +
        `- Solve 4 knapsack practice problems\n` +
        `12:30 PM - 01:30 PM: Lunch & Rest\n` +
        `02:00 PM - 04:00 PM | Linear Algebra — Revision: Eigenvalues & SVD\n` +
        `06:00 PM - 08:00 PM | Algorithms — Timed Practice Exam\n` +
        `11:00 PM - 07:00 AM: Sleep\n\n` +
        `Tuesday, ${formatReadableDate(d2)}\n` +
        `09:00 AM - 11:30 AM | Algorithms Final Exam\n` +
        `01:00 PM - 02:00 PM: Lunch Break\n` +
        `03:00 PM - 05:00 PM | Linear Algebra — Problem Set 7`
    );
    setParseError(null);
  };

  const handleParse = () => {
    runParseAndPreview(rawText, inputMode);
  };

  const handleJsonFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processUploadedFile(file);
    e.target.value = '';
  };

  const updateDraft = (tempId: string, patch: Partial<ParsedDraftBlock>) => {
    setDrafts((prev) =>
      recomputeChecks(
        prev.map((d) => {
          if (d.tempId !== tempId) return d;
          const updated = { ...d, ...patch };
          if (patch.startTime !== undefined || patch.endTime !== undefined) {
            if (isValidTimeString(updated.startTime) && isValidTimeString(updated.endTime)) {
              if (
                updated.activityType === 'sleep' &&
                timeToMinutes(updated.endTime) <= timeToMinutes(updated.startTime)
              ) {
                updated.crossesMidnight = true;
              }
            }
          }
          return updated;
        })
      )
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => recomputeChecks(prev.filter((d) => d.tempId !== tempId)));
  };

  const promoteUnparsedToDraft = (line: UnparsedLine) => {
    const newDraft: ParsedDraftBlock = {
      tempId: generateId('draft'),
      title: line.text.replace(/^[-*•]\s*/, ''),
      subject: 'General',
      date: isValidDateString(line.suggestedDate) ? line.suggestedDate : anchorDate,
      startTime: '09:00',
      endTime: '10:00',
      crossesMidnight: false,
      activityType: 'study',
      warnings: ['Converted manually from unparsed line — verify time and subject'],
      isDuplicate: false,
      overlappingBlockTitles: [],
      sourceText: line.text,
    };
    setDrafts((prev) => recomputeChecks([...prev, newDraft]));
    setUnparsedLines((prev) => prev.filter((u) => u.id !== line.id));
  };

  const dismissUnparsed = (id: string) => {
    setUnparsedLines((prev) => prev.filter((u) => u.id !== id));
  };

  const summary = useMemo(() => {
    const duplicates = drafts.filter((d) => d.isDuplicate).length;
    const overlaps = drafts.filter((d) => d.overlappingBlockTitles.length > 0).length;
    const invalid = drafts.filter(
      (d) =>
        !d.title.trim() ||
        !isValidDateString(d.date) ||
        !isValidTimeString(d.startTime) ||
        !isValidTimeString(d.endTime) ||
        (!d.crossesMidnight && timeToMinutes(d.endTime) <= timeToMinutes(d.startTime))
    ).length;
    const toCommit = skipDuplicates ? drafts.filter((d) => !d.isDuplicate) : drafts;
    return { duplicates, overlaps, invalid, toCommitCount: toCommit.length };
  }, [drafts, skipDuplicates]);

  const validateBeforeCommit = (): ParsedDraftBlock[] | null => {
    const candidates = skipDuplicates ? drafts.filter((d) => !d.isDuplicate) : drafts;
    if (candidates.length === 0) {
      pushToast({
        type: 'warning',
        title: 'Nothing to upload',
        description: 'All draft blocks were skipped or removed.',
      });
      return null;
    }
    const invalid = candidates.find(
      (d) =>
        !d.title.trim() ||
        !isValidDateString(d.date) ||
        !isValidTimeString(d.startTime) ||
        !isValidTimeString(d.endTime) ||
        (!d.crossesMidnight && timeToMinutes(d.endTime) <= timeToMinutes(d.startTime))
    );
    if (invalid) {
      pushToast({
        type: 'error',
        title: 'Fix invalid block before saving',
        description: `Check "${invalid.title || 'Untitled'}" on ${invalid.date}.`,
      });
      return null;
    }
    return candidates;
  };

  const commitAdd = () => {
    const candidates = validateBeforeCommit();
    if (!candidates) return;
    importBlocks(
      candidates.map((d) => ({
        title: d.title.trim(),
        subject: d.subject.trim() || 'General',
        date: d.date,
        startTime: d.startTime,
        endTime: d.endTime,
        crossesMidnight: d.crossesMidnight,
        activityType: d.activityType,
        lectureTopic: d.lectureTopic?.trim() || undefined,
        notes: d.notes?.trim() || undefined,
        completed: false,
      })),
      null
    );
    setRawText('');
    setUploadedFilename(null);
    setDrafts([]);
    setUnparsedLines([]);
    setStep('input');
    onImportComplete();
  };

  const commitReplaceRange = () => {
    const candidates = validateBeforeCommit();
    if (!candidates) return;
    if (!isValidDateString(replaceRangeStart) || !isValidDateString(replaceRangeEnd)) {
      pushToast({
        type: 'error',
        title: 'Invalid date range',
        description: 'Specify valid start and end dates to replace.',
      });
      return;
    }
    const start = replaceRangeStart <= replaceRangeEnd ? replaceRangeStart : replaceRangeEnd;
    const end = replaceRangeStart <= replaceRangeEnd ? replaceRangeEnd : replaceRangeStart;
    const affectedCount = data.blocks.filter((b) => b.date >= start && b.date <= end).length;

    requestConfirm({
      title: 'Replace existing blocks in date range?',
      message: `This will permanently remove ${affectedCount} existing ${
        affectedCount === 1 ? 'block' : 'blocks'
      } between ${formatReadableDate(start)} and ${formatReadableDate(
        end
      )}, then save ${candidates.length} new ${
        candidates.length === 1 ? 'block' : 'blocks'
      }.`,
      confirmLabel: 'Replace and save',
      destructive: true,
      onConfirm: () => {
        importBlocks(
          candidates.map((d) => ({
            title: d.title.trim(),
            subject: d.subject.trim() || 'General',
            date: d.date,
            startTime: d.startTime,
            endTime: d.endTime,
            crossesMidnight: d.crossesMidnight,
            activityType: d.activityType,
            lectureTopic: d.lectureTopic?.trim() || undefined,
            notes: d.notes?.trim() || undefined,
            completed: false,
          })),
          { start, end }
        );
        setRawText('');
        setUploadedFilename(null);
        setDrafts([]);
        setUnparsedLines([]);
        setStep('input');
        onImportComplete();
      },
    });
  };

  if (step === 'input') {
    return (
      <div className="space-y-6">
        <div className="card-burgundy rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
                Step 1 & 2 · Upload in your system
              </h2>
              <p className="mt-1 text-sm text-[#E5CFC2]">
                Drop a <span className="font-mono-tabular text-[#FED7B8]">.txt</span> schedule file, paste plain text, or load a <span className="font-mono-tabular text-[#FED7B8]">.json</span> schedule. Everything parses locally offline.
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] p-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setInputMode('text');
                  setParseError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  inputMode === 'text'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Plain Text / .txt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('json');
                  setParseError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  inputMode === 'json'
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                }`}
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>JSON File</span>
              </button>
            </div>
          </div>

          {parseError && (
            <div className="rounded-xl border border-[#F29B9F]/55 bg-[#2F0C0E] px-4 py-3 text-sm text-[#F29B9F]">
              {parseError}
            </div>
          )}

          {/* Prominent .txt & .json Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={handleDropZoneDrop}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#FED7B8] bg-[#2F0C0E]'
                : 'border-[rgba(254,215,184,0.28)] bg-[#2F0C0E]/75 hover:border-[#FED7B8]/55'
            }`}
          >
            <input
              ref={dropZoneInputRef}
              type="file"
              accept=".txt,text/plain,.json,application/json"
              onChange={handleDropZoneSelect}
              className="hidden"
            />
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#FED7B8]/30 bg-[#59171B] text-[#FED7B8]">
              <FileUp className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-[#FDF5EE]">
              {isDragging
                ? 'Drop your .txt or .json file here'
                : 'Drag and drop your .txt schedule file here'}
            </h3>
            <p className="mt-1 text-xs text-[#E5CFC2]/85">
              Populates the schedule box and immediately previews parsed blocks, duplicates, and overlaps.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => dropZoneInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Browse .txt or .json file</span>
              </button>
              {uploadedFilename && (
                <span className="font-mono-tabular text-xs text-[#FED7B8]">
                  Loaded: {uploadedFilename}
                </span>
              )}
            </div>
          </div>

          {inputMode === 'text' && (
            <div className="surface-espresso grid grid-cols-1 gap-4 rounded-xl p-4 sm:grid-cols-2 sm:items-end">
              <div>
                <label htmlFor="anchor-date" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                  Schedule start date (used for relative headings like "Day 1" or "Monday")
                </label>
                <input
                  id="anchor-date"
                  type="date"
                  value={anchorDate}
                  onChange={(e) => setAnchorDate(e.target.value)}
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 font-mono-tabular text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={insertSampleText}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#59171B]/60 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FED7B8]" />
                  <span>Insert Sample Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateBlockModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3 py-2 text-xs font-medium text-[#E5CFC2] hover:bg-[#59171B]/60 hover:text-[#FDF5EE] transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Manual Single Block</span>
                </button>
              </div>
            </div>
          )}

          {inputMode === 'json' && (
            <div className="surface-espresso flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
              <div className="text-xs text-[#E5CFC2]">
                Upload a JSON array of schedule blocks or paste JSON below.
              </div>
              <div>
                <input
                  ref={jsonFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJsonFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#59171B]/60 transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-[#FED7B8]" />
                  <span>Choose JSON File</span>
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="schedule-paste-input" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
              {inputMode === 'text' ? 'Schedule text (pasted or loaded from .txt)' : 'JSON schedule content'}
            </label>
            <textarea
              id="schedule-paste-input"
              rows={11}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                inputMode === 'text'
                  ? `Monday, Dec 21\n9:00 AM - 11:00 AM | Algorithms — Lecture 5: Dynamic Programming\n- Practice knapsack & memoization\n12:30 PM - 1:30 PM: Lunch\n6:00 PM - 7:30 PM: Linear Algebra Revision (Ch. 4)\n11:00 PM - 7:00 AM: Sleep`
                  : `[\n  {\n    "title": "Algorithms Revision",\n    "subject": "Computer Science",\n    "date": "${getTodayDateString()}",\n    "startTime": "09:00",\n    "endTime": "11:00",\n    "activityType": "revision"\n  }\n]`
              }
              className="w-full rounded-xl border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] p-3.5 font-mono-tabular text-xs sm:text-sm text-[#FDF5EE] placeholder-[#9E6B68] leading-relaxed focus:border-[#FED7B8] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-[rgba(254,215,184,0.16)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-[#E5CFC2]/85">
              Supported formats: Date headers (`Monday, Dec 21`, `2026-12-21`, `Day 1`), 12h/24h ranges (`6:00 PM - 7:30 PM`, `18:00–19:30`), overnight sleep (`11:00 PM - 7:00 AM`), markdown tables, and bulleted sub-notes. Unrecognized lines are shown for manual review.
            </div>
            <button
              type="button"
              onClick={handleParse}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FED7B8] px-5 py-2.5 text-sm font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Parse & Preview Schedule</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Preview & Edit
  return (
    <div className="space-y-6">
      <div className="card-burgundy rounded-2xl p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <button
              type="button"
              onClick={() => setStep('input')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FED7B8] hover:underline mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to input text (preserved)</span>
            </button>
            <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
              Step 3 · Review & Confirm Proposed Blocks
            </h2>
            <p className="mt-1 text-xs text-[#E5CFC2]">
              {uploadedFilename ? `Source file: ${uploadedFilename} · ` : ''}
              Edit dates, times, subjects, or remove rows before saving. Existing blocks are never modified unless you confirm a range replacement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
            <span className="text-[#FDF5EE]">{drafts.length} parsed</span>
            <span className="text-[#9E6B68]">·</span>
            <span className={summary.overlaps > 0 ? 'text-[#FED7B8]' : 'text-[#E5CFC2]/80'}>
              {summary.overlaps} overlaps
            </span>
            <span className="text-[#9E6B68]">·</span>
            <span className={summary.duplicates > 0 ? 'text-[#FED7B8]' : 'text-[#E5CFC2]/80'}>
              {summary.duplicates} duplicates
            </span>
            <span className="text-[#9E6B68]">·</span>
            <span className={unparsedLines.length > 0 ? 'text-[#F29B9F]' : 'text-[#E5CFC2]/80'}>
              {unparsedLines.length} unparsed
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[rgba(254,215,184,0.16)] pt-4">
          <label className="flex items-center gap-2 text-xs text-[#FDF5EE] cursor-pointer">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="h-4 w-4 rounded accent-[#FED7B8]"
            />
            <span>Skip likely duplicates automatically ({summary.duplicates} detected)</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep('input')}
              className="rounded-lg border border-[rgba(254,215,184,0.28)] px-3.5 py-2 text-xs font-medium text-[#E5CFC2] hover:bg-[#2F0C0E]/60 hover:text-[#FDF5EE] transition-colors whitespace-nowrap"
            >
              Cancel Upload
            </button>
            <button
              type="button"
              onClick={commitAdd}
              disabled={summary.toCommitCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Save {summary.toCommitCount} Blocks</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unparsed Lines Drawer */}
      {unparsedLines.length > 0 && (
        <div className="card-burgundy rounded-2xl border-[#FED7B8]/40 p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#FED7B8] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-[#FED7B8]">
                Unparsed Lines ({unparsedLines.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#E5CFC2]">
                These lines had ambiguous times or no recognizable time range. Convert them into editable blocks or dismiss them.
              </p>

              <div className="mt-3 space-y-2">
                {unparsedLines.map((u) => (
                  <div
                    key={u.id}
                    className="surface-espresso flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono-tabular text-[#E5CFC2]/80">
                        Line {u.lineNumber} · {u.reason}
                      </div>
                      <div className="mt-0.5 text-sm text-[#FDF5EE] break-words">{u.text}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => promoteUnparsedToDraft(u)}
                        className="rounded-lg border border-[#FED7B8]/50 px-2.5 py-1 text-xs font-medium text-[#FED7B8] hover:bg-[#FED7B8]/15 transition-colors whitespace-nowrap"
                      >
                        Convert to Block
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissUnparsed(u.id)}
                        className="rounded-lg border border-[rgba(254,215,184,0.2)] px-2.5 py-1 text-xs text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors whitespace-nowrap"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Proposed Drafts List */}
      <div className="space-y-3">
        {drafts.length === 0 ? (
          <div className="card-burgundy rounded-2xl p-8 text-center text-sm text-[#E5CFC2]">
            No draft blocks remaining. Go back to edit your schedule text or convert an unparsed line above.
          </div>
        ) : (
          drafts.map((d) => {
            const skipped = skipDuplicates && d.isDuplicate;
            const duration =
              isValidTimeString(d.startTime) && isValidTimeString(d.endTime)
                ? getBlockDurationMinutes(d.startTime, d.endTime, d.crossesMidnight)
                : 0;

            return (
              <div
                key={d.tempId}
                className={`card-burgundy rounded-2xl p-4 transition-colors ${
                  skipped
                    ? 'opacity-60'
                    : d.overlappingBlockTitles.length > 0
                    ? 'border-[#FED7B8]/45'
                    : ''
                }`}
              >
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">Title</label>
                    <input
                      type="text"
                      value={d.title}
                      onChange={(e) => updateDraft(d.tempId, { title: e.target.value })}
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">Subject</label>
                    <input
                      type="text"
                      value={d.subject}
                      onChange={(e) => updateDraft(d.tempId, { subject: e.target.value })}
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">Type</label>
                    <select
                      value={d.activityType}
                      onChange={(e) =>
                        updateDraft(d.tempId, { activityType: e.target.value as ActivityType })
                      }
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                    >
                      {ACTIVITY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {ACTIVITY_META[t].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">Date</label>
                    <input
                      type="date"
                      value={d.date}
                      onChange={(e) => updateDraft(d.tempId, { date: e.target.value })}
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 lg:col-span-2">
                    <div>
                      <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">Start</label>
                      <input
                        type="time"
                        value={d.startTime}
                        onChange={(e) => updateDraft(d.tempId, { startTime: e.target.value })}
                        className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#E5CFC2]/80 mb-1">End</label>
                      <input
                        type="time"
                        value={d.endTime}
                        onChange={(e) => updateDraft(d.tempId, { endTime: e.target.value })}
                        className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-end justify-between lg:col-span-1 lg:justify-end gap-2">
                    <span className="font-mono-tabular text-xs text-[#E5CFC2] lg:hidden">
                      {formatDuration(duration)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDraft(d.tempId)}
                      title="Remove from upload"
                      aria-label={`Remove ${d.title}`}
                      className="rounded-lg p-2 text-[#E5CFC2] hover:bg-[#F29B9F]/15 hover:text-[#F29B9F] transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#E5CFC2]">
                    <span className="font-mono-tabular text-[#FED7B8]">{formatDuration(duration)}</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.crossesMidnight}
                        onChange={(e) =>
                          updateDraft(d.tempId, { crossesMidnight: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#FED7B8]"
                      />
                      <span>Crosses midnight</span>
                    </label>
                    {d.lectureTopic && <span className="text-[#FDF5EE]">{d.lectureTopic}</span>}
                    {d.notes && <span className="truncate max-w-md">Note: {d.notes}</span>}
                  </div>
                </div>

                {(d.isDuplicate || d.overlappingBlockTitles.length > 0 || d.warnings.length > 0) && (
                  <div className="mt-2 space-y-1 border-t border-[rgba(254,215,184,0.14)] pt-2 text-xs">
                    {d.isDuplicate && (
                      <div className="text-[#FED7B8]">
                        Likely duplicate of an existing block on {d.date} ({skipDuplicates ? 'will be skipped' : 'will be saved'}).
                      </div>
                    )}
                    {d.overlappingBlockTitles.length > 0 && (
                      <div className="text-[#FED7B8]">
                        Overlap warning: {d.overlappingBlockTitles.join(', ')}
                      </div>
                    )}
                    {d.warnings.map((w, idx) => (
                      <div key={idx} className="text-[#E5CFC2]/85">
                        Warning: {w}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Optional Replace Date Range Action */}
      {drafts.length > 0 && (
        <div className="card-burgundy rounded-2xl p-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-xs font-semibold text-[#FDF5EE]">
              Optional: Replace an existing date range instead of adding
            </div>
            <p className="mt-0.5 text-xs text-[#E5CFC2]/85">
              Clears existing blocks within the selected dates only after your explicit confirmation.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={replaceRangeStart}
                onChange={(e) => setReplaceRangeStart(e.target.value)}
                aria-label="Replace start date"
                className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              />
              <span className="text-xs text-[#E5CFC2]">to</span>
              <input
                type="date"
                value={replaceRangeEnd}
                onChange={(e) => setReplaceRangeEnd(e.target.value)}
                aria-label="Replace end date"
                className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={commitReplaceRange}
            disabled={summary.toCommitCount === 0}
            className="rounded-lg border border-[#F29B9F]/55 px-4 py-2 text-xs font-semibold text-[#F29B9F] hover:bg-[#F29B9F]/15 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            Replace Range & Save
          </button>
        </div>
      )}
    </div>
  );
};
