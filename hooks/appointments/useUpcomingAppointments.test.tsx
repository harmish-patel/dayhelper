import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';

import { UPCOMING_APPOINTMENTS_QUERY } from './appointmentQueries';
import { useUpcomingAppointments } from './useUpcomingAppointments';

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
      repeat: null,
    },
  };
}

describe('useUpcomingAppointments', () => {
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
    ];
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={mocks as never}>{children}</MockedProvider>
    );
    const { result, rerender } = await renderHook(
      () => useUpcomingAppointments(false),
      { wrapper },
    );
    await waitFor(() => expect(result.current.appointments).toHaveLength(1));
    expect(result.current.loading).toBe(false);

    // Midnight passes: the next render asks for the new day.
    jest.setSystemTime(new Date(2026, 11, 4, 0, 1, 0));
    await rerender({});

    expect(result.current.loading).toBe(false);
    expect(result.current.appointments[0].id).toBe('v1');
    await waitFor(() => expect(result.current.appointments[0].id).toBe('v2'));
  });
});
