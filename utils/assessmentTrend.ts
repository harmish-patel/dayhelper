import { parseDate } from './date';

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
