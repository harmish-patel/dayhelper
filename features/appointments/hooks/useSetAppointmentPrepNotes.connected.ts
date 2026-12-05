import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';

import { SET_APPOINTMENT_PREP_NOTES_MUTATION } from './appointmentOperations';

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
