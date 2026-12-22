// The session note of a care routine (alsli-lite-docs#41, R37): one rule for how a note is cleaned
// and checked, so the app and the service store the same thing. Kept apart from
// normalizeMedicationNote so the two limits can differ later. Throws the shared plain
// InvalidInputError, never a GraphQLError.
import { InvalidInputError } from '../date/errors';

export const SESSION_NOTE_MAX_LENGTH = 1000;

/** Trims the note; null, undefined or blank becomes null; non-text or over 1000 characters (trimmed) throws. */
export function normalizeSessionNote(note: unknown): string | null {
  if (note === null || note === undefined) return null;
  if (typeof note !== 'string')
    throw new InvalidInputError('The note must be text.');
  const trimmed = note.trim();
  if (trimmed === '') return null;
  if (trimmed.length > SESSION_NOTE_MAX_LENGTH) {
    throw new InvalidInputError('The note is too long.');
  }
  return trimmed;
}
