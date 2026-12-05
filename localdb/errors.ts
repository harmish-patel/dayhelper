import { InvalidInputError } from '@alsli-lite/shared/dist/date/errors';

// What a data-layer call throws, with a code the hooks branch on (never the message text).
// BAD_USER_INPUT carries a shared rule's message word for word, so a screen shows the same text
// the connected app's server gives.
export type LocalDataErrorCode =
  'BAD_USER_INPUT' | 'NOT_FOUND' | 'DUPLICATE_ASSESSMENT' | 'INTERNAL';

export class LocalDataError extends Error {
  readonly code: LocalDataErrorCode;
  constructor(code: LocalDataErrorCode, message: string) {
    super(message);
    this.name = 'LocalDataError';
    this.code = code;
  }
}

// A shared rule's refusal becomes BAD_USER_INPUT with the same message; a LocalDataError stays;
// anything else is a bug (a shared rule should have refused first) and becomes INTERNAL.
export function toLocalDataError(error: unknown): LocalDataError {
  if (error instanceof LocalDataError) return error;
  if (error instanceof InvalidInputError) {
    return new LocalDataError('BAD_USER_INPUT', error.message);
  }
  return new LocalDataError(
    'INTERNAL',
    error instanceof Error ? error.message : String(error),
  );
}
