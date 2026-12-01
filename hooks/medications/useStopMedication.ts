import { useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';

import { toISODateString } from '../../utils/date';
import {
  DELETE_MEDICATION_MUTATION,
  END_MEDICATION_MUTATION,
} from './addMedication';
import {
  MEDICATIONS_LIST_QUERY,
  MEDICATION_DOSES_FOR_DAY_QUERY,
} from './medicationQueries';

// True when the service answered NOT_FOUND: the medication is already gone.
function isNotFound(err: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(err) &&
    err.errors.some(
      (e) =>
        (e.extensions as { code?: string } | undefined)?.code === 'NOT_FOUND',
    )
  );
}

// Stops a medication: `endMedication` ("Discontinue", for one with past days) or
// `deleteMedication` ("Remove", for one without). Every cached Journal day and dose read is
// dropped, and the list and the open day's doses are read again before the promise resolves.
// Throws only if the write fails; an unknown id (NOT_FOUND, or `false` from the delete) counts as
// already gone. A second call while one runs shares its result.
export function useStopMedication() {
  const client = useApolloClient();
  const [end] = useMutation(END_MEDICATION_MUTATION);
  const [remove] = useMutation(DELETE_MEDICATION_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);
  const [stopping, setStopping] = useState(false);

  function stopMedication(id: string, removing: boolean): Promise<void> {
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
      cache.evict({ fieldName: 'medicationsForDate' });
    };
    try {
      if (removing) await remove({ variables: { id }, update });
      else {
        await end({
          variables: { id, today: toISODateString(new Date()) },
          update,
        });
      }
    } catch (err) {
      if (!isNotFound(err)) throw err;
      update(client.cache);
    }
    try {
      await client.refetchQueries({
        include: [MEDICATIONS_LIST_QUERY, MEDICATION_DOSES_FOR_DAY_QUERY],
      });
    } catch (err) {
      console.error(err);
    }
  }

  return { stopMedication, stopping };
}
