import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  ALSFRS_VISITS_QUERY,
  LATEST_ALSFRS_QUERY,
} from '../hooks/alsfrs/alsfrsOperations';
import { LOG_APPOINTMENT_OUTCOME_MUTATION } from '../hooks/appointments/appointmentOperations';
import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from '../hooks/appointments/appointmentQueries';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
} from '../hooks/journal/journalQueries';
import { toISODateString } from '../utils/date';
import AppointmentsScreen from './AppointmentsScreen';
import JournalScreen from './JournalScreen';
import VisitOutcomeSheet, { type LoggableVisit } from './VisitOutcomeSheet';

// Issue #26: links from the Journal and a visit to where it is acted on. The screens are real,
// the session, navigation and GraphQL server are fake.
jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

const TODAY = toISODateString(new Date());
const PAST_DATE = '2026-11-20';
const FOREVER = Number.POSITIVE_INFINITY;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const FOLLOW_UP = 'Care plan follow-up:';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// ---------------------------------------------------------------- Journal

const STRIP_MOCK = {
  request: { query: GET_CALENDAR_STRIP, variables: () => true },
  result: { data: { calendarStrip: [], stripVisits: [], stripRoutines: [] } },
  maxUsageCount: FOREVER,
};

function journalDay(visitSummary: string | null, outcome: string | null) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date: TODAY } },
    result: {
      data: {
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date: TODAY,
          scheduled: 1,
          logged: visitSummary || outcome ? 1 : 0,
        },
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          careRoutines: [],
          appointments: [
            {
              __typename: 'AppointmentOccurrence',
              providerName: 'Dr. Test',
              id: 'v1',
              timeOfDay: '10:00',
              outcome,
              visitSummary,
              logged: Boolean(visitSummary || outcome),
              prepNotes: null,
              appointment: {
                __typename: 'Appointment',
                id: 'a1',
                title: 'Pulmonary Baseline',
                notes: null,
              },
            },
          ],
        },
      },
    },
    maxUsageCount: FOREVER,
  };
}

