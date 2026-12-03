import { parseDate } from '../../shared/utils/date';

// Average points/month between the earliest and latest assessment. `functionalAssessments`
// is guaranteed ordered by assessmentDate ASC by profile-service's own query (see
// `listFunctionalAssessments`'s `ORDER BY assessment_date ASC`), so first/last here really are
// the oldest/newest. Returns null with fewer than 2 points — there's no rate of change yet.
export function computeTrendPerMonth(
  assessments: { assessmentDate: string; total: number }[],
): number | null {
  if (assessments.length < 2) return null;
  const first = assessments[0];
  const last = assessments[assessments.length - 1];
  // Local midnights across a daylight-saving change are 23 or 25 hours apart, so count whole
  // calendar days (rounding absorbs that hour) rather than raw milliseconds.
  const daysElapsed = Math.round(
    (parseDate(last.assessmentDate).getTime() -
      parseDate(first.assessmentDate).getTime()) /
      (1000 * 60 * 60 * 24),
  );
  const monthsElapsed = daysElapsed / 30.44;
  if (monthsElapsed <= 0) return null;
  return (last.total - first.total) / monthsElapsed;
}

type Scores = {
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  total: number;
};

export type AssessmentChange = Scores;

// The change since the prior visit: newest minus the entry before it, for the total and each
// domain. The list is oldest first (see computeTrendPerMonth), so these are the last two items.
// Returns null with fewer than 2 entries — there is no prior visit to compare with.
export function computeChangeSincePrior(
  assessments: Scores[],
): AssessmentChange | null {
  if (assessments.length < 2) return null;
  const newest = assessments[assessments.length - 1];
  const prior = assessments[assessments.length - 2];
  return {
    total: newest.total - prior.total,
    bulbar: newest.bulbar - prior.bulbar,
    fineMotor: newest.fineMotor - prior.fineMotor,
    grossMotor: newest.grossMotor - prior.grossMotor,
    respiratory: newest.respiratory - prior.respiratory,
  };
}

// "+2" or "−2" (a real minus sign, as in the design); the caller leaves out zero.
export function formatSignedChange(delta: number): string {
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}
