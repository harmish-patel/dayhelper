import { CombinedGraphQLErrors } from '@apollo/client/errors';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
  normalizeFunctionalAssessmentInput,
} from '@alsli-lite/shared/dist/alsfrs/assessment';

export type NewAssessment = {
  assessmentDate: string;
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  visitLabel: string;
  appointmentId: string | null;
  appointmentDate: string | null;
  notes: string;
  // Always sent: the update replaces the whole entry, so leaving it out would clear the weight.
  weightLbs: number | null;
};

// 'duplicate': an entry for that day exists. 'failed': anything else, a lost network included.
export type SaveAssessmentResult = 'saved' | 'duplicate' | 'failed';

// The entry as the server takes it, cleaned by the shared normalizer (the server runs the same
// one). Throws when the entry cannot be sent. A label over the cap is cut to fit.
export function toAssessmentInput(entry: NewAssessment) {
  return normalizeFunctionalAssessmentInput({
    ...entry,
    visitLabel: entry.visitLabel
      .trim()
      .slice(0, FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH),
  });
}

export function isDuplicate(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (e) =>
        (e.extensions as { code?: string } | undefined)?.code ===
        'DUPLICATE_ASSESSMENT',
    )
  );
}
