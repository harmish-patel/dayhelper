import { formatDate } from './date';

type RepeatRule = {
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  weekdays: readonly string[];
  endsOn?: string | null;
  occurrenceCount?: number | null;
};

const UNITS = {
  DAILY: ['Daily', 'day'],
  WEEKLY: ['Weekly', 'week'],
  MONTHLY: ['Monthly', 'month'],
  YEARLY: ['Yearly', 'year'],
} as const;

// A repeat rule -> the card's line: "Weekly on Fri · until Dec 31", "Every 2 weeks on Mon, Thu",
// "Daily · 5 occurrences". Formatting only: which visits a rule makes is the data layer's business.
export function formatRepeatSummary(rule: RepeatRule): string {
  const [name, unit] = UNITS[rule.frequency];
  const every = rule.interval > 1 ? `Every ${rule.interval} ${unit}s` : name;
  const days =
    rule.frequency === 'WEEKLY' && rule.weekdays.length > 0
      ? ` on ${rule.weekdays
          .map((day) => day.charAt(0) + day.slice(1, 3).toLowerCase())
          .join(', ')}`
      : '';
  const ending = rule.endsOn
    ? ` · until ${formatDate(rule.endsOn, { month: 'short', day: 'numeric' })}`
    : rule.occurrenceCount
      ? ` · ${rule.occurrenceCount} occurrences`
      : '';
  return `${every}${days}${ending}`;
}

const WEEKDAY_SHORT = (day: string) =>
  day.charAt(0) + day.slice(1, 3).toLowerCase();

// A care routine's repeat -> its card line: "Every day", "Every Mon, Wed, Fri", "Every 2 weeks on
// Mon", "Every month". Formatting only.
export function formatRoutineRepeat(rule: {
  frequency: RepeatRule['frequency'];
  interval: number;
  weekdays: readonly string[];
}): string {
  const unit = UNITS[rule.frequency][1];
  if (rule.frequency === 'WEEKLY' && rule.weekdays.length > 0) {
    const days = rule.weekdays.map(WEEKDAY_SHORT).join(', ');
    return rule.interval > 1
      ? `Every ${rule.interval} weeks on ${days}`
      : `Every ${days}`;
  }
  return rule.interval > 1
    ? `Every ${rule.interval} ${unit}s`
    : `Every ${unit}`;
}
