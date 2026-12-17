import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  GraduationCap,
  GripVertical,
  ImagePlus,
  LineChart,
  Minus,
  PieChart,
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
import { DashboardChartWidget } from '../components/DashboardChartWidget';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { ScheduleBlockItem } from '../components/ScheduleBlockItem';
import { useStudy } from '../context/StudyContext';
import {
  ACTIVITY_META,
  ChartDataPoint,
  ChartDataSource,
  ChartWidgetStyle,
  CustomDashboardWidget,
  CustomWidgetType,
  DashboardItemHeight,
  DashboardItemSize,
  DashboardLayoutItem,
} from '../types/study';
import {
  addDays,
  formatDuration,
  formatFullDateHeading,
  formatReadableDate,
  formatTime,
  generateId,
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
  next_exam: 'Next Upcoming Exam',
  day_progress: 'Study Progress',
  quick_actions: 'Quick Actions Strip',
  timeline: 'Daily Timeline',
};

const SIZE_OPTIONS: { value: DashboardItemSize; short: string; label: string }[] = [
  { value: 'small', short: 'S', label: 'Small (1/3 width)' },
  { value: 'medium', short: 'M', label: 'Medium (1/2 width)' },
  { value: 'wide', short: 'W', label: 'Wide (2/3 width)' },
  { value: 'full', short: 'Full', label: 'Full width' },
];

const HEIGHT_OPTIONS: { value: DashboardItemHeight; short: string; label: string }[] = [
  { value: 'compact', short: 'Compact', label: 'Compact height' },
  { value: 'standard', short: 'Std', label: 'Standard height' },
  { value: 'tall', short: 'Tall', label: 'Tall height' },
];

