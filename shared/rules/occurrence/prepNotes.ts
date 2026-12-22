// The prep note of a visit: one rule for how a visit's own prep note is cleaned and checked. Kept
// apart from normalizeVisitSummary because its messages say "prep notes". Throws the plain
// InvalidInputError.
import { InvalidInputError } from '../date/errors';

export const PREP_NOTES_MAX_LENGTH = 2000;

/** Trims the prep note; null, undefined or blank becomes null (the series' default notes show again); non-text or over 2000 characters (trimmed) throws. */
export function normalizePrepNotes(notes: unknown): string | null {
  if (notes === null || notes === undefined) return null;
  if (typeof notes !== 'string')
    throw new InvalidInputError('The prep notes must be text.');
  const trimmed = notes.trim();
  if (trimmed === '') return null;
  if (trimmed.length > PREP_NOTES_MAX_LENGTH) {
    throw new InvalidInputError('The prep notes are too long.');
  }
  return trimmed;
}
