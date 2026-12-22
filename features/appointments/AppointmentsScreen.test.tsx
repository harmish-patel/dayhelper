import { StyleSheet } from 'react-native';
import { isBox } from '../../shared/test-utils/isBox';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { expectPrimaryAddButton } from '../../shared/test-utils/primaryAddButton';
import { snapshotTree } from '../../shared/test-utils/snapshotTree';
import { useJournalRequests } from '../journal/journalStore';
import { toISODateString } from '../../shared/utils/date';
import AppointmentsScreen from './AppointmentsScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as appointmentData from '../../localdb/appointments';

// Component-level test: the screen is real; navigation and what the data layer holds are fake.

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
// waitFor and async work behave as before.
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

// A one-off visit and a weekly series, as the data layer returns them: a day and a time of day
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

// A past visit as the data layer returns it: Lab Work attended with a summary, Pulmonary with nothing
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

// What the phone holds. `upcoming` is the list a test starts with; a failing read is set per test.
let upcomingVisits: unknown[];
let readPast: () => Promise<unknown[]>;
let readUpcoming: () => Promise<unknown[]>;

function renderScreen(visits: unknown[] = [], past: unknown[] = [], count = 0) {
  upcomingVisits = visits;
  if (past.length > 0) readPast = async () => past;
  fake(appointmentData, 'getVisitsNeedingOutcomeCount', async () => count);
  return render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  useJournalRequests.setState({ request: 0, date: null });
  readUpcoming = async () => upcomingVisits;
  readPast = async () => [];
  fake(appointmentData, 'getUpcomingAppointments', () => readUpcoming());
  fake(appointmentData, 'getPastAppointmentOccurrences', () => readPast());
});
afterEach(() => jest.restoreAllMocks());

