import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';

import { buildExport } from '../../localdb/exportData';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { getMedications } from '../../localdb/medications';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import JournalScreen from '../journal/JournalScreen';
import MedicationsScreen from './MedicationsScreen';

// Issue #142 in the local app, in the release configuration (no mock: the dose and category flags
// are off). The real screens, sheet, hooks and data layer over the Node SQLite, on the demo record
// (its medicines have a dose and a category).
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

const TODAY = '2026-12-05';

async function openDb(): Promise<LocalDb> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;

// Save waits for the change check to finish, so it is pressed once it is enabled.
async function pressSave(label = 'Save medication') {
  await waitFor(() =>
    expect(isDisabled(screen.getByRole('button', { name: label }))).toBe(false),
  );
  await fireEvent.press(screen.getByRole('button', { name: label }));
}

async function renderTab() {
  await render(
    <LocalDbHarness>
      <MedicationsScreen />
    </LocalDbHarness>,
  );
}

beforeEach(() => {
  jest.useFakeTimers({
    now: TEST_NOW,
    advanceTimers: true,
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetLocalDataForTests();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('Medications with the dose and category switched off (issue #142)', () => {
  it('criterion 1: the Add sheet has no Dose field and no category, and a name with a time saves', async () => {
    const db = await openDb();
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    await screen.findByText('Save medication');

    expect(screen.queryByText('DOSE')).toBeNull();
    expect(screen.queryByText('CATEGORY')).toBeNull();
    expect(screen.queryByText('Disease-modifying')).toBeNull();
    expect(screen.queryByText('Symptom management')).toBeNull();

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. the name on the label'),
      'Plain Tablet',
    );
    await pressSave();

    expect(await screen.findByText('Plain Tablet')).toBeOnTheScreen();
    const [saved] = await getMedications(db, TODAY);
    expect(saved).toMatchObject({
      name: 'Plain Tablet',
      scheduleTimes: ['08:00'],
      prescriber: null,
    });
  });

  it('criterion 4: a medicine with only a name and a time shows no text the person did not enter', async () => {
    await openDb();
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    await fireEvent.changeText(
      await screen.findByPlaceholderText('e.g. the name on the label'),
      'Plain Tablet',
    );
    // The schedule starts empty (the person did not type "Once daily").
    expect(screen.queryByDisplayValue('Once daily')).toBeNull();
    await pressSave();
    await screen.findByText('Plain Tablet');
    await waitFor(() =>
      expect(screen.queryByText('Save medication')).toBeNull(),
    );

    const words =
      /As directed|Care team|Once daily|PRESCRIPTION REGIMEN|To be scheduled|adherence|prescription/;
    expect(screen.queryByText(words)).toBeNull();
    expect(screen.queryByText(/Refill:/)).toBeNull();
    expect(screen.queryByText(/Prescriber:/)).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Edit Plain Tablet' }),
    );
    await screen.findByText('Save changes');
    expect(screen.queryByText(words)).toBeNull();
    expect(screen.queryByDisplayValue(words)).toBeNull();
  });

  it('criterion 4: a schedule the person typed is shown on the list', async () => {
    await openDb();
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    await fireEvent.changeText(
      await screen.findByPlaceholderText('e.g. the name on the label'),
      'Plain Tablet',
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText('Optional'),
      'Morning and evening',
    );
    await pressSave();

    expect(await screen.findByText('Morning and evening')).toBeOnTheScreen();
  });

  it('criterion 6: the empty state and header use neutral words', async () => {
    await openDb();
    await renderTab();

    expect(await screen.findByText('No medicines yet')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Add the medicines you take to tick them off in your Journal.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText(/prescriptions|dosing schedules|refills/i),
    ).toBeNull();
  });

  it('criterion 2: a medicine with a dose and a category shows neither on the list, in the edit sheet or in the Journal', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    const stored = await getMedications(db, TODAY);
    const riluzole = stored.find((m) => m.name === 'Riluzole')!;
    expect(riluzole.dosage).toBe('50 mg');
    expect(riluzole.category).toBe('DISEASE_MODIFYING');

    await renderTab();
    await screen.findByText('Riluzole');
    expect(screen.queryByText(/\d\s?mg/)).toBeNull();
    expect(screen.queryByText(/Disease-modifying|Sleep|Symptom/)).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Edit Riluzole' }),
    );
    await screen.findByText('Save changes');
    expect(screen.queryByText('DOSE')).toBeNull();
    expect(screen.queryByText('CATEGORY')).toBeNull();
    expect(screen.queryByDisplayValue(/mg/)).toBeNull();
    expect(screen.queryByText(/Disease-modifying/)).toBeNull();
  });

  it('criterion 2: the Journal shows no dose on the name row, on the chips or in their labels', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    await render(
      <LocalDbHarness>
        <JournalScreen />
      </LocalDbHarness>,
    );
    await screen.findByText(/^Today — /);
    await screen.findByText('Riluzole');

    expect(screen.queryByText(/\d\s?mg/)).toBeNull();
    expect(screen.queryByLabelText(/\d\s?mg/)).toBeNull();
    expect(screen.queryByTestId('dose-chip-missed')).toBeNull();
  });

  it('criterion 3: an edit keeps the stored dose and category, and the export still has them', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Edit Riluzole' }),
    );
    await screen.findByText('Save changes');
    await fireEvent.changeText(
      screen.getByDisplayValue('Riluzole'),
      'Riluzole (new box)',
    );
    await pressSave('Save changes');
    await screen.findByText('Riluzole (new box)');

    const [edited] = (await getMedications(db, TODAY)).filter(
      (m) => m.name === 'Riluzole (new box)',
    );
    expect(edited).toMatchObject({
      dosage: '50 mg',
      category: 'DISEASE_MODIFYING',
    });
    const file = await buildExport(
      db,
      { readBase64: async () => '' },
      { appVersion: '1.0.0', now: '2026-12-05T12:00:00.000Z' },
    );
    const rows = file.tables.medications as {
      name: string;
      dosage: string;
      category: string;
    }[];
    expect(rows.find((r) => r.name === 'Riluzole (new box)')).toMatchObject({
      dosage: '50 mg',
      category: 'disease_modifying',
    });
    const doses = file.tables.medication_doses as {
      medication_id: string;
      dosage: string;
    }[];
    expect(doses.some((d) => d.dosage === '50 mg')).toBe(true);
  });

  it('criterion 7: the button that ends a medicine says "Stop taking", in the sheet and in its confirmation', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Edit Riluzole' }),
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Stop taking' }),
    );

    expect(alert.mock.calls[0]![0]).toBe('Stop taking Riluzole?');
    const buttons = alert.mock.calls[0]![2] as { text: string }[];
    expect(buttons.map((b) => b.text)).toContain('Stop taking');
    expect(screen.queryByText(/Discontinue/)).toBeNull();
  });

  it('criterion 8: the name placeholder is neutral, the hint has no safety wording, and the times label is TIMES', async () => {
    await openDb();
    await renderTab();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    await screen.findByText('Save medication');

    expect(
      screen.getByPlaceholderText('e.g. the name on the label'),
    ).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText(/swallowing|safety/i)).toBeNull();
    expect(screen.getByText('TIMES · COMMA SEPARATED')).toBeOnTheScreen();
    expect(screen.queryByText(/DOSE TIMES/)).toBeNull();
  });
});
