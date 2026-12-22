import { useEffect, useState } from 'react';

import type { MedicationInput } from '../../../shared/types';
import { localToday } from '../../../localdb/clock';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import {
  previewMedicationChange,
  type MedicationChangePreview,
} from '../../../localdb/medications';

const DEBOUNCE_MS = 250;

type Answer = {
  ask: string;
  preview?: MedicationChangePreview;
  error?: Error;
};

// What saving `input` would change, asked of the data layer's planner (a dry run that writes
// nothing), so the sheet can say it before the save. `input` null (the form cannot be sent yet)
// asks nothing. A change of `input` is asked about once typing pauses. `error` is set when the
// read failed or the input was refused (a LocalDataError); always read afresh, never answered from
// a cache. `preview` is only ever the answer for the current `input`; `pending` is true while that
// answer is awaited (typing, or the read). `skip` holds everything back (the sheet is closed).
// With `id` the dry run is of editing that medication.
export function usePreviewMedicationChange(
  input: MedicationInput | null,
  skip = false,
  id?: string,
) {
  const { store } = useLocalDb();
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as MedicationInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const current = settled !== null && JSON.stringify(settled) === key;
  // Only the settled input that is also the current one is asked: a stale one (typing, or the
  // sheet just stopped skipping) would be answered for something the form no longer holds.
  // The local date is part of the key (as `today` is in the connected twin's variables), so a
  // re-render after midnight asks again.
  const ask = current && !skip ? `${localToday()}|${id ?? ''}|${key}` : null;
  const [answer, setAnswer] = useState<Answer>();

  useEffect(() => {
    if (ask === null || !store || settled === null) return;
    let alive = true;
    store
      .read((db) => previewMedicationChange(db, id ?? null, settled))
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
  return {
    preview: answered?.preview,
    error: answered?.error,
    pending: key !== null && !skip && !answered?.error && !answered,
  };
}
