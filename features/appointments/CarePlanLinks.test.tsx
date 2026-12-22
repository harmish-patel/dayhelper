import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { toISODateString } from '../../shared/utils/date';
import AppointmentsScreen from './AppointmentsScreen';
import JournalScreen from '../journal/JournalScreen';
import VisitOutcomeSheet, { type LoggableVisit } from './VisitOutcomeSheet';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as appointmentData from '../../localdb/appointments';
import * as alsfrsData from '../../localdb/alsfrs';
import * as routineData from '../../localdb/careRoutines';
import * as dayViewData from '../../localdb/dayView';
import * as journalData from '../../localdb/journal';

// Links from the Journal and a visit to where it is acted on. The screens are real,
// navigation and what the data layer holds are fake.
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
afterEach(() => jest.restoreAllMocks());

const TODAY = toISODateString(new Date());
const PAST_DATE = '2026-11-20';
const FOLLOW_UP = 'Next steps:';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// ---------------------------------------------------------------- Journal

// The week strip's three reads: no dots.
function emptyStrip() {
  fake(journalData, 'getJournalEntriesInRange', async () => []);
  fake(appointmentData, 'getAppointmentOccurrencesInRange', async () => []);
  fake(routineData, 'getCareRoutineOccurrencesInRange', async () => []);
}

function journalDay(visitSummary: string | null, outcome: string | null) {
  return () => {
    fake(dayViewData, 'getJournalDayView', async () => ({
      date: TODAY,
      journalEntry: null,
      medications: [],
      careRoutines: [],
      appointments: [
        {
          providerName: 'Dr. Test',
          id: 'v1',
          timeOfDay: '10:00',
          outcome,
          visitSummary,
          logged: Boolean(visitSummary || outcome),
          prepNotes: null,
          appointment: {
            id: 'a1',
            title: 'Pulmonary Baseline',
            notes: null,
          },
        },
      ],
    }));
  };
}

async function renderJournal(installs: readonly (() => void)[]) {
  emptyStrip();
  installs.forEach((install) => install());
  return await render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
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
      latestAlsfrs,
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

const LATEST = [
  {
    id: 'f1',
    assessmentDate: '2026-11-01',
    bulbar: 9,
    fineMotor: 8,
    grossMotor: 7,
    respiratory: 10,
  },
];
const latestAlsfrs = () => {
  fake(alsfrsData, 'getFunctionalAssessments', async () => LATEST);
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
    id,
    date,
    timeOfDay: '09:00',
    providerName,
    outcome,
    appointment: { id: appointmentId, title },
  };
}

function alsfrsVisits(visits: ReturnType<typeof visit>[]) {
  return () => {
    fake(alsfrsData, 'getAlsfrsVisits', async () => ({
      todayVisits: visits.filter((v) => v.date === TODAY),
      pastVisits: visits.filter((v) => v.date !== TODAY),
    }));
  };
}

// ---------------------------------------------------------------- Appointments

type Stored = { outcome: string | null; visitSummary: string | null };

function pastVisit(id: string, title: string, stored: Stored) {
  return {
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
      id: `a-${id}`,
      title,
      notes: null,
      repeat: null,
    },
  };
}

function appointmentsData(past: unknown[], extra: (() => void)[] = []) {
  return [
    () => {
      fake(appointmentData, 'getUpcomingAppointments', async () => []);
      fake(appointmentData, 'getPastAppointmentOccurrences', async () => past);
      fake(appointmentData, 'getVisitsNeedingOutcomeCount', async () => 0);
    },
    ...extra,
  ];
}

async function renderPast(installs: readonly (() => void)[]) {
  installs.forEach((install) => install());
  const view = await render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
  await fireEvent.press(await screen.findByText('Past appointments'));
  return view;
}

describe('Appointments Past list, care plan follow-up (issue #26)', () => {
  const LAB = pastVisit('p1', 'Lab Work — Liver Function Panel', {
    outcome: 'ATTENDED',
    visitSummary: 'Liver panel normal.',
  });

  it('criterion 2: a past visit with a summary shows "Next steps" with the three links under it', async () => {
    await renderPast(appointmentsData([LAB]));

    expect(await screen.findByText('Liver panel normal.')).toBeOnTheScreen();
    expect(screen.getByText(FOLLOW_UP)).toBeOnTheScreen();
    expect(screen.getByText('Update medications')).toBeOnTheScreen();
    expect(screen.getByText('Update routines')).toBeOnTheScreen();
    expect(screen.getByText('Update ALSFRS-R')).toBeOnTheScreen();
  });

  it('criterion 3: "Update medications" opens the Medications tab and "Update routines" the Tasks tab', async () => {
    await renderPast(appointmentsData([LAB]));

    await fireEvent.press(await screen.findByText('Update medications'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Medications');
    await fireEvent.press(screen.getByText('Update routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Tasks');
  });

  it('criterion 4: "Update ALSFRS-R" opens "Update scores after a visit" with that visit and its date chosen', async () => {
    await renderPast(
      appointmentsData(
        [LAB],
        [
          latestAlsfrs,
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
      appointmentsData([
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

async function renderOutcomeSheet(
  calls: Saved[] = [],
  fail = false,
  onUpdateAlsfrs: jest.Mock = jest.fn(),
  onClose: jest.Mock = jest.fn(),
) {
  fake(
    appointmentData,
    'logAppointmentOutcome',
    async (
      _db,
      occurrenceId: string,
      outcome: string,
      visitSummary: string,
    ) => {
      if (fail) throw new Error('Unavailable');
      calls.push({ occurrenceId, outcome, visitSummary });
    },
  );
  await render(
    <LocalDbHarness>
      <VisitOutcomeSheet
        visible
        visit={OPEN_VISIT}
        onClose={onClose}
        onUpdateAlsfrs={onUpdateAlsfrs}
      />
    </LocalDbHarness>,
  );
  await screen.findByText(BOX_TITLE);
  return { onUpdateAlsfrs, onClose };
}

describe('Outcome sheet, ALSFRS-R box (issue #26)', () => {
  it('criterion 6: with Attended the box and its "Update ALSFRS-R" button show; with Cancelled or Missed they are hidden', async () => {
    await renderOutcomeSheet();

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
    const { onUpdateAlsfrs, onClose } = await renderOutcomeSheet(calls);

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
    const { onUpdateAlsfrs, onClose } = await renderOutcomeSheet([], true);

    await fireEvent.press(screen.getByText('Update ALSFRS-R'));

    expect(
      await screen.findByText('Could not save this visit. Try again.'),
    ).toBeOnTheScreen();
    await settle();
    expect(onUpdateAlsfrs).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
