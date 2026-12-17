import {
  ACTIVITY_META,
  ActivityType,
  BackupInspection,
  BackupPayload,
  ChartDataPoint,
  ChartDataSource,
  ChartWidgetStyle,
  CustomDashboardWidget,
  DashboardItemHeight,
  DashboardItemSize,
  DashboardLayoutItem,
  Exam,
  FocusSession,
  ScheduleBlock,
  StudyAppData,
  UserSettings,
} from '../types/study';
import { addDays, generateId, getTodayDateString, isValidDateString, isValidTimeString } from './dateUtils';

export const STORAGE_KEY = 'study_hq_exam_mode_v1';
export const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutItem[] = [
  { id: 'next_exam', kind: 'builtin', visible: true, size: 'wide', height: 'standard' },
  { id: 'day_progress', kind: 'builtin', visible: true, size: 'small', height: 'standard' },
  { id: 'quick_actions', kind: 'builtin', visible: true, size: 'full', height: 'standard' },
  { id: 'timeline', kind: 'builtin', visible: true, size: 'full', height: 'standard' },
];

export const DEFAULT_SETTINGS: UserSettings = {
  userName: '',
  sidebarCollapsed: false,
  weekStartsOn: 0, // Default to Sunday as first day of week
  clockFormat: '12h',
  focusDurationMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  browserNotificationsEnabled: false,
  subjectConfidence: {},
  dashboardTitleOverride: '',
  dashboardSubtitleNote: '',
  dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
  customWidgets: [],
};

export function createEmptyAppData(): StudyAppData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    blocks: [],
    exams: [],
    focusSessions: [],
    settings: {
      ...DEFAULT_SETTINGS,
      dashboardLayout: DEFAULT_DASHBOARD_LAYOUT.map((item) => ({ ...item })),
      customWidgets: [],
    },
  };
}

function isValidActivityType(val: unknown): val is ActivityType {
  return typeof val === 'string' && val in ACTIVITY_META;
}

function sanitizeBlock(raw: unknown): ScheduleBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    typeof r.title !== 'string' ||
    !r.title.trim() ||
    typeof r.date !== 'string' ||
    !isValidDateString(r.date) ||
    typeof r.startTime !== 'string' ||
    !isValidTimeString(r.startTime) ||
    typeof r.endTime !== 'string' ||
    !isValidTimeString(r.endTime)
  ) {
    return null;
  }

  return {
    id: r.id,
    title: r.title.trim(),
    subject: typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim() : 'General',
    date: r.date,
    startTime: r.startTime,
    endTime: r.endTime,
    crossesMidnight: Boolean(r.crossesMidnight),
    activityType: isValidActivityType(r.activityType) ? r.activityType : 'study',
    lectureTopic: typeof r.lectureTopic === 'string' && r.lectureTopic.trim() ? r.lectureTopic.trim() : undefined,
    notes: typeof r.notes === 'string' && r.notes.trim() ? r.notes : undefined,
    completed: Boolean(r.completed),
    examId: typeof r.examId === 'string' && r.examId.trim() ? r.examId : undefined,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
  };
}

function sanitizeExam(raw: unknown): Exam | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    typeof r.name !== 'string' ||
    !r.name.trim() ||
    typeof r.date !== 'string' ||
    !isValidDateString(r.date)
  ) {
    return null;
  }

  const numOrUndef = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;

  return {
    id: r.id,
    name: r.name.trim(),
    subject: typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim() : 'General',
    date: r.date,
    startTime: typeof r.startTime === 'string' && isValidTimeString(r.startTime) ? r.startTime : undefined,
    endTime: typeof r.endTime === 'string' && isValidTimeString(r.endTime) ? r.endTime : undefined,
    location: typeof r.location === 'string' && r.location.trim() ? r.location.trim() : undefined,
    passingMark: numOrUndef(r.passingMark),
    maxMark: numOrUndef(r.maxMark),
    targetMark: numOrUndef(r.targetMark),
    notes: typeof r.notes === 'string' && r.notes.trim() ? r.notes : undefined,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
  };
}

function sanitizeFocusSession(raw: unknown): FocusSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    (r.mode !== 'focus' && r.mode !== 'short_break' && r.mode !== 'long_break') ||
    typeof r.plannedMinutes !== 'number' ||
    typeof r.actualMinutes !== 'number' ||
    typeof r.startedAt !== 'string' ||
    typeof r.completedAt !== 'string'
  ) {
    return null;
  }

  return {
    id: r.id,
    mode: r.mode,
    plannedMinutes: Math.max(1, Math.round(r.plannedMinutes)),
    actualMinutes: Math.max(0, Math.round(r.actualMinutes)),
    startedAt: r.startedAt,
    completedAt: r.completedAt,
    subject: typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim() : undefined,
    blockId: typeof r.blockId === 'string' && r.blockId.trim() ? r.blockId : undefined,
  };
}

