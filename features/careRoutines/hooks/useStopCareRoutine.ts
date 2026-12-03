import { useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { isNotFoundError } from '../../../shared/utils/apolloErrors';
import {
  DELETE_CARE_ROUTINE_MUTATION,
  END_CARE_ROUTINE_MUTATION,
} from './careRoutineOperations';

// Stops a routine: `endCareRoutine` ("End routine", for one with past sessions) or
// `deleteCareRoutine` ("Remove", for one without). `today` is the phone's local date, fixed by the
// caller. Every cached Journal day is dropped and the Tasks tab's list is read again before the
// promise resolves. Throws only if the write fails; an unknown id (NOT_FOUND, or `false` from the
// delete) counts as already gone. A second call while one runs shares its result.
export function useStopCareRoutine(today: string) {
  const client = useApolloClient();
  const [end] = useMutation(END_CARE_ROUTINE_MUTATION);
  const [remove] = useMutation(DELETE_CARE_ROUTINE_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);
  const [stopping, setStopping] = useState(false);

  function stopCareRoutine(id: string, removing: boolean): Promise<void> {
    if (inFlight.current) return inFlight.current;
    setStopping(true);
    const running = run(id, removing).finally(() => {
      inFlight.current = null;
      setStopping(false);
    });
    inFlight.current = running;
    return running;
  }

  async function run(id: string, removing: boolean) {
    const update = (cache: {
      evict: (o: { fieldName: string }) => unknown;
    }) => {
      cache.evict({ fieldName: 'journalDayView' });
      cache.evict({ fieldName: 'careRoutinesForDate' });
    };
    try {
      if (removing) await remove({ variables: { id }, update });
      else await end({ variables: { id, today }, update });
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
      update(client.cache);
    }
    try {
      await client.refetchQueries({ include: ['CareRoutines'] });
    } catch (err) {
      console.error(err);
    }
  }

  return { stopCareRoutine, stopping };
}
