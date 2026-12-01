import type { VisitOutcome } from '../gql/graphql';
import { colors } from '../ui/theme';

// The outcomes in the order the buttons show them.
export const VISIT_OUTCOMES: readonly VisitOutcome[] = [
  'ATTENDED',
  'CANCELLED',
  'MISSED',
];

export const VISIT_OUTCOME_LABELS: Record<VisitOutcome, string> = {
  ATTENDED: 'Attended',
  CANCELLED: 'Cancelled',
  MISSED: 'Missed',
};

// A visit that did not take place: its summary is a reason, not takeaways.
export function isClosedWithoutVisit(outcome: VisitOutcome | null): boolean {
  return outcome === 'CANCELLED' || outcome === 'MISSED';
}

// The chip of a logged outcome: green when attended, grey when cancelled, red when missed.
export const VISIT_OUTCOME_CHIP_COLORS: Record<
  VisitOutcome,
  { background: string; color: string }
> = {
  ATTENDED: { background: 'rgba(74, 155, 138, 0.1)', color: colors.accent },
  CANCELLED: { background: colors.muted, color: colors.mutedForeground },
  MISSED: { background: 'rgba(192, 57, 43, 0.1)', color: colors.destructive },
};