function sanitizeCustomWidget(raw: unknown): CustomDashboardWidget | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    (r.type !== 'photo' && r.type !== 'note' && r.type !== 'counter' && r.type !== 'chart') ||
    typeof r.title !== 'string'
  ) {
    return null;
  }

  const validChartStyles: ChartWidgetStyle[] = ['line', 'bar', 'pie'];
  const validSources: ChartDataSource[] = [
    'weekly_hours',
    'subject_hours',
    'activity_breakdown',
    'completion_status',
    'custom',
  ];

  const chartCustomData: ChartDataPoint[] | undefined = Array.isArray(r.chartCustomData)
    ? r.chartCustomData
        .map((pt): ChartDataPoint | null => {
          if (!pt || typeof pt !== 'object') return null;
          const p = pt as Record<string, unknown>;
          if (typeof p.label !== 'string' || typeof p.value !== 'number' || !Number.isFinite(p.value)) {
            return null;
          }
          return {
            id: typeof p.id === 'string' && p.id.trim() ? p.id : generateId('pt'),
            label: p.label.slice(0, 40),
            value: Math.max(0, p.value),
            color: typeof p.color === 'string' ? p.color : undefined,
          };
        })
        .filter((pt): pt is ChartDataPoint => pt !== null)
    : undefined;

  return {
    id: r.id,
    type: r.type,
    title: r.title.slice(0, 80),
    span: r.span === 'full' ? 'full' : 'half',
    imageUrl: typeof r.imageUrl === 'string' ? r.imageUrl : undefined,
    caption: typeof r.caption === 'string' ? r.caption.slice(0, 240) : undefined,
    imageFit: r.imageFit === 'contain' ? 'contain' : 'cover',
    noteText: typeof r.noteText === 'string' ? r.noteText : undefined,
    currentValue: typeof r.currentValue === 'number' && Number.isFinite(r.currentValue) ? r.currentValue : 0,
    targetValue: typeof r.targetValue === 'number' && Number.isFinite(r.targetValue) ? r.targetValue : 10,
    unitLabel: typeof r.unitLabel === 'string' ? r.unitLabel.slice(0, 32) : undefined,
    chartStyle: validChartStyles.includes(r.chartStyle as ChartWidgetStyle)
      ? (r.chartStyle as ChartWidgetStyle)
      : 'bar',
    chartDataSource: validSources.includes(r.chartDataSource as ChartDataSource)
      ? (r.chartDataSource as ChartDataSource)
      : 'weekly_hours',
    chartCustomData,
    chartUnit: typeof r.chartUnit === 'string' ? r.chartUnit.slice(0, 24) : undefined,
  };
}

function sanitizeSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SETTINGS,
      dashboardLayout: DEFAULT_DASHBOARD_LAYOUT.map((i) => ({ ...i })),
      customWidgets: [],
    };
  }
  const r = raw as Record<string, unknown>;
  const clampMins = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.min(max, Math.max(min, Math.round(val)))
      : fallback;

  const subjectConfidence: Record<string, number> = {};
  if (r.subjectConfidence && typeof r.subjectConfidence === 'object') {
    for (const [k, v] of Object.entries(r.subjectConfidence as Record<string, unknown>)) {
      if (typeof v === 'number' && v >= 1 && v <= 5) {
        subjectConfidence[k] = Math.round(v);
      }
    }
  }

  const customWidgets = Array.isArray(r.customWidgets)
    ? r.customWidgets.map(sanitizeCustomWidget).filter((w): w is CustomDashboardWidget => w !== null)
    : [];

  const validSizes: DashboardItemSize[] = ['small', 'medium', 'wide', 'full'];
  const validHeights: DashboardItemHeight[] = ['compact', 'standard', 'tall'];

  const getDefaultSizeForId = (id: string): DashboardItemSize => {
    const def = DEFAULT_DASHBOARD_LAYOUT.find((d) => d.id === id);
    if (def?.size) return def.size;
    const cw = customWidgets.find((w) => w.id === id);
    if (cw) return cw.span === 'full' ? 'full' : 'medium';
    return 'medium';
  };

  let dashboardLayout: DashboardLayoutItem[] = DEFAULT_DASHBOARD_LAYOUT.map((i) => ({ ...i }));
  if (Array.isArray(r.dashboardLayout)) {
    const expanded: DashboardLayoutItem[] = [];
    for (const rawItem of r.dashboardLayout) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      if (typeof item.id !== 'string' || typeof item.visible !== 'boolean') continue;
      if (item.kind !== 'builtin' && item.kind !== 'custom') continue;

      if (item.id === 'hero_row') {
        expanded.push(
          { id: 'next_exam', kind: 'builtin', visible: item.visible, size: 'wide', height: 'standard' },
          { id: 'day_progress', kind: 'builtin', visible: item.visible, size: 'small', height: 'standard' }
        );
        continue;
      }

      const size = validSizes.includes(item.size as DashboardItemSize)
        ? (item.size as DashboardItemSize)
        : getDefaultSizeForId(item.id);
      const height = validHeights.includes(item.height as DashboardItemHeight)
        ? (item.height as DashboardItemHeight)
        : 'standard';

      if (!expanded.some((e) => e.id === item.id)) {
        expanded.push({
          id: item.id,
          kind: item.kind,
          visible: item.visible,
          size,
          height,
        });
      }
    }

    if (expanded.length > 0) {
      dashboardLayout = expanded;
      for (const def of DEFAULT_DASHBOARD_LAYOUT) {
        if (!dashboardLayout.some((d) => d.id === def.id)) {
          dashboardLayout.push({ ...def });
        }
      }
      for (const cw of customWidgets) {
        if (!dashboardLayout.some((d) => d.id === cw.id)) {
          dashboardLayout.push({
            id: cw.id,
            kind: 'custom',
            visible: true,
            size: cw.span === 'full' ? 'full' : 'medium',
            height: 'standard',
          });
        }
      }
    }
  } else if (customWidgets.length > 0) {
    for (const cw of customWidgets) {
      dashboardLayout.push({
        id: cw.id,
        kind: 'custom',
        visible: true,
        size: cw.span === 'full' ? 'full' : 'medium',
        height: 'standard',
      });
    }
  }

  return {
    userName: typeof r.userName === 'string' ? r.userName.slice(0, 60) : DEFAULT_SETTINGS.userName,
    sidebarCollapsed: typeof r.sidebarCollapsed === 'boolean' ? r.sidebarCollapsed : DEFAULT_SETTINGS.sidebarCollapsed,
    weekStartsOn: r.weekStartsOn === 1 ? 1 : 0,
    clockFormat: r.clockFormat === '24h' ? '24h' : '12h',
    focusDurationMinutes: clampMins(r.focusDurationMinutes, DEFAULT_SETTINGS.focusDurationMinutes, 1, 180),
    shortBreakMinutes: clampMins(r.shortBreakMinutes, DEFAULT_SETTINGS.shortBreakMinutes, 1, 60),
    longBreakMinutes: clampMins(r.longBreakMinutes, DEFAULT_SETTINGS.longBreakMinutes, 1, 90),
    browserNotificationsEnabled:
      typeof r.browserNotificationsEnabled === 'boolean'
        ? r.browserNotificationsEnabled
        : DEFAULT_SETTINGS.browserNotificationsEnabled,
    subjectConfidence,
    dashboardTitleOverride:
      typeof r.dashboardTitleOverride === 'string' ? r.dashboardTitleOverride.slice(0, 80) : '',
    dashboardSubtitleNote:
      typeof r.dashboardSubtitleNote === 'string' ? r.dashboardSubtitleNote.slice(0, 140) : '',
    dashboardLayout,
    customWidgets,
  };
}

export function validateAppDataPayload(raw: unknown): {
  valid: boolean;
  data?: StudyAppData;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup must be a valid JSON object.' };
  }
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.blocks) || !Array.isArray(r.exams)) {
    return { valid: false, error: 'Missing required "blocks" or "exams" arrays in data.' };
  }

  const blocks = r.blocks.map(sanitizeBlock).filter((b): b is ScheduleBlock => b !== null);
  const exams = r.exams.map(sanitizeExam).filter((e): e is Exam => e !== null);
  const focusSessions = Array.isArray(r.focusSessions)
    ? r.focusSessions.map(sanitizeFocusSession).filter((s): s is FocusSession => s !== null)
    : [];

  return {
    valid: true,
    data: {
      schemaVersion: typeof r.schemaVersion === 'number' ? r.schemaVersion : CURRENT_SCHEMA_VERSION,
      blocks,
      exams,
      focusSessions,
      settings: sanitizeSettings(r.settings),
    },
  };
}

