import React, { useMemo } from 'react';
import {
  Bell,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { useStudy } from '../context/StudyContext';
import { ACTIVITY_META, FocusMode } from '../types/study';
import { formatDuration, formatTime, getTodayDateString } from '../utils/dateUtils';

const MODE_LABELS: Record<FocusMode, string> = {
  focus: 'Focus Session',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

export const FocusTimerView: React.FC = () => {
  const {
    data,
    timer,
    setTimerMode,
    setTimerContext,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    skipTimerSession,
    deleteFocusSession,
    updateSettings,
    requestNotificationPermission,
    pushToast,
  } = useStudy();

  const subjects = useMemo(() => {
    const set = new Set<string>();
    data.blocks.forEach((b) => {
      if (ACTIVITY_META[b.activityType].isStudy) set.add(b.subject);
    });
    data.exams.forEach((e) => set.add(e.subject));
    return Array.from(set).sort();
  }, [data.blocks, data.exams]);

  const activeStudyBlocks = useMemo(() => {
    const today = getTodayDateString();
    return data.blocks
      .filter((b) => ACTIVITY_META[b.activityType].isStudy && !b.completed && b.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }, [data.blocks]);

  const mins = Math.floor(timer.remainingSeconds / 60);
  const secs = timer.remainingSeconds % 60;
  const elapsedPct =
    timer.plannedSeconds > 0
      ? Math.round(((timer.plannedSeconds - timer.remainingSeconds) / timer.plannedSeconds) * 100)
      : 0;

  const totalFocusMinutesAll = useMemo(
    () =>
      data.focusSessions
        .filter((s) => s.mode === 'focus')
        .reduce((acc, s) => acc + s.actualMinutes, 0),
    [data.focusSessions]
  );

  const handleToggleBrowserNotifications = async () => {
    if (data.settings.browserNotificationsEnabled) {
      updateSettings({ browserNotificationsEnabled: false });
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      updateSettings({ browserNotificationsEnabled: true });
      pushToast({
        type: 'success',
        title: 'Browser notifications enabled',
        description: 'You will be notified when a focus or break timer finishes while the tab is open.',
      });
    } else if (perm === 'unsupported') {
      pushToast({
        type: 'warning',
        title: 'Notifications unsupported',
        description: 'Your browser does not support Web Notifications; in-app alerts remain active.',
      });
    } else {
      pushToast({
        type: 'warning',
        title: 'Notification permission not granted',
        description: 'In-app completion banners will still notify you inside DUSTY PLANNER.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Focus Timer"
        subtitle="Timestamp-anchored Pomodoro sessions with manual transitions between focus and breaks."
        actions={
          <button
            type="button"
            onClick={handleToggleBrowserNotifications}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              data.settings.browserNotificationsEnabled
                ? 'bg-[#A7B89C] text-[#2F0C0E] font-semibold'
                : 'bg-[#59171B] text-[#FDF5EE] hover:bg-[#3A1012]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>
              {data.settings.browserNotificationsEnabled
                ? 'Browser Alerts On'
                : 'Enable Browser Alerts'}
            </span>
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Timer Panel */}
        <section className="card-burgundy-hero lg:col-span-7 rounded-2xl p-6 space-y-6">
          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-[rgba(254,215,184,0.16)] bg-[#2F0C0E] p-1">
              {(['focus', 'short_break', 'long_break'] as FocusMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={timer.status === 'running'}
                  onClick={() => setTimerMode(mode)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                    timer.mode === mode
                      ? 'bg-[#FED7B8] text-[#3A1214]'
                      : 'text-[#E5CFC2] hover:text-[#FDF5EE]'
                  }`}
                >
                  {MODE_LABELS[mode]}
                </button>
              ))}
            </div>

            <span className="text-xs text-[#E5CFC2] font-mono-tabular">
              Completed in session: {timer.completedFocusCount} focus
            </span>
          </div>

          {/* Clock Display */}
          <div className="surface-espresso rounded-2xl px-6 py-10 text-center">
            <div className="text-xs font-semibold text-[#FED7B8]">
              {MODE_LABELS[timer.mode]}
              {timer.status === 'running'
                ? ' · Running'
                : timer.status === 'paused'
                ? ' · Paused'
                : timer.status === 'completed'
                ? ' · Completed'
                : ' · Ready'}
            </div>

            <div className="mt-3 font-mono-tabular text-6xl font-semibold tracking-tight text-[#FDF5EE] sm:text-7xl">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>

            <div className="mx-auto mt-6 max-w-md">
              <ProgressBar
                value={elapsedPct}
                tone={timer.mode === 'focus' ? 'peach' : 'success'}
                heightClass="h-2"
                label="Session progress"
              />
            </div>

            {/* Controls */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {timer.status === 'idle' || timer.status === 'completed' ? (
                <button
                  type="button"
                  onClick={startTimer}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FED7B8] px-6 py-2.5 text-sm font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  <span>Start {MODE_LABELS[timer.mode]}</span>
                </button>
              ) : timer.status === 'running' ? (
                <button
                  type="button"
                  onClick={pauseTimer}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FED7B8] px-6 py-2.5 text-sm font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
                >
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resumeTimer}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FED7B8] px-6 py-2.5 text-sm font-semibold text-[#3A1214] hover:bg-[#E5B999] transition-colors whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  <span>Resume</span>
                </button>
              )}

              <button
                type="button"
                onClick={resetTimer}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(254,215,184,0.28)] px-4 py-2.5 text-sm font-medium text-[#FDF5EE] hover:bg-[#59171B] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={skipTimerSession}
                title="Switch to next session mode without logging"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(254,215,184,0.22)] px-4 py-2.5 text-sm font-medium text-[#E5CFC2] hover:bg-[#59171B] hover:text-[#FDF5EE] transition-colors whitespace-nowrap"
              >
                <SkipForward className="h-4 w-4" />
                <span>Next Mode</span>
              </button>
            </div>
          </div>

          {timer.status === 'completed' && (
            <div className="surface-espresso flex flex-col gap-3 rounded-xl border-[#A7B89C]/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-sm text-[#FDF5EE]">
                <CheckCircle2 className="h-4 w-4 text-[#C2D1B8] shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">Session finished and logged</div>
                  <p className="text-xs text-[#E5CFC2]">
                    Schedule tasks are not auto-completed — check off blocks manually when finished.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={skipTimerSession}
                className="rounded-lg bg-[#A7B89C] px-3.5 py-2 text-xs font-semibold text-[#2F0C0E] hover:opacity-90 whitespace-nowrap shrink-0"
              >
                Prepare {timer.mode === 'focus' ? 'Break' : 'Focus'}
              </button>
            </div>
          )}

          {/* Association & Quick Duration Configuration */}
          <div className="grid grid-cols-1 gap-4 border-t border-[rgba(254,215,184,0.16)] pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="timer-subject" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Subject (optional)
              </label>
              <input
                id="timer-subject"
                type="text"
                list="timer-subjects"
                value={timer.subject}
                onChange={(e) => setTimerContext(e.target.value, timer.blockId)}
                placeholder="e.g., Computer Science"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] placeholder-[#9E6B68] focus:border-[#FED7B8] focus:outline-none"
              />
              <datalist id="timer-subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="timer-block" className="block text-xs font-medium text-[#E5CFC2] mb-1.5">
                Linked schedule block (optional)
              </label>
              <select
                id="timer-block"
                value={timer.blockId}
                onChange={(e) => {
                  const id = e.target.value;
                  const found = data.blocks.find((b) => b.id === id);
                  setTimerContext(found ? found.subject : timer.subject, id);
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-3 py-2 text-sm text-[#FDF5EE] focus:border-[#FED7B8] focus:outline-none"
              >
                <option value="">None</option>
                {activeStudyBlocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.date} · {b.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-[rgba(254,215,184,0.16)] pt-4">
            <div>
              <label htmlFor="dur-focus" className="block text-[11px] text-[#E5CFC2]/85 mb-1">
                Focus (min)
              </label>
              <input
                id="dur-focus"
                type="number"
                min={1}
                max={180}
                value={data.settings.focusDurationMinutes}
                disabled={timer.status === 'running'}
                onChange={(e) =>
                  updateSettings({
                    focusDurationMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 25)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="dur-short" className="block text-[11px] text-[#E5CFC2]/85 mb-1">
                Short break (min)
              </label>
              <input
                id="dur-short"
                type="number"
                min={1}
                max={60}
                value={data.settings.shortBreakMinutes}
                disabled={timer.status === 'running'}
                onChange={(e) =>
                  updateSettings({
                    shortBreakMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="dur-long" className="block text-[11px] text-[#E5CFC2]/85 mb-1">
                Long break (min)
              </label>
              <input
                id="dur-long"
                type="number"
                min={1}
                max={90}
                value={data.settings.longBreakMinutes}
                disabled={timer.status === 'running'}
                onChange={(e) =>
                  updateSettings({
                    longBreakMinutes: Math.max(1, Math.min(90, Number(e.target.value) || 15)),
                  })
                }
                className="w-full rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#2F0C0E] px-2.5 py-1.5 font-mono-tabular text-xs text-[#FDF5EE] disabled:opacity-50"
              />
            </div>
          </div>

          <p className="text-xs text-[#E5CFC2]/75">
            Timer accuracy is anchored to a target end timestamp so background tab throttling will not lose time. Keep the browser open for soundless in-app/browser notifications.
          </p>
        </section>

        {/* Recorded Sessions History */}
        <section className="card-burgundy lg:col-span-5 rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between border-b border-[rgba(254,215,184,0.16)] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#FDF5EE]">
                Recorded Sessions
              </h2>
              <p className="mt-0.5 text-xs text-[#E5CFC2]">
                Total recorded focus:{' '}
                <span className="font-mono-tabular text-[#FED7B8]">
                  {formatDuration(totalFocusMinutesAll)}
                </span>
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-[#E5CFC2]/85">
              {data.focusSessions.length} entries
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {data.focusSessions.length === 0 ? (
              <div className="surface-espresso rounded-xl border-dashed p-8 text-center text-xs text-[#E5CFC2]/85">
                Completed focus and break sessions will appear here. Actual recorded focus time is tracked separately from planned schedule blocks.
              </div>
            ) : (
              data.focusSessions.map((s) => {
                const dt = new Date(s.completedAt);
                const dateLabel = dt.toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });
                const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes()
                ).padStart(2, '0')}`;
                const linkedBlock = s.blockId
                  ? data.blocks.find((b) => b.id === s.blockId)
                  : undefined;

                return (
                  <div
                    key={s.id}
                    className="surface-espresso flex items-start justify-between gap-3 rounded-xl px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span
                          className={`font-medium ${
                            s.mode === 'focus' ? 'text-[#FED7B8]' : 'text-[#C2D1B8]'
                          }`}
                        >
                          {MODE_LABELS[s.mode]}
                        </span>
                        <span className="text-[#9E6B68]">·</span>
                        <span className="font-mono-tabular text-[#FDF5EE]">
                          {s.actualMinutes}m
                        </span>
                        <span className="text-[#9E6B68]">·</span>
                        <span className="font-mono-tabular text-[#E5CFC2]/80">
                          {dateLabel} at {formatTime(timeStr, data.settings.clockFormat)}
                        </span>
                      </div>
                      {(s.subject || linkedBlock) && (
                        <div className="mt-1 text-xs text-[#E5CFC2] truncate">
                          {s.subject || linkedBlock?.subject}
                          {linkedBlock ? ` — ${linkedBlock.title}` : ''}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteFocusSession(s.id)}
                      aria-label="Delete focus session record"
                      title="Remove record"
                      className="rounded p-1 text-[#9E6B68] hover:bg-[#F29B9F]/15 hover:text-[#F29B9F] transition-colors shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
