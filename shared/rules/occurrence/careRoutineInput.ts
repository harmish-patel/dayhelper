// The text fields of a care routine being added or edited (alsli-lite-docs#42, R37): one rule for
// how they are cleaned and checked, so the app and appointments-service store the same thing, in
// the style of normalizeSessionNote. Throws the shared plain InvalidInputError.
import { InvalidInputError } from '../date/errors';

/** What the rule needs from the input. Other fields (time, repeat rule, dates) pass through. */
export interface CareRoutineTextInput {
  title: unknown;
  instructions?: unknown;
}

/**
 * A copy of `input` with the title trimmed (blank or not text throws) and the instructions trimmed
 * (null, undefined or blank becomes null; not text throws). Every other field is returned
 * unchanged, and normalising an already normalised input gives an equal result.
 */
export function normalizeCareRoutineInput<T extends CareRoutineTextInput>(
  input: T,
): Omit<T, 'title' | 'instructions'> & {
  title: string;
  instructions: string | null;
} {
  if (typeof input.title !== 'string')
    throw new InvalidInputError('The title must be text.');
  const title = input.title.trim();
  if (title === '') throw new InvalidInputError('The title is required.');
  const { instructions } = input;
  let normalized: string | null = null;
  if (instructions !== null && instructions !== undefined) {
    if (typeof instructions !== 'string') {
      throw new InvalidInputError('The instructions must be text.');
    }
    normalized = instructions.trim() === '' ? null : instructions.trim();
  }
  return { ...input, title, instructions: normalized };
}