export function loadStoredAppData(): {
  data: StudyAppData;
  error?: string;
} {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { data: createEmptyAppData() };
    }
    const parsed = JSON.parse(raw);
    const validated = validateAppDataPayload(parsed);
    if (!validated.valid || !validated.data) {
      return {
        data: createEmptyAppData(),
        error: 'Stored browser data was malformed and could not be loaded cleanly.',
      };
    }
    return { data: validated.data };
  } catch {
    return {
      data: createEmptyAppData(),
      error: 'Unable to access browser localStorage. Changes may not persist after closing.',
    };
  }
}

export function saveStoredAppData(data: StudyAppData): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage quota exceeded. Export a backup or remove large images to free space.'
        : 'Failed to save changes to browser localStorage.',
    };
  }
}

export function createBackupJson(data: StudyAppData): { filename: string; content: string } {
  const today = getTodayDateString();
  const payload: BackupPayload = {
    appName: 'DUSTY PLANNER',
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return {
    filename: `dusty-planner-backup-${today}.json`,
    content: JSON.stringify(payload, null, 2),
  };
}

export function inspectBackupJson(jsonText: string, current: StudyAppData): BackupInspection {
  try {
    const raw = JSON.parse(jsonText);
    const validated = validateAppDataPayload(raw);
    if (!validated.valid || !validated.data) {
      return {
        valid: false,
        error: validated.error || 'Backup format is invalid.',
        counts: { blocks: 0, exams: 0, focusSessions: 0 },
        conflicts: { matchingBlockIds: 0, matchingExamIds: 0, matchingSessionIds: 0 },
      };
    }

    const payload = validated.data;
    const currentBlockIds = new Set(current.blocks.map((b) => b.id));
    const currentExamIds = new Set(current.exams.map((e) => e.id));
    const currentSessionIds = new Set(current.focusSessions.map((s) => s.id));

    return {
      valid: true,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : undefined,
      schemaVersion: payload.schemaVersion,
      counts: {
        blocks: payload.blocks.length,
        exams: payload.exams.length,
        focusSessions: payload.focusSessions.length,
      },
      conflicts: {
        matchingBlockIds: payload.blocks.filter((b) => currentBlockIds.has(b.id)).length,
        matchingExamIds: payload.exams.filter((e) => currentExamIds.has(e.id)).length,
        matchingSessionIds: payload.focusSessions.filter((s) => currentSessionIds.has(s.id)).length,
      },
      payload,
    };
  } catch {
    return {
      valid: false,
      error: 'The selected file is not valid JSON.',
      counts: { blocks: 0, exams: 0, focusSessions: 0 },
      conflicts: { matchingBlockIds: 0, matchingExamIds: 0, matchingSessionIds: 0 },
    };
  }
}

export function mergeAppData(current: StudyAppData, incoming: StudyAppData): StudyAppData {
  const blockMap = new Map<string, ScheduleBlock>();
  for (const b of current.blocks) blockMap.set(b.id, b);
  for (const b of incoming.blocks) blockMap.set(b.id, b);

  const examMap = new Map<string, Exam>();
  for (const e of current.exams) examMap.set(e.id, e);
  for (const e of incoming.exams) examMap.set(e.id, e);

  const sessionMap = new Map<string, FocusSession>();
  for (const s of current.focusSessions) sessionMap.set(s.id, s);
  for (const s of incoming.focusSessions) sessionMap.set(s.id, s);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    blocks: Array.from(blockMap.values()),
    exams: Array.from(examMap.values()),
    focusSessions: Array.from(sessionMap.values()),
    settings: {
      ...current.settings,
      subjectConfidence: {
        ...current.settings.subjectConfidence,
        ...incoming.settings.subjectConfidence,
      },
    },
  };
}

