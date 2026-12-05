import { useApolloClient, useMutation } from '@apollo/client/react';
import { normalizeJournalEntryInput } from '@alsli-lite/shared/dist/journal/reflection';
import {
  applyQuickCheckIn,
  type QuickCheckInPresetId,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';

import { toISODateString } from '../../../shared/utils/date';

import { GET_DAY_VIEW, SAVE_DAY_FEELING } from './journalQueries';

// The one-tap check-in on a day: `applyPreset(date, presetId)` reads the day's entry fresh from the
// server (so what the user wrote is never overwritten with a stale copy), applies the shared preset
// rule, and saves the whole merged entry with the same upsert as the reflection form. Resolves to
// true once saved and the strip and day view are refreshed, false when the read or the save failed.
export function useQuickCheckIn() {
  const client = useApolloClient();
  const [save] = useMutation(SAVE_DAY_FEELING);

  return {
    applyPreset: async (date: string, presetId: QuickCheckInPresetId) => {
      try {
        const { data } = await client.query({
          query: GET_DAY_VIEW,
          variables: { date },
          fetchPolicy: 'network-only',
        });
        const current = data?.dayView.journalEntry;
        const merged = applyQuickCheckIn(
          current
            ? {
                feeling: current.overallFeeling,
                note: current.notes,
                energy: current.energyLevel,
                symptoms: current.symptoms,
                topics: current.topics,
              }
            : null,
          presetId,
        );
        const clean = normalizeJournalEntryInput(merged);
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
      try {
        await client.refetchQueries({
          include: ['JournalScreen_CalendarStrip', 'JournalScreen_DayView'],
        });
      } catch {
        // The check-in is saved; the views catch up on their next load.
      }
      return true;
    },
  };
}
