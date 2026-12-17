export type NavSection =
  | 'dashboard'
  | 'schedule'
  | 'calendar'
  | 'exams'
  | 'timer'
  | 'progress'
  | 'settings';

export type ActivityType =
  | 'study'
  | 'exam'
  | 'revision'
  | 'practice_exam'
  | 'meal'
  | 'break'
  | 'sleep'
  | 'personal'
  | 'other';

export const STUDY_ACTIVITY_TYPES: ActivityType[] = [
  'study',
  'exam',
  'revision',
  'practice_exam',
];

export interface ActivityMeta {
  type: ActivityType;
  label: string;
  shortLabel: string;
  isStudy: boolean;
  accentHex: string;
  surfaceClass: string;
  textClass: string;
  borderClass: string;
  dotClass: string;
}

export const ACTIVITY_META: Record<ActivityType, ActivityMeta> = {
  study: {
    type: 'study',
    label: 'Study',
    shortLabel: 'Study',
    isStudy: true,
    accentHex: '#FED7B8',
    surfaceClass: 'bg-[#FED7B8]/16',
    textClass: 'text-[#FED7B8]',
    borderClass: 'border-[#FED7B8]/40',
    dotClass: 'bg-[#FED7B8]',
  },
  revision: {
    type: 'revision',
    label: 'Revision',
    shortLabel: 'Revision',
    isStudy: true,
    accentHex: '#E5B999',
    surfaceClass: 'bg-[#E5B999]/15',
    textClass: 'text-[#E5B999]',
    borderClass: 'border-[#E5B999]/35',
    dotClass: 'bg-[#E5B999]',
  },
  practice_exam: {
    type: 'practice_exam',
    label: 'Practice Exam',
    shortLabel: 'Practice',
    isStudy: true,
    accentHex: '#D19A72',
    surfaceClass: 'bg-[#D19A72]/18',
    textClass: 'text-[#E6B896]',
    borderClass: 'border-[#D19A72]/40',
    dotClass: 'bg-[#D19A72]',
  },
  exam: {
    type: 'exam',
    label: 'Exam',
    shortLabel: 'Exam',
    isStudy: true,
    accentHex: '#F29B9F',
    surfaceClass: 'bg-[#E07A80]/20',
    textClass: 'text-[#F7B2B6]',
    borderClass: 'border-[#F29B9F]/45',
    dotClass: 'bg-[#F29B9F]',
  },
  meal: {
    type: 'meal',
    label: 'Meal',
    shortLabel: 'Meal',
    isStudy: false,
    accentHex: '#A7B89C',
    surfaceClass: 'bg-[#A7B89C]/15',
    textClass: 'text-[#C2D1B8]',
    borderClass: 'border-[#A7B89C]/35',
    dotClass: 'bg-[#A7B89C]',
  },
  break: {
    type: 'break',
    label: 'Break',
    shortLabel: 'Break',
    isStudy: false,
    accentHex: '#C79B98',
    surfaceClass: 'bg-[#9E6B68]/22',
    textClass: 'text-[#DEC0BE]',
    borderClass: 'border-[#9E6B68]/45',
    dotClass: 'bg-[#C79B98]',
  },
  sleep: {
    type: 'sleep',
    label: 'Sleep',
    shortLabel: 'Sleep',
    isStudy: false,
    accentHex: '#B696A8',
    surfaceClass: 'bg-[#B696A8]/18',
    textClass: 'text-[#D6BCCB]',
    borderClass: 'border-[#B696A8]/38',
    dotClass: 'bg-[#B696A8]',
  },
  personal: {
    type: 'personal',
    label: 'Personal',
    shortLabel: 'Personal',
    isStudy: false,
    accentHex: '#D8C3B0',
    surfaceClass: 'bg-[#D8C3B0]/14',
    textClass: 'text-[#E5D4C5]',
    borderClass: 'border-[#D8C3B0]/35',
    dotClass: 'bg-[#D8C3B0]',
  },
  other: {
    type: 'other',
    label: 'Other',
    shortLabel: 'Other',
    isStudy: false,
    accentHex: '#9E6B68',
    surfaceClass: 'bg-[#9E6B68]/18',
    textClass: 'text-[#D4B2AF]',
    borderClass: 'border-[#9E6B68]/35',
    dotClass: 'bg-[#9E6B68]',
  },
};

