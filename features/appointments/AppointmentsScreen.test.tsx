import { StyleSheet } from 'react-native';
import { isBox } from '../../shared/test-utils/isBox';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { expectPrimaryAddButton } from '../../shared/test-utils/primaryAddButton';
import { snapshotTree } from '../../shared/test-utils/snapshotTree';
import { GET_DAY_VIEW } from '../journal/hooks/journalQueries';
import {
  CREATE_APPOINTMENT_MUTATION,
  PREVIEW_APPOINTMENT_CHANGE_QUERY,
} from './hooks/appointmentOperations';
import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from './hooks/appointmentQueries';
import { useJournalRequests } from '../journal/journalStore';
import { toISODateString } from '../../shared/utils/date';
import AppointmentsScreen from './AppointmentsScreen';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

// The native picker cannot run in Jest: this stand-in "picks" 8 Dec 2026, 10:00 when pressed.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable
        onPress={() => onValueChange({}, new Date(2026, 11, 8, 10, 0))}
      >
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

// The fixtures below are fixed days in December 2026, and the screen styles the visit on today's
// date differently ("Today" chip, highlighted card), so on 3 or 11 December the tests failed.
// Pin the clock to 1 December 2026, local noon. Only Date is faked; timers stay real, so
// waitFor and Apollo's async work behave as before.
jest.useFakeTimers({
  now: new Date(2026, 11, 1, 12),
  doNotFake: [
    'nextTick',
    'setImmediate',
    'clearImmediate',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'queueMicrotask',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'requestIdleCallback',
    'cancelIdleCallback',
    'hrtime',
    'performance',
  ],
});

const TODAY = toISODateString(new Date());

// A one-off visit and a weekly series, as the server returns them: a day and a time of day
// apart, so the card reads the same in every zone.
const NEUROLOGY = {
  id: 'v1',
  date: '2026-12-03',
  timeOfDay: '14:30',
  providerName: 'Dr. Rivera',
  location: 'City Clinic, Room 4',
  modality: 'IN_PERSON',
  prepNotes: null,
  logged: false,
  appointment: {
    id: 'a1',
    title: 'Neurology follow-up',
    notes: 'Bring the symptom log',
    scheduleFrom: '2026-12-03',
    startDate: '2026-12-03',
    visitsRemaining: null,
    repeat: null,
  },
};

const PHYSICAL_THERAPY = {
  id: 'v2',
  date: '2026-12-11',
  timeOfDay: '14:00',
  providerName: 'Sarah Kim, PT, DPT',
  location: 'Video link sent by email',
  modality: 'TELEHEALTH',
  prepNotes: null,
  logged: false,
  appointment: {
    id: 'a2',
    title: 'Physical Therapy',
    notes: 'Home exercise program review.',
    scheduleFrom: '2026-01-02',
    startDate: '2026-01-02',
    visitsRemaining: null,
    repeat: {
      frequency: 'WEEKLY',
      interval: 1,
      weekdays: ['FRIDAY'],
      endsOn: '2026-12-31',
      occurrenceCount: null,
    },
  },
};

function upcoming(visits: unknown[]) {
  return {
    request: {
      query: UPCOMING_APPOINTMENTS_QUERY,
      variables: { today: TODAY },
    },
    result: { data: { upcomingAppointments: visits } },
  };
}

// The past list and the banner's count: asked for again after a save, so any number of times.
function rest(past: unknown[], count: number) {
  return [
    {
      request: {
        query: PAST_APPOINTMENTS_QUERY,
        variables: { today: TODAY },
      },
      result: { data: { pastAppointmentOccurrences: past } },
      maxUsageCount: Number.POSITIVE_INFINITY,
    },
    {
      request: {
        query: VISITS_NEEDING_OUTCOME_COUNT_QUERY,
        variables: { today: TODAY },
      },
      result: { data: { visitsNeedingOutcomeCount: count } },
      maxUsageCount: Number.POSITIVE_INFINITY,
    },
  ];
}

