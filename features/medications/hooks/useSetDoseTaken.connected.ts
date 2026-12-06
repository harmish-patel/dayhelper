import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import Toast from 'react-native-toast-message';

import { toISODateString } from '../../../shared/utils/date';
import { SET_DOSE_TAKEN_MUTATION } from './setDoseTaken';
import { MEDICATIONS_LIST_QUERY } from './medicationQueries';
import { DOSE_SAVE_ERROR, type SetDoseTakenArgs } from './medicationHookTypes';

// Marks one dose row taken or not taken, for today or a past day. Supplies `today` from the
// phone's local date on every call (the server refuses a dose dated after it). The cache is
// updated at once with an optimistic result; if the request fails, Apollo rolls that back and
// the hook shows a toast. After a save the medications list is read again, because a logged dose
// changes `hasLoggedDose` (Discontinue vs Remove) on the medication. Resolves to true when saved, false when it failed.
export function useSetDoseTaken() {
  const client = useApolloClient();
  const [mutate] = useMutation(SET_DOSE_TAKEN_MUTATION);

  const setDoseTaken = useCallback(
    async ({ dose, taken }: SetDoseTakenArgs): Promise<boolean> => {
      // A complete MedicationDose: Apollo finds the cached row by __typename and id, and drops an
      // optimistic result that lacks a field the mutation selects.
      const optimistic = {
        __typename: 'MedicationDose' as const,
        id: dose.id,
        date: dose.date,
        timeOfDay: dose.timeOfDay,
        dosage: dose.dosage,
        taken,
        takenAt: taken ? new Date().toISOString() : null,
      };
      try {
        await mutate({
          variables: {
            doseId: dose.id,
            today: toISODateString(new Date()),
            taken,
          },
          optimisticResponse: { setDoseTaken: optimistic },
        });
        // Not awaited, and a failed refresh never turns a saved dose into a failure.
        client
          .refetchQueries({ include: [MEDICATIONS_LIST_QUERY] })
          .catch((err) => console.error(err));
        return true;
      } catch {
        Toast.show({ type: 'error', text1: DOSE_SAVE_ERROR });
        return false;
      }
    },
    [client, mutate],
  );

  return { setDoseTaken };
}
