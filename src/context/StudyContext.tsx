import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActiveTimerState,
  CustomDashboardWidget,
  DashboardLayoutItem,
  Exam,
  FocusMode,
  FocusSession,
  NavSection,
  ScheduleBlock,
  StudyAppData,
  ToastMessage,
  UserSettings,
} from '../types/study';
import { generateId, getTodayDateString } from '../utils/dateUtils';
import {
  createEmptyAppData,
  createSampleExamWeekData,
  DEFAULT_DASHBOARD_LAYOUT,
  loadStoredAppData,
  mergeAppData,
  saveStoredAppData,
} from '../utils/storage';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export interface BlockModalDefaults {
  mode: 'create' | 'edit';
  block?: ScheduleBlock;
  defaultDate?: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  defaultActivityType?: ScheduleBlock['activityType'];
  defaultSubject?: string;
  defaultExamId?: string;
}

export interface ExamModalDefaults {
  mode: 'create' | 'edit';
  exam?: Exam;
}

interface StudyContextValue {
  data: StudyAppData;
  storageError: string | null;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  scheduleTab: 'blocks' | 'import';
  setScheduleTab: (tab: 'blocks' | 'import') => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  nowMs: number;

  // Navigation helpers
  navigateToImport: () => void;
  navigateToCalendar: (date?: string) => void;

  // Toasts & confirmations
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  confirmState: ConfirmOptions | null;
  requestConfirm: (opts: ConfirmOptions) => void;
  closeConfirm: () => void;

  // Modals
  blockModal: BlockModalDefaults | null;
  openCreateBlockModal: (defaults?: Omit<BlockModalDefaults, 'mode' | 'block'>) => void;
  openEditBlockModal: (block: ScheduleBlock) => void;
  closeBlockModal: () => void;

  examModal: ExamModalDefaults | null;
  openCreateExamModal: () => void;
  openEditExamModal: (exam: Exam) => void;
  closeExamModal: () => void;

