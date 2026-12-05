import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import Toast from 'react-native-toast-message';
// The reflection rules only (not the package index, which pulls in Node-only code).
import {
  normalizeJournalEntryInput,
  parseTopics,
} from '@alsli-lite/shared/dist/journal/reflection';
// The one-tap preset rule, also by its own file path.
import {
  applyQuickCheckIn,
  QUICK_CHECK_IN_PRESETS,
  type QuickCheckInPreset,
  type QuickCheckInPresetId,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';

import { toISODateString } from '../../../shared/utils/date';

import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
  SAVE_DAY_FEELING,
} from './journalQueries';

export type Feeling = 'GOOD' | 'MODERATE' | 'DIFFICULT';

// The week strip's three reads for `from`..`to`, "YYYY-MM-DD": the reflections (one feeling per
// day), and the dates that have a visit or a care routine. One operation, so one error.
export function useJournalWeekStrip(from: string, to: string, skip: boolean) {
  const { data, error, refetch } = useQuery(GET_CALENDAR_STRIP, {
    variables: { from, to },
    skip,
  });
  const visitDates = useMemo(
    () => new Set((data?.stripVisits ?? []).map((visit) => visit.date)),
    [data],
  );
  const routineDates = useMemo(
    () => new Set((data?.stripRoutines ?? []).map((routine) => routine.date)),
    [data],
  );
  return {
    entries: data?.calendarStrip ?? [],
    visitDates,
    routineDates,
    // False while loading and after an error: the strip then shows no dots at all.
    loaded: data !== undefined,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}

// The composed view of one day: its journal entry, medications with doses, and appointments.
export function useJournalDay(date: string, skip: boolean) {
  const { data, loading, error, refetch } = useQuery(GET_DAY_VIEW, {
    variables: { date },
    skip,
  });
  return {
    day: data?.dayView,
    // How many of the day's visits are logged, counted by the server: the Appointments card's
    // "<logged>/<scheduled> logged".
    appointmentSummary: data?.appointmentSummary,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}

export const JOURNAL_SAVE_ERROR = 'Could not save your reflection. Try again.';

// What the reflection form holds. `topicsLine` is the topics text field as typed.
export type ReflectionDraft = {
  feeling: Feeling;
  energy: number;
  symptoms: string[];
  note: string;
  topicsLine: string;
};

// The shared rules' refusal for a draft (its own words, e.g. a note over 10,000 characters), or
// null when the draft is fine. The form shows it before saving, so the person sees why.
export function reflectionDraftError(draft: ReflectionDraft): string | null {
  try {
    normalizeJournalEntryInput({
      feeling: draft.feeling,
      note: draft.note,
      energy: draft.energy,
      symptoms: draft.symptoms,
      topics: parseTopics(draft.topicsLine),
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : JOURNAL_SAVE_ERROR;
  }
}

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

export const QUICK_CHECK_IN_ERROR =
  'Could not save the check-in. Check your connection and try again.';

export { QUICK_CHECK_IN_PRESETS, type QuickCheckInPreset };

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
