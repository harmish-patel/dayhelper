import { appVariant } from './appVariant';

// The single place every caught fault funnels through. By decision there is no crash-reporting
// service (health-adjacent data must not leave the phone), so this only logs; a service could
// later be plugged in right here without touching any caller.
// Greppable on a device: `adb logcat | grep DayHelper`.
//
// A production build logs the context and the kind of error only (issue #107): a message or a
// stack can quote what the person typed (a medication name, a SQLite constraint with row values),
// and logcat is readable by anyone with the phone cabled up. Dev and preview keep the detail.
export function reportError(error: unknown, context: string): void {
  // The reporter runs while something is already broken, so it must never throw itself.
  try {
    if (appVariant() === 'production') {
      const kind = error instanceof Error ? error.name : typeof error;
      console.error(`[DayHelper] ${context}: ${kind}`);
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[DayHelper] ${context}: ${message}`);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
  } catch {
    // Nothing safe left to do: a failing logger must not mask the original error.
  }
}
