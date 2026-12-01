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
// "Daily · 5 occurrences". Formatting only: which visits a rule makes is the server's business.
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
