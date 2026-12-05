// Placeholder until "Local: ALSFRS-R" (see useAlsfrsVisits.local.ts).
import type { NewAssessment, SaveAssessmentResult } from './assessmentInput';

export function useUpdateFunctionalAssessment() {
  const update = async (
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    id: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    entry: NewAssessment,
  ): Promise<SaveAssessmentResult> => 'failed';
  return { update, saving: false };
}
