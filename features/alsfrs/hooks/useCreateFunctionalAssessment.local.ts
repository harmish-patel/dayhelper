// Placeholder until "Local: ALSFRS-R" (see useAlsfrsVisits.local.ts).
import type { NewAssessment, SaveAssessmentResult } from './assessmentInput';

export type { NewAssessment };
export type CreateAssessmentResult = SaveAssessmentResult;

export function useCreateFunctionalAssessment() {
  const create = async (
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    entry: NewAssessment,
  ): Promise<CreateAssessmentResult> => 'failed';
  return { create, saving: false };
}
