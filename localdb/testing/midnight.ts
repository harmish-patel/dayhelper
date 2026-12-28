import { act } from '@testing-library/react-native';

import { openDatabase } from '../expoSqlite';
import { setNowForTests } from '../clock';
import { migrate } from '../migrate';
import { DATABASE_FILE } from '../sqlite';
import { resetLocalDataForTests } from './localDbTestUtils';

// For tests of an app left open over midnight. D is 5 December 2026, a Saturday, so D+1 also
// starts a new week. The times are local parts, so they hold in every time zone.
export const D = '2026-12-05';
export const NEXT_DAY = '2026-12-06';

// Half a minute before midnight, with the data layer reading the same (faked) clock as the screens.
export function startBeforeMidnight() {
  jest.useFakeTimers({
    now: new Date(2026, 11, 5, 23, 59, 30),
    advanceTimers: true,
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetLocalDataForTests();
  setNowForTests(null);
}

// A minute goes by with the app open: no press and no app-state event.
export async function passMidnight() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60_000);
  });
}

export async function openTestDb() {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

// When a sheet opened on D is saved later: the next day after noon UTC in two of the three zones
// the suites run in (Auckland is still inside the old window on any time of D+1), and several days
// on, past it in all three.
export const LATER = [
  ['the next day', new Date(2026, 11, 6, 12, 30)],
  ['several days later', new Date(2026, 11, 9, 9, 0)],
] as const;

export async function goTo(date: Date) {
  jest.setSystemTime(date);
  await passMidnight();
}
