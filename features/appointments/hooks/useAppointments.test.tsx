import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';

import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from './appointmentQueries';
import { useAppointments } from './useAppointments';

// Only Date is faked; timers stay real so Apollo's mock link keeps working.
beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 3, 23, 59, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
});
afterAll(() => jest.useRealTimers());

function visit(id: string, date: string) {
  return {
    __typename: 'AppointmentOccurrence',
    id,
    date,
    timeOfDay: '14:00',
    providerName: 'Dr. Rivera',
    location: 'Clinic',
    modality: 'IN_PERSON',
    prepNotes: null,
    appointment: {
      __typename: 'Appointment',
      id: 'a1',
      title: 'Neurology follow-up',
      notes: null,
      scheduleFrom: date,
      startDate: date,
      visitsRemaining: null,
      repeat: null,
    },
  };
}

function pastVisit(id: string, date: string) {
  return {
    ...visit(id, date),
    outcome: null,
    visitSummary: null,
    needsOutcome: true,
  };
}

// The two other reads, for a day.
function restFor(today: string, count: number) {
  return [
    {
      request: { query: PAST_APPOINTMENTS_QUERY, variables: { today } },
      result: {
        data: { pastAppointmentOccurrences: [pastVisit('p1', '2026-12-01')] },
      },
    },
    {
      request: {
        query: VISITS_NEEDING_OUTCOME_COUNT_QUERY,
        variables: { today },
      },
      result: { data: { visitsNeedingOutcomeCount: count } },
    },
  ];
}

describe('useAppointments', () => {
  it('keeps showing the last list, not a loading state, when the day changes and the list is read again', async () => {
    const mocks = [
      {
        request: {
          query: UPCOMING_APPOINTMENTS_QUERY,
          variables: { today: '2026-12-03' },
        },
        result: { data: { upcomingAppointments: [visit('v1', '2026-12-03')] } },
      },
      {
        request: {
          query: UPCOMING_APPOINTMENTS_QUERY,
          variables: { today: '2026-12-04' },
        },
        delay: 100,
        result: { data: { upcomingAppointments: [visit('v2', '2026-12-10')] } },
      },
      ...restFor('2026-12-03', 1),
      ...restFor('2026-12-04', 2),
    ];
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={mocks as never}>{children}</MockedProvider>
    );
    const { result, rerender } = await renderHook(
      () => useAppointments(false),
      { wrapper },
    );
    await waitFor(() => expect(result.current.upcoming).toHaveLength(1));
    expect(result.current.loading).toBe(false);
    expect(result.current.past).toHaveLength(1);
    expect(result.current.needsOutcomeCount).toBe(1);

    // Midnight passes: the next render asks for the new day.
    jest.setSystemTime(new Date(2026, 11, 4, 0, 1, 0));
    await rerender({});

    expect(result.current.loading).toBe(false);
    expect(result.current.upcoming[0].id).toBe('v1');
    await waitFor(() => expect(result.current.upcoming[0].id).toBe('v2'));
    await waitFor(() => expect(result.current.needsOutcomeCount).toBe(2));
  });
});
