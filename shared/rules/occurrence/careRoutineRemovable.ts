// The rule for whether a care routine may be removed (alsli-lite-docs#109, R37). "Remove" deletes
// the routine and every session with it, so it is refused when any session is logged. A date test
// is not enough: with the phone clock set back a day, a routine that started on the real today
// still looks like it has no history while holding done sessions. Pure and plain-error.
import { InvalidInputError } from '../date/errors';
import { isSessionLogged, type LoggedSession } from './logged';

/**
 * Throws InvalidInputError when any of the routine's sessions is logged (isSessionLogged: done, or
 * not done with a note). Callers load the session rows and pass them.
 */
export function assertCareRoutineRemovable(
  sessions: readonly LoggedSession[],
): void {
  if (sessions.some(isSessionLogged)) {
    throw new InvalidInputError(
      'A care routine with a logged session cannot be removed.',
    );
  }
}