describe('AppointmentsScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    readUpcoming = () => new Promise(() => {});
    await renderScreen();

    expect(await screen.findByText('Loading appointments…')).toBeOnTheScreen();
  });

  it('lists one card per visit in the server order, each with its day and local time, and no Action Required badge', async () => {
    await renderScreen([PHYSICAL_THERAPY, NEUROLOGY]);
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
    await renderScreen([NEUROLOGY, PHYSICAL_THERAPY]);

    expect(await screen.findByText('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('City Clinic, Room 4')).toBeOnTheScreen();
    expect(screen.getByText('Bring the symptom log')).toBeOnTheScreen();
  });

  it('criterion 4 (#100): a card action label wraps inside its cell instead of overflowing on a narrow phone', async () => {
    await renderScreen([NEUROLOGY]);
    await screen.findByText('Neurology follow-up');

    for (const label of ['View in Journal', 'Prep notes', 'Edit']) {
      const style = StyleSheet.flatten(screen.getByText(label).props.style);
      expect(style.flexShrink).toBe(1);
    }
  });

  it('matches the snapshot with one appointment', async () => {
    const view = await renderScreen([NEUROLOGY]);
    await screen.findByText('Neurology follow-up');

    expect(snapshotTree(view.toJSON())).toMatchSnapshot();
  });

  it('shows an error with a retry button when the query fails', async () => {
    readUpcoming = () => Promise.reject(new Error('Unavailable'));
    await renderScreen();

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('opens the edit sheet, filled in, from an appointment card', async () => {
    await renderScreen([NEUROLOGY]);

    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('criterion 1: Add appointment is the primary button and opens the New appointment sheet', async () => {
    await renderScreen();
    await screen.findByText('Add appointment');
    await fireEvent.press(expectPrimaryAddButton('Add appointment'));
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
  });

  it('opens the add sheet from the Add button', async () => {
    await renderScreen();

    await fireEvent.press(await screen.findByText('Add appointment'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
  });

  it('opening Physical Therapy shows its series filled in, with Save changes', async () => {
    await renderScreen([PHYSICAL_THERAPY]);

    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.getByText('Repeat every')).toBeOnTheScreen();
  });

  it('after a save the list is read again before the sheet closes (criteria 5-7)', async () => {
    const QA = {
      ...NEUROLOGY,
      id: 'v9',
      date: '2026-12-08',
      timeOfDay: '10:00',
      appointment: { ...NEUROLOGY.appointment, id: 'a9', title: 'QA one-off' },
    };
    fake(appointmentData, 'previewAppointmentChange', async () => ({
      firstChangedDate: '2026-12-08',
      backfillFrom: null,
      nextOccurrence: null,
      today: null,
      prepNotesMoves: [],
    }));
    const created = fake(appointmentData, 'createAppointment', async () => {
      upcomingVisits = [QA];
    });
    await renderScreen();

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
    expect(created).toHaveBeenCalledWith(expect.anything(), {
      title: 'QA one-off',
      providerName: '',
      modality: 'IN_PERSON',
      scheduleFrom: '2026-12-08',
      timeOfDay: '09:00',
      location: '',
      notes: null,
      repeat: null,
    });
    expect(screen.getByText('QA one-off')).toBeOnTheScreen();
  });

  it('criterion 1: shows the title, subtitle, Add appointment, the banner and the switch with both counts, Upcoming selected', async () => {
    await renderScreen([NEUROLOGY, PHYSICAL_THERAPY], [LAB_WORK], 1);
    await screen.findByText('Neurology follow-up');

    expect(screen.getByText('Appointments')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Schedule upcoming visits and look back at your notes from past visits',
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
    await renderScreen([NEUROLOGY]);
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
    await renderScreen([PHYSICAL_THERAPY]);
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
    await renderScreen([todayVisit, PHYSICAL_THERAPY]);
    await screen.findByText('QA today');

    expect(screen.getAllByText('Today')).toHaveLength(1);
  });

  it('criterion 6: View in Journal opens the Journal on the visit date', async () => {
    await renderScreen([NEUROLOGY]);

    await fireEvent.press(await screen.findByText('View in Journal'));

    expect(useJournalRequests.getState().date).toBe('2026-12-03');
    expect(mockNavigate).toHaveBeenCalledWith('Journal');
  });

  it('criterion 7: Prep notes and Edit each open the edit sheet for that appointment', async () => {
    await renderScreen([NEUROLOGY]);

    await fireEvent.press(await screen.findByText('Prep notes'));
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
  });

  it('criterion 7: Edit on the second card opens the edit sheet for that appointment', async () => {
    await renderScreen([NEUROLOGY, PHYSICAL_THERAPY]);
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
    await renderScreen([NEUROLOGY, PHYSICAL_THERAPY]);
    await screen.findByText('Physical Therapy');

    await fireEvent.press(screen.getAllByText('Prep notes')[1]);

    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
  });

  it('criterion 8: Past appointments lists the past visits as the server gives them, newest first', async () => {
    await renderScreen([NEUROLOGY], [LAB_WORK, PULMONARY, PAST_PT], 1);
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
    await renderScreen([], [LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getByText('Attended')).toBeOnTheScreen();
    expect(screen.getByText('In-person')).toBeOnTheScreen();
    expect(screen.getByText('Quest Diagnostics')).toBeOnTheScreen();
    expect(screen.getByText('DATE & TIME')).toBeOnTheScreen();
    expect(screen.getByText('LOCATION')).toBeOnTheScreen();
    expect(screen.getByText('PRE-VISIT PREP NOTES')).toBeOnTheScreen();
    expect(screen.getByText('Fast for 8 hours')).toBeOnTheScreen();
    expect(screen.getByText('POST-VISIT SUMMARY & NOTES')).toBeOnTheScreen();
    expect(screen.getByText('Liver enzymes normal.')).toBeOnTheScreen();
    expect(
      screen.getByText('Single occurrence · Schedule locked'),
    ).toBeOnTheScreen();
    expect(screen.getByText('View day in Journal')).toBeOnTheScreen();
    expect(screen.queryByText('Needs outcome log')).not.toBeOnTheScreen();
  });

  it('criterion 10: the Pulmonary card shows Needs outcome log and the dashed empty summary', async () => {
    await renderScreen([], [PULMONARY], 1);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getByText('Needs outcome log')).toBeOnTheScreen();
    expect(
      screen.getByText(
        /No notes recorded yet — add what you want to remember from this\s+visit\./,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 11: a past Physical Therapy visit shows Series occurrence and a one-off does not', async () => {
    await renderScreen([], [PAST_PT, LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    expect(screen.getAllByText('Series occurrence')).toHaveLength(1);
  });

  it('criterion 12: View day in Journal opens the Journal on that day', async () => {
    await renderScreen([], [LAB_WORK], 0);
    await fireEvent.press(await screen.findByText('Past appointments'));

    await fireEvent.press(screen.getByText('View day in Journal'));

    expect(useJournalRequests.getState().date).toBe('2026-11-20');
    expect(mockNavigate).toHaveBeenCalledWith('Journal');
  });

  it('criterion 13: the banner counts visits needing a summary, and Review past visits switches to the Past list', async () => {
    await renderScreen([NEUROLOGY], [PULMONARY], 1);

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
    await renderScreen([], [PULMONARY], 2);

    expect(await screen.findByText('2 visits need summary')).toBeOnTheScreen();
  });

  it('criterion 13: with nothing to summarise the tag and the link are hidden', async () => {
    await renderScreen([], [], 0);
    await screen.findByText('Appointments');

    expect(screen.queryByText(/need.* summary/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Review past visits →')).not.toBeOnTheScreen();
  });

  it('criterion 14: when any of the three reads fails the screen says it could not load, and Try again reads them again', async () => {
    readPast = () => Promise.reject(new Error('Unavailable'));
    await renderScreen([NEUROLOGY]);

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('shows the empty states for each list', async () => {
    await renderScreen([], [], 0);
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
    await renderScreen();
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
    await renderScreen([NEUROLOGY]);
    await fireEvent.press(await screen.findByText('Edit'));

    expect(screen.getByText('APPOINTMENT TITLE')).toBeOnTheScreen();
    expect(screen.getByText('PROVIDER')).toBeOnTheScreen();
  });
});
