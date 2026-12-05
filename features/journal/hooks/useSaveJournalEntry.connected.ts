import { useApolloClient, useMutation } from '@apollo/client/react';
import Toast from 'react-native-toast-message';
import {
  normalizeJournalEntryInput,
  parseTopics,
} from '@alsli-lite/shared/dist/journal/reflection';

import { toISODateString } from '../../../shared/utils/date';

import type { ReflectionDraft } from './journalHookTypes';
import { SAVE_DAY_FEELING } from './journalQueries';

// Saves a day's reflection ("Save entry" and "Update entry" are the same upsert). The topics line
// is split and the values cleaned by the shared rules, and `today` is the phone's local date at the
// moment of the call. Resolves to true once the entry is saved and the strip and day view are
// refreshed, false when the save failed (the caller keeps its form and shows JOURNAL_SAVE_ERROR).
export function useSaveJournalEntry() {
  const client = useApolloClient();
  const [save] = useMutation(SAVE_DAY_FEELING);

  return {
    saveEntry: async (date: string, draft: ReflectionDraft) => {
      try {
        const clean = normalizeJournalEntryInput({
          feeling: draft.feeling,
          note: draft.note,
          energy: draft.energy,
          symptoms: draft.symptoms,
          topics: parseTopics(draft.topicsLine),
        });
        await save({
          variables: {
            today: toISODateString(new Date()),
            input: {
              entryDate: date,
              overallFeeling: clean.feeling,
              notes: clean.note,
              energyLevel: clean.energy,
              symptoms: clean.symptoms,
              topics: clean.topics,
            },
          },
        });
      } catch {
        return false;
      }
      // The entry is saved. A failed refresh must not report a failed save: the strip and day view
      // catch up on their next load.
      try {
        await client.refetchQueries({
          include: ['JournalScreen_CalendarStrip', 'JournalScreen_DayView'],
        });
      } catch {
        // ignored on purpose
      }
      Toast.show({ type: 'success', text1: 'Entry saved' });
      return true;
    },
  };
}
