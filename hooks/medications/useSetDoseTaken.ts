import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import Toast from 'react-native-toast-message';

import { toISODateString } from '../../utils/date';
import { SET_DOSE_TAKEN_MUTATION } from './setDoseTaken';

export const DOSE_SAVE_ERROR = 'Could not save this dose. Try again.';

export type SetDoseTakenArgs = {
  scheduleTimeId: string;
  timeOfDay: string;
  // The day the dose belongs to, "YYYY-MM-DD".
  date: string;
  taken: boolean;
};

// Marks one dose taken or not taken, for today or a past day. Supplies `today` from the phone's
// local date on every call (the server refuses a `date` after it). The cache is updated at once
// with an optimistic result; if the request fails, Apollo rolls that back and the hook shows a
// toast. Resolves to true when saved, false when it failed.
export function useSetDoseTaken() {
  const [mutate] = useMutation(SET_DOSE_TAKEN_MUTATION);

  const setDoseTaken = useCallback(
    async ({
      scheduleTimeId,
      timeOfDay,
      date,
      taken,
    }: SetDoseTakenArgs): Promise<boolean> => {
      // __typename lets Apollo find the cached dose (keyed by scheduleTimeId and date) and update it.
      const optimistic = {
        __typename: 'IntakeStatus',
        scheduleTimeId,
        timeOfDay,
        date,
        taken,
        takenAt: taken ? new Date().toISOString() : null,
      };
      try {
        await mutate({
          variables: {
            scheduleTimeId,
            date,
            today: toISODateString(new Date()),
            taken,
          },
          optimisticResponse: { setDoseTaken: optimistic },
        });
        return true;
      } catch {
        Toast.show({ type: 'error', text1: DOSE_SAVE_ERROR });
        return false;
      }
    },
    [mutate],
  );

  return { setDoseTaken };
}
