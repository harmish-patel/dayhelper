import { useEffect, useState } from 'react';

import type { CareRoutineInput } from '../../../shared/types';
import {
  previewCareRoutineChange,
  type CareRoutineChangePreview,
} from '../../../localdb/careRoutines';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { isNotFoundError } from '../../../shared/utils/dataErrors';

const DEBOUNCE_MS = 250;

type Answer = {
  ask: string;
  preview?: CareRoutineChangePreview;
  error?: Error;
};

// What saving `input` would change, asked of the data layer's planner (a dry run that writes
// nothing), so the sheet can say it before the save. `input` null (the form cannot be sent yet)
// asks nothing. A change of `input` is asked about once typing pauses. `today` is the phone's
// local date, fixed by the caller (it is part of the question, so a re-render after midnight asks
// again). `error` is set when the read failed or the input was refused (a LocalDataError); always
// read afresh, never answered from a cache. `preview` is only ever the answer for the current
// `input`; `pending` is true while that answer is awaited. `skip` holds everything back (the sheet
// is closed, or nothing differs from what is stored). With `id` the dry run is of editing that
// routine; if the data layer says it is gone (NOT_FOUND) `gone` is true, so the caller can
// close the sheet (every live query has already re-read after the write that removed it).
export function usePreviewCareRoutineChange(
  input: CareRoutineInput | null,
  today: string,
  skip = false,
  id?: string,
) {
  const { store } = useLocalDb();
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as CareRoutineInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const current = settled !== null && JSON.stringify(settled) === key;
  // Only the settled input that is also the current one is asked: a stale one (typing, or the
  // sheet just stopped skipping) would be answered for something the form no longer holds.
  const ask = current && !skip ? `${today}|${id ?? ''}|${key}` : null;
  const [answer, setAnswer] = useState<Answer>();

  useEffect(() => {
    if (ask === null || !store || settled === null) return;
    let alive = true;
    store
      .read((db) => previewCareRoutineChange(db, id ?? null, settled, today))
      .then(
        (preview) => alive && setAnswer({ ask, preview }),
        (error: unknown) =>
          alive &&
          setAnswer({
            ask,
            error: error instanceof Error ? error : new Error(String(error)),
          }),
      );
    return () => {
      alive = false;
      // Never answered from an earlier ask: reopening the sheet reads afresh.
      setAnswer(undefined);
    };
    // `settled` is the parsed form of `ask`'s input; `ask` is the dependency that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, store]);

  const answered = ask !== null && answer?.ask === ask ? answer : undefined;
  // No store (the data is not open): the preview can never be answered, so say so.
  const unavailable =
    ask !== null && !store ? new Error('The data is not ready.') : undefined;
  const failure = answered?.error ?? unavailable;
  return {
    preview: answered?.preview,
    error: failure,
    gone: id !== undefined && isNotFoundError(answered?.error),
    pending: key !== null && !skip && !answered && !unavailable,
  };
}
