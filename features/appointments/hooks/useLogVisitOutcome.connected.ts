import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { toISODateString } from '../../../shared/utils/date';
import type {
  LogVisitOutcomeArgs,
  LogVisitOutcomeFrom,
} from './appointmentHookTypes';
import { LOG_APPOINTMENT_OUTCOME_MUTATION } from './appointmentOperations';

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