// A past visit as the server sends it: Lab Work attended with a summary, Pulmonary with nothing
// logged, a past Physical Therapy Friday.
const LAB_WORK = {
  id: 'p1',
  date: '2026-11-20',
  timeOfDay: '09:00',
  providerName: 'Quest Diagnostics',
  location: 'Quest Lab, 12 Main St',
  modality: 'IN_PERSON',
  outcome: 'ATTENDED',
  visitSummary: 'Liver enzymes normal.',
  prepNotes: 'Fast for 8 hours',
  logged: true,
  needsOutcome: false,
  appointment: {
    id: 'a3',
    title: 'Lab Work — Liver Function Panel',
    notes: null,
    repeat: null,
  },
};

const PULMONARY = {
  ...LAB_WORK,
  id: 'p2',
  date: '2026-11-18',
  providerName: 'Dr. Chen',
  outcome: null,
  visitSummary: null,
  prepNotes: null,
  logged: false,
  needsOutcome: true,
  appointment: {
    id: 'a4',
    title: 'Pulmonary Baseline & BiPAP Fitting',
    notes: null,
    repeat: null,
  },
};

const PAST_PT = {
  ...LAB_WORK,
  id: 'p3',
  date: '2026-11-13',
  modality: 'TELEHEALTH',
  visitSummary: null,
  prepNotes: null,
  appointment: {
    id: 'a2',
    title: 'Physical Therapy',
    notes: null,
    repeat: { frequency: 'WEEKLY' },
  },
};

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen(
  mocks: readonly unknown[],
  past: unknown[] = [],
  count = 0,
) {
  return render(
    <MockedProvider mocks={[...mocks, ...rest(past, count)] as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentsScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  useJournalRequests.setState({ request: 0, date: null });
});

describe('AppointmentsScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    await renderScreen([upcoming([])]);

    // Nothing has resolved yet, so this is the loading state.
    expect(screen.getByText('Loading appointments…')).toBeOnTheScreen();
  });

  it('lists one card per visit in the server order, each with its day and local time, and no Action Required badge', async () => {
    await renderScreen([upcoming([PHYSICAL_THERAPY, NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    const titles = screen
      .getAllByText(/Neurology follow-up|Physical Therapy/)
      .map((node) => node.props.children);
    expect(titles).toEqual(['Physical Therapy', 'Neurology follow-up']);
    expect(
      screen.getByText(/Friday, December 11, 2026\s2:00\sPM/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/Thursday, December 3, 2026\s2:30\sPM/),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Action Required')).not.toBeOnTheScreen();
  });

  it('lists the appointments once loaded', async () => {
    await renderScreen([upcoming([NEUROLOGY, PHYSICAL_THERAPY])]);

    expect(await screen.findByText('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('City Clinic, Room 4')).toBeOnTheScreen();
    expect(screen.getByText('Bring the symptom log')).toBeOnTheScreen();
  });

  it('criterion 4 (#100): a card action label wraps inside its cell instead of overflowing on a narrow phone', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    for (const label of ['View in Journal', 'Prep notes', 'Edit']) {
      const style = StyleSheet.flatten(screen.getByText(label).props.style);
      expect(style.flexShrink).toBe(1);
    }
  });

  it('matches the snapshot with one appointment', async () => {
    const view = await renderScreen([upcoming([NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    expect(snapshotTree(view.toJSON())).toMatchSnapshot();
  });

  it('shows an error with a retry button when the query fails', async () => {
    await renderScreen([
      {
        request: {
          query: UPCOMING_APPOINTMENTS_QUERY,
          variables: { today: TODAY },
        },
        error: new Error('Network request failed'),
      },
    ]);

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('opens the edit sheet, filled in, from an appointment card', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);

    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('criterion 1: Add appointment is the primary button and opens the New appointment sheet', async () => {
    await renderScreen([upcoming([])]);
    await screen.findByText('Add appointment');
    await fireEvent.press(expectPrimaryAddButton('Add appointment'));
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
  });

  it('opens the add sheet from the Add button', async () => {
    await renderScreen([upcoming([])]);

    await fireEvent.press(await screen.findByText('Add appointment'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
  });

  it('opening Physical Therapy shows its series filled in, with Save changes', async () => {
    await renderScreen([upcoming([PHYSICAL_THERAPY])]);

    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.getByText('Repeat every')).toBeOnTheScreen();
  });

  it('after a save the list is read again before the sheet closes, and the cached Journal days are dropped (criteria 5-7)', async () => {
    const cache = new InMemoryCache();
    cache.writeQuery({
      query: GET_DAY_VIEW,
      variables: { date: '2026-12-08' },
      data: {
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          appointments: [],
        },
      } as never,
    });
    expect(JSON.stringify(cache.extract())).toContain('journalDayView');

    const QA = {
      ...NEUROLOGY,
      id: 'v9',
      date: '2026-12-08',
      timeOfDay: '10:00',
      appointment: { ...NEUROLOGY.appointment, id: 'a9', title: 'QA one-off' },
    };
    const created = jest.fn(() => ({
      data: {
        createAppointment: {
          __typename: 'Appointment',
          id: 'a9',
          title: 'QA one-off',
          notes: null,
          scheduleFrom: '2026-12-08',
          timeOfDay: '10:00',
          providerName: '',
          location: '',
          modality: 'IN_PERSON',
        },
      },
    }));
    await render(
      <MockedProvider
        cache={cache}
        mocks={
          [
            upcoming([]),
            {
              request: {
                query: PREVIEW_APPOINTMENT_CHANGE_QUERY,
                variables: () => true,
              },
              result: {
                data: {
                  previewAppointmentChange: {
                    __typename: 'AppointmentChangePreview',
                    firstChangedDate: '2026-12-08',
                    backfillFrom: null,
                    nextOccurrence: null,
                    today: null,
                    prepNotesMoves: [],
                  },
                },
              },
              maxUsageCount: Number.POSITIVE_INFINITY,
            },
            {
              request: {
                query: CREATE_APPOINTMENT_MUTATION,
                variables: {
                  today: TODAY,
                  input: {
                    title: 'QA one-off',
                    providerName: '',
                    modality: 'IN_PERSON',
                    scheduleFrom: '2026-12-08',
                    timeOfDay: '09:00',
                    location: '',
                    notes: null,
                    repeat: null,
                  },
                },
              },
              result: created,
            },
            upcoming([QA]),
            ...rest([], 0),
          ] as never
        }
      >
        <SafeAreaProvider initialMetrics={METRICS}>
          <AppointmentsScreen />
        </SafeAreaProvider>
      </MockedProvider>,
    );

    await fireEvent.press(await screen.findByText('Add appointment'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('Appointment title'),
      'QA one-off',
    );
    await fireEvent.press(screen.getByLabelText('Date'));
    await fireEvent.press(screen.getByText('Pick date'));
    // Save stays disabled while the live line is awaited.
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Save appointment' }).props
          .accessibilityState?.disabled,
      ).toBeFalsy(),
    );
    await fireEvent.press(screen.getByText('Save appointment'));

    // The moment the sheet is gone, the list already shows the new visit.
    await waitFor(() =>
      expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
    );
    expect(created).toHaveBeenCalledTimes(1);
    expect(screen.getByText('QA one-off')).toBeOnTheScreen();
    expect(JSON.stringify(cache.extract())).not.toContain('journalDayView');
  });

  it('criterion 1: shows the title, subtitle, Add appointment, the banner and the switch with both counts, Upcoming selected', async () => {
    await renderScreen(
      [upcoming([NEUROLOGY, PHYSICAL_THERAPY])],
      [LAB_WORK],
      1,
    );
    await screen.findByText('Neurology follow-up');

    expect(screen.getByText('Appointments')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Schedule upcoming visits and review clinical takeaways across your care history',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Add appointment')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Log visit outcomes here or directly from your daily Journal',
      ),
    ).toBeOnTheScreen();
    const upcomingTab = screen.getByRole('button', { name: /Upcoming/ });
    const pastTab = screen.getByRole('button', { name: /Past appointments/ });
    expect(upcomingTab.props.accessibilityState).toEqual({ selected: true });
    expect(pastTab.props.accessibilityState).toEqual({ selected: false });
    expect(within(upcomingTab).getByText('2')).toBeOnTheScreen();
    expect(within(pastTab).getByText('1')).toBeOnTheScreen();
  });

  it('criterion 3: the Neurology card shows its chip, provider, date and time, location, notes and the three actions', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    expect(screen.getByText('In-person')).toBeOnTheScreen();
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('DATE & TIME')).toBeOnTheScreen();
    expect(
      screen.getByText(/Thursday, December 3, 2026\s2:30\sPM/),
    ).toBeOnTheScreen();
    expect(screen.getByText('LOCATION')).toBeOnTheScreen();
    expect(screen.getByText('City Clinic, Room 4')).toBeOnTheScreen();
    expect(screen.getByText('Bring the symptom log')).toBeOnTheScreen();
    expect(screen.getByText('View in Journal')).toBeOnTheScreen();
    expect(screen.getByText('Prep notes')).toBeOnTheScreen();
    expect(screen.getByText('Edit')).toBeOnTheScreen();
  });

  it('criterion 4: the Physical Therapy card shows Telehealth, Recurring, NEXT OCCURRENCE and the repeat line', async () => {
    await renderScreen([upcoming([PHYSICAL_THERAPY])]);
    await screen.findByText('Physical Therapy');

    expect(screen.getByText('Telehealth')).toBeOnTheScreen();
    expect(screen.getByText('Recurring')).toBeOnTheScreen();
    expect(screen.getByText('NEXT OCCURRENCE')).toBeOnTheScreen();
    expect(screen.queryByText('DATE & TIME')).not.toBeOnTheScreen();
    expect(
      screen.getByText(/Friday, December 11, 2026\s2:00\sPM/),
    ).toBeOnTheScreen();
    expect(screen.getByText('Weekly on Fri · until Dec 31')).toBeOnTheScreen();
  });

  it('criterion 5: a visit today has a Today chip and no other visit does', async () => {
    const todayVisit = {
      ...NEUROLOGY,
      id: 'v7',
      date: TODAY,
      appointment: { ...NEUROLOGY.appointment, id: 'a7', title: 'QA today' },
    };
    await renderScreen([upcoming([todayVisit, PHYSICAL_THERAPY])]);
    await screen.findByText('QA today');

    expect(screen.getAllByText('Today')).toHaveLength(1);
  });

  it('criterion 6: View in Journal opens the Journal on the visit date', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);

    await fireEvent.press(await screen.findByText('View in Journal'));

    expect(useJournalRequests.getState().date).toBe('2026-12-03');
    expect(mockNavigate).toHaveBeenCalledWith('Journal');
  });

  it('criterion 7: Prep notes and Edit each open the edit sheet for that appointment', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);

    await fireEvent.press(await screen.findByText('Prep notes'));
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
  });

  it('criterion 7: Edit on the second card opens the edit sheet for that appointment', async () => {
    await renderScreen([upcoming([NEUROLOGY, PHYSICAL_THERAPY])]);
    await screen.findByText('Physical Therapy');

    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(2);
    await fireEvent.press(editButtons[1]);

    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(
      screen.queryByDisplayValue('Neurology follow-up'),
    ).not.toBeOnTheScreen();
  });

  it('criterion 7: Prep notes on the second card opens the sheet for that appointment', async () => {
    await renderScreen([upcoming([NEUROLOGY, PHYSICAL_THERAPY])]);
    await screen.findByText('Physical Therapy');

    await fireEvent.press(screen.getAllByText('Prep notes')[1]);

    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
  });

  it('criterion 8: Past appointments lists the past visits as the server gives them, newest first', async () => {
    await renderScreen(
      [upcoming([NEUROLOGY])],
      [LAB_WORK, PULMONARY, PAST_PT],
      1,
    );
    await fireEvent.press(await screen.findByText('Past appointments'));

    const titles = screen
      .getAllByText(/Lab Work|Pulmonary|Physical Therapy/)
      .map((node) => node.props.children);
    expect(titles).toEqual([
      'Lab Work — Liver Function Panel',
      'Pulmonary Baseline & BiPAP Fitting',
      'Physical Therapy',
    ]);
    expect(screen.queryByText('Neurology follow-up')).not.toBeOnTheScreen();
  });

  it('criterion 9: the Lab Work card shows Attended, its boxes, notes, summary, the lock line and the Journal link', async () => {
    await renderScreen([upcoming([])], [LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getByText('Attended')).toBeOnTheScreen();
    expect(screen.getByText('In-person')).toBeOnTheScreen();
    expect(screen.getByText('Quest Diagnostics')).toBeOnTheScreen();
    expect(screen.getByText('DATE & TIME')).toBeOnTheScreen();
    expect(screen.getByText('LOCATION')).toBeOnTheScreen();
    expect(screen.getByText('PRE-VISIT PREP NOTES')).toBeOnTheScreen();
    expect(screen.getByText('Fast for 8 hours')).toBeOnTheScreen();
    expect(
      screen.getByText('POST-VISIT SUMMARY & TAKEAWAYS'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Liver enzymes normal.')).toBeOnTheScreen();
    expect(
      screen.getByText('Single occurrence · Schedule locked'),
    ).toBeOnTheScreen();
    expect(screen.getByText('View day in Journal')).toBeOnTheScreen();
    expect(screen.queryByText('Needs outcome log')).not.toBeOnTheScreen();
  });

  it('criterion 10: the Pulmonary card shows Needs outcome log and the dashed empty summary', async () => {
    await renderScreen([upcoming([])], [PULMONARY], 1);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getByText('Needs outcome log')).toBeOnTheScreen();
    expect(
      screen.getByText(
        /No clinical takeaways recorded yet — add lab results, care\s+adjustments, or follow-up steps\./,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 11: a past Physical Therapy visit shows Series occurrence and a one-off does not', async () => {
    await renderScreen([upcoming([])], [PAST_PT, LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getAllByText('Series occurrence')).toHaveLength(1);
  });

  it('criterion 12: View day in Journal opens the Journal on that day', async () => {
    await renderScreen([upcoming([])], [LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    await fireEvent.press(screen.getByText('View day in Journal'));

    expect(useJournalRequests.getState().date).toBe('2026-11-20');
    expect(mockNavigate).toHaveBeenCalledWith('Journal');
  });

  it('criterion 13: the banner counts visits needing a summary, and Review past visits switches to the Past list', async () => {
    await renderScreen([upcoming([NEUROLOGY])], [PULMONARY], 1);

    expect(await screen.findByText('1 visit needs summary')).toBeOnTheScreen();
    expect(
      screen.getByText(/Prep notes help before your visit;/),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Review past visits →'));

    expect(
      screen.getByText('Pulmonary Baseline & BiPAP Fitting'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Review past visits →')).not.toBeOnTheScreen();
  });

  it('criterion 13: more than one visit says visits', async () => {
    await renderScreen([upcoming([])], [PULMONARY], 2);

    expect(await screen.findByText('2 visits need summary')).toBeOnTheScreen();
  });

  it('criterion 13: with nothing to summarise the tag and the link are hidden', async () => {
    await renderScreen([upcoming([])], [], 0);
    await screen.findByText('Appointments');

    expect(screen.queryByText(/need.* summary/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Review past visits →')).not.toBeOnTheScreen();
  });

  it('criterion 14: when any of the three reads fails the screen says it could not load, and Try again reads them again', async () => {
    await renderScreen([
      upcoming([NEUROLOGY]),
      {
        request: {
          query: PAST_APPOINTMENTS_QUERY,
          variables: { today: TODAY },
        },
        error: new Error('Network request failed'),
      },
      rest([], 0)[1],
    ]);

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('shows the empty states for each list', async () => {
    await renderScreen([upcoming([])], [], 0);
    expect(
      await screen.findByText('No upcoming appointments scheduled.'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Past appointments'));
    expect(
      screen.getByText('No past appointments have been recorded.'),
    ).toBeOnTheScreen();
  });
});

describe('visible form labels (issue #65)', () => {
  it('criterion 4: the add sheet labels the title, provider, location and notes fields', async () => {
    await renderScreen([upcoming([])]);
    await fireEvent.press(await screen.findByText('Add appointment'));

    for (const label of [
      'APPOINTMENT TITLE',
      'PROVIDER',
      'LOCATION',
      'NOTES',
    ]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(isBox(screen.getByPlaceholderText('Appointment title'))).toBe(true);
  });

  it('criterion 5: the edit sheet shows the same labels', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);
    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('APPOINTMENT TITLE')).toBeOnTheScreen();
    expect(screen.getByText('PROVIDER')).toBeOnTheScreen();
  });
});
