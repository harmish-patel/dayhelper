// The day note of a medication (alsli-lite-docs#39, R37): one rule for how a note is cleaned and
// checked, so the app and the service store the same thing. Throws the shared plain
// InvalidInputError, never a GraphQLError.
import { InvalidInputError } from '../date/errors';

export const MEDICATION_NOTE_MAX_LENGTH = 1000;

/** Trims the note; null, undefined or blank becomes null; over 1000 characters (trimmed) throws. */
export function normalizeMedicationNote(
  note: string | null | undefined,
): string | null {
  if (note === null || note === undefined) return null;
  const trimmed = note.trim();
  if (trimmed === '') return null;
  if (trimmed.length > MEDICATION_NOTE_MAX_LENGTH) {
    throw new InvalidInputError('The note is too long.');
  }
  return trimmed;
}