async function renderJournal(mocks: readonly unknown[]) {
  return await render(
    <MockedProvider
      mocks={[STRIP_MOCK, ...mocks] as never}
      cache={new InMemoryCache()}
    >
      <SafeAreaProvider initialMetrics={METRICS}>
        <JournalScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

describe('Journal, links to where a day is acted on (issue #26)', () => {
  it('criterion 1: "Manage medications", "Manage appointments" and "Manage routines" open the Medications, Appointments and Tasks tabs', async () => {
    await renderJournal([journalDay(null, null)]);

    await fireEvent.press(await screen.findByText('Manage medications'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Medications');
    await fireEvent.press(screen.getByText('Manage appointments'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Appointments');
    await fireEvent.press(screen.getByText('Manage routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Tasks');
    expect(mockNavigate).toHaveBeenCalledTimes(3);
  });

  it('criterion 5: a saved summary shows the follow-up line, even with no outcome, and its links open the Medications and Tasks tabs', async () => {
    await renderJournal([journalDay('Liver panel normal.', null)]);

    expect(await screen.findByText(FOLLOW_UP)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Update medications'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Medications');
    await fireEvent.press(screen.getByText('Update routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Tasks');
    expect(screen.getByText('Update ALSFRS-R')).toBeOnTheScreen();
  });

  it('criterion 5: "Update ALSFRS-R" on the Journal day opens the sheet with that visit and its day', async () => {
    await renderJournal([
      journalDay('Liver panel normal.', 'ATTENDED'),
      { request: { query: LATEST_ALSFRS_QUERY }, result: LATEST },
      alsfrsVisits([
        visit('v1', 'a1', 'Pulmonary Baseline', TODAY, 'ATTENDED', 'Dr. Osei'),
      ]),
    ]);

    await fireEvent.press(await screen.findByText('Update ALSFRS-R'));

    expect(
      await screen.findByText('Update scores after a visit'),
    ).toBeOnTheScreen();
    expect(
      await screen.findByText(/Today \(.*\) — Pulmonary Baseline · Dr\. Osei/),
    ).toBeOnTheScreen();
  });

  it('criterion 8: a visit with no saved summary has no follow-up line', async () => {
    await renderJournal([journalDay(null, 'ATTENDED')]);

    expect(await screen.findByText('Pulmonary Baseline')).toBeOnTheScreen();
    expect(screen.queryByText(FOLLOW_UP)).not.toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------- ALSFRS-R reads

const LATEST = {
  data: {
    functionalAssessments: [
      {
        __typename: 'FunctionalAssessment',
        id: 'f1',
        assessmentDate: '2026-11-01',
        bulbar: 9,
        fineMotor: 8,
        grossMotor: 7,
        respiratory: 10,
      },
    ],
  },
};

function visit(
  id: string,
  appointmentId: string,
  title: string,
  date: string,
  outcome: string | null,
  providerName = 'Quest Diagnostics',
) {
  return {
    __typename: 'AppointmentOccurrence',
    id,
    date,
    timeOfDay: '09:00',
    providerName,
    outcome,
    appointment: { __typename: 'Appointment', id: appointmentId, title },
  };
}

function alsfrsVisits(visits: ReturnType<typeof visit>[]) {
  return {
    request: { query: ALSFRS_VISITS_QUERY, variables: { today: TODAY } },
    result: () => ({
      data: {
        todayVisits: visits.filter((v) => v.date === TODAY),
        pastVisits: visits.filter((v) => v.date !== TODAY),
      },
    }),
    maxUsageCount: FOREVER,
  };
}

// ---------------------------------------------------------------- Appointments

type Stored = { outcome: string | null; visitSummary: string | null };

function pastVisit(id: string, title: string, stored: Stored) {
  return {
    __typename: 'AppointmentOccurrence',
    id,
    date: PAST_DATE,
    timeOfDay: '09:00',
    providerName: 'Quest Diagnostics',
    location: 'Quest Lab, 12 Main St',
    modality: 'IN_PERSON',
    outcome: stored.outcome,
    visitSummary: stored.visitSummary,
    prepNotes: null,
    logged: stored.outcome !== null || Boolean(stored.visitSummary),
    needsOutcome: stored.outcome === null && !stored.visitSummary,
    appointment: {
      __typename: 'Appointment',
      id: `a-${id}`,
      title,
      notes: null,
      repeat: null,
    },
  };
}

function appointmentsServer(past: unknown[], extra: unknown[] = []) {
  return [
    {
      request: {
        query: UPCOMING_APPOINTMENTS_QUERY,
        variables: { today: TODAY },
      },
      result: { data: { upcomingAppointments: [] } },
      maxUsageCount: FOREVER,
    },
    {
      request: { query: PAST_APPOINTMENTS_QUERY, variables: { today: TODAY } },
      result: { data: { pastAppointmentOccurrences: past } },
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: VISITS_NEEDING_OUTCOME_COUNT_QUERY,
        variables: { today: TODAY },
      },
      result: { data: { visitsNeedingOutcomeCount: 0 } },
      maxUsageCount: FOREVER,
    },
    ...extra,
  ];
}

async function renderPast(mocks: readonly unknown[]) {
  const view = await render(
    <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentsScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
  await fireEvent.press(await screen.findByText('Past appointments'));
  return view;
}

describe('Appointments Past list, care plan follow-up (issue #26)', () => {
  const LAB = pastVisit('p1', 'Lab Work — Liver Function Panel', {
    outcome: 'ATTENDED',
    visitSummary: 'Liver panel normal.',
  });

  it('criterion 2: a past visit with a summary shows "Care plan follow-up" with the three links under it', async () => {
    await renderPast(appointmentsServer([LAB]));

    expect(await screen.findByText('Liver panel normal.')).toBeOnTheScreen();
    expect(screen.getByText(FOLLOW_UP)).toBeOnTheScreen();
    expect(screen.getByText('Update medications')).toBeOnTheScreen();
    expect(screen.getByText('Update routines')).toBeOnTheScreen();
    expect(screen.getByText('Update ALSFRS-R')).toBeOnTheScreen();
  });

  it('criterion 3: "Update medications" opens the Medications tab and "Update routines" the Tasks tab', async () => {
    await renderPast(appointmentsServer([LAB]));

    await fireEvent.press(await screen.findByText('Update medications'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Medications');
    await fireEvent.press(screen.getByText('Update routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Tasks');
  });

  it('criterion 4: "Update ALSFRS-R" opens "Update scores after a visit" with that visit and its date chosen', async () => {
    await renderPast(
      appointmentsServer(
        [LAB],
        [
          { request: { query: LATEST_ALSFRS_QUERY }, result: LATEST },
          alsfrsVisits([
            visit(
              'p1',
              'a-p1',
              'Lab Work — Liver Function Panel',
              PAST_DATE,
              'ATTENDED',
            ),
          ]),
        ],
      ),
    );

    await fireEvent.press(await screen.findByText('Update ALSFRS-R'));

    expect(
      await screen.findByText('Update scores after a visit'),
    ).toBeOnTheScreen();
    expect(
      await screen.findByText(
        'Nov 20 — Lab Work — Liver Function Panel · Quest Diagnostics',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Nov 20, 2026')).toBeOnTheScreen();
  });

  it('criterion 8: a past visit with no summary has no follow-up line', async () => {
    await renderPast(
      appointmentsServer([
        pastVisit('p2', 'Pulmonary Baseline & BiPAP Fitting', {
          outcome: 'ATTENDED',
          visitSummary: null,
        }),
      ]),
    );

    expect(
      await screen.findByText('Pulmonary Baseline & BiPAP Fitting'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(FOLLOW_UP)).not.toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------- Outcome sheet

const OPEN_VISIT: LoggableVisit = {
  id: 'v9',
  date: TODAY,
  timeOfDay: '09:30',
  providerName: 'Dr. Rivera',
  location: 'City Clinic',
  modality: 'IN_PERSON',
  prepNotes: null,
  appointment: { id: 'a9', title: 'QA link visit' },
};

const BOX_TITLE = 'Did your care team score ALSFRS-R at this visit?';
const BOX_HINT =
  'Pre-filled with your last check-in so you only adjust changed domains.';

type Saved = { occurrenceId: string; outcome: string; visitSummary: string };

function saveMock(calls: Saved[], fail = false) {
  return {
    request: {
      query: LOG_APPOINTMENT_OUTCOME_MUTATION,
      variables: () => true,
    },
    ...(fail
      ? { error: new Error('Network request failed') }
      : {
          result: (variables: Saved) => {
            calls.push(variables);
            return {
              data: {
                logAppointmentOutcome: {
                  __typename: 'AppointmentOccurrence',
                  id: variables.occurrenceId,
                  outcome: variables.outcome,
                  visitSummary: variables.visitSummary,
                  logged: true,
                },
              },
            };
          },
        }),
    maxUsageCount: FOREVER,
  };
}

async function renderOutcomeSheet(
  mocks: readonly unknown[],
  onUpdateAlsfrs: jest.Mock = jest.fn(),
  onClose: jest.Mock = jest.fn(),
) {
  await render(
    <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <VisitOutcomeSheet
          visible
          visit={OPEN_VISIT}
          onClose={onClose}
          onUpdateAlsfrs={onUpdateAlsfrs}
        />
      </SafeAreaProvider>
    </MockedProvider>,
  );
  return { onUpdateAlsfrs, onClose };
}

describe('Outcome sheet, ALSFRS-R box (issue #26)', () => {
  it('criterion 6: with Attended the box and its "Update ALSFRS-R" button show; with Cancelled or Missed they are hidden', async () => {
    await renderOutcomeSheet([]);

    expect(screen.getByText(BOX_TITLE)).toBeOnTheScreen();
    expect(screen.getByText(BOX_HINT)).toBeOnTheScreen();
    expect(screen.getByText('Update ALSFRS-R')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Visit outcome: Cancelled'));
    expect(screen.queryByText(BOX_TITLE)).not.toBeOnTheScreen();
    expect(screen.queryByText('Update ALSFRS-R')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Visit outcome: Missed'));
    expect(screen.queryByText(BOX_TITLE)).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Visit outcome: Attended'));
    expect(screen.getByText(BOX_TITLE)).toBeOnTheScreen();
  });

  it('criterion 7: "Update ALSFRS-R" saves the outcome and summary first, then closes the sheet and opens the ALSFRS-R sheet for that visit', async () => {
    const calls: Saved[] = [];
    const { onUpdateAlsfrs, onClose } = await renderOutcomeSheet([
      saveMock(calls),
    ]);

    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'QA linked',
    );
    await fireEvent.press(screen.getByText('Update ALSFRS-R'));

    await waitFor(() => expect(onUpdateAlsfrs).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([
      expect.objectContaining({
        occurrenceId: 'v9',
        outcome: 'ATTENDED',
        visitSummary: 'QA linked',
      }),
    ]);
    expect(onUpdateAlsfrs).toHaveBeenCalledWith(OPEN_VISIT);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('criterion 7: when the save fails the sheet stays open with an error and the ALSFRS-R sheet does not open', async () => {
    const { onUpdateAlsfrs, onClose } = await renderOutcomeSheet([
      saveMock([], true),
    ]);

    await fireEvent.press(screen.getByText('Update ALSFRS-R'));

    expect(
      await screen.findByText('Could not save this visit. Try again.'),
    ).toBeOnTheScreen();
    await settle();
    expect(onUpdateAlsfrs).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
