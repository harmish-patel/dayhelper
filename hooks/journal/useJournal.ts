import { Alert } from 'react-native';
import { useMutation, useQuery } from '@apollo/client/react';
import Toast from 'react-native-toast-message';

import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
  SAVE_DAY_FEELING,
} from './journalQueries';

export type Feeling = 'GOOD' | 'MODERATE' | 'DIFFICULT';

// The week strip's entries (one feeling per day) for `from`..`to`, "YYYY-MM-DD".
export function useJournalWeekStrip(from: string, to: string, skip: boolean) {
  const { data, error, refetch } = useQuery(GET_CALENDAR_STRIP, {
    variables: { from, to },
    skip,
  });
  return {
    entries: data?.calendarStrip ?? [],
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
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}

// Saves a day's reflection, then refreshes the strip dot and the day view.
export function useSaveJournalEntry() {
  const [save] = useMutation(SAVE_DAY_FEELING, {
    refetchQueries: ['JournalScreen_CalendarStrip', 'JournalScreen_DayView'],
    onCompleted: () => {
      Toast.show({ type: 'success', text1: 'Entry saved' });
    },
    onError: () => {
      Alert.alert('Could not save entry', 'Please try again.');
    },
  });

  return {
    saveEntry: (date: string, feeling: Feeling, notes: string) =>
      save({
        variables: {
          input: { entryDate: date, overallFeeling: feeling, notes },
        },
      }),
  };
}
