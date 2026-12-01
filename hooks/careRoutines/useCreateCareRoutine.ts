import { useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import type { CareRoutineInput } from '../../gql/graphql';
import { toISODateString } from '../../utils/date';
import { CREATE_CARE_ROUTINE_MUTATION } from './careRoutineOperations';

// Adds a routine starting on `input.scheduleFrom` (today, later, or in the past: the server plans
// its sessions). Supplies `today` from the phone's local date. The Tasks tab's list is read again
// before the promise resolves, so the caller can close the sheet and find the card. Throws only
// if the save fails: once the server has saved, a failed read does not turn the save into an
// error (a retry would add a duplicate). A second call while one is running shares its result
// and sends nothing.
export function useCreateCareRoutine() {
  const client = useApolloClient();
  const [create, { loading }] = useMutation(CREATE_CARE_ROUTINE_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);

  function createCareRoutine(input: CareRoutineInput): Promise<void> {
    if (inFlight.current) return inFlight.current;
    const running = save(input).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = running;
    return running;
  }

  async function save(input: CareRoutineInput) {
    await create({
      variables: { today: toISODateString(new Date()), input },
      update: (cache) => {
        // Days of the Journal visited earlier are not in an active query, so the cache drops
        // them and each is read again when opened.
        cache.evict({ fieldName: 'journalDayView' });
        cache.evict({ fieldName: 'careRoutinesForDate' });
      },
    });
    try {
      await client.refetchQueries({ include: ['CareRoutines'] });
    } catch (err) {
      console.error(err);
    }
  }

  return { createCareRoutine, saving: loading };
}
