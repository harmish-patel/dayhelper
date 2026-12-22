import { LocalDataError } from '../../localdb/errors';

// Reads a LocalDataError, which is what the data layer throws.

// The rule's message when the data layer refused the input (BAD_USER_INPUT), or null for anything
// else. Callers show the message when there is one and their own wording otherwise.
export function badUserInputMessage(error: unknown): string | null {
  return error instanceof LocalDataError && error.code === 'BAD_USER_INPUT'
    ? error.message
    : null;
}

// True when the thing is already gone (NOT_FOUND).
export function isNotFoundError(error: unknown): boolean {
  return error instanceof LocalDataError && error.code === 'NOT_FOUND';
}
