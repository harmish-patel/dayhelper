import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import Toast from 'react-native-toast-message';

import { CareRoutineCategory } from '../../gql/graphql';
import { toISODateString } from '../../utils/date';
import { SET_CARE_ROUTINE_DONE_MUTATION } from './careRoutineOperations';

export const CARE_ROUTINE_SAVE_ERROR =
  'Could not save this routine. Try again.';

// The session as the Journal card holds it, apart from the field the tick changes (`done`).
export type CareSessionRow = {
  id: string;
  // The day the session belongs to, "YYYY-MM-DD".
  date: string;
  timeOfDay: string;
  durationMinutes?: number | null;
  note?: string | null;
  routine: { id: string; title: string; category: CareRoutineCategory };
};

export type SetCareRoutineDoneArgs = { session: CareSessionRow; done: boolean };

// Ticks or unticks one care routine session, for today or a past day. Supplies `today` from the
// phone's local date on every call. The cache is updated at once with an optimistic result; if the
// request fails, Apollo rolls that back and the hook shows a toast. Once saved, the Tasks tab's
// "logged today" count is read again (it has no id, so the returned row cannot update it).
// Resolves to true when saved, false when it failed.
export function useSetCareRoutineDone() {
  const client = useApolloClient();
  const [mutate] = useMutation(SET_CARE_ROUTINE_DONE_MUTATION);

  const setCareRoutineDone = useCallback(
    async ({ session, done }: SetCareRoutineDoneArgs): Promise<boolean> => {
      // A complete CareRoutineOccurrence: Apollo drops an optimistic result that lacks a field the
      // mutation selects. Built apart from the call, so the generated types (which leave
      // __typename out) do not reject it.
      const optimistic = {
        __typename: 'CareRoutineOccurrence' as const,
        id: session.id,
        date: session.date,
        timeOfDay: session.timeOfDay,
        durationMinutes: session.durationMinutes ?? null,
        done,
        note: session.note ?? null,
        routine: { __typename: 'CareRoutine' as const, ...session.routine },
      };
      try {
        await mutate({
          variables: {
            occurrenceId: session.id,
            today: toISODateString(new Date()),
            done,
          },
          optimisticResponse: { setCareRoutineDone: optimistic },
        });
      } catch {
        Toast.show({ type: 'error', text1: CARE_ROUTINE_SAVE_ERROR });
        return false;
      }
      // Saved. A failed refresh must not report a failed save: the Tasks tab catches up on its
      // next load.
      try {
        await client.refetchQueries({ include: ['CareRoutines'] });
      } catch {
        // ignored on purpose
      }
      return true;
    },
    [client, mutate],
  );

  return { setCareRoutineDone };
}
