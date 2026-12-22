import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { MedicationInput } from '../../shared/types';
import { openDatabase } from '../../localdb/expoSqlite';
import {
  createMedication,
  getMedicationsForDate,
  setDoseTaken,
} from '../../localdb/medications';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { STOP_ERROR } from './MedicationSheet';
import MedicationsScreen from './MedicationsScreen';

// The Remove / Stop taking choice and the refusal message of the medication sheet in the local
// app: the real screen, sheet, hooks and data layer over the Node SQLite.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

const FORM: MedicationInput = {
  name: 'Gabapentin',
  category: 'SYMPTOM_MANAGEMENT',
  dosage: '300 mg',
  frequencyLabel: 'Once daily',
  scheduleTimes: ['08:00'],
  startDate: TODAY,
  prescriber: null,
  instructions: null,
  refillDate: null,
};

async function openDb(): Promise<LocalDb> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

async function openSheet() {
  await render(
    <LocalDbHarness>
      <MedicationsScreen />
    </LocalDbHarness>,
  );
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Edit Gabapentin' }),
  );
  await screen.findByText('Save changes');
}

function pressDialog(alert: jest.SpyInstance, label: string) {
  const buttons = alert.mock.calls[0]![2] as {
    text: string;
    onPress?: () => void;
  }[];
  buttons.find((b) => b.text === label)!.onPress?.();
}

beforeEach(() => {
  jest.useFakeTimers({
    now: TEST_NOW,
    advanceTimers: true,
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetLocalDataForTests();
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('Local medication sheet: Remove or Stop taking', () => {
  it('criterion 6: a medication that starts today with nothing ticked offers Remove', async () => {
    const db = await openDb();
    await createMedication(db, FORM);
    await openSheet();

    expect(screen.getByRole('button', { name: 'Remove' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Stop taking' })).toBeNull();
  });

  it('criterion 6: a medication that starts today with a ticked dose offers Stop taking, not Remove, and discontinuing keeps the dose', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await openDb();
    const created = await createMedication(db, FORM);
    const [today] = await getMedicationsForDate(db, TODAY);
    await setDoseTaken(db, today!.doses[0]!.id, true);
    await openSheet();

    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Stop taking' }));
    pressDialog(alert, 'Stop taking');

    await waitFor(async () =>
      expect(
        (
          await db.get<{ end_date: string }>(
            'SELECT end_date FROM medications WHERE id = ?',
            [created.id],
          )
        )?.end_date,
      ).toBe('2026-12-04'),
    );
    expect(
      await db.all(
        'SELECT id FROM medication_doses WHERE taken_at IS NOT NULL',
      ),
    ).toHaveLength(1);
  });

  it('criterion 2: a Remove refused because a dose was ticked meanwhile shows the shared refusal, not "Try again", and keeps the dose', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await openDb();
    await createMedication(db, FORM);
    await openSheet();
    // Nothing is ticked yet, so the sheet offers Remove; a dose is then ticked behind it.
    const [today] = await getMedicationsForDate(db, TODAY);
    await setDoseTaken(db, today!.doses[0]!.id, true);
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    pressDialog(alert, 'Remove');

    expect(
      await screen.findByText(
        'A medication with a logged dose cannot be removed.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(STOP_ERROR)).not.toBeOnTheScreen();
    expect(await db.all('SELECT id FROM medications')).toHaveLength(1);
  });
});
