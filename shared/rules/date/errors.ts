// The one error every date and occurrence rule throws. In its own file with no imports so that
// calendar.ts can throw it without importing today.ts (which imports calendar.ts). Pure on purpose:
// copied unchanged into the local-only app (§7.4), so it is a plain Error, never a GraphQLError.
// A service turns InvalidInputError into its transport error.

/** A client sent a value the rules refuse. `code` is the machine-readable reason a service maps. */
export class InvalidInputError extends Error {
  readonly code = 'BAD_USER_INPUT';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidInputError';
  }
}
