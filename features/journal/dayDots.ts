// The week strip's dots for one day (the Make design's `JournalView` day strip). In order: the
// journal entry, an appointment, a task. A day up to and including today with none
// of them shows one grey "nothing" dot; a future day with none shows no dot. Until the strip's data
// has loaded (loading, or failed) no day shows a dot, so "nothing logged" is never guessed.
import { colors } from '../../shared/ui/theme';

import { isAfterToday } from '../../shared/utils/date';

// The dot of a day that has a journal entry.
export const ENTRY_DOT_COLOR = '#2f7a5c';

export type DayDot = {
  key: 'entry' | 'appointment' | 'routine' | 'none';
  color: string;
};

// Light colours for the dark selected cell, as in the design.
export const SELECTED = {
  entry: 'rgba(255,255,255,0.7)',
  appointment: 'rgba(255,255,255,0.5)',
  routine: 'rgba(255,255,255,0.4)',
  none: 'rgba(255,255,255,0.3)',
} as const;

// Spoken name of each dot, for the day cell's accessibility label.
export const DOT_LABELS: Record<DayDot['key'], string> = {
  entry: 'journal entry',
  appointment: 'appointment',
  routine: 'task',
  none: 'nothing recorded',
};

export function dayDots(args: {
  date: string;
  today: string;
  hasEntry: boolean;
  hasAppointment: boolean;
  hasRoutine: boolean;
  selected: boolean;
  loaded: boolean;
}): DayDot[] {
  const {
    date,
    today,
    hasEntry,
    hasAppointment,
    hasRoutine,
    selected,
    loaded,
  } = args;
  if (!loaded) return [];
  const pick = (key: DayDot['key'], normal: string): DayDot => ({
    key,
    color: selected ? SELECTED[key] : normal,
  });
  const dots: DayDot[] = [];
  if (hasEntry) dots.push(pick('entry', ENTRY_DOT_COLOR));
  if (hasAppointment) dots.push(pick('appointment', colors.accent));
  if (hasRoutine) dots.push(pick('routine', 'rgba(45, 90, 107, 0.55)'));
  if (dots.length === 0 && !isAfterToday(date, today))
    dots.push(pick('none', colors.muted));
  return dots;
}
