import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
// The note rule only (not the package index, which pulls in Node-only code).
import { normalizeSessionNote } from '@alsli-lite/shared/dist/occurrence/sessionNote';

import { toISODateString } from '../../../shared/utils/date';
import { SET_CARE_ROUTINE_NOTE_MUTATION } from './careRoutineOperations';
import { CARE_ROUTINE_SAVE_ERROR } from './useSetCareRoutineDone';

export const CARE_ROUTINE_NOTE_SAVE_ERROR = CARE_ROUTINE_SAVE_ERROR;
// The server refused the note (unknown session, a day after today): retrying will not help.
export const CARE_ROUTINE_NOTE_REFUSED_ERROR = 'This note could not be saved.';

// The service codes that mean "no": retrying the same note cannot succeed.
const REFUSED_CODES = ['BAD_USER_INPUT', 'NOT_FOUND', 'FORBIDDEN'];

function isRefused(err: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(err) &&
    err.errors.some((e) =>
      REFUSED_CODES.includes(
        (e.extensions as { code?: string } | undefined)?.code ?? '',
      ),
    )
  );
}

export type SetCareRoutineNoteResult = 'saved' | 'failed' | 'refused';

export type SetCareRoutineNoteArgs = {
  sessionId: string;
  // The note as typed. Blank clears it.
  note: string;
};

// Saves the note of one care routine session (today or a past day), cleaned by the shared rule.
// Supplies `today` from the phone's local date on every call. Resolves to 'saved' (a blank note
// counts: it clears), 'failed' (network or other, try again) or 'refused' (the server said BAD_USER_INPUT, NOT_FOUND
// or FORBIDDEN);
// the caller keeps its editor open on both failures. No optimistic result: the editor only closes
// on a saved note. Once saved, the Tasks tab's "logged today" count is read again (a session with
// a note counts as logged).
export function useSetCareRoutineNote() {
  const client = useApolloClient();
  const [mutate] = useMutation(SET_CARE_ROUTINE_NOTE_MUTATION);

  const setCareRoutineNote = useCallback(
    async ({
      sessionId,
      note,
    }: SetCareRoutineNoteArgs): Promise<SetCareRoutineNoteResult> => {
      try {
        await mutate({
          variables: {
            occurrenceId: sessionId,
            today: toISODateString(new Date()),
            note: normalizeSessionNote(note),
          },
        });
      } catch (err) {
        return isRefused(err) ? 'refused' : 'failed';
      }
      // Not awaited: a slow refresh must not keep the editor open. A failed one is ignored; the
      // Tasks tab catches up on its next load.
      client.refetchQueries({ include: ['CareRoutines'] }).catch(() => {});
      return 'saved';
    },
    [client, mutate],
  );

  return { setCareRoutineNote };
}
