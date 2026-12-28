import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  createAppointment,
  getAppointmentsForDate,
} from '../../localdb/appointments';
import {
  createCareRoutine,
  getCareRoutinesForDate,
} from '../../localdb/careRoutines';
import { getJournalEntriesInRange } from '../../localdb/journal';
import {
  createMedication,
  getMedicationsForDate,
} from '../../localdb/medications';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  NEXT_DAY,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import {
  initialForm as appointmentForm,
  toAppointmentInput,
} from '../appointments/hooks/appointmentForm';
import {
  initialForm as careForm,
  toCareRoutineInput,
} from '../careRoutines/hooks/careRoutineForm';
import JournalScreen from './JournalScreen';

// The Journal left open past midnight, over the real hooks and data layer.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const D_LABEL = 'Saturday, December 5, 2026';
const NEXT_LABEL = 'Sunday, December 6, 2026';

async function seed(): Promise<LocalDb> {
  const db = await openTestDb();
  await createMedication(db, {
    name: 'Aspirin',
    refillDate: null,
    frequencyLabel: null,
    instructions: null,
    scheduleTimes: ['08:00'],
    startDate: D,
  });
  await createCareRoutine(
    db,
    toCareRoutineInput({ ...careForm(D), title: 'Stretch' })!,
    D,
  );
  for (const [title, date] of [
    ['Check-up', D],
    ['Dentist', NEXT_DAY],
  ] as const) {
    await createAppointment(
      db,
      toAppointmentInput({ ...appointmentForm(date), title }, D)!,
    );
  }
  return db;
}

async function openJournal(): Promise<LocalDb> {
  const db = await seed();
  await render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
  );
  await screen.findByText(`Today — ${D_LABEL}`);
  await screen.findByText('Aspirin');
  return db;
}

const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const taken = async (db: LocalDb, date: string) =>
  (await getMedicationsForDate(db, date))[0]!.doses[0]!.taken;

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.useRealTimers();
  restoreLocalClock();
});

describe('Journal left open past midnight (story #55)', () => {
  it('criterion 1: shows the new day as Today without a tap, and a dose ticked then is stored under it', async () => {
    const db = await openJournal();

    await passMidnight();

    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    await press(await screen.findByLabelText('Mark Aspirin 8:00 AM taken'));
    await screen.findByLabelText('Mark Aspirin 8:00 AM not taken');
    expect(await taken(db, NEXT_DAY)).toBe(true);
    expect(await taken(db, D)).toBe(false);
  });

  it('criterion 1: still moves on after an earlier day was visited and left with Today', async () => {
    await openJournal();
    await press(screen.getByLabelText(/^Friday, December 4/));
    await press(screen.getByText('Today'));

    await passMidnight();

    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
  });

  it('criterion 2: Today shows the real current day', async () => {
    await openJournal();
    await passMidnight();
    await press(screen.getByLabelText('Previous week'));
    await screen.findByText('Sunday, November 29, 2026');

    await press(screen.getByText('Today'));

    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
  });

  it('criterion 3: an earlier day the person chose stays on screen', async () => {
    await openJournal();
    await press(screen.getByLabelText(/^Friday, December 4/));
    await screen.findByText('Friday, December 4, 2026');

    await passMidnight();

    expect(screen.getByText('Friday, December 4, 2026')).toBeOnTheScreen();
    expect(screen.queryByText(/^Today — /)).toBeNull();
    await press(screen.getByText('Today'));
    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
  });

  it('criterion 3: a day tapped just after midnight, before the app has looked, stays', async () => {
    await openJournal();
    await press(screen.getByLabelText(/^Friday, December 4/));
    jest.setSystemTime(new Date(2026, 11, 6, 0, 0, 1));

    await press(screen.getByLabelText(/^Saturday, December 5/));
    await passMidnight();

    expect(screen.getByText(D_LABEL)).toBeOnTheScreen();
  });

  it('criterion 4: a half-written journal entry stays and saves under its day, then the Journal moves on', async () => {
    const db = await openJournal();
    await type('Journal entry', 'A quiet evening');
    await type('Topics', 'sleep');

    await passMidnight();

    expect(screen.getByDisplayValue('A quiet evening')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('sleep')).toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    expect(await getJournalEntriesInRange(db, D, NEXT_DAY)).toEqual([
      expect.objectContaining({
        entryDate: D,
        notes: 'A quiet evening',
        topics: ['sleep'],
      }),
    ]);
  });

  it('criterion 4: the Journal moves on once the unsaved text is cleared', async () => {
    await openJournal();
    await type('Topics', 'sleep');
    await passMidnight();
    expect(screen.getByText(D_LABEL)).toBeOnTheScreen();

    await type('Topics', '');

    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
  });

  it('criterion 4: a half-written medication note stays and saves under its day', async () => {
    const db = await openJournal();
    await press(screen.getByLabelText('Add note for Aspirin'));
    await type('Note', 'Took late');

    await passMidnight();

    expect(screen.getByDisplayValue('Took late')).toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    expect((await getMedicationsForDate(db, D))[0]!.note).toBe('Took late');
    expect((await getMedicationsForDate(db, NEXT_DAY))[0]!.note).toBeNull();
  });

  it('criterion 4: a half-written task note stays and saves under its day', async () => {
    const db = await openJournal();
    await press(screen.getByLabelText('Add note for Stretch'));
    await type('Task note', 'Short one');

    await passMidnight();

    expect(screen.getByDisplayValue('Short one')).toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    expect((await getCareRoutinesForDate(db, D))[0]!.note).toBe('Short one');
    expect((await getCareRoutinesForDate(db, NEXT_DAY))[0]!.note).toBeNull();
  });

  it('criterion 4: a half-written visit summary stays and saves on that visit', async () => {
    const db = await openJournal();
    await press(screen.getByRole('button', { name: 'Add outcome' }));
    await type('Summary and notes', 'All fine');

    await passMidnight();

    expect(screen.getByDisplayValue('All fine')).toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'Save summary' }));
    expect(await screen.findByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    expect((await getAppointmentsForDate(db, D))[0]!.visitSummary).toBe(
      'All fine',
    );
  });

  it('criterion 4: notes beforehand being written for tomorrow stay open when it becomes today', async () => {
    const db = await openJournal();
    // Tomorrow is in the next week.
    await press(screen.getByLabelText('Next week'));
    await press(screen.getByLabelText(/^Saturday, December 12/));
    await press(screen.getByLabelText(/^Sunday, December 6/));
    await screen.findByText('Dentist');
    await press(screen.getByRole('button', { name: 'Add notes' }));
    await type('Notes', 'Ask about the filling');

    await passMidnight();

    expect(screen.getByText(`Today — ${NEXT_LABEL}`)).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Ask about the filling')).toBeOnTheScreen();
    await press(screen.getByRole('button', { name: 'Save notes' }));
    await waitFor(async () =>
      expect((await getAppointmentsForDate(db, NEXT_DAY))[0]!.prepNotes).toBe(
        'Ask about the filling',
      ),
    );
  });
});
