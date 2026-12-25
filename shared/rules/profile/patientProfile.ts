// How a saved patient profile is cleaned and checked: one rule for the name and the date of
// birth. Pure: no database, no Node APIs. Throws the plain InvalidInputError.
import { isRealCalendarDate } from '../date/calendar';
import { InvalidInputError } from '../date/errors';

/** The longest the name may be, after trimming. */
export const PATIENT_PROFILE_TEXT_MAX_LENGTH = 200;

/** What the rule reads. Every field may be missing; the checks decide what is required. */
export interface PatientProfileInput {
  name?: unknown;
  dateOfBirth?: unknown;
}

export interface NormalizedPatientProfile {
  name: string;
  dateOfBirth: string | null;
}

function requiredName(value: unknown): string {
  if (value !== null && value !== undefined && typeof value !== 'string') {
    throw new InvalidInputError('The name must be text.');
  }
  const trimmed = (value ?? '').trim();
  if (trimmed === '') throw new InvalidInputError('The name is required.');
  if (trimmed.length > PATIENT_PROFILE_TEXT_MAX_LENGTH) {
    throw new InvalidInputError(
      `The name can be at most ${PATIENT_PROFILE_TEXT_MAX_LENGTH} characters.`,
    );
  }
  return trimmed;
}

/**
 * The cleaned profile for `input`, as a new object (the input is not changed). The name is trimmed
 * and required; the date of birth must be a real date. Future dates are the caller's check (against
 * its own today).
 */
export function normalizePatientProfileInput(
  input: PatientProfileInput,
): NormalizedPatientProfile {
  const name = requiredName(input.name);

  const { dateOfBirth } = input;
  let normalizedBirth: string | null = null;
  if (dateOfBirth !== null && dateOfBirth !== undefined && dateOfBirth !== '') {
    if (!isRealCalendarDate(dateOfBirth)) {
      throw new InvalidInputError('The date of birth must be a real date.');
    }
    normalizedBirth = dateOfBirth;
  }

  return { name, dateOfBirth: normalizedBirth };
}

/**
 * Refuses a date of birth after `today`. `today` is a "YYYY-MM-DD" day the caller supplies (the
 * phone's own); never read here. Takes the normaliser's output. Throws InvalidInputError.
 */
export function assertPatientProfileDates(
  profile: Pick<NormalizedPatientProfile, 'dateOfBirth'>,
  today: string,
): void {
  if (profile.dateOfBirth && profile.dateOfBirth > today) {
    throw new InvalidInputError('The date of birth cannot be in the future.');
  }
}