  // Block CRUD
  saveBlock: (
    input: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => ScheduleBlock;
  deleteBlock: (id: string) => void;
  duplicateBlock: (block: ScheduleBlock) => void;
  toggleBlockComplete: (id: string) => void;
  importBlocks: (
    newBlocks: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>[],
    replaceDateRange?: { start: string; end: string } | null
  ) => number;

  // Exam CRUD
  saveExam: (input: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Exam;
  deleteExam: (id: string) => void;

  // Settings & Data Management
  updateSettings: (patch: Partial<UserSettings>) => void;
  setSubjectConfidence: (subject: string, level: number) => void;
  loadSampleData: () => void;
  restoreData: (incoming: StudyAppData, mode: 'merge' | 'replace') => void;
  clearAllData: () => void;

  // Dashboard Customization
  addCustomWidget: (widget: Omit<CustomDashboardWidget, 'id'>) => CustomDashboardWidget;
  updateCustomWidget: (id: string, patch: Partial<CustomDashboardWidget>) => void;
  removeCustomWidget: (id: string) => void;
  moveDashboardItem: (id: string, direction: 'up' | 'down') => void;
  reorderDashboardItems: (sourceId: string, targetId: string) => void;
  updateDashboardItemLayout: (
    id: string,
    patch: Partial<Pick<DashboardLayoutItem, 'size' | 'height' | 'visible'>>
  ) => void;
  toggleDashboardItemVisibility: (id: string) => void;
  resetDashboardLayout: () => void;

  // Focus Timer (timestamp-anchored, manual mode switching)
  timer: ActiveTimerState;
  setTimerMode: (mode: FocusMode) => void;
  setTimerContext: (subject: string, blockId: string) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  skipTimerSession: () => void;
  deleteFocusSession: (id: string) => void;
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function getDurationForMode(mode: FocusMode, settings: UserSettings): number {
  if (mode === 'short_break') return settings.shortBreakMinutes * 60;
  if (mode === 'long_break') return settings.longBreakMinutes * 60;
  return settings.focusDurationMinutes * 60;
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLoad = useMemo(() => loadStoredAppData(), []);
  const [data, setData] = useState<StudyAppData>(initialLoad.data);
  const [storageError, setStorageError] = useState<string | null>(initialLoad.error || null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [scheduleTab, setScheduleTab] = useState<'blocks' | 'import'>('blocks');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [blockModal, setBlockModal] = useState<BlockModalDefaults | null>(null);
  const [examModal, setExamModal] = useState<ExamModalDefaults | null>(null);

  const [timer, setTimer] = useState<ActiveTimerState>(() => ({
    mode: 'focus',
    status: 'idle',
    plannedSeconds: initialLoad.data.settings.focusDurationMinutes * 60,
    remainingSeconds: initialLoad.data.settings.focusDurationMinutes * 60,
    startedAt: null,
    targetEndTimestamp: null,
    subject: '',
    blockId: '',
    completedFocusCount: 0,
  }));

  const timerCompletionLockRef = useRef<string | null>(null);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const commitData = useCallback(
    (updater: (prev: StudyAppData) => StudyAppData) => {
      setData((prev) => {
        const next = updater(prev);
        const res = saveStoredAppData(next);
        if (!res.ok) {
          setStorageError(res.error || 'Failed to persist data.');
          pushToast({
            type: 'error',
            title: 'Storage Error',
            description: res.error || 'Unable to save to browser storage.',
          });
        } else {
          setStorageError(null);
        }
        return next;
      });
    },
    [pushToast]
  );

  // Global 1-second clock for countdowns & timeline active state
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Complete timer cleanly without double-recording
  const handleTimerFinish = useCallback(
    (finishedTimer: ActiveTimerState) => {
      const lockKey = `${finishedTimer.startedAt}_${finishedTimer.mode}`;
      if (timerCompletionLockRef.current === lockKey) return;
      timerCompletionLockRef.current = lockKey;

      const completedAt = new Date().toISOString();
      const plannedMinutes = Math.max(1, Math.round(finishedTimer.plannedSeconds / 60));

      const newSession: FocusSession = {
        id: generateId('foc'),
        mode: finishedTimer.mode,
        plannedMinutes,
        actualMinutes: plannedMinutes,
        startedAt: finishedTimer.startedAt || completedAt,
        completedAt,
        subject: finishedTimer.subject.trim() || undefined,
        blockId: finishedTimer.blockId || undefined,
      };

      commitData((prev) => ({
        ...prev,
        focusSessions: [newSession, ...prev.focusSessions],
      }));

      const label =
        finishedTimer.mode === 'focus'
          ? 'Focus session complete'
          : finishedTimer.mode === 'short_break'
          ? 'Short break complete'
          : 'Long break complete';

      pushToast({
        type: 'success',
        title: label,
        description:
          finishedTimer.mode === 'focus'
            ? `Recorded ${plannedMinutes} minutes. Select your next session when ready.`
            : 'Ready to begin your next focus block whenever you are.',
      });

      if (
        data.settings.browserNotificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification('DUSTY PLANNER', {
            body: `${label} (${plannedMinutes} min).`,
          });
        } catch {
          // Ignore browser notification errors in restricted contexts
        }
      }
    },
    [commitData, data.settings.browserNotificationsEnabled, pushToast]
  );

  // Sync timestamp-anchored timer on interval + visibilitychange + window focus
  useEffect(() => {
    const syncTimer = () => {
      setTimer((prev) => {
        if (prev.status !== 'running' || !prev.targetEndTimestamp) return prev;
        const diffMs = prev.targetEndTimestamp - Date.now();
        if (diffMs <= 0) {
          window.setTimeout(() => handleTimerFinish(prev), 0);
          return {
            ...prev,
            status: 'completed',
            remainingSeconds: 0,
            targetEndTimestamp: null,
            completedFocusCount:
              prev.mode === 'focus' ? prev.completedFocusCount + 1 : prev.completedFocusCount,
          };
        }
        const nextRemaining = Math.ceil(diffMs / 1000);
        if (nextRemaining === prev.remainingSeconds) return prev;
        return { ...prev, remainingSeconds: nextRemaining };
      });
    };

    const interval = window.setInterval(syncTimer, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        syncTimer();
      }
    };
    const onFocus = () => {
      setNowMs(Date.now());
      syncTimer();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [handleTimerFinish]);

  const setTimerMode = useCallback(
    (mode: FocusMode) => {
      const secs = getDurationForMode(mode, data.settings);
      setTimer((prev) => ({
        ...prev,
        mode,
        status: 'idle',
        plannedSeconds: secs,
        remainingSeconds: secs,
        startedAt: null,
        targetEndTimestamp: null,
      }));
    },
    [data.settings]
  );

  const setTimerContext = useCallback((subject: string, blockId: string) => {
    setTimer((prev) => ({ ...prev, subject, blockId }));
  }, []);

  const startTimer = useCallback(() => {
    const secs = getDurationForMode(timer.mode, data.settings);
    const now = Date.now();
    timerCompletionLockRef.current = null;
    setTimer((prev) => ({
      ...prev,
      status: 'running',
      plannedSeconds: secs,
      remainingSeconds: secs,
      startedAt: new Date(now).toISOString(),
      targetEndTimestamp: now + secs * 1000,
    }));
  }, [data.settings, timer.mode]);

  const pauseTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.status !== 'running' || !prev.targetEndTimestamp) return prev;
      const remaining = Math.max(1, Math.ceil((prev.targetEndTimestamp - Date.now()) / 1000));
      return {
        ...prev,
        status: 'paused',
        remainingSeconds: remaining,
        targetEndTimestamp: null,
      };
    });
  }, []);

  const resumeTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.status !== 'paused') return prev;
      const now = Date.now();
      return {
        ...prev,
        status: 'running',
        targetEndTimestamp: now + prev.remainingSeconds * 1000,
      };
    });
  }, []);

  const resetTimer = useCallback(() => {
    const secs = getDurationForMode(timer.mode, data.settings);
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      plannedSeconds: secs,
      remainingSeconds: secs,
      startedAt: null,
      targetEndTimestamp: null,
    }));
  }, [data.settings, timer.mode]);

  const skipTimerSession = useCallback(() => {
    const nextMode: FocusMode =
      timer.mode === 'focus'
        ? (timer.completedFocusCount + 1) % 4 === 0
          ? 'long_break'
          : 'short_break'
        : 'focus';
    const secs = getDurationForMode(nextMode, data.settings);
    setTimer((prev) => ({
      ...prev,
      mode: nextMode,
      status: 'idle',
      plannedSeconds: secs,
      remainingSeconds: secs,
      startedAt: null,
      targetEndTimestamp: null,
    }));
  }, [data.settings, timer.completedFocusCount, timer.mode]);

  const deleteFocusSession = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        focusSessions: prev.focusSessions.filter((s) => s.id !== id),
      }));
      pushToast({ type: 'info', title: 'Focus record removed' });
    },
    [commitData, pushToast]
  );

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof Notification === 'undefined') return 'unsupported';
    const permission = await Notification.requestPermission();
    return permission;
  }, []);

  // Navigation helpers
  const navigateToImport = useCallback(() => {
    setScheduleTab('import');
    setActiveSection('schedule');
  }, []);

  const navigateToCalendar = useCallback((date?: string) => {
    if (date) setSelectedDate(date);
    setActiveSection('calendar');
  }, []);

  // Confirm dialog
  const requestConfirm = useCallback((opts: ConfirmOptions) => {
    setConfirmState(opts);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  // Modals
  const openCreateBlockModal = useCallback(
    (defaults?: Omit<BlockModalDefaults, 'mode' | 'block'>) => {
      setBlockModal({ mode: 'create', ...defaults });
    },
    []
  );

  const openEditBlockModal = useCallback((block: ScheduleBlock) => {
    setBlockModal({ mode: 'edit', block });
  }, []);

  const closeBlockModal = useCallback(() => {
    setBlockModal(null);
  }, []);

  const openCreateExamModal = useCallback(() => {
    setExamModal({ mode: 'create' });
  }, []);

  const openEditExamModal = useCallback((exam: Exam) => {
    setExamModal({ mode: 'edit', exam });
  }, []);

  const closeExamModal = useCallback(() => {
    setExamModal(null);
  }, []);

  // Block CRUD
  const saveBlock = useCallback(
    (
      input: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): ScheduleBlock => {
      const nowIso = new Date().toISOString();
      let savedBlock!: ScheduleBlock;

      commitData((prev) => {
        if (existingId) {
          const updated = prev.blocks.map((b) => {
            if (b.id !== existingId) return b;
            savedBlock = {
              ...b,
              ...input,
              id: b.id,
              createdAt: b.createdAt,
              updatedAt: nowIso,
            };
            return savedBlock;
          });
          return { ...prev, blocks: updated };
        }
        savedBlock = {
          ...input,
          id: generateId('blk'),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...prev, blocks: [...prev.blocks, savedBlock] };
      });

      pushToast({
        type: 'success',
        title: existingId ? 'Schedule block updated' : 'Schedule block added',
        description: `${input.title} (${input.date})`,
      });

      return savedBlock;
    },
    [commitData, pushToast]
  );

  const deleteBlock = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        blocks: prev.blocks.filter((b) => b.id !== id),
      }));
      pushToast({ type: 'info', title: 'Schedule block deleted' });
    },
    [commitData, pushToast]
  );

  const duplicateBlock = useCallback(
    (block: ScheduleBlock) => {
      const nowIso = new Date().toISOString();
      const copy: ScheduleBlock = {
        ...block,
        id: generateId('blk'),
        title: `${block.title} (Copy)`,
        completed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitData((prev) => ({ ...prev, blocks: [...prev.blocks, copy] }));
      pushToast({
        type: 'success',
        title: 'Block duplicated',
        description: `Created "${copy.title}" on ${copy.date}`,
      });
    },
    [commitData, pushToast]
  );

  const toggleBlockComplete = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      commitData((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id ? { ...b, completed: !b.completed, updatedAt: nowIso } : b
        ),
      }));
    },
    [commitData]
  );

  const importBlocks = useCallback(
    (
      newBlocks: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>[],
      replaceDateRange?: { start: string; end: string } | null
    ): number => {
      const nowIso = new Date().toISOString();
      const created: ScheduleBlock[] = newBlocks.map((b) => ({
        ...b,
        id: generateId('blk'),
        createdAt: nowIso,
        updatedAt: nowIso,
      }));

      commitData((prev) => {
        const remaining = replaceDateRange
          ? prev.blocks.filter(
              (b) => b.date < replaceDateRange.start || b.date > replaceDateRange.end
            )
          : prev.blocks;
        return {
          ...prev,
          blocks: [...remaining, ...created],
        };
      });

      pushToast({
        type: 'success',
        title: `Uploaded ${created.length} schedule ${created.length === 1 ? 'block' : 'blocks'}`,
        description: replaceDateRange
          ? `Replaced existing blocks from ${replaceDateRange.start} to ${replaceDateRange.end}.`
          : 'Added to your schedule.',
      });

      return created.length;
    },
    [commitData, pushToast]
  );

  // Exam CRUD
  const saveExam = useCallback(
    (input: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string): Exam => {
      const nowIso = new Date().toISOString();
      let savedExam!: Exam;

      commitData((prev) => {
        if (existingId) {
          const updated = prev.exams.map((e) => {
            if (e.id !== existingId) return e;
            savedExam = {
              ...e,
              ...input,
              id: e.id,
              createdAt: e.createdAt,
              updatedAt: nowIso,
            };
            return savedExam;
          });
          return { ...prev, exams: updated };
        }
        savedExam = {
          ...input,
          id: generateId('exam'),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...prev, exams: [...prev.exams, savedExam] };
      });

      pushToast({
        type: 'success',
        title: existingId ? 'Exam updated' : 'Exam added',
        description: `${input.name} (${input.date})`,
      });

      return savedExam;
    },
    [commitData, pushToast]
  );

  const deleteExam = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        exams: prev.exams.filter((e) => e.id !== id),
        blocks: prev.blocks.map((b) => (b.examId === id ? { ...b, examId: undefined } : b)),
      }));
      pushToast({ type: 'info', title: 'Exam deleted' });
    },
    [commitData, pushToast]
  );

  // Settings & backups
  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      commitData((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        return { ...prev, settings: nextSettings };
      });
      setTimer((prev) => {
        if (prev.status !== 'idle') return prev;
        const merged = { ...data.settings, ...patch };
        const secs = getDurationForMode(prev.mode, merged);
        return { ...prev, plannedSeconds: secs, remainingSeconds: secs };
      });
    },
    [commitData, data.settings]
  );

  const setSubjectConfidence = useCallback(
    (subject: string, level: number) => {
      commitData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          subjectConfidence: {
            ...prev.settings.subjectConfidence,
            [subject]: level,
          },
        },
      }));
    },
    [commitData]
  );

  // Dashboard Customization
  const addCustomWidget = useCallback(
    (widget: Omit<CustomDashboardWidget, 'id'>): CustomDashboardWidget => {
      const created: CustomDashboardWidget = {
        ...widget,
        id: generateId('wdg'),
      };
      commitData((prev) => {
        const currentLayout = prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT;
        const currentWidgets = prev.settings.customWidgets || [];
        return {
          ...prev,
          settings: {
            ...prev.settings,
            customWidgets: [...currentWidgets, created],
            dashboardLayout: [
              ...currentLayout,
              {
                id: created.id,
                kind: 'custom',
                visible: true,
                size: created.span === 'full' ? 'full' : 'medium',
                height: 'standard',
              },
            ],
          },
        };
      });
      pushToast({ type: 'success', title: 'Widget added to dashboard' });
      return created;
    },
    [commitData, pushToast]
  );

  const updateCustomWidget = useCallback(
    (id: string, patch: Partial<CustomDashboardWidget>) => {
      commitData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          customWidgets: (prev.settings.customWidgets || []).map((w) =>
            w.id === id ? { ...w, ...patch } : w
          ),
        },
      }));
    },
    [commitData]
  );

  const removeCustomWidget = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          customWidgets: (prev.settings.customWidgets || []).filter((w) => w.id !== id),
          dashboardLayout: (prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT).filter(
            (item) => item.id !== id
          ),
        },
      }));
      pushToast({ type: 'info', title: 'Widget removed' });
    },
    [commitData, pushToast]
  );

  const moveDashboardItem = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commitData((prev) => {
        const layout = [...(prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT)];
        const idx = layout.findIndex((item) => item.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= layout.length) return prev;
        const [item] = layout.splice(idx, 1);
        layout.splice(targetIdx, 0, item);
        return {
          ...prev,
          settings: {
            ...prev.settings,
            dashboardLayout: layout,
          },
        };
      });
    },
    [commitData]
  );

  const reorderDashboardItems = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      commitData((prev) => {
        const layout = [...(prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT)];
        const fromIdx = layout.findIndex((item) => item.id === sourceId);
        const toIdx = layout.findIndex((item) => item.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const [moved] = layout.splice(fromIdx, 1);
        layout.splice(toIdx, 0, moved);
        return {
          ...prev,
          settings: {
            ...prev.settings,
            dashboardLayout: layout,
          },
        };
      });
    },
    [commitData]
  );

  const updateDashboardItemLayout = useCallback(
    (
      id: string,
      patch: Partial<Pick<DashboardLayoutItem, 'size' | 'height' | 'visible'>>
    ) => {
      commitData((prev) => {
        const layout = (prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT).map(
          (item) => (item.id === id ? { ...item, ...patch } : item)
        );
        return {
          ...prev,
          settings: {
            ...prev.settings,
            dashboardLayout: layout,
          },
        };
      });
    },
    [commitData]
  );

  const toggleDashboardItemVisibility = useCallback(
    (id: string) => {
      commitData((prev) => {
        const layout = (prev.settings.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT).map(
          (item) => (item.id === id ? { ...item, visible: !item.visible } : item)
        );
        return {
          ...prev,
          settings: {
            ...prev.settings,
            dashboardLayout: layout,
          },
        };
      });
    },
    [commitData]
  );

  const resetDashboardLayout = useCallback(() => {
    commitData((prev) => {
      const customLayoutItems: DashboardLayoutItem[] = (
        prev.settings.customWidgets || []
      ).map((w) => ({
        id: w.id,
        kind: 'custom',
        visible: true,
        size: w.span === 'full' ? 'full' : 'medium',
        height: 'standard',
      }));
      return {
        ...prev,
        settings: {
          ...prev.settings,
          dashboardTitleOverride: '',
          dashboardSubtitleNote: '',
          dashboardLayout: [
            ...DEFAULT_DASHBOARD_LAYOUT.map((d) => ({ ...d })),
            ...customLayoutItems,
          ],
        },
      };
    });
    pushToast({ type: 'info', title: 'Dashboard layout reset' });
  }, [commitData, pushToast]);

  const loadSampleData = useCallback(() => {
    const sample = createSampleExamWeekData();
    commitData((prev) => ({
      ...sample,
      settings: {
        ...sample.settings,
        userName: prev.settings.userName,
        sidebarCollapsed: prev.settings.sidebarCollapsed,
        weekStartsOn: prev.settings.weekStartsOn,
        clockFormat: prev.settings.clockFormat,
        dashboardTitleOverride: prev.settings.dashboardTitleOverride,
        dashboardSubtitleNote: prev.settings.dashboardSubtitleNote,
        dashboardLayout: prev.settings.dashboardLayout,
        customWidgets: prev.settings.customWidgets,
      },
    }));
    setSelectedDate(getTodayDateString());
    pushToast({
      type: 'success',
      title: 'Sample exam week loaded',
      description: 'Explore today’s timeline, upcoming exams, calendar, and progress.',
    });
  }, [commitData, pushToast]);

  const restoreData = useCallback(
    (incoming: StudyAppData, mode: 'merge' | 'replace') => {
      commitData((prev) => {
        if (mode === 'replace') {
          return incoming;
        }
        return mergeAppData(prev, incoming);
      });
      pushToast({
        type: 'success',
        title: mode === 'replace' ? 'Backup restored' : 'Backup merged',
        description:
          mode === 'replace'
            ? `Loaded ${incoming.blocks.length} blocks and ${incoming.exams.length} exams.`
            : 'Merged incoming blocks, exams, and focus records by ID.',
      });
    },
    [commitData, pushToast]
  );

  const clearAllData = useCallback(() => {
    const empty = createEmptyAppData();
    commitData(() => empty);
    setTimer({
      mode: 'focus',
      status: 'idle',
      plannedSeconds: empty.settings.focusDurationMinutes * 60,
      remainingSeconds: empty.settings.focusDurationMinutes * 60,
      startedAt: null,
      targetEndTimestamp: null,
      subject: '',
      blockId: '',
      completedFocusCount: 0,
    });
    pushToast({
      type: 'info',
      title: 'All application data cleared',
      description: 'Workspace reset to an empty state.',
    });
  }, [commitData, pushToast]);

  const value: StudyContextValue = {
    data,
    storageError,
    activeSection,
    setActiveSection,
    scheduleTab,
    setScheduleTab,
    selectedDate,
    setSelectedDate,
    nowMs,
    navigateToImport,
    navigateToCalendar,
    toasts,
    pushToast,
    dismissToast,
    confirmState,
    requestConfirm,
    closeConfirm,
    blockModal,
    openCreateBlockModal,
    openEditBlockModal,
    closeBlockModal,
    examModal,
    openCreateExamModal,
    openEditExamModal,
    closeExamModal,
    saveBlock,
    deleteBlock,
    duplicateBlock,
    toggleBlockComplete,
    importBlocks,
    saveExam,
    deleteExam,
    updateSettings,
    setSubjectConfidence,
    loadSampleData,
    restoreData,
    clearAllData,
    addCustomWidget,
    updateCustomWidget,
    removeCustomWidget,
    moveDashboardItem,
    reorderDashboardItems,
    updateDashboardItemLayout,
    toggleDashboardItemVisibility,
    resetDashboardLayout,
    timer,
    setTimerMode,
    setTimerContext,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    skipTimerSession,
    deleteFocusSession,
    requestNotificationPermission,
  };

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
};

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used within StudyProvider');
  return ctx;
}
