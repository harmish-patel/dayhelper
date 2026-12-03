// The single place every caught fault funnels through. By decision there is no crash-reporting
// service (health-adjacent data must not leave the phone), so this only logs; a service could
// later be plugged in right here without touching any caller.
// Greppable on a device: `adb logcat | grep ALSLI`.
export function reportError(error: unknown, context: string): void {
  // The reporter runs while something is already broken, so it must never throw itself.
  try {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[ALSLI] ${context}: ${message}`);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
  } catch {
    // Nothing safe left to do: a failing logger must not mask the original error.
  }
}