function getGridSpanClass(size: DashboardItemSize): string {
  switch (size) {
    case 'small':
      return 'md:col-span-4';
    case 'medium':
      return 'md:col-span-6';
    case 'wide':
      return 'md:col-span-8';
    case 'full':
    default:
      return 'md:col-span-12';
  }
}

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
    reorderDashboardItems,
    updateDashboardItemLayout,
    toggleDashboardItemVisibility,
    resetDashboardLayout,
    pushToast,
  } = useStudy();

  const [editMode, setEditMode] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [newWidgetOpen, setNewWidgetOpen] = useState(false);
  const [newWidgetType, setNewWidgetType] = useState<CustomWidgetType>('photo');
  const [newWidgetTitle, setNewWidgetTitle] = useState('');
  const [newWidgetSize, setNewWidgetSize] = useState<DashboardItemSize>('medium');
  const [newWidgetImageUrl, setNewWidgetImageUrl] = useState('');
  const [newWidgetCaption, setNewWidgetCaption] = useState('');
  const [newWidgetImageFit, setNewWidgetImageFit] = useState<'cover' | 'contain'>('cover');
  const [newWidgetNoteText, setNewWidgetNoteText] = useState('');
  const [newWidgetTarget, setNewWidgetTarget] = useState(10);
  const [newWidgetUnit, setNewWidgetUnit] = useState('sessions');
  const [newWidgetChartStyle, setNewWidgetChartStyle] = useState<ChartWidgetStyle>('bar');
  const [newWidgetChartSource, setNewWidgetChartSource] = useState<ChartDataSource>('weekly_hours');
  const [newWidgetChartUnit, setNewWidgetChartUnit] = useState('hrs');
  const [newWidgetChartPoints, setNewWidgetChartPoints] = useState<ChartDataPoint[]>([
    { id: 'pt_1', label: 'Mock 1', value: 72 },
    { id: 'pt_2', label: 'Mock 2', value: 84 },
    { id: 'pt_3', label: 'Mock 3', value: 91 },
  ]);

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
      chart:
        newWidgetChartSource === 'weekly_hours'
          ? 'Weekly Study Hours'
          : newWidgetChartSource === 'subject_hours'
          ? 'Hours by Subject'
          : newWidgetChartSource === 'activity_breakdown'
          ? 'Time by Activity'
          : newWidgetChartSource === 'completion_status'
          ? 'Task Completion'
          : 'Progress Chart',
    };

    const created = addCustomWidget({
      type: newWidgetType,
      title: newWidgetTitle.trim() || defaultTitles[newWidgetType],
      span: newWidgetSize === 'full' ? 'full' : 'half',
      imageUrl: newWidgetType === 'photo' ? newWidgetImageUrl.trim() || undefined : undefined,
      caption: newWidgetType === 'photo' ? newWidgetCaption.trim() || undefined : undefined,
      imageFit: newWidgetImageFit,
      noteText: newWidgetType === 'note' ? newWidgetNoteText : undefined,
      currentValue: newWidgetType === 'counter' ? 0 : undefined,
      targetValue: newWidgetType === 'counter' ? Math.max(1, newWidgetTarget) : undefined,
      unitLabel: newWidgetType === 'counter' ? newWidgetUnit.trim() || 'items' : undefined,
      chartStyle: newWidgetType === 'chart' ? newWidgetChartStyle : undefined,
      chartDataSource: newWidgetType === 'chart' ? newWidgetChartSource : undefined,
      chartUnit: newWidgetType === 'chart' ? newWidgetChartUnit.trim() : undefined,
      chartCustomData:
        newWidgetType === 'chart' && newWidgetChartSource === 'custom'
          ? newWidgetChartPoints.map((pt) => ({ ...pt, id: generateId('pt') }))
          : undefined,
    });

    if (newWidgetSize !== 'medium' && newWidgetSize !== 'full') {
      updateDashboardItemLayout(created.id, { size: newWidgetSize });
    }

    setNewWidgetTitle('');
    setNewWidgetImageUrl('');
    setNewWidgetCaption('');
    setNewWidgetNoteText('');
    setNewWidgetOpen(false);
  };

  const renderSectionControls = (
    item: DashboardLayoutItem,
    index: number,
    resolvedSize: DashboardItemSize,
    resolvedHeight: DashboardItemHeight
  ) => {
    if (!editMode) return null;
    const label =
      SECTION_LABELS[item.id] ||
      customWidgets.find((w) => w.id === item.id)?.title ||
      'Custom Widget';

    return (
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FED7B8]/35 bg-[#2B0A0C] px-3 py-2 text-xs text-[#FDF5EE] shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#FED7B8]"
            title="Drag card to reorder"
          >
            <GripVertical className="h-4 w-4 shrink-0" />
          </span>
          <span className="font-semibold text-[#FED7B8] truncate max-w-[160px]">{label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Width Size Controls */}
          <div
            className="flex items-center gap-0.5 rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/60 p-0.5"
            role="group"
            aria-label={`Width size for ${label}`}
          >
            {SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.label}
                onClick={() => updateDashboardItemLayout(item.id, { size: opt.value })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  resolvedSize === opt.value
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                }`}
              >
                {opt.short}
              </button>
            ))}
          </div>

          {/* Height Controls */}
          <div
            className="flex items-center gap-0.5 rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/60 p-0.5"
            role="group"
            aria-label={`Height size for ${label}`}
          >
            {HEIGHT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.label}
                onClick={() => updateDashboardItemLayout(item.id, { height: opt.value })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  resolvedHeight === opt.value
                    ? 'bg-[#FED7B8] text-[#3A1214]'
                    : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                }`}
              >
                {opt.short}
              </button>
            ))}
          </div>

          {/* Arrow Reorder + Hide */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => moveDashboardItem(item.id, 'up')}
              title="Move earlier"
              className="rounded p-1 hover:bg-[#59171B] disabled:opacity-35"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={index === layoutItems.length - 1}
              onClick={() => moveDashboardItem(item.id, 'down')}
              title="Move later"
              className="rounded p-1 hover:bg-[#59171B] disabled:opacity-35"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleDashboardItemVisibility(item.id)}
              title={item.visible ? 'Hide section' : 'Show section'}
              className="rounded p-1 hover:bg-[#59171B]"
            >
              {item.visible ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-[#9E6B68]" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const getHeightClass = (height: DashboardItemHeight, kind: 'card' | 'timeline' | 'actions') => {
    if (kind === 'actions') {
      return height === 'compact' ? 'py-2' : height === 'tall' ? 'py-4' : '';
    }
    if (kind === 'timeline') {
      return height === 'compact'
        ? 'max-h-[340px] overflow-y-auto'
        : height === 'tall'
        ? 'min-h-[460px]'
        : '';
    }
    return height === 'compact'
      ? 'min-h-[160px]'
      : height === 'tall'
      ? 'min-h-[360px]'
      : 'min-h-[240px]';
  };

  const renderNextExam = (size: DashboardItemSize, height: DashboardItemHeight) => (
    <section
      className={`card-burgundy-hero h-full rounded-2xl ${
        height === 'compact' ? 'p-4' : 'p-6'
      } flex flex-col justify-between ${getHeightClass(height, 'card')}`}
    >
      {nextExam && nextExamStats ? (
        <>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#FED7B8] hover:underline whitespace-nowrap"
                >
                  <span>Exam Manager</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            <h2
              className={`mt-2 font-display font-semibold text-[#FDF5EE] ${
                size === 'small' ? 'text-xl' : 'text-2xl'
              }`}
            >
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

            <div className={height === 'compact' ? 'mt-3' : 'mt-5'}>
              <CountdownDisplay
                targetMs={getExamTargetTimestampMs(nextExam)}
                nowMs={nowMs}
                isTimeTba={!nextExam.startTime}
              />
            </div>
          </div>

          <div
            className={`mt-4 grid gap-4 border-t border-[rgba(254,215,184,0.18)] pt-4 ${
              size === 'small' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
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
            <div className="text-xs font-semibold text-[#FED7B8]">Next Upcoming Exam</div>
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FED7B8] px-4 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Add Exam</span>
          </button>
        </div>
      )}
    </section>
  );

  const renderDayProgress = (size: DashboardItemSize, height: DashboardItemHeight) => (
    <section
      className={`card-burgundy h-full rounded-2xl ${
        height === 'compact' ? 'p-4' : 'p-6'
      } flex flex-col justify-between ${getHeightClass(height, 'card')}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
            {isViewingToday ? "Today's Progress" : 'Day Progress'}
          </h2>
          <span className="font-mono-tabular text-base font-bold text-[#FED7B8]">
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

        <div
          className={`mt-4 grid gap-2.5 ${
            size === 'wide' || size === 'full' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'
          }`}
        >
          <div className="surface-espresso rounded-xl p-3">
            <div className="text-xs text-[#E5CFC2]/85">Planned</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[#FDF5EE]">
              {formatDuration(stats.plannedStudyMins)}
            </div>
          </div>
          <div className="surface-espresso rounded-xl p-3">
            <div className="text-xs text-[#E5CFC2]/85">Completed</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[#D5ECCE]">
              {formatDuration(stats.completedStudyMins)}
            </div>
          </div>
          <div className="surface-espresso rounded-xl p-3">
            <div className="text-xs text-[#E5CFC2]/85">Remaining</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[#FED7B8]">
              {formatDuration(stats.remainingStudyMins)}
            </div>
          </div>
          <div className="surface-espresso rounded-xl p-3">
            <div className="text-xs text-[#E5CFC2]/85">Tasks</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[#FDF5EE]">
              {stats.studyTasksDone} / {stats.studyTasksTotal}
            </div>
          </div>
        </div>
      </div>

      {height !== 'compact' && (
        <p className="mt-4 border-t border-[rgba(254,215,184,0.16)] pt-3 text-xs text-[#E5CFC2]/85">
          Non-study blocks (meals, breaks, sleep):{' '}
          <span className="font-mono-tabular font-semibold text-[#FED7B8]">
            {formatDuration(stats.nonStudyMins)}
          </span>
        </p>
      )}
    </section>
  );

  const renderQuickActions = (size: DashboardItemSize, height: DashboardItemHeight) => {
    const gridCols =
      size === 'small'
        ? 'grid-cols-1'
        : size === 'medium'
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5';
    const pad = height === 'compact' ? 'px-3 py-2.5' : height === 'tall' ? 'px-4 py-4' : 'px-4 py-3';

    return (
      <section aria-label="Quick actions" className={`grid gap-3 ${gridCols}`}>
        <button
          type="button"
          onClick={() => openCreateBlockModal({ defaultDate: selectedDate })}
          className={`card-burgundy flex items-center gap-2.5 rounded-xl ${pad} text-left text-xs font-semibold hover:brightness-110 transition-all`}
        >
          <Plus className="h-4 w-4 text-[#FED7B8] shrink-0" />
          <span className="truncate">Add study block</span>
        </button>
        <button
          type="button"
          onClick={navigateToImport}
          className={`card-burgundy flex items-center gap-2.5 rounded-xl ${pad} text-left text-xs font-semibold hover:brightness-110 transition-all`}
        >
          <FileUp className="h-4 w-4 text-[#FED7B8] shrink-0" />
          <span className="truncate">Upload in your system</span>
        </button>
        <button
          type="button"
          onClick={openCreateExamModal}
          className={`card-burgundy flex items-center gap-2.5 rounded-xl ${pad} text-left text-xs font-semibold hover:brightness-110 transition-all`}
        >
          <GraduationCap className="h-4 w-4 text-[#FED7B8] shrink-0" />
          <span className="truncate">Add exam</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('timer')}
          className={`card-burgundy flex items-center gap-2.5 rounded-xl ${pad} text-left text-xs font-semibold hover:brightness-110 transition-all`}
        >
          <Clock className="h-4 w-4 text-[#FED7B8] shrink-0" />
          <span className="truncate">Start focus timer</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToCalendar(selectedDate)}
          className={`card-burgundy flex items-center gap-2.5 rounded-xl ${pad} text-left text-xs font-semibold hover:brightness-110 transition-all`}
        >
          <Calendar className="h-4 w-4 text-[#FED7B8] shrink-0" />
          <span className="truncate">Open calendar</span>
        </button>
      </section>
    );
  };

  const renderTimeline = (_size: DashboardItemSize, height: DashboardItemHeight) => (
    <section
      className={`card-burgundy h-full rounded-2xl ${
        height === 'compact' ? 'p-4' : 'p-5 sm:p-6'
      } ${height === 'tall' ? 'min-h-[460px]' : ''}`}
    >
      <div className="flex flex-col gap-3 border-b border-[rgba(254,215,184,0.18)] pb-4 sm:flex-row sm:items-center sm:justify-between">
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
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Select dashboard date"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            aria-label="Next day"
            className="rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] p-1.5 text-[#E5CFC2] hover:text-[#FDF5EE] transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className={`mt-4 space-y-3 ${height === 'compact' ? 'max-h-[300px] overflow-y-auto pr-1' : ''}`}>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.3)] px-3.5 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#59171B] transition-colors"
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

  const renderCustomWidget = (
    widget: CustomDashboardWidget,
    height: DashboardItemHeight
  ) => {
    const isEditingThis = editingWidgetId === widget.id;
    const photoMaxH =
      height === 'compact' ? 'max-h-44' : height === 'tall' ? 'max-h-[28rem]' : 'max-h-72';

    return (
      <section
        className={`card-burgundy h-full rounded-2xl ${
          height === 'compact' ? 'p-4' : 'p-5'
        } space-y-3 flex flex-col justify-between ${getHeightClass(height, 'card')}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(254,215,184,0.16)] pb-3">
          {isEditingThis ? (
            <input
              type="text"
              value={widget.title}
              onChange={(e) => updateCustomWidget(widget.id, { title: e.target.value })}
              className="w-full max-w-sm rounded-lg border border-[rgba(254,215,184,0.28)] bg-[#2B0A0C] px-2.5 py-1 text-sm font-semibold text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
            />
          ) : (
            <h3 className="font-display text-lg font-semibold text-[#FDF5EE]">{widget.title}</h3>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditingWidgetId(isEditingThis ? null : widget.id)}
              title={isEditingThis ? 'Done editing' : 'Edit widget content'}
              className={`rounded-lg p-1.5 transition-colors ${
                isEditingThis
                  ? 'bg-[#FED7B8] text-[#3A1214]'
                  : 'text-[#E5CFC2] hover:bg-[#2B0A0C] hover:text-[#FED7B8]'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => removeCustomWidget(widget.id)}
              title="Delete widget"
              className="rounded-lg p-1.5 text-[#E5CFC2] hover:bg-[#FF94A4]/15 hover:text-[#FF94A4]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Photo Widget */}
        {widget.type === 'photo' && (
          <div className="space-y-3 flex-1 flex flex-col justify-center">
            {widget.imageUrl ? (
              <div className="overflow-hidden rounded-xl border border-[rgba(254,215,184,0.2)] bg-[#2B0A0C]">
                <img
                  src={widget.imageUrl}
                  alt={widget.caption || widget.title}
                  referrerPolicy="no-referrer"
                  className={`w-full ${photoMaxH} ${
                    widget.imageFit === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                />
              </div>
            ) : (
              <div className="surface-espresso rounded-xl border-dashed p-6 text-center text-xs text-[#E5CFC2]">
                No photo chosen yet. Click the edit icon to upload an image or paste a URL.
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
                    className="rounded-lg border border-[rgba(254,215,184,0.24)] px-2.5 py-1.5 text-xs text-[#FDF5EE] hover:bg-[#59171B]"
                  >
                    Fit: {widget.imageFit === 'contain' ? 'Contain' : 'Cover'}
                  </button>
                </div>
                <input
                  type="text"
                  value={widget.imageUrl || ''}
                  onChange={(e) => updateCustomWidget(widget.id, { imageUrl: e.target.value })}
                  placeholder="Or paste an image URL..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-1.5 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                />
                <input
                  type="text"
                  value={widget.caption || ''}
                  onChange={(e) => updateCustomWidget(widget.id, { caption: e.target.value })}
                  placeholder="Caption or quote..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-1.5 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                />
              </div>
            )}
          </div>
        )}

        {/* Note Widget */}
        {widget.type === 'note' && (
          <div className="flex-1">
            {isEditingThis ? (
              <textarea
                rows={height === 'tall' ? 7 : height === 'compact' ? 3 : 4}
                value={widget.noteText || ''}
                onChange={(e) => updateCustomWidget(widget.id, { noteText: e.target.value })}
                placeholder="Write formulas, reminders, or a study mantra..."
                className="w-full rounded-xl border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] p-3 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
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
          <div className="space-y-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-mono-tabular text-2xl font-bold text-[#FED7B8]">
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
                  className="rounded-lg border border-[rgba(254,215,184,0.28)] bg-[#2B0A0C] p-2 text-[#FDF5EE] hover:bg-[#3E0F12]"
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
              heightClass="h-2.5"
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
                    className="w-full rounded border border-[rgba(254,215,184,0.24)] bg-[#59171B]/45 px-2.5 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#E5CFC2] mb-1">Unit label</label>
                  <input
                    type="text"
                    value={widget.unitLabel || ''}
                    onChange={(e) => updateCustomWidget(widget.id, { unitLabel: e.target.value })}
                    className="w-full rounded border border-[rgba(254,215,184,0.24)] bg-[#59171B]/45 px-2.5 py-1 text-xs text-[#FDF5EE]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Chart Widget */}
        {widget.type === 'chart' && (
          <DashboardChartWidget
            widget={widget}
            height={height}
            isEditing={isEditingThis}
            onUpdate={(patch) => updateCustomWidget(widget.id, patch)}
          />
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
                className="rounded-xl border border-[#59171B]/35 bg-[#FDF5EE]/85 px-3 py-2 text-xs font-semibold text-[#3A1214] hover:bg-[#FDF5EE] transition-colors whitespace-nowrap"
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
                  : 'border border-[#59171B]/35 bg-[#FDF5EE]/85 text-[#3A1214] hover:bg-[#FDF5EE]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>{editMode ? 'Done Editing' : 'Edit Dashboard'}</span>
            </button>
            <button
              type="button"
              onClick={navigateToImport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#59171B] px-3.5 py-2 text-xs font-semibold text-[#FDF5EE] hover:bg-[#3A1012] transition-colors whitespace-nowrap"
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
          <div className="flex flex-col gap-3 border-b border-[rgba(254,215,184,0.18)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#FDF5EE]">
                Customize Your Dashboard
              </h2>
              <p className="text-xs text-[#E5CFC2]">
                Drag any card by its grip bar to reorder, pick Small / Medium / Wide / Full widths and heights, or add custom widgets.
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.32)] px-3 py-2 text-xs font-medium text-[#E5CFC2] hover:bg-[#2B0A0C] hover:text-[#FDF5EE]"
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
                className="w-full rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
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
                className="w-full rounded-lg border border-[rgba(254,215,184,0.24)] bg-[#2B0A0C] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setNewWidgetType('photo')}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                    newWidgetType === 'photo'
                      ? 'border-[#FED7B8] bg-[#59171B] text-[#FDF5EE]'
                      : 'border-[rgba(254,215,184,0.2)] text-[#E5CFC2] hover:bg-[#59171B]/40'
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
                      : 'border-[rgba(254,215,184,0.2)] text-[#E5CFC2] hover:bg-[#59171B]/40'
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
                      : 'border-[rgba(254,215,184,0.2)] text-[#E5CFC2] hover:bg-[#59171B]/40'
                  }`}
                >
                  <Target className="h-4 w-4 text-[#FED7B8]" />
                  <span>Goal Counter</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewWidgetType('chart')}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                    newWidgetType === 'chart'
                      ? 'border-[#FED7B8] bg-[#59171B] text-[#FDF5EE]'
                      : 'border-[rgba(254,215,184,0.2)] text-[#E5CFC2] hover:bg-[#59171B]/40'
                  }`}
                >
                  <BarChart3 className="h-4 w-4 text-[#FED7B8]" />
                  <span>Chart (Line / Bar / Pie)</span>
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
                        : newWidgetType === 'counter'
                        ? 'e.g., Past Papers Solved'
                        : 'e.g., Weekly Study Trend'
                    }
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#E5CFC2] mb-1">Widget size</label>
                  <select
                    value={newWidgetSize}
                    onChange={(e) => setNewWidgetSize(e.target.value as DashboardItemSize)}
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE]"
                  >
                    <option value="small">Small (1/3 width)</option>
                    <option value="medium">Medium (1/2 width)</option>
                    <option value="wide">Wide (2/3 width)</option>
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
                      className="rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-2.5 py-1.5 text-xs text-[#FDF5EE]"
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
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                  <input
                    type="text"
                    value={newWidgetCaption}
                    onChange={(e) => setNewWidgetCaption(e.target.value)}
                    placeholder="Optional caption or quote..."
                    className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
                  />
                </div>
              )}

              {newWidgetType === 'note' && (
                <textarea
                  rows={3}
                  value={newWidgetNoteText}
                  onChange={(e) => setNewWidgetNoteText(e.target.value)}
                  placeholder="Write your pinned note or checklist..."
                  className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 p-3 text-xs text-[#FDF5EE] placeholder-[#9E6B68]"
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
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 font-mono-tabular text-xs text-[#FDF5EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#E5CFC2] mb-1">Unit label</label>
                    <input
                      type="text"
                      value={newWidgetUnit}
                      onChange={(e) => setNewWidgetUnit(e.target.value)}
                      placeholder="e.g., past papers"
                      className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE]"
                    />
                  </div>
                </div>
              )}

              {newWidgetType === 'chart' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs text-[#E5CFC2] mb-1">Chart style</label>
                      <div className="grid grid-cols-3 gap-1 rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 p-1">
                        <button
                          type="button"
                          onClick={() => setNewWidgetChartStyle('line')}
                          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-xs font-medium ${
                            newWidgetChartStyle === 'line'
                              ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                              : 'text-[#E5CFC2]'
                          }`}
                        >
                          <LineChart className="h-3.5 w-3.5" />
                          <span>Line</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewWidgetChartStyle('bar')}
                          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-xs font-medium ${
                            newWidgetChartStyle === 'bar'
                              ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                              : 'text-[#E5CFC2]'
                          }`}
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span>Bar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewWidgetChartStyle('pie')}
                          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-xs font-medium ${
                            newWidgetChartStyle === 'pie'
                              ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                              : 'text-[#E5CFC2]'
                          }`}
                        >
                          <PieChart className="h-3.5 w-3.5" />
                          <span>Pie</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-[#E5CFC2] mb-1">Data source</label>
                      <select
                        value={newWidgetChartSource}
                        onChange={(e) => {
                          const src = e.target.value as ChartDataSource;
                          setNewWidgetChartSource(src);
                          setNewWidgetChartUnit(
                            src === 'completion_status'
                              ? 'tasks'
                              : src === 'custom'
                              ? 'pts'
                              : 'hrs'
                          );
                        }}
                        className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE]"
                      >
                        <option value="weekly_hours">Weekly Study Hours (Live)</option>
                        <option value="subject_hours">Hours by Subject (Live)</option>
                        <option value="activity_breakdown">Time by Activity Type (Live)</option>
                        <option value="completion_status">Task Completion Status (Live)</option>
                        <option value="custom">Custom Data Series</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-[#E5CFC2] mb-1">Unit</label>
                      <input
                        type="text"
                        value={newWidgetChartUnit}
                        onChange={(e) => setNewWidgetChartUnit(e.target.value)}
                        placeholder="hrs / tasks / pts"
                        className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-3 py-2 text-xs text-[#FDF5EE]"
                      />
                    </div>
                  </div>

                  {newWidgetChartSource === 'custom' && (
                    <div className="space-y-2 rounded-lg border border-[rgba(254,215,184,0.16)] bg-[#59171B]/25 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#FED7B8]">Custom Data Points</span>
                        <button
                          type="button"
                          onClick={() =>
                            setNewWidgetChartPoints((prev) => [
                              ...prev,
                              { id: generateId('pt'), label: `Point ${prev.length + 1}`, value: 10 },
                            ])
                          }
                          className="inline-flex items-center gap-1 rounded bg-[#FED7B8] px-2 py-1 text-[11px] font-semibold text-[#3A1214]"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Point</span>
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {newWidgetChartPoints.map((pt, idx) => (
                          <div key={pt.id} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={pt.label}
                              onChange={(e) =>
                                setNewWidgetChartPoints((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, label: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Label"
                              className="flex-1 rounded border border-[rgba(254,215,184,0.2)] bg-[#2B0A0C] px-2.5 py-1 text-xs text-[#FDF5EE]"
                            />
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={pt.value}
                              onChange={(e) =>
                                setNewWidgetChartPoints((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, value: Math.max(0, Number(e.target.value) || 0) }
                                      : item
                                  )
                                )
                              }
                              className="w-24 rounded border border-[rgba(254,215,184,0.2)] bg-[#2B0A0C] px-2.5 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setNewWidgetChartPoints((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove point"
                              className="rounded p-1 text-[#E5CFC2] hover:bg-[#9B1B30] hover:text-[#FFD6DC]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewWidgetOpen(false)}
                  className="rounded-lg border border-[rgba(254,215,184,0.22)] px-3 py-1.5 text-xs text-[#E5CFC2]"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(254,215,184,0.32)] px-4 py-2 text-xs font-medium text-[#FDF5EE] hover:bg-[#2B0A0C] transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#FED7B8]" />
                <span>Load Sample Exam Week</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 12-Column Drag-and-Drop & Resizable Dashboard Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12 items-stretch">
        {layoutItems.map((item, idx) => {
          if (!item.visible && !editMode) return null;

          const resolvedSize: DashboardItemSize =
            item.size ||
            (item.id === 'next_exam'
              ? 'wide'
              : item.id === 'day_progress'
              ? 'small'
              : item.kind === 'custom'
              ? customWidgets.find((w) => w.id === item.id)?.span === 'full'
                ? 'full'
                : 'medium'
              : 'full');

          const resolvedHeight: DashboardItemHeight = item.height || 'standard';
          const customWidget =
            item.kind === 'custom' ? customWidgets.find((w) => w.id === item.id) : null;
          if (item.kind === 'custom' && !customWidget) return null;

          const isDragged = draggedId === item.id;
          const isDragTarget = dragOverId === item.id && draggedId !== item.id;

          return (
            <div
              key={item.id}
              draggable={editMode}
              onDragStart={(e) => {
                if (!editMode) return;
                setDraggedId(item.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.id);
              }}
              onDragOver={(e) => {
                if (!editMode || !draggedId || draggedId === item.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverId !== item.id) setDragOverId(item.id);
              }}
              onDragLeave={() => {
                if (dragOverId === item.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                if (!editMode) return;
                e.preventDefault();
                const sourceId = draggedId || e.dataTransfer.getData('text/plain');
                if (sourceId && sourceId !== item.id) {
                  reorderDashboardItems(sourceId, item.id);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`flex flex-col ${getGridSpanClass(resolvedSize)} transition-all ${
                !item.visible ? 'opacity-50' : ''
              } ${isDragged ? 'opacity-45 scale-[0.98]' : ''} ${
                isDragTarget ? 'ring-2 ring-[#FED7B8] ring-offset-2 ring-offset-[#D8C3B0] rounded-2xl' : ''
              }`}
            >
              {renderSectionControls(item, idx, resolvedSize, resolvedHeight)}
              {item.visible && (
                <div className="flex-1">
                  {item.kind === 'builtin' ? (
                    <>
                      {item.id === 'next_exam' && renderNextExam(resolvedSize, resolvedHeight)}
                      {item.id === 'day_progress' && renderDayProgress(resolvedSize, resolvedHeight)}
                      {item.id === 'quick_actions' && renderQuickActions(resolvedSize, resolvedHeight)}
                      {item.id === 'timeline' && renderTimeline(resolvedSize, resolvedHeight)}
                    </>
                  ) : (
                    customWidget && renderCustomWidget(customWidget, resolvedHeight)
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
