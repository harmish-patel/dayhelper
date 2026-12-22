// How a saved patient profile is cleaned and checked (alsli-lite-docs#48, R37): one rule, so the
// profile service and the local-only app decide the same way about blank fields, the care partner
// and the diagnosis month. Pure: no database, no Node APIs. Throws the shared plain InvalidInputError.
import { isRealCalendarDate } from '../date/calendar';
import { InvalidInputError } from '../date/errors';

/** The longest the name and every other text field may be, after trimming. */
export const PATIENT_PROFILE_TEXT_MAX_LENGTH = 200;
/** The longest the clinic phone may be, after trimming. */
export const PATIENT_PROFILE_PHONE_MAX_LENGTH = 40;

export const CARE_PARTNER_RELATIONS = [
  'SPOUSE_PARTNER',
  'FAMILY_MEMBER',
  'CARE_PROFESSIONAL',
  'FRIEND_ADVOCATE',
] as const;
export type CarePartnerRelation = (typeof CARE_PARTNER_RELATIONS)[number];

/** What the rule reads. Every field may be missing; the checks decide what is required. */
export interface PatientProfileInput {
  name?: unknown;
  dateOfBirth?: unknown;
  diagnosisYearMonth?: unknown;
  underEvaluation?: unknown;
  physicianName?: unknown;
  careCenterName?: unknown;
  physicianPhone?: unknown;
  carePartnerName?: unknown;
  carePartnerRelation?: unknown;
}

export interface NormalizedPatientProfile {
  name: string;
  dateOfBirth: string | null;
  diagnosisYearMonth: string | null;
  underEvaluation: boolean;
  physicianName: string | null;
  careCenterName: string | null;
  physicianPhone: string | null;
  carePartnerName: string | null;
  carePartnerRelation: CarePartnerRelation | null;
}

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function optionalText(
  value: unknown,
  label: string,
  maxLength: number,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string')
    throw new InvalidInputError(`The ${label} must be text.`);
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (trimmed.length > maxLength) {
    throw new InvalidInputError(
      `The ${label} can be at most ${maxLength} characters.`,
    );
  }
  return trimmed;
}

/**
 * The cleaned profile for `input`, as a new object (the input is not changed). The name is trimmed
 * and required; the other text fields are trimmed and blank becomes null; the care partner relation
 * is dropped when there is no care partner name; the diagnosis month must be "YYYY-MM" and cannot
 * be set while `underEvaluation` is true; the date of birth must be a real date. Future dates are
 * the caller's check (against its own today).
 */
export function normalizePatientProfileInput(
  input: PatientProfileInput,
): NormalizedPatientProfile {
  const name = optionalText(
    input.name,
    'name',
    PATIENT_PROFILE_TEXT_MAX_LENGTH,
  );
  if (name === null) throw new InvalidInputError('The name is required.');

  const { dateOfBirth } = input;
  let normalizedBirth: string | null = null;
  if (dateOfBirth !== null && dateOfBirth !== undefined && dateOfBirth !== '') {
    if (!isRealCalendarDate(dateOfBirth)) {
      throw new InvalidInputError('The date of birth must be a real date.');
    }
    normalizedBirth = dateOfBirth;
  }

  const { diagnosisYearMonth } = input;
  let month: string | null = null;
  if (diagnosisYearMonth !== null && diagnosisYearMonth !== undefined) {
    if (
      typeof diagnosisYearMonth !== 'string' ||
      !YEAR_MONTH_PATTERN.test(diagnosisYearMonth)
    ) {
      throw new InvalidInputError(
        'The diagnosis month must look like 2025-06.',
      );
    }
    month = diagnosisYearMonth;
  }

  const underEvaluation = input.underEvaluation === true;
  if (underEvaluation && month !== null) {
    throw new InvalidInputError(
      'A diagnosis month cannot be set while under evaluation.',
    );
  }

  const carePartnerName = optionalText(
    input.carePartnerName,
    'care partner name',
    PATIENT_PROFILE_TEXT_MAX_LENGTH,
  );
  let relation: CarePartnerRelation | null = null;
  if (carePartnerName !== null) {
    const raw = input.carePartnerRelation;
    if (raw !== null && raw !== undefined) {
      if (!(CARE_PARTNER_RELATIONS as readonly unknown[]).includes(raw)) {
        throw new InvalidInputError(
          'The care partner relation is not recognised.',
        );
      }
      relation = raw as CarePartnerRelation;
    }
  }

  return {
    name,
    dateOfBirth: normalizedBirth,
    diagnosisYearMonth: month,
    underEvaluation,
    physicianName: optionalText(
      input.physicianName,
      'physician name',
      PATIENT_PROFILE_TEXT_MAX_LENGTH,
    ),
    careCenterName: optionalText(
      input.careCenterName,
      'clinic name',
      PATIENT_PROFILE_TEXT_MAX_LENGTH,
    ),
    physicianPhone: optionalText(
      input.physicianPhone,
      'clinic phone',
      PATIENT_PROFILE_PHONE_MAX_LENGTH,
    ),
    carePartnerName,
    carePartnerRelation: relation,
  };
}

/**
 * Refuses a date of birth after `today` or a diagnosis month after `today`'s month. `today` is a
 * "YYYY-MM-DD" day the caller supplies (the service its latest-on-Earth day, the phone its own);
 * never read here. Takes the normaliser's output. Throws InvalidInputError.
 */
export function assertPatientProfileDates(
  profile: Pick<NormalizedPatientProfile, 'dateOfBirth' | 'diagnosisYearMonth'>,
  today: string,
): void {
  if (profile.dateOfBirth && profile.dateOfBirth > today) {
    throw new InvalidInputError('The date of birth cannot be in the future.');
  }
  if (
    profile.diagnosisYearMonth &&
    profile.diagnosisYearMonth > today.slice(0, 7)
  ) {
    throw new InvalidInputError('The diagnosis month cannot be in the future.');
  }
}