export function createSampleExamWeekData(): StudyAppData {
  const today = getTodayDateString();
  const tomorrow = addDays(today, 1);
  const day2 = addDays(today, 2);
  const day3 = addDays(today, 3);
  const day4 = addDays(today, 4);
  const nowIso = new Date().toISOString();

  const exam1Id = generateId('exam');
  const exam2Id = generateId('exam');

  const exams: Exam[] = [
    {
      id: exam1Id,
      name: 'Algorithms & Data Structures Final',
      subject: 'Computer Science',
      date: day2,
      startTime: '09:00',
      endTime: '11:30',
      location: 'Engineering Hall 204',
      passingMark: 50,
      maxMark: 100,
      targetMark: 82,
      notes: 'Focus on dynamic programming, graph shortest paths, and amortized complexity proofs.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: exam2Id,
      name: 'Linear Algebra II Midterm',
      subject: 'Mathematics',
      date: day4,
      startTime: '14:00',
      endTime: '16:00',
      location: 'Science Pavilion Room 112',
      passingMark: 45,
      maxMark: 80,
      targetMark: 68,
      notes: 'Eigenvalues, diagonalization, orthogonal projections, and SVD.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const blocks: ScheduleBlock[] = [
    {
      id: generateId('blk'),
      title: 'Breakfast & Morning Review',
      subject: 'Nutrition',
      date: today,
      startTime: '08:00',
      endTime: '08:45',
      crossesMidnight: false,
      activityType: 'meal',
      completed: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Dynamic Programming Problem Set',
      subject: 'Computer Science',
      date: today,
      startTime: '09:00',
      endTime: '11:00',
      crossesMidnight: false,
      activityType: 'study',
      lectureTopic: 'Lecture 9 — Memoization & Tabulation',
      notes: 'Complete knapsack, edit distance, and matrix chain multiplication exercises.',
      completed: true,
      examId: exam1Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Lunch & Walk Outside',
      subject: 'Nutrition',
      date: today,
      startTime: '12:00',
      endTime: '13:00',
      crossesMidnight: false,
      activityType: 'meal',
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Eigenvalues & Spectral Theorem',
      subject: 'Mathematics',
      date: today,
      startTime: '14:00',
      endTime: '16:00',
      crossesMidnight: false,
      activityType: 'revision',
      lectureTopic: 'Lecture 6 — Orthogonal Diagonalization',
      notes: 'Work through 5 proof problems without notes.',
      completed: false,
      examId: exam2Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Afternoon Break',
      subject: 'Rest',
      date: today,
      startTime: '16:00',
      endTime: '16:30',
      crossesMidnight: false,
      activityType: 'break',
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Timed Past Paper #1',
      subject: 'Computer Science',
      date: today,
      startTime: '18:30',
      endTime: '20:30',
      crossesMidnight: false,
      activityType: 'practice_exam',
      lectureTopic: 'Full Syllabus Mock',
      notes: 'Simulate exam conditions; mark weak topics afterward.',
      completed: false,
      examId: exam1Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Night Sleep',
      subject: 'Recovery',
      date: today,
      startTime: '23:00',
      endTime: '07:00',
      crossesMidnight: true,
      activityType: 'sleep',
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Graph Algorithms & Dijkstra Proofs',
      subject: 'Computer Science',
      date: tomorrow,
      startTime: '09:30',
      endTime: '11:30',
      crossesMidnight: false,
      activityType: 'revision',
      lectureTopic: 'Lecture 11 — Shortest Paths',
      completed: false,
      examId: exam1Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'SVD & Least Squares Practice',
      subject: 'Mathematics',
      date: tomorrow,
      startTime: '14:00',
      endTime: '16:00',
      crossesMidnight: false,
      activityType: 'study',
      lectureTopic: 'Lecture 8 — Singular Value Decomposition',
      completed: false,
      examId: exam2Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Algorithms & Data Structures Final',
      subject: 'Computer Science',
      date: day2,
      startTime: '09:00',
      endTime: '11:30',
      crossesMidnight: false,
      activityType: 'exam',
      notes: 'Engineering Hall 204 — bring student ID and non-programmable calculator.',
      completed: false,
      examId: exam1Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Linear Algebra Timed Mock Exam',
      subject: 'Mathematics',
      date: day3,
      startTime: '10:00',
      endTime: '12:00',
      crossesMidnight: false,
      activityType: 'practice_exam',
      completed: false,
      examId: exam2Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId('blk'),
      title: 'Linear Algebra II Midterm',
      subject: 'Mathematics',
      date: day4,
      startTime: '14:00',
      endTime: '16:00',
      crossesMidnight: false,
      activityType: 'exam',
      notes: 'Science Pavilion Room 112',
      completed: false,
      examId: exam2Id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const focusSessions: FocusSession[] = [
    {
      id: generateId('foc'),
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      startedAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
      completedAt: new Date(Date.now() - 3600_000 * 3 + 25 * 60_000).toISOString(),
      subject: 'Computer Science',
      blockId: blocks[1].id,
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    blocks,
    exams,
    focusSessions,
    settings: {
      ...DEFAULT_SETTINGS,
      dashboardLayout: DEFAULT_DASHBOARD_LAYOUT.map((i) => ({ ...i })),
      customWidgets: [],
      subjectConfidence: {
        'Computer Science': 4,
        Mathematics: 3,
      },
    },
  };
}
