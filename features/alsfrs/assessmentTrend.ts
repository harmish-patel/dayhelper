type Scores = {
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  total: number;
};

export type AssessmentChange = Scores;

// The change since the prior visit: newest minus the entry before it, for the total and each
// domain. The list is oldest first (the query returns assessmentDate ASC), so these are the last two items.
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
