// The week strip's dots for one day (the Make design's `JournalView` day strip). In order: the
// reflection's feeling, an appointment, a care routine. A day up to and including today with none
// of them shows one grey "nothing" dot; a future day with none shows no dot.
import { colors } from '../ui/theme';

export type DayDot = {
  key: 'feeling' | 'appointment' | 'routine' | 'none';
  color: string;
};

// Light colours for the dark selected cell, as in the design.
const SELECTED = {
  feeling: 'rgba(255,255,255,0.7)',
  appointment: 'rgba(255,255,255,0.5)',
  routine: 'rgba(255,255,255,0.4)',
  none: 'rgba(255,255,255,0.3)',
} as const;

export function dayDots(args: {
  date: string;
  today: string;
  feelingColor?: string;
  hasAppointment: boolean;
  hasRoutine: boolean;
  selected: boolean;
}): DayDot[] {
  const { date, today, feelingColor, hasAppointment, hasRoutine, selected } =
    args;
  const pick = (key: DayDot['key'], normal: string): DayDot => ({
    key,
    color: selected ? SELECTED[key] : normal,
  });
  const dots: DayDot[] = [];
  if (feelingColor) dots.push(pick('feeling', feelingColor));
  if (hasAppointment) dots.push(pick('appointment', colors.accent));
  if (hasRoutine) dots.push(pick('routine', 'rgba(45, 90, 107, 0.55)'));
  if (dots.length === 0 && date <= today) dots.push(pick('none', colors.muted));
  return dots;
}
