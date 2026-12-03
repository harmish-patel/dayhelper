import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import type { VisitOutcome } from '../../../gql/graphql';
import { toISODateString } from '../../../shared/utils/date';
import { LOG_APPOINTMENT_OUTCOME_MUTATION } from './appointmentOperations';

export const VISIT_SAVE_ERROR = 'Could not save this visit. Try again.';

// The longest visit summary the server takes. Mirrors VISIT_SUMMARY_MAX_LENGTH in
// @alsli-lite/shared (the app does not import it at runtime); the server checks it anyway.
export const VISIT_SUMMARY_MAX_LENGTH = 2000;

export type LogVisitOutcomeArgs = {
  occurrenceId: string;
  // Replaces the visit's outcome; null means none.
  outcome: VisitOutcome | null;
  // Replaces the visit's summary as typed; blank means none. The caller sends the value it is not
  // changing, because the server replaces both fields.
  visitSummary: string | null;
};

// Where the save came from. The Journal's own day is already on screen, so it is read again in
// place; from the Appointments tab, the Journal days read earlier are dropped from the cache (each
// is read again when opened), because their "<n>/<n> logged" would be stale.
export type LogVisitOutcomeFrom = 'journal' | 'appointments';

// Logs the outcome and summary of one visit (today or any past day; a later day is refused by the
// server). `today` is the phone's local date at the moment of the call. Resolves to true once the
// visit is saved and every query on screen is read again (the lists, the banner count, the open
// Journal day), false when the save failed for any reason: the caller keeps what the user entered
// and shows VISIT_SAVE_ERROR. Saving the same values twice is harmless.
export function useLogVisitOutcome() {
  const client = useApolloClient();
  const [mutate, { loading: saving }] = useMutation(
    LOG_APPOINTMENT_OUTCOME_MUTATION,
  );

  const logVisitOutcome = useCallback(
    async (
      { occurrenceId, outcome, visitSummary }: LogVisitOutcomeArgs,
      from: LogVisitOutcomeFrom,
    ): Promise<boolean> => {
      try {
        await mutate({
          variables: {
            occurrenceId,
            today: toISODateString(new Date()),
            outcome,
            visitSummary: visitSummary?.trim() ? visitSummary.trim() : null,
          },
        });
      } catch {
        return false;
      }
      // The visit is saved. A failed refresh must not report a failed save: the lists catch up on
      // their next load.
      try {
        if (from === 'appointments') {
          client.cache.evict({ fieldName: 'journalDayView' });
          client.cache.evict({ fieldName: 'appointmentDaySummary' });
        }
        await client.refetchQueries({ include: 'active' });
      } catch {
        // ignored on purpose
      }
      return true;
    },
    [client, mutate],
  );

  return { logVisitOutcome, saving };
}
