// The one error every date and occurrence rule throws. In its own file with no imports so that
// calendar.ts can throw it without importing today.ts (which imports calendar.ts).

/** A value the rules refuse. `code` is the machine-readable reason a caller maps. */
export class InvalidInputError extends Error {
  readonly code = 'BAD_USER_INPUT';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidInputError';
  }
}
