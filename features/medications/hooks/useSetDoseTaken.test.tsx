import { useQuery } from '@apollo/client/react';
import { act, renderHook } from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactNode } from 'react';
import Toast from 'react-native-toast-message';

import { GET_DAY_VIEW } from '../../journal/hooks/journalQueries';
import {
  MEDICATIONS_LIST_QUERY,
  MEDICATION_DOSES_FOR_DAY_QUERY,
} from './medicationQueries';
import { SET_DOSE_TAKEN_MUTATION } from './setDoseTaken';
import { useSetDoseTaken } from './useSetDoseTaken';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

const DOSE = {
  id: 'dose-1',
  date: '2026-11-27',
  timeOfDay: '07:00',
  dosage: '5 mg',
};

function wrapperFor(mocks: readonly unknown[], cache?: InMemoryCache) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MockedProvider mocks={mocks as never} cache={cache}>
        {children}
      </MockedProvider>
    );
  };
}

describe('useSetDoseTaken', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({
      now: new Date(2026, 10, 28, 23, 50, 0),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setImmediate',
        'nextTick',
        'queueMicrotask',
      ],
    });
  });
  afterEach(() => jest.useRealTimers());

  it("sends the dose's id and the phone's local date as `today`, and returns true", async () => {
    const result = jest.fn(() => ({
      data: {
        setDoseTaken: {
          __typename: 'MedicationDose',
          ...DOSE,
          taken: true,
          takenAt: '2026-11-28T23:50:00.000Z',
        },
      },
    }));
    const { result: hook } = await renderHook(() => useSetDoseTaken(), {
      wrapper: wrapperFor([
        {
          request: {
            query: SET_DOSE_TAKEN_MUTATION,
            variables: {
              doseId: 'dose-1',
              today: '2026-11-28',
              taken: true,
            },
          },
          result,
        },
      ]),
    });

    let ok: boolean | undefined;
    await act(async () => {
      ok = await hook.current.setDoseTaken({ dose: DOSE, taken: true });
    });

    expect(ok).toBe(true);
    expect(result).toHaveBeenCalledTimes(1);
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('shows "Could not save this dose. Try again." and returns false when the request fails', async () => {
    const { result: hook } = await renderHook(() => useSetDoseTaken(), {
      wrapper: wrapperFor([
        {
          request: { query: SET_DOSE_TAKEN_MUTATION, variables: () => true },
          error: new Error('Network request failed'),
        },
      ]),
    });

    let ok: boolean | undefined;
    await act(async () => {
      ok = await hook.current.setDoseTaken({ dose: DOSE, taken: true });
    });

    expect(ok).toBe(false);
    expect(Toast.show).toHaveBeenCalledWith({
      type: 'error',
      text1: 'Could not save this dose. Try again.',
    });
  });

  it('updates the one cached row the Journal and the Medications tab both show for today', async () => {
    // The app's cache has no type policies: the row is normalised by __typename and id.
    const cache = new InMemoryCache();
    const row = {
      __typename: 'MedicationDose' as const,
      id: 'dose-1',
      date: '2026-11-28',
      timeOfDay: '07:00',
      dosage: '10 mg',
      taken: false,
      takenAt: null,
    };
    const medication = {
      __typename: 'Medication' as const,
      id: 'm-bac',
      name: 'Baclofen',
    };
    cache.writeQuery({
      query: GET_DAY_VIEW,
      variables: { date: '2026-11-28' },
      // Generated result types leave out __typename, which the cache needs to normalise.
      data: {
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date: '2026-11-28',
          scheduled: 0,
          logged: 0,
        },
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          appointments: [],
          careRoutines: [],
          medications: [
            {
              __typename: 'MedicationForDate',
              id: 'm-bac:2026-11-28',
              medication,
              note: null,
              doses: [row],
            },
          ],
        },
      } as never,
    });
    cache.writeQuery({
      query: MEDICATION_DOSES_FOR_DAY_QUERY,
      variables: { date: '2026-11-28' },
      data: {
        medicationsForDate: [
          {
            __typename: 'MedicationForDate',
            id: 'm-bac:2026-11-28',
            doses: [{ __typename: 'MedicationDose', id: row.id, taken: false }],
          },
        ],
      } as never,
    });

    const { result: hook } = await renderHook(() => useSetDoseTaken(), {
      wrapper: wrapperFor(
        [
          {
            request: {
              query: SET_DOSE_TAKEN_MUTATION,
              variables: { doseId: 'dose-1', today: '2026-11-28', taken: true },
            },
            result: {
              data: {
                setDoseTaken: {
                  ...row,
                  taken: true,
                  takenAt: '2026-11-28T23:50:00.000Z',
                },
              },
            },
          },
        ],
        cache,
      ),
    });

    await act(async () => {
      await hook.current.setDoseTaken({ dose: row, taken: true });
    });

    const day = cache.readQuery({
      query: GET_DAY_VIEW,
      variables: { date: '2026-11-28' },
    });
    const tab = cache.readQuery({
      query: MEDICATION_DOSES_FOR_DAY_QUERY,
      variables: { date: '2026-11-28' },
    });
    expect(day?.dayView.medications[0].doses[0].taken).toBe(true);
    expect(tab?.medicationsForDate[0].doses[0].taken).toBe(true);
  });

  it('criterion 3: reads the medications list again after a save, so hasLoggedDose is current', async () => {
    const med = (hasLoggedDose: boolean) => ({
      __typename: 'Medication',
      id: 'm-bac',
      name: 'Baclofen',
      category: null,
      dosage: '5 mg',
      frequencyLabel: 'Daily',
      scheduleTimes: ['07:00'],
      startDate: '2026-11-01',
      hasLoggedDose,
      instructions: null,
      refillDate: null,
      prescriber: null,
    });
    const second = jest.fn(() => ({ data: { medications: [med(true)] } }));
    // The list is already in the cache, as it is once the Medications tab has opened.
    const cache = new InMemoryCache();
    cache.writeQuery({
      query: MEDICATIONS_LIST_QUERY,
      variables: { activeOn: '2026-11-28' },
      data: { medications: [med(false)] } as never,
    });
    const mocks = [
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: { doseId: 'dose-1', today: '2026-11-28', taken: true },
        },
        result: {
          data: {
            setDoseTaken: {
              __typename: 'MedicationDose',
              ...DOSE,
              taken: true,
              takenAt: '2026-11-28T23:50:00.000Z',
            },
          },
        },
      },
      {
        request: {
          query: MEDICATIONS_LIST_QUERY,
          variables: { activeOn: '2026-11-28' },
        },
        result: second,
      },
    ];
    const { result: hook } = await renderHook(
      () => ({
        list: useQuery(MEDICATIONS_LIST_QUERY, {
          variables: { activeOn: '2026-11-28' },
        }),
        dose: useSetDoseTaken(),
      }),
      { wrapper: wrapperFor(mocks, cache) },
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(hook.current.list.data?.medications[0].hasLoggedDose).toBe(false);

    await act(async () => {
      await hook.current.dose.setDoseTaken({ dose: DOSE, taken: true });
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(hook.current.list.data?.medications[0].hasLoggedDose).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
