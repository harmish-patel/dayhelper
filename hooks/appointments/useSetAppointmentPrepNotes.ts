import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';

import { SET_APPOINTMENT_PREP_NOTES_MUTATION } from './appointmentOperations';

export const PREP_NOTES_SAVE_ERROR =
  'Could not save these prep notes. Try again.';

// The longest prep note the server takes (the editor caps typing at it). The app does not import
// the shared rule at runtime; the server checks it anyway.
export const PREP_NOTES_MAX_LENGTH = 2000;

// What a visit shows as its prep note: its own, or the appointment's default notes until it has
// its own. Kept here so the Journal and the Appointments tab cannot disagree.
export function shownPrepNotes(visit: {
  prepNotes?: string | null;
  appointment: { notes?: string | null };
}): string | null {
  const own = visit.prepNotes?.trim() ? visit.prepNotes : null;
  if (own) return own;
  return visit.appointment.notes?.trim() ? visit.appointment.notes : null;
}

// Saves the prep note of one visit (any day; the server accepts past and future). A blank text
// clears the visit's own note, so the appointment's default notes show again. Resolves to true
// once saved, false on any failure; the caller keeps its editor open and shows PREP_NOTES_SAVE_ERROR.
// The returned visit updates every card that shows it, so nothing is refetched.
export function useSetAppointmentPrepNotes() {
  const [mutate, { loading: saving }] = useMutation(
    SET_APPOINTMENT_PREP_NOTES_MUTATION,
  );

  const setPrepNotes = useCallback(
    async (occurrenceId: string, text: string): Promise<boolean> => {
      try {
        await mutate({
          variables: {
            occurrenceId,
            prepNotes: text.trim() ? text.trim() : null,
          },
        });
        return true;
      } catch {
        return false;
      }
    },
    [mutate],
  );

  return { setPrepNotes, saving };
}
