import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';

import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import MedicationsScreen from './MedicationsScreen';

// The words on the medication screens: the real screens, sheet, hooks and data layer over the Node
// SQLite, on the demo record where one is needed.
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

describe('the words on the medication screens', () => {
  it('a medicine with only a name and a time shows no text the person did not enter', async () => {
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

  it('a schedule the person typed is shown on the list', async () => {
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

  it('the empty state and header use neutral words', async () => {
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

  it('the button that ends a medicine says "Stop taking", in the sheet and in its confirmation', async () => {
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

  it('the name placeholder is neutral, the hint has no safety wording, and the times label is TIMES', async () => {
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
