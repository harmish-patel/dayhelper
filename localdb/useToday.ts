import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { localToday } from './clock';

// How often an open app looks at the date. A repeated look rather than one timer set for midnight:
// it needs no sum of hours, so daylight saving days and a change of time zone or clock are covered.
export const DAY_CHECK_MS = 10_000;

const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function check() {
  listeners.forEach((listener) => listener());
}

// One timer and one app-state listener however many screens ask, and none when nothing does. Timers
// do not run while the app is suspended, so coming back to the front looks at once.
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    const timer = setInterval(check, DAY_CHECK_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    stop = () => {
      clearInterval(timer);
      appState.remove();
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop?.();
      stop = null;
    }
  };
}

// The phone's local date, "YYYY-MM-DD". The component renders again when the day changes, also
// while the app just stays open.
export function useToday(): string {
  return useSyncExternalStore(subscribe, localToday);
}
