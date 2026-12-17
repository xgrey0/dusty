import {
  ActivityType,
  ParsedDraftBlock,
  ParseScheduleResult,
  ScheduleBlock,
  UnparsedLine,
} from '../types/study';
import {
  addDays,
  blocksOverlap,
  generateId,
  isValidDateString,
  isValidTimeString,
  timeToMinutes,
  toLocalDateString,
} from './dateUtils';

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function parseClockToken(raw: string, fallbackMeridiem?: 'am' | 'pm'): { time: string; meridiem?: 'am' | 'pm'; ambiguous: boolean } | null {
  const cleaned = raw.trim().toLowerCase().replace(/\./g, '');
  const match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const explicitMeridiem = match[3] as 'am' | 'pm' | undefined;

  if (minute < 0 || minute > 59) return null;

  if (explicitMeridiem) {
    if (hour < 1 || hour > 12) return null;
    if (explicitMeridiem === 'am' && hour === 12) hour = 0;
    if (explicitMeridiem === 'pm' && hour !== 12) hour += 12;
    return {
      time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      meridiem: explicitMeridiem,
      ambiguous: false,
    };
  }

  // 24-hour clock if hour >= 13 or hour === 0
  if (hour >= 13 && hour <= 23) {
    return {
      time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      ambiguous: false,
    };
  }
  if (hour === 0) {
    return {
      time: `00:${String(minute).padStart(2, '0')}`,
      ambiguous: false,
    };
  }

  // Hour 1..12 without AM/PM — only inherit if explicit fallbackMeridiem from end time
  if (fallbackMeridiem && hour >= 1 && hour <= 12) {
    let resolvedHour = hour;
    if (fallbackMeridiem === 'am' && hour === 12) resolvedHour = 0;
    if (fallbackMeridiem === 'pm' && hour !== 12) resolvedHour += 12;
    return {
      time: `${String(resolvedHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      meridiem: fallbackMeridiem,
      ambiguous: false,
    };
  }

  // Ambiguous 1..12 without AM/PM and no 24h context
  return {
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    ambiguous: true,
  };
}

function tryParseDateHeading(
  line: string,
  anchorStartDate: string,
  currentDayOffset: number
): { date: string; matched: boolean; nextDayOffset: number; warning?: string } {
  const stripped = line
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/:$/, '')
    .trim();

  if (!stripped || stripped.length > 90) {
    return { date: anchorStartDate, matched: false, nextDayOffset: currentDayOffset };
  }

  // Ignore lines that start with a time range
  if (/^\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*[-–—to]/i.test(stripped)) {
    return { date: anchorStartDate, matched: false, nextDayOffset: currentDayOffset };
  }

  // 1. ISO date YYYY-MM-DD
  const isoMatch = stripped.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && isValidDateString(isoMatch[1])) {
    return { date: isoMatch[1], matched: true, nextDayOffset: currentDayOffset + 1 };
  }

  // 2. Month Name + Day (+ optional Year) e.g. "Monday, December 21, 2026" or "Dec 21"
  const monthRegex = new RegExp(
    `\\b(${Object.keys(MONTH_MAP).join('|')})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
    'i'
  );
  const monthMatch = stripped.match(monthRegex);
  if (monthMatch) {
    const monthIndex = MONTH_MAP[monthMatch[1].toLowerCase()];
    const day = parseInt(monthMatch[2], 10);
    const anchorYear = parseInt(anchorStartDate.slice(0, 4), 10);
    const year = monthMatch[3] ? parseInt(monthMatch[3], 10) : anchorYear;
    const candidate = new Date(year, monthIndex, day);
    if (candidate.getMonth() === monthIndex && candidate.getDate() === day) {
      return {
        date: toLocalDateString(candidate),
        matched: true,
        nextDayOffset: currentDayOffset + 1,
      };
    }
  }

  // 3. Day + Month Name e.g. "21 December 2026" or "21 Dec"
  const dayFirstRegex = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${Object.keys(MONTH_MAP).join('|')})\\.?(?:,?\\s+(\\d{4}))?\\b`,
    'i'
  );
  const dayFirstMatch = stripped.match(dayFirstRegex);
  if (dayFirstMatch) {
    const day = parseInt(dayFirstMatch[1], 10);
    const monthIndex = MONTH_MAP[dayFirstMatch[2].toLowerCase()];
    const anchorYear = parseInt(anchorStartDate.slice(0, 4), 10);
    const year = dayFirstMatch[3] ? parseInt(dayFirstMatch[3], 10) : anchorYear;
    const candidate = new Date(year, monthIndex, day);
    if (candidate.getMonth() === monthIndex && candidate.getDate() === day) {
      return {
        date: toLocalDateString(candidate),
        matched: true,
        nextDayOffset: currentDayOffset + 1,
      };
    }
  }

  // 4. Relative Day N e.g. "Day 1", "Day 2 - Review"
  const dayNumMatch = stripped.match(/^day\s+(\d{1,2})\b/i);
  if (dayNumMatch) {
    const n = Math.max(1, parseInt(dayNumMatch[1], 10));
    return {
      date: addDays(anchorStartDate, n - 1),
      matched: true,
      nextDayOffset: n,
    };
  }

  // 5. Bare weekday name e.g. "Monday" or "Tuesday:"
  const lower = stripped.toLowerCase();
  const weekdayIndex = WEEKDAY_NAMES.findIndex(
    (w) => lower === w || lower.startsWith(`${w} `) || lower.startsWith(`${w},`) || lower.startsWith(`${w} -`) || lower.startsWith(`${w} —`)
  );
  if (weekdayIndex !== -1 && !/\d{1,2}:\d{2}/.test(stripped)) {
    const baseDate = addDays(anchorStartDate, Math.max(0, currentDayOffset));
    const baseDt = new Date(
      parseInt(baseDate.slice(0, 4), 10),
      parseInt(baseDate.slice(5, 7), 10) - 1,
      parseInt(baseDate.slice(8, 10), 10)
    );
    const diff = (weekdayIndex - baseDt.getDay() + 7) % 7;
    const resolved = addDays(baseDate, diff);
    return {
      date: resolved,
      matched: true,
      nextDayOffset: currentDayOffset + 1,
      warning: `Resolved "${stripped}" relative to schedule start date`,
    };
  }

  return { date: anchorStartDate, matched: false, nextDayOffset: currentDayOffset };
}

export function inferActivityType(text: string): ActivityType {
  const lower = text.toLowerCase();
  if (/\b(practice exam|mock exam|mock test|past paper|timed paper|sample exam)\b/.test(lower)) {
    return 'practice_exam';
  }
  if (/\b(exam|final exam|midterm|test day|quiz)\b/.test(lower)) {
    return 'exam';
  }
  if (/\b(revision|revise|review|flashcard|recap|summary|memorize)\b/.test(lower)) {
    return 'revision';
  }
  if (/\b(breakfast|lunch|dinner|supper|meal|eat|coffee break & snack|snack)\b/.test(lower)) {
    return 'meal';
  }
  if (/\b(sleep|bedtime|lights out|bed|rest night|overnight)\b/.test(lower)) {
    return 'sleep';
  }
  if (/\b(break|rest|walk|stretch|decompress|free time|unwind|recharge)\b/.test(lower)) {
    return 'break';
  }
  if (/\b(gym|workout|shower|commute|errand|personal|chores|family)\b/.test(lower)) {
    return 'personal';
  }
  return 'study';
}

function parseTaskContent(rawContent: string, inferredType: ActivityType): {
  title: string;
  subject: string;
  lectureTopic?: string;
  notes?: string;
  warnings: string[];
} {
  let text = rawContent.replace(/\*\*/g, '').trim();
  const warnings: string[] = [];
  let subject = '';
  let lectureTopic: string | undefined;
  let notes: string | undefined;

  // Check bracketed subject e.g. "[Algorithms] Dynamic Programming"
  const bracketMatch = text.match(/^\[([^\]]{2,40})\]\s*(.+)$/);
  if (bracketMatch) {
    subject = bracketMatch[1].trim();
    text = bracketMatch[2].trim();
  }

  // Extract lecture/topic pattern e.g. "(Lecture 4)" or "Lecture 4:" or "Lec 3 -"
  const lectureParen = text.match(/\(([^)]*(?:lecture|lec|topic|chapter|ch\.|unit|module)[^)]*)\)/i);
  if (lectureParen) {
    lectureTopic = lectureParen[1].trim();
    text = text.replace(lectureParen[0], '').replace(/\s{2,}/g, ' ').trim();
  } else {
    const lectureInline = text.match(/\b((?:lecture|lec|chapter|ch\.|unit|module)\s*\d+(?:\s*[-–:]\s*[^|]+)?)/i);
    if (lectureInline) {
      lectureTopic = lectureInline[1].trim();
    }
  }

  // Split by pipe "|" if ChatGPT formatted "Subject | Title | Notes"
  if (text.includes('|')) {
    const parts = text.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      if (!subject) subject = parts[0];
      text = parts[1];
      if (parts.length > 2) notes = parts.slice(2).join(' · ');
    }
  } else if (!subject && text.includes(':')) {
    const colonIdx = text.indexOf(':');
    const left = text.slice(0, colonIdx).trim();
    const right = text.slice(colonIdx + 1).trim();
    // Use left as subject if it looks like a course/subject name (not "Task" or "Note")
    if (left.length >= 2 && left.length <= 36 && right.length >= 2 && !/^(note|notes|focus|task)$/i.test(left)) {
      subject = left;
      text = right;
    }
  } else if (!subject && /\s[–—-]\s/.test(text)) {
    const sepParts = text.split(/\s[–—-]\s/);
    if (sepParts.length >= 2 && sepParts[0].trim().length <= 36) {
      const candidateSubject = sepParts[0].trim();
      if (
        inferredType === 'study' ||
        inferredType === 'revision' ||
        inferredType === 'practice_exam' ||
        inferredType === 'exam'
      ) {
        subject = candidateSubject;
        text = sepParts.slice(1).join(' — ').trim();
      }
    }
  }

  const isStudyKind =
    inferredType === 'study' ||
    inferredType === 'revision' ||
    inferredType === 'practice_exam' ||
    inferredType === 'exam';

  if (!subject) {
    if (isStudyKind) {
      subject = 'General';
      warnings.push('Subject not explicitly detected — defaulted to "General"');
    } else {
      subject =
        inferredType === 'meal'
          ? 'Nutrition'
          : inferredType === 'sleep'
          ? 'Recovery'
          : inferredType === 'break'
          ? 'Rest'
          : 'Personal';
    }
  }

  const title = text.replace(/^[-–—:\s]+/, '').trim() || rawContent.trim();
  return { title, subject, lectureTopic, notes, warnings };
}

export function parseScheduleText(
  rawText: string,
  anchorStartDate: string,
  existingBlocks: ScheduleBlock[]
): ParseScheduleResult {
  const lines = rawText.split(/\r?\n/);
  const drafts: ParsedDraftBlock[] = [];
  const unparsedLines: UnparsedLine[] = [];
  const detectedDatesSet = new Set<string>();

  let currentDate = isValidDateString(anchorStartDate)
    ? anchorStartDate
    : toLocalDateString(new Date());
  let dayOffset = 0;
  let pendingDateWarning: string | undefined;
  let lastDraft: ParsedDraftBlock | null = null;

  const timeRangeRegex =
    /^(?:[-*•]\s*)?(?:\*\*)?(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?)(?:\*\*)?\s*(?::|\||-|–|—)?\s*(.+)$/i;

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) {
      lastDraft = null;
      return;
    }

    // Skip markdown table divider lines like |---|---|
    if (/^\|?[\s:-]+\|[\s|:-]+\|?$/.test(trimmed)) {
      return;
    }

    // Handle markdown table row: | 9:00 AM - 10:30 AM | Algorithms | Lecture 4 |
    let normalizedLine = trimmed;
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length >= 2) {
        normalizedLine = `${cells[0]} | ${cells.slice(1).join(' | ')}`;
      }
    }

    // 1. Check if it's a date/day heading
    const dateHeading = tryParseDateHeading(normalizedLine, anchorStartDate, dayOffset);
    if (dateHeading.matched) {
      currentDate = dateHeading.date;
      dayOffset = dateHeading.nextDayOffset;
      pendingDateWarning = dateHeading.warning;
      detectedDatesSet.add(currentDate);
      lastDraft = null;
      return;
    }

    // 2. Check if it's a time-range block line
    const timeMatch = normalizedLine.match(timeRangeRegex);
    if (timeMatch) {
      const rawStart = timeMatch[1];
      const rawEnd = timeMatch[2];
      const rest = timeMatch[3].trim();

      const parsedEndFirst = parseClockToken(rawEnd);
      const parsedStart = parseClockToken(rawStart, parsedEndFirst?.meridiem);
      const parsedEnd = parsedEndFirst;

      if (!parsedStart || !parsedEnd) {
        unparsedLines.push({
          id: generateId('unparsed'),
          lineNumber,
          text: trimmed,
          suggestedDate: currentDate,
          reason: 'Could not parse start or end time reliably',
        });
        lastDraft = null;
        return;
      }

      if (parsedStart.ambiguous || parsedEnd.ambiguous) {
        unparsedLines.push({
          id: generateId('unparsed'),
          lineNumber,
          text: trimmed,
          suggestedDate: currentDate,
          reason: 'Ambiguous AM/PM time without 24-hour format',
        });
        lastDraft = null;
        return;
      }

      if (!rest) {
        unparsedLines.push({
          id: generateId('unparsed'),
          lineNumber,
          text: trimmed,
          suggestedDate: currentDate,
          reason: 'Time range found without a task title',
        });
        lastDraft = null;
        return;
      }

      const startMinutes = timeToMinutes(parsedStart.time);
      const endMinutes = timeToMinutes(parsedEnd.time);
      const crossesMidnight = endMinutes <= startMinutes;

      const activityType = inferActivityType(rest);
      const parsedTask = parseTaskContent(rest, activityType);
      const warnings = [...parsedTask.warnings];

      if (pendingDateWarning) {
        warnings.push(pendingDateWarning);
      }
      if (crossesMidnight) {
        warnings.push('Crosses midnight into the next day');
      }

      const candidate = {
        date: currentDate,
        startTime: parsedStart.time,
        endTime: parsedEnd.time,
        crossesMidnight,
      };

      const isDuplicate = existingBlocks.some(
        (b) =>
          b.date === candidate.date &&
          b.startTime === candidate.startTime &&
          b.endTime === candidate.endTime &&
          b.title.trim().toLowerCase() === parsedTask.title.trim().toLowerCase()
      );

      const overlappingExisting = existingBlocks
        .filter((b) => blocksOverlap(candidate, b))
        .map((b) => `${b.title} (${b.startTime}–${b.endTime})`);

      const overlappingDrafts = drafts
        .filter((d) => blocksOverlap(candidate, d))
        .map((d) => `${d.title} (draft ${d.startTime}–${d.endTime})`);

      const draft: ParsedDraftBlock = {
        tempId: generateId('draft'),
        title: parsedTask.title,
        subject: parsedTask.subject,
        date: currentDate,
        startTime: parsedStart.time,
        endTime: parsedEnd.time,
        crossesMidnight,
        activityType,
        lectureTopic: parsedTask.lectureTopic,
        notes: parsedTask.notes,
        warnings,
        isDuplicate,
        overlappingBlockTitles: [...overlappingExisting, ...overlappingDrafts],
        sourceText: trimmed,
      };

      drafts.push(draft);
      detectedDatesSet.add(currentDate);
      lastDraft = draft;
      return;
    }

    // 3. Check if this is a bulleted/indented sub-note attached to the preceding block
    if (/^[-*•]\s+/.test(trimmed) && lastDraft) {
      const noteText = trimmed.replace(/^[-*•]\s+/, '').replace(/\*\*/g, '').trim();
      if (noteText) {
        lastDraft.notes = lastDraft.notes ? `${lastDraft.notes}\n${noteText}` : noteText;
        return;
      }
    }

    // Ignore purely decorative markdown headers like "Study Schedule" when no blocks yet
    if (/^#{1,3}\s+.*schedule/i.test(trimmed) && drafts.length === 0) {
      return;
    }

    // Anything else goes cleanly into unparsedLines — never silently dropped!
    unparsedLines.push({
      id: generateId('unparsed'),
      lineNumber,
      text: trimmed,
      suggestedDate: currentDate,
      reason: 'No recognizable time range (e.g., 6:00 PM - 7:30 PM) or date header',
    });
    lastDraft = null;
  });

  return {
    drafts,
    unparsedLines,
    detectedDates: Array.from(detectedDatesSet).sort(),
  };
}

export function parseJsonScheduleImport(
  jsonText: string,
  existingBlocks: ScheduleBlock[]
): { drafts: ParsedDraftBlock[]; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const items: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { blocks?: unknown[] }).blocks)
      ? (parsed as { blocks: unknown[] }).blocks
      : [];

    if (items.length === 0) {
      return {
        drafts: [],
        error: 'JSON file does not contain a schedule array or "blocks" list.',
      };
    }

    const drafts: ParsedDraftBlock[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const title = typeof rec.title === 'string' ? rec.title.trim() : '';
      const date = typeof rec.date === 'string' ? rec.date.trim() : '';
      const startTime = typeof rec.startTime === 'string' ? rec.startTime.trim() : '';
      const endTime = typeof rec.endTime === 'string' ? rec.endTime.trim() : '';

      if (!title || !isValidDateString(date) || !isValidTimeString(startTime) || !isValidTimeString(endTime)) {
        continue;
      }

      const crossesMidnight =
        typeof rec.crossesMidnight === 'boolean'
          ? rec.crossesMidnight
          : timeToMinutes(endTime) <= timeToMinutes(startTime);

      const activityType =
        typeof rec.activityType === 'string' ? (rec.activityType as ActivityType) : inferActivityType(title);
      const subject = typeof rec.subject === 'string' && rec.subject.trim() ? rec.subject.trim() : 'General';

      const candidate = { date, startTime, endTime, crossesMidnight };
      const isDuplicate = existingBlocks.some(
        (b) =>
          b.date === date &&
          b.startTime === startTime &&
          b.endTime === endTime &&
          b.title.trim().toLowerCase() === title.toLowerCase()
      );
      const overlappingBlockTitles = existingBlocks
        .filter((b) => blocksOverlap(candidate, b))
        .map((b) => `${b.title} (${b.startTime}–${b.endTime})`);

      drafts.push({
        tempId: generateId('draft'),
        title,
        subject,
        date,
        startTime,
        endTime,
        crossesMidnight,
        activityType,
        lectureTopic: typeof rec.lectureTopic === 'string' ? rec.lectureTopic : undefined,
        notes: typeof rec.notes === 'string' ? rec.notes : undefined,
        warnings: crossesMidnight ? ['Crosses midnight into the next day'] : [],
        isDuplicate,
        overlappingBlockTitles,
        sourceText: title,
      });
    }

    if (drafts.length === 0) {
      return {
        drafts: [],
        error: 'No valid schedule blocks (requiring title, YYYY-MM-DD date, and HH:mm times) were found in the JSON.',
      };
    }

    return { drafts };
  } catch {
    return {
      drafts: [],
      error: 'Invalid JSON syntax. Please check the file contents and try again.',
    };
  }
}
