import { useCallback } from 'react';
import Toast from 'react-native-toast-message';
import {
  normalizeJournalEntryInput,
  parseTopics,
} from '@alsli-lite/shared/dist/journal/reflection';

import { JOURNAL_TABLES, saveJournalEntry } from '../../../localdb/journal';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import type { ReflectionDraft } from './journalHookTypes';

// Saves a day's reflection ("Save entry" and "Update entry" are the same upsert; saving a day that
// has an entry replaces the whole entry). The topics line is split and the values cleaned by the
// shared rules, and `today` is the phone's local date inside the data layer. Resolves to true
// once the entry is saved and the strip and day view have re-run, false on any refusal or failure
// (the caller keeps its form and shows JOURNAL_SAVE_ERROR).
export function useSaveJournalEntry() {
  const { store } = useLocalDb();

  const saveEntry = useCallback(
    async (date: string, draft: ReflectionDraft): Promise<boolean> => {
      try {
        if (!store) return false;
        const clean = normalizeJournalEntryInput({
          feeling: draft.feeling,
          note: draft.note,
          energy: draft.energy,
          symptoms: draft.symptoms,
          topics: parseTopics(draft.topicsLine),
        });
        await store.write(JOURNAL_TABLES, (db) =>
          saveJournalEntry(db, {
            entryDate: date,
            overallFeeling: clean.feeling,
            notes: clean.note,
            energyLevel: clean.energy,
            symptoms: clean.symptoms,
            topics: clean.topics,
          }),
        );
      } catch {
        return false;
      }
      Toast.show({ type: 'success', text1: 'Entry saved' });
      return true;
    },
    [store],
  );

  return { saveEntry };
}
