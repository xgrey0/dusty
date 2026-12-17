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
    surfaceClass: 'bg-[#7A2D26]',
    textClass: 'text-[#FED7B8]',
    borderClass: 'border-[#FED7B8]/70',
    dotClass: 'bg-[#FED7B8]',
  },
  revision: {
    type: 'revision',
    label: 'Revision',
    shortLabel: 'Revision',
    isStudy: true,
    accentHex: '#FFB987',
    surfaceClass: 'bg-[#8E4325]',
    textClass: 'text-[#FFE0C7]',
    borderClass: 'border-[#FFB987]/70',
    dotClass: 'bg-[#FFB987]',
  },
  practice_exam: {
    type: 'practice_exam',
    label: 'Practice Exam',
    shortLabel: 'Practice',
    isStudy: true,
    accentHex: '#FFD48A',
    surfaceClass: 'bg-[#87531F]',
    textClass: 'text-[#FFE2AD]',
    borderClass: 'border-[#FFD48A]/70',
    dotClass: 'bg-[#FFD48A]',
  },
  exam: {
    type: 'exam',
    label: 'Exam',
    shortLabel: 'Exam',
    isStudy: true,
    accentHex: '#FF94A4',
    surfaceClass: 'bg-[#9B1B30]',
    textClass: 'text-[#FFD6DC]',
    borderClass: 'border-[#FF94A4]/80',
    dotClass: 'bg-[#FF94A4]',
  },
  meal: {
    type: 'meal',
    label: 'Meal',
    shortLabel: 'Meal',
    isStudy: false,
    accentHex: '#9ED19B',
    surfaceClass: 'bg-[#35563B]',
    textClass: 'text-[#D5ECCE]',
    borderClass: 'border-[#9ED19B]/65',
    dotClass: 'bg-[#9ED19B]',
  },
  break: {
    type: 'break',
    label: 'Break',
    shortLabel: 'Break',
    isStudy: false,
    accentHex: '#E8B7CE',
    surfaceClass: 'bg-[#63364C]',
    textClass: 'text-[#F7D7E6]',
    borderClass: 'border-[#E8B7CE]/65',
    dotClass: 'bg-[#E8B7CE]',
  },
  sleep: {
    type: 'sleep',
    label: 'Sleep',
    shortLabel: 'Sleep',
    isStudy: false,
    accentHex: '#C9B3EB',
    surfaceClass: 'bg-[#3C2B54]',
    textClass: 'text-[#E4D7FA]',
    borderClass: 'border-[#C9B3EB]/65',
    dotClass: 'bg-[#C9B3EB]',
  },
  personal: {
    type: 'personal',
    label: 'Personal',
    shortLabel: 'Personal',
    isStudy: false,
    accentHex: '#E6C7B2',
    surfaceClass: 'bg-[#5F4435]',
    textClass: 'text-[#F7E5D8]',
    borderClass: 'border-[#E6C7B2]/65',
    dotClass: 'bg-[#E6C7B2]',
  },
  other: {
    type: 'other',
    label: 'Other',
    shortLabel: 'Other',
    isStudy: false,
    accentHex: '#D1ADA7',
    surfaceClass: 'bg-[#543734]',
    textClass: 'text-[#EDD6D1]',
    borderClass: 'border-[#D1ADA7]/65',
    dotClass: 'bg-[#D1ADA7]',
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

export type BuiltinDashboardSectionId =
  | 'next_exam'
  | 'day_progress'
  | 'quick_actions'
  | 'timeline';

export type DashboardItemSize = 'small' | 'medium' | 'wide' | 'full';
export type DashboardItemHeight = 'compact' | 'standard' | 'tall';

export type CustomWidgetType = 'photo' | 'note' | 'counter' | 'chart';
export type ChartWidgetStyle = 'line' | 'bar' | 'pie';
export type ChartDataSource =
  | 'weekly_hours'
  | 'subject_hours'
  | 'activity_breakdown'
  | 'completion_status'
  | 'custom';

export interface ChartDataPoint {
  id: string;
  label: string;
  value: number;
  color?: string;
}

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
  chartStyle?: ChartWidgetStyle;
  chartDataSource?: ChartDataSource;
  chartCustomData?: ChartDataPoint[];
  chartUnit?: string;
}

export interface DashboardLayoutItem {
  id: string;
  kind: 'builtin' | 'custom';
  visible: boolean;
  size?: DashboardItemSize;
  height?: DashboardItemHeight;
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
