import { assertPlausibleToday } from '@alsli-lite/shared/dist/date/today';
import { useRef } from 'react';

import type { CareRoutineInput } from '../../../shared/types';
import { currentDate } from '../../../localdb/clock';
import {
  CARE_ROUTINE_TABLES,
  createCareRoutine as createCareRoutineRow,
} from '../../../localdb/careRoutines';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Adds a routine starting on `input.scheduleFrom` (today, later, or in the past). `today` is the
// date the sheet was opened on (as in the connected twin): the plan is made for it, so the saved
// sessions are the ones the preview line promised even if midnight passed. The Tasks tab's list (and every other live query on screen) is read
// again before the promise resolves, so the caller can close the sheet and find the card. Throws
// if the save fails or is refused (a LocalDataError with the rule's message); the caller keeps the
// sheet open. A second call while one is running shares its result and writes nothing, and so does
// a call with the same routine after it was saved (a write takes milliseconds, so a second tap can
// land on the sheet while it slides away): R-L33, a double tap on Save is saved once.
export function useCreateCareRoutine(today: string) {
  const { run, busy } = useSingleFlightWrite(CARE_ROUTINE_TABLES);
  // The last routine saved through this hook (the sheet is new for every add).
  const saved = useRef<string | null>(null);
  const writing = useRef<Promise<void> | null>(null);

  function createCareRoutine(input: CareRoutineInput): Promise<void> {
    const key = JSON.stringify(input);
    if (saved.current === key) return Promise.resolve();
    // A call joining the write in flight shares it; only the call that started it records it.
    if (writing.current) return writing.current;
    const started = run((db) => {
      assertPlausibleToday(today, currentDate());
      return createCareRoutineRow(db, input, today);
    })
      .then(() => {
        saved.current = key;
      })
      .finally(() => {
        writing.current = null;
      });
    writing.current = started;
    return started;
  }

  return { createCareRoutine, saving: busy };
}
