import { LocalDataError } from '../../localdb/errors';

// The local app's twin of dataErrors.connected.ts: the same exports, reading a LocalDataError
// (what the data layer throws) where the connected one reads the gateway's GraphQL errors.

// The local app has no account and no token, so nothing is ever unauthenticated.
export function isUnauthenticatedError(_error: unknown): boolean {
  return false;
}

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
