import { useRef } from 'react';

import type { AppointmentInput } from '../../../shared/types';
import {
  APPOINTMENT_TABLES,
  createAppointment,
  updateAppointment,
} from '../../../localdb/appointments';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Creates an appointment (a one-off or a series), or updates one when `id` (the appointment's id,
// not a visit's) is given. `input` is the whole appointment as the sheet built it. The data layer
// plans the visits from `today`, the date the sheet was opened on (fixed by the caller), so a save
// after midnight still changes the visit that was being edited. The lists (and every other live query on screen) are read again before the
// promise resolves, so the caller can close the sheet and find the change in the list. Throws if
// the save fails or is refused (a LocalDataError with the rule's message); the caller keeps the
// sheet open. A second call while one is running shares its result and writes nothing, and so does
// a call with the same appointment after it was saved (a write takes milliseconds, so a second tap
// can land on the sheet while it slides away): R-L33, a double tap on Save is saved once.
export function useSaveAppointment(today: string) {
  const { run, busy } = useSingleFlightWrite(APPOINTMENT_TABLES);
  // The last appointment saved through this hook (the sheet is new for every add or edit).
  const saved = useRef<string | null>(null);

  async function save(input: AppointmentInput, id?: string): Promise<void> {
    const key = JSON.stringify([id ?? null, input]);
    if (saved.current === key) return;
    await run((db) =>
      id
        ? updateAppointment(db, id, input, today)
        : createAppointment(db, input, today),
    );
    saved.current = key;
  }

  return { save, saving: busy };
}
