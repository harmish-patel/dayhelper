import { useRef } from 'react';

import type { CareRoutineInput } from '../../../gql/graphql';
import {
  CARE_ROUTINE_TABLES,
  createCareRoutine as createCareRoutineRow,
} from '../../../localdb/careRoutines';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Adds a routine starting on `input.scheduleFrom` (today, later, or in the past: the data layer
// plans its sessions from the phone's own date, so `today`, fixed by the caller as in the
// connected twin, is not sent). The Tasks tab's list (and every other live query on screen) is read
// again before the promise resolves, so the caller can close the sheet and find the card. Throws
// if the save fails or is refused (a LocalDataError with the rule's message); the caller keeps the
// sheet open. A second call while one is running shares its result and writes nothing, and so does
// a call with the same routine after it was saved (a write takes milliseconds, so a second tap can
// land on the sheet while it slides away): R-L33, a double tap on Save is saved once.
export function useCreateCareRoutine(today: string) {
  void today;
  const { run, busy } = useSingleFlightWrite(CARE_ROUTINE_TABLES);
  // The last routine saved through this hook (the sheet is new for every add).
  const saved = useRef<string | null>(null);

  async function createCareRoutine(input: CareRoutineInput): Promise<void> {
    const key = JSON.stringify(input);
    if (saved.current === key) return;
    await run((db) => createCareRoutineRow(db, input));
    saved.current = key;
  }

  return { createCareRoutine, saving: busy };
}