export interface ScheduleBlock {
  id: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD local date
  startTime: string; // HH:mm 24h
  endTime: string; // HH:mm 24h
  crossesMidnight: boolean;
  activityType: ActivityType;
  lectureTopic?: string;
  notes?: string;
  completed: boolean;
  examId?: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface Exam {
  id: string;
  name: string;
  subject: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm optional (Time TBA if omitted)
  endTime?: string; // HH:mm optional
  location?: string;
  passingMark?: number;
  maxMark?: number;
  targetMark?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type FocusMode = 'focus' | 'short_break' | 'long_break';

export interface FocusSession {
  id: string;
  mode: FocusMode;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: string; // ISO timestamp
  completedAt: string; // ISO timestamp
  subject?: string;
  blockId?: string;
}

export interface ActiveTimerState {
  mode: FocusMode;
  status: 'idle' | 'running' | 'paused' | 'completed';
  plannedSeconds: number;
  remainingSeconds: number;
  startedAt: string | null;
  targetEndTimestamp: number | null; // epoch ms
  subject: string;
  blockId: string;
  completedFocusCount: number;
}

export type BuiltinDashboardSectionId = 'hero_row' | 'quick_actions' | 'timeline';

export type CustomWidgetType = 'photo' | 'note' | 'counter';

export interface CustomDashboardWidget {
  id: string;
  type: CustomWidgetType;
  title: string;
  span: 'half' | 'full';
  imageUrl?: string;
  caption?: string;
  imageFit?: 'cover' | 'contain';
  noteText?: string;
  currentValue?: number;
  targetValue?: number;
  unitLabel?: string;
}

export interface DashboardLayoutItem {
  id: string;
  kind: 'builtin' | 'custom';
  visible: boolean;
}

export interface UserSettings {
  userName: string;
  sidebarCollapsed: boolean;
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday
  clockFormat: '12h' | '24h';
  focusDurationMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  browserNotificationsEnabled: boolean;
  subjectConfidence: Record<string, number>; // optional self-reported 1..5
  dashboardTitleOverride?: string;
  dashboardSubtitleNote?: string;
  dashboardLayout?: DashboardLayoutItem[];
  customWidgets?: CustomDashboardWidget[];
}

export interface StudyAppData {
  schemaVersion: number;
  blocks: ScheduleBlock[];
  exams: Exam[];
  focusSessions: FocusSession[];
  settings: UserSettings;
}

export interface BackupPayload extends StudyAppData {
  appName: string;
  exportedAt: string;
}

export interface ParsedDraftBlock {
  tempId: string;
  title: string;
  subject: string;
  date: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  activityType: ActivityType;
  lectureTopic?: string;
  notes?: string;
  warnings: string[];
  isDuplicate: boolean;
  overlappingBlockTitles: string[];
  sourceText: string;
}

export interface UnparsedLine {
  id: string;
  lineNumber: number;
  text: string;
  suggestedDate: string;
  reason: string;
}

export interface ParseScheduleResult {
  drafts: ParsedDraftBlock[];
  unparsedLines: UnparsedLine[];
  detectedDates: string[];
}

export interface BackupInspection {
  valid: boolean;
  error?: string;
  exportedAt?: string;
  schemaVersion?: number;
  counts: {
    blocks: number;
    exams: number;
    focusSessions: number;
  };
  conflicts: {
    matchingBlockIds: number;
    matchingExamIds: number;
    matchingSessionIds: number;
  };
  payload?: StudyAppData;
}

export type BlockRuntimeStatus = 'completed' | 'active' | 'overdue' | 'upcoming';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
