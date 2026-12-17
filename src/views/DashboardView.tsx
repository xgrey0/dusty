import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  GraduationCap,
  ImagePlus,
  Minus,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { CountdownDisplay } from '../components/CountdownDisplay';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { ScheduleBlockItem } from '../components/ScheduleBlockItem';
import { useStudy } from '../context/StudyContext';
import {
  ACTIVITY_META,
  CustomDashboardWidget,
  CustomWidgetType,
} from '../types/study';
import {
  addDays,
  formatDuration,
  formatFullDateHeading,
  formatReadableDate,
  formatTime,
  getBlockDurationMinutes,
  getExamTargetTimestampMs,
  getGreeting,
  getPassingPercentage,
  getTodayDateString,
  isExamUpcoming,
  sortBlocksChronologically,
} from '../utils/dateUtils';
import { DEFAULT_DASHBOARD_LAYOUT } from '../utils/storage';

const SECTION_LABELS: Record<string, string> = {
  hero_row: 'Next Exam & Study Progress',
  quick_actions: 'Quick Actions Strip',
  timeline: 'Daily Timeline',
};

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image file'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image format'));
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const DashboardView: React.FC = () => {
  const {
    data,
    nowMs,
    selectedDate,
    setSelectedDate,
    openCreateBlockModal,
    openCreateExamModal,
    openEditExamModal,
    navigateToImport,
    navigateToCalendar,
    setActiveSection,
    loadSampleData,
    updateSettings,
    addCustomWidget,
    updateCustomWidget,
    removeCustomWidget,
    moveDashboardItem,
    toggleDashboardItemVisibility,
    resetDashboardLayout,
    pushToast,
  } = useStudy();

  const [editMode, setEditMode] = useState(false);
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [newWidgetOpen, setNewWidgetOpen] = useState(false);
  const [newWidgetType, setNewWidgetType] = useState<CustomWidgetType>('photo');
  const [newWidgetTitle, setNewWidgetTitle] = useState('');
  const [newWidgetSpan, setNewWidgetSpan] = useState<'half' | 'full'>('half');
  const [newWidgetImageUrl, setNewWidgetImageUrl] = useState('');
  const [newWidgetCaption, setNewWidgetCaption] = useState('');
  const [newWidgetImageFit, setNewWidgetImageFit] = useState<'cover' | 'contain'>('cover');
  const [newWidgetNoteText, setNewWidgetNoteText] = useState('');
  const [newWidgetTarget, setNewWidgetTarget] = useState(10);
  const [newWidgetUnit, setNewWidgetUnit] = useState('sessions');

  const photoUploadRef = useRef<HTMLInputElement | null>(null);

  const today = getTodayDateString();
  const isViewingToday = selectedDate === today;
  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);
  const defaultGreeting = getGreeting(nowDate, data.settings.userName);
  const pageTitle = data.settings.dashboardTitleOverride?.trim() || defaultGreeting;
  const pageSubtitle =
    data.settings.dashboardSubtitleNote?.trim() ||
    `Today is ${formatFullDateHeading(today)} · Viewing ${
      isViewingToday ? 'Today' : formatReadableDate(selectedDate)
    }`;

  const layoutItems = data.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT;
  const customWidgets = data.settings.customWidgets || [];

  const dayBlocks = useMemo(
    () => sortBlocksChronologically(data.blocks.filter((b) => b.date === selectedDate)),
    [data.blocks, selectedDate]
  );

  const stats = useMemo(() => {
    let plannedStudyMins = 0;
    let completedStudyMins = 0;
    let studyTasksTotal = 0;
    let studyTasksDone = 0;
    let nonStudyMins = 0;

    for (const b of dayBlocks) {
      const mins = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
      if (ACTIVITY_META[b.activityType].isStudy) {
        plannedStudyMins += mins;
        studyTasksTotal += 1;
        if (b.completed) {
          completedStudyMins += mins;
          studyTasksDone += 1;
        }
      } else {
        nonStudyMins += mins;
      }
    }

    const remainingStudyMins = Math.max(0, plannedStudyMins - completedStudyMins);
    const progressPct =
      plannedStudyMins > 0 ? Math.round((completedStudyMins / plannedStudyMins) * 100) : 0;

    return {
      plannedStudyMins,
      completedStudyMins,
      remainingStudyMins,
      studyTasksTotal,
      studyTasksDone,
      nonStudyMins,
      progressPct,
    };
  }, [dayBlocks]);

  const nextExam = useMemo(() => {
    const upcoming = data.exams
      .filter((e) => isExamUpcoming(e, nowMs))
      .sort((a, b) => getExamTargetTimestampMs(a) - getExamTargetTimestampMs(b));
    return upcoming[0] || null;
  }, [data.exams, nowMs]);

  const nextExamStats = useMemo(() => {
    if (!nextExam) return null;
    const linked = data.blocks.filter(
      (b) =>
        b.examId === nextExam.id &&
        ACTIVITY_META[b.activityType].isStudy &&
        b.activityType !== 'exam'
    );
    const done = linked.filter((b) => b.completed).length;
    const passingPct = getPassingPercentage(nextExam.passingMark, nextExam.maxMark);
    return {
      linkedTotal: linked.length,
      linkedDone: done,
      prepPct: linked.length > 0 ? Math.round((done / linked.length) * 100) : 0,
      passingPct,
    };
  }, [nextExam, data.blocks]);

  const isEmptyWorkspace =
    data.blocks.length === 0 && data.exams.length === 0 && customWidgets.length === 0;

  const handlePhotoFileForNew = async (file: File) => {
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setNewWidgetImageUrl(dataUrl);
    } catch {
      pushToast({
        type: 'error',
        title: 'Could not load image',
        description: 'Please choose a valid PNG, JPG, or WebP image file.',
      });
    }
  };

  const handlePhotoFileForExisting = async (widgetId: string, file: File) => {
    try {
      const dataUrl = await compressImageToDataUrl(file);
      updateCustomWidget(widgetId, { imageUrl: dataUrl });
      pushToast({ type: 'success', title: 'Widget image updated' });
    } catch {
      pushToast({
        type: 'error',
        title: 'Could not load image',
        description: 'Please choose a valid PNG, JPG, or WebP image file.',
      });
    }
  };

  const handleCreateWidget = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultTitles: Record<CustomWidgetType, string> = {
      photo: 'Study Inspiration',
      note: 'Pinned Notes',
      counter: 'Practice Goal',
    };

    addCustomWidget({
      type: newWidgetType,
      title: newWidgetTitle.trim() || defaultTitles[newWidgetType],
      span: newWidgetSpan,
      imageUrl: newWidgetType === 'photo' ? newWidgetImageUrl.trim() || undefined : undefined,
      caption: newWidgetType === 'photo' ? newWidgetCaption.trim() || undefined : undefined,
      imageFit: newWidgetImageFit,
      noteText: newWidgetType === 'note' ? newWidgetNoteText : undefined,
      currentValue: newWidgetType === 'counter' ? 0 : undefined,
      targetValue: newWidgetType === 'counter' ? Math.max(1, newWidgetTarget) : undefined,
      unitLabel: newWidgetType === 'counter' ? newWidgetUnit.trim() || 'items' : undefined,
    });

    setNewWidgetTitle('');
    setNewWidgetImageUrl('');
    setNewWidgetCaption('');
    setNewWidgetNoteText('');
    setNewWidgetOpen(false);
  };

  const renderSectionControls = (id: string, index: number, visible: boolean) => {
    if (!editMode) return null;
    return (
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] px-3 py-1.5 text-xs text-[#FDF5EE]">
        <span className="font-medium text-[#FED7B8]">
          {SECTION_LABELS[id] ||
            customWidgets.find((w) => w.id === id)?.title ||
            'Custom Widget'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => moveDashboardItem(id, 'up')}
            title="Move up"
            className="rounded p-1 hover:bg-[#59171B] disabled:opacity-35"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === layoutItems.length - 1}
            onClick={() => moveDashboardItem(id, 'down')}
            title="Move down"
            className="rounded p-1 hover:bg-[#59171B] disabled:opacity-35"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => toggleDashboardItemVisibility(id)}
            title={visible ? 'Hide section' : 'Show section'}
            className="rounded p-1 hover:bg-[#59171B]"
          >
            {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[#9E6B68]" />}
          </button>
        </div>
      </div>
    );
  };

  const renderHeroRow = () => (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Next Upcoming Exam */}
      <section className="card-burgundy-hero xl:col-span-7 rounded-2xl p-6 flex flex-col justify-between">
        {nextExam && nextExamStats ? (
          <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-[#FED7B8]">
                  Next Upcoming Exam · {nextExam.subject}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditExamModal(nextExam)}
                    className="text-xs text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors"
                  >
                    Edit details
                  </button>
                  <span className="text-[#9E6B68]" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveSection('exams')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#FED7B8] hover:underline"
                  >
                    <span>Open Exam Manager</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <h2 className="mt-2 font-display text-2xl font-semibold text-[#FDF5EE]">
                {nextExam.name}
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#E5CFC2] font-mono-tabular">
                <span>{formatReadableDate(nextExam.date)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {nextExam.startTime
                    ? nextExam.endTime
                      ? `${formatTime(nextExam.startTime, data.settings.clockFormat)} – ${formatTime(
                          nextExam.endTime,
                          data.settings.clockFormat
                        )}`
                      : formatTime(nextExam.startTime, data.settings.clockFormat)
                    : 'Time TBA'}
                </span>
                {nextExam.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{nextExam.location}</span>
                  </>
                )}
              </div>

              <div className="mt-5">
                <CountdownDisplay
                  targetMs={getExamTargetTimestampMs(nextExam)}
                  nowMs={nowMs}
                  isTimeTba={!nextExam.startTime}
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[rgba(254,215,184,0.16)] pt-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#E5CFC2]">Linked prep sessions</span>
                  <span className="font-mono-tabular text-[#FDF5EE]">
                    {nextExamStats.linkedDone} / {nextExamStats.linkedTotal} ({nextExamStats.prepPct}%)
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar value={nextExamStats.prepPct} tone="peach" heightClass="h-1.5" />
                </div>
              </div>
              <div className="text-xs flex flex-col justify-center">
                <span className="text-[#E5CFC2]">Passing threshold</span>
                <span className="mt-0.5 font-mono-tabular text-[#FDF5EE]">
                  {nextExamStats.passingPct !== null
                    ? `${nextExam.passingMark} / ${nextExam.maxMark} (${nextExamStats.passingPct}%)`
                    : 'Not specified'}
                  {typeof nextExam.targetMark === 'number' &&
                    ` · Target: ${nextExam.targetMark}`}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#FED7B8]">Next Upcoming Exam</div>
              <h2 className="mt-2 font-display text-xl font-semibold text-[#FDF5EE]">
                No upcoming exams scheduled
              </h2>
              <p className="mt-1.5 text-sm text-[#E5CFC2]">
                Add your exam dates, rooms, and passing marks to track live countdowns and linked study sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateExamModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.3)] bg-[#2F0C0E]/60 px-3.5 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E] transition-colors whitespace-nowrap"
            >
              <GraduationCap className="h-3.5 w-3.5 text-[#FED7B8]" />
              <span>Add Exam</span>
            </button>
          </div>
        )}
      </section>

      {/* Selected Day's Study Progress */}
      <section className="card-burgundy xl:col-span-5 rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
              {isViewingToday ? "Today's Study Progress" : 'Day Study Progress'}
            </h2>
            <span className="font-mono-tabular text-sm font-semibold text-[#FED7B8]">
              {stats.progressPct}%
            </span>
          </div>

          <div className="mt-3">
            <ProgressBar
              value={stats.progressPct}
              tone={stats.progressPct === 100 && stats.studyTasksTotal > 0 ? 'success' : 'peach'}
              heightClass="h-2.5"
              label="Study time completion percentage"
            />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="surface-espresso rounded-xl p-3">
              <div className="text-xs text-[#E5CFC2]/80">Planned study</div>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#FDF5EE]">
                {formatDuration(stats.plannedStudyMins)}
              </div>
            </div>
            <div className="surface-espresso rounded-xl p-3">
              <div className="text-xs text-[#E5CFC2]/80">Completed study</div>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#C2D1B8]">
                {formatDuration(stats.completedStudyMins)}
              </div>
            </div>
            <div className="surface-espresso rounded-xl p-3">
              <div className="text-xs text-[#E5CFC2]/80">Remaining study</div>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#FED7B8]">
                {formatDuration(stats.remainingStudyMins)}
              </div>
            </div>
            <div className="surface-espresso rounded-xl p-3">
              <div className="text-xs text-[#E5CFC2]/80">Study tasks</div>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#FDF5EE]">
                {stats.studyTasksDone} / {stats.studyTasksTotal}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 border-t border-[rgba(254,215,184,0.14)] pt-3 text-xs text-[#E5CFC2]/85">
          Study totals include Study, Revision, Practice Exam, and Exam blocks only. Non-study blocks (meals, breaks, sleep):{' '}
          <span className="font-mono-tabular text-[#FED7B8]">
            {formatDuration(stats.nonStudyMins)}
          </span>
          .
        </p>
      </section>
    </div>
  );

  const renderQuickActions = () => (
    <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <button
        type="button"
        onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
        className="card-burgundy flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-xs font-medium hover:bg-[#691D22] transition-colors"
      >
        <Plus className="h-4 w-4 text-[#FED7B8] shrink-0" />
        <span className="truncate">Add study block</span>
      </button>
      <button
        type="button"
        onClick={navigateToImport}
        className="card-burgundy flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-xs font-medium hover:bg-[#691D22] transition-colors"
      >
        <FileUp className="h-4 w-4 text-[#FED7B8] shrink-0" />
        <span className="truncate">Upload in your system</span>
      </button>
      <button
        type="button"
        onClick={openCreateExamModal}
        className="card-burgundy flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-xs font-medium hover:bg-[#691D22] transition-colors"
      >
        <GraduationCap className="h-4 w-4 text-[#FED7B8] shrink-0" />
        <span className="truncate">Add exam</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveSection('timer')}
        className="card-burgundy flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-xs font-medium hover:bg-[#691D22] transition-colors"
      >
        <Clock className="h-4 w-4 text-[#FED7B8] shrink-0" />
        <span className="truncate">Start focus timer</span>
      </button>
      <button
        type="button"
        onClick={() => navigateToCalendar(selectedDate)}
        className="card-burgundy col-span-2 sm:col-span-1 flex items-center gap-2.5 rounded-xl px-4 py-3 text-left text-xs font-medium hover:bg-[#691D22] transition-colors"
      >
        <Calendar className="h-4 w-4 text-[#FED7B8] shrink-0" />
        <span className="truncate">Open weekly calendar</span>
      </button>
    </section>
  );

  const renderTimeline = () => (
    <section className="card-burgundy rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-[rgba(254,215,184,0.16)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
            {isViewingToday ? "Today's Timeline" : `Timeline · ${formatReadableDate(selectedDate)}`}
          </h2>
          <p className="mt-0.5 text-xs text-[#E5CFC2]">
            Chronological schedule for {formatFullDateHeading(selectedDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            aria-label="Previous day"
            className="rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Select dashboard date"
            className="rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            aria-label="Next day"
            className="rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {dayBlocks.length === 0 ? (
          <div className="surface-espresso rounded-xl border-dashed p-8 text-center">
            <p className="text-sm text-[#E5CFC2]">
              No schedule blocks planned for {formatReadableDate(selectedDate)}.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-3.5 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Block for This Day</span>
              </button>
              <button
                type="button"
                onClick={navigateToImport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3.5 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#59171B] transition-colors"
              >
                <FileUp className="h-3.5 w-3.5 text-[#FED7B8]" />
                <span>Upload in your system</span>
              </button>
            </div>
          </div>
        ) : (
          dayBlocks.map((block) => <ScheduleBlockItem key={block.id} block={block} />)
        )}
      </div>
    </section>
  );

  const renderCustomWidget = (widget: CustomDashboardWidget) => {
    const isEditingThis = editingWidgetId === widget.id;

    return (
      <section className="card-burgundy rounded-2xl p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(254,215,184,0.14)] pb-3">
          {isEditingThis ? (
            <input
              type="text"
              value={widget.title}
              onChange={(e) => updateCustomWidget(widget.id, { title: e.target.value })}
              className="w-full max-w-sm rounded-lg border border-[rgba(254,215,184,0.25)] bg-[#2F0C0E] px-2.5 py-1 text-sm font-semibold text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
            />
          ) : (
            <h3 className="font-display text-lg font-semibold text-[#FDF5EE]">{widget.title}</h3>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateCustomWidget(widget.id, {
                  span: widget.span === 'full' ? 'half' : 'full',
                })
              }
              title="Toggle width"
              className="rounded-lg border border-[rgba(254,215,184,0.2)] px-2 py-1 text-[11px] text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
            >
              {widget.span === 'full' ? 'Full Width' : 'Compact'}
            </button>
            <button
              type="button"
              onClick={() => setEditingWidgetId(isEditingThis ? null : widget.id)}
              title={isEditingThis ? 'Done editing' : 'Edit widget'}
              className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FED7B8]"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => removeCustomWidget(widget.id)}
              title="Delete widget"
              className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#F29B9F]/15 hover:text-[#F29B9F]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Photo Widget */}
        {widget.type === 'photo' && (
          <div className="space-y-3">
            {widget.imageUrl ? (
              <div className="overflow-hidden rounded-xl border border-[rgba(254,215,184,0.18)] bg-[#2F0C0E]">
                <img
                  src={widget.imageUrl}
                  alt={widget.caption || widget.title}
                  referrerPolicy="no-referrer"
                  className={`w-full max-h-80 ${
                    widget.imageFit === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                />
              </div>
            ) : (
              <div className="surface-espresso rounded-xl border-dashed p-8 text-center text-xs text-[#E5CFC2]">
                No photo chosen yet. Upload an image from your computer or paste an image URL below.
              </div>
            )}

            {widget.caption && !isEditingThis && (
              <p className="text-xs italic text-[#E5CFC2] leading-relaxed">{widget.caption}</p>
            )}

            {isEditingThis && (
              <div className="surface-espresso rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#FED7B8] px-3 py-1.5 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoFileForExisting(widget.id, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateCustomWidget(widget.id, {
                        imageFit: widget.imageFit === 'contain' ? 'cover' : 'contain',
                      })
                    }
                    className="rounded-lg border border-[rgba(254,215,184,0.22)] px-2.5 py-1.5 text-xs text-[#FDF5EE] hover:bg-[#59171B]"
                  >
                    Fit: {widget.imageFit === 'contain' ? 'Contain' : 'Cover'}
                  </button>
                </div>
                <input
                  type="text"
                  value={widget.imageUrl || ''}
                  onChange={(e) => updateCustomWidget(widget.id, { imageUrl: e.target.value })}
                  placeholder="Or paste an image URL..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-1.5 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                />
                <input
                  type="text"
                  value={widget.caption || ''}
                  onChange={(e) => updateCustomWidget(widget.id, { caption: e.target.value })}
                  placeholder="Caption or quote..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-1.5 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                />
              </div>
            )}
          </div>
        )}

        {/* Note Widget */}
        {widget.type === 'note' && (
          <div>
            {isEditingThis ? (
              <textarea
                rows={4}
                value={widget.noteText || ''}
                onChange={(e) => updateCustomWidget(widget.id, { noteText: e.target.value })}
                placeholder="Write formulas, reminders, or a study mantra..."
                className="w-full rounded-xl border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] p-3 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            ) : (
              <p className="text-sm text-[#E5CFC2] leading-relaxed whitespace-pre-line">
                {widget.noteText?.trim() || 'Click the edit icon to write a custom note.'}
              </p>
            )}
          </div>
        )}

        {/* Counter / Goal Widget */}
        {widget.type === 'counter' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-mono-tabular text-2xl font-semibold text-[#FED7B8]">
                  {widget.currentValue || 0} / {widget.targetValue || 1}
                </div>
                <div className="text-xs text-[#E5CFC2]">{widget.unitLabel || 'items'}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateCustomWidget(widget.id, {
                      currentValue: Math.max(0, (widget.currentValue || 0) - 1),
                    })
                  }
                  aria-label="Decrease count"
                  className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2F0C0E] p-2 text-[#FDF5EE] hover:bg-[#3A1012]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateCustomWidget(widget.id, {
                      currentValue: (widget.currentValue || 0) + 1,
                    })
                  }
                  aria-label="Increase count"
                  className="rounded-lg bg-[#FED7B8] p-2 text-[#3A1214] hover:bg-[#E5B999]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <ProgressBar
              value={Math.min(
                100,
                Math.round(((widget.currentValue || 0) / Math.max(1, widget.targetValue || 1)) * 100)
              )}
              tone="peach"
              heightClass="h-2"
            />
            {isEditingThis && (
              <div className="surface-espresso grid grid-cols-2 gap-3 rounded-xl p-3">
                <div>
                  <label className="block text-[11px] text-[#E5CFC2] mb-1">Target</label>
                  <input
                    type="number"
                    min={1}
                    value={widget.targetValue || 10}
                    onChange={(e) =>
                      updateCustomWidget(widget.id, {
                        targetValue: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-2.5 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#E5CFC2] mb-1">Unit label</label>
                  <input
                    type="text"
                    value={widget.unitLabel || ''}
                    onChange={(e) => updateCustomWidget(widget.id, { unitLabel: e.target.value })}
                    className="w-full rounded border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-2.5 py-1 text-xs text-[#FDF5EE]"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        actions={
          <>
            {!isViewingToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="rounded-xl border border-[#59171B]/30 bg-[#FDF5EE]/75 px-3 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#FDF5EE] transition-colors whitespace-nowrap"
              >
                Jump to Today
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                editMode
                  ? 'bg-[#FED7B8] text-[#3A1214] shadow-sm'
                  : 'border border-[#59171B]/30 bg-[#FDF5EE]/75 text-[#3A1214] hover:bg-[#FDF5EE]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>{editMode ? 'Done Editing' : 'Edit Dashboard'}</span>
            </button>
            <button
              type="button"
              onClick={navigateToImport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#59171B]/30 bg-[#59171B] px-3.5 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#3A1012] transition-colors whitespace-nowrap"
            >
              <FileUp className="h-3.5 w-3.5 text-[#FED7B8]" />
              <span>Upload in your system</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FED7B8] px-3.5 py-2 text-xs font-semibold text-[#3A1214] shadow-sm hover:bg-[#E5B999] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Task</span>
            </button>
          </>
        }
      />

      {/* Dashboard Customization Panel */}
      {editMode && (
        <section className="card-burgundy-hero rounded-2xl p-5 space-y-5">
          <div className="flex flex-col gap-3 border-b border-[rgba(254,215,184,0.16)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
                Customize Your Dashboard
              </h2>
              <p className="text-xs text-[#E5CFC2]">
                Edit headings, reorder or hide sections, and add photo, note, or goal widgets. Changes save automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setNewWidgetOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-3.5 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Widget</span>
              </button>
              <button
                type="button"
                onClick={resetDashboardLayout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.28)] px-3 py-2 text-xs font-medium text-[#E5CFC2] hover:bg-[#2F0C0E] hover:text-[#FDF5EE]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Layout</span>
              </button>
            </div>
          </div>

          {/* Custom Header Title & Subtitle Inputs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Custom Dashboard Title (leave blank for automatic greeting)
              </label>
              <input
                type="text"
                value={data.settings.dashboardTitleOverride || ''}
                onChange={(e) => updateSettings({ dashboardTitleOverride: e.target.value })}
                placeholder={defaultGreeting}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Custom Subtitle or Study Mantra
              </label>
              <input
                type="text"
                value={data.settings.dashboardSubtitleNote || ''}
                onChange={(e) => updateSettings({ dashboardSubtitleNote: e.target.value })}
                placeholder="e.g., Stay calm, focus on one chapter at a time."
                className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
            </div>
          </div>

          {/* Add New Widget Form */}
          {newWidgetOpen && (
            <form
              onSubmit={handleCreateWidget}
              className="surface-espresso rounded-xl p-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#FED7B8]">Add Custom Widget</h3>
                <button
                  type="button"
                  onClick={() => setNewWidgetOpen(false)}
                  className="rounded p-1 text-[#E5CFC2] hover:text-[#FDF5EE]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setNewWidgetType('photo')}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                    newWidgetType === 'photo'
                      ? 'border-[#FED7B8] bg-[#59171B] text-[#FDF5EE]'
                      : 'border-[rgba(254,215,184,0.16)] text-[#E5CFC2] hover:bg-[#59171B]/40'
                  }`}
                >
                  <ImagePlus className="h-4 w-4 text-[#FED7B8]" />
                  <span>Photo / Moodboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewWidgetType('note')}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                    newWidgetType === 'note'
                      ? 'border-[#FED7B8] bg-[#59171B] text-[#FDF5EE]'
                      : 'border-[rgba(254,215,184,0.16)] text-[#E5CFC2] hover:bg-[#59171B]/40'
                  }`}
                >
                  <StickyNote className="h-4 w-4 text-[#FED7B8]" />
                  <span>Pinned Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewWidgetType('counter')}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                    newWidgetType === 'counter'
                      ? 'border-[#FED7B8] bg-[#59171B] text-[#FDF5EE]'
                      : 'border-[rgba(254,215,184,0.16)] text-[#E5CFC2] hover:bg-[#59171B]/40'
                  }`}
                >
                  <Target className="h-4 w-4 text-[#FED7B8]" />
                  <span>Goal Counter</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#E5CFC2] mb-1">Widget title</label>
                  <input
                    type="text"
                    value={newWidgetTitle}
                    onChange={(e) => setNewWidgetTitle(e.target.value)}
                    placeholder={
                      newWidgetType === 'photo'
                        ? 'e.g., Inspiration Board'
                        : newWidgetType === 'note'
                        ? 'e.g., Key Formulas'
                        : 'e.g., Past Papers Solved'
                    }
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#E5CFC2] mb-1">Widget size</label>
                  <select
                    value={newWidgetSpan}
                    onChange={(e) => setNewWidgetSpan(e.target.value as 'half' | 'full')}
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 text-xs text-[#FDF5EE]"
                  >
                    <option value="half">Compact (side-by-side)</option>
                    <option value="full">Full width</option>
                  </select>
                </div>
              </div>

              {newWidgetType === 'photo' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      ref={photoUploadRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoFileForNew(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => photoUploadRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-3 py-1.5 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Choose Image File</span>
                    </button>
                    <select
                      value={newWidgetImageFit}
                      onChange={(e) => setNewWidgetImageFit(e.target.value as 'cover' | 'contain')}
                      className="rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-2.5 py-1.5 text-xs text-[#FDF5EE]"
                    >
                      <option value="cover">Fill frame (cover)</option>
                      <option value="contain">Show full image (contain)</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={newWidgetImageUrl}
                    onChange={(e) => setNewWidgetImageUrl(e.target.value)}
                    placeholder="Or paste an image URL..."
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                  <input
                    type="text"
                    value={newWidgetCaption}
                    onChange={(e) => setNewWidgetCaption(e.target.value)}
                    placeholder="Optional caption or quote..."
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                </div>
              )}

              {newWidgetType === 'note' && (
                <textarea
                  rows={3}
                  value={newWidgetNoteText}
                  onChange={(e) => setNewWidgetNoteText(e.target.value)}
                  placeholder="Write your pinned note or checklist..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 p-3 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                />
              )}

              {newWidgetType === 'counter' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#E5CFC2] mb-1">Target goal</label>
                    <input
                      type="number"
                      min={1}
                      value={newWidgetTarget}
                      onChange={(e) => setNewWidgetTarget(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 font-mono-tabular text-xs text-[#FDF5EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#E5CFC2] mb-1">Unit label</label>
                    <input
                      type="text"
                      value={newWidgetUnit}
                      onChange={(e) => setNewWidgetUnit(e.target.value)}
                      placeholder="e.g., past papers"
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/35 px-3 py-2 text-xs text-[#FDF5EE]"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewWidgetOpen(false)}
                  className="rounded-lg border border-[rgba(254,215,184,0.2)] px-3 py-1.5 text-xs text-[#E5CFC2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#FED7B8] px-4 py-1.5 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999]"
                >
                  Save Widget
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Empty Workspace Onboarding Banner */}
      {isEmptyWorkspace && (
        <section className="card-burgundy rounded-2xl p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
                Welcome to DUSTY PLANNER
              </h2>
              <p className="mt-1.5 text-sm text-[#E5CFC2] leading-relaxed">
                Start by dropping a <span className="font-mono-tabular text-[#FED7B8]">.txt</span> schedule file, adding study blocks and exams, personalizing your dashboard with widgets, or loading an illustrative exam week.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={navigateToImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload in your system</span>
              </button>
              <button
                type="button"
                onClick={loadSampleData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.3)] px-4 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2F0C0E] transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FED7B8]" />
                <span>Load Sample Exam Week</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Ordered Dashboard Sections & Custom Widgets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {layoutItems.map((item, idx) => {
          if (!item.visible && !editMode) return null;

          if (item.kind === 'builtin') {
            return (
              <div
                key={item.id}
                className={`lg:col-span-2 ${!item.visible ? 'opacity-50' : ''}`}
              >
                {renderSectionControls(item.id, idx, item.visible)}
                {item.visible && (
                  <>
                    {item.id === 'hero_row' && renderHeroRow()}
                    {item.id === 'quick_actions' && renderQuickActions()}
                    {item.id === 'timeline' && renderTimeline()}
                  </>
                )}
              </div>
            );
          }

          const widget = customWidgets.find((w) => w.id === item.id);
          if (!widget) return null;

          return (
            <div
              key={widget.id}
              className={`${widget.span === 'full' ? 'lg:col-span-2' : 'lg:col-span-1'} ${
                !item.visible ? 'opacity-50' : ''
              }`}
            >
              {renderSectionControls(widget.id, idx, item.visible)}
              {item.visible && renderCustomWidget(widget)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
