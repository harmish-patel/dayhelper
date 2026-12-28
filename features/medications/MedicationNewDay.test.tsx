import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  createMedication,
  getMedications,
  getMedicationsForDate,
} from '../../localdb/medications';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import MedicationsScreen from './MedicationsScreen';

// The medication sheet left open past midnight, over the real hooks and data layer.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

async function openScreen(): Promise<LocalDb> {
  const db = await openTestDb();
  await createMedication(db, {
    name: 'Aspirin',
    refillDate: null,
    frequencyLabel: null,
    instructions: null,
    scheduleTimes: ['08:00'],
    startDate: D,
  });
  await render(
    <LocalDbHarness>
      <MedicationsScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Aspirin');
  return db;
}

const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);
const nameField = () =>
  screen.getByPlaceholderText('e.g. the name on the label');

async function pressSave(name: string) {
  const save = () => screen.getByRole('button', { name });
  await waitFor(() =>
    expect(save().props.accessibilityState?.disabled).not.toBe(true),
  );
  await press(save());
}

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.useRealTimers();
  restoreLocalClock();
});

describe('Medication sheet left open past midnight (story #55)', () => {
  it('criterion 4: a half-entered new medication stays open and starts on the day it was started', async () => {
    const db = await openScreen();
    await press(screen.getByRole('button', { name: 'Add medication' }));
    await fireEvent.changeText(nameField(), 'Zinc');

    await passMidnight();

    expect(screen.getByDisplayValue('Zinc')).toBeOnTheScreen();
    await pressSave('Save medication');
    await waitFor(() => expect(screen.queryByDisplayValue('Zinc')).toBeNull());
    await waitFor(async () =>
      expect(
        (await getMedicationsForDate(db, D)).map((m) => m.medication.name),
      ).toContain('Zinc'),
    );
  });

  it('criterion 4: an edit stays open and is saved, and the day it was started on keeps its dose', async () => {
    const db = await openScreen();
    await press(screen.getByRole('button', { name: /^Edit/ }));
    await fireEvent.changeText(nameField(), 'Aspirin 75');

    await passMidnight();

    expect(screen.getByDisplayValue('Aspirin 75')).toBeOnTheScreen();
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Aspirin 75')).toBeNull(),
    );
    await waitFor(async () =>
      expect((await getMedications(db))[0]!.name).toBe('Aspirin 75'),
    );
    expect((await getMedications(db))[0]!.startDate).toBe(D);
    expect((await getMedicationsForDate(db, D))[0]!.doses).toHaveLength(1);
  });

  it('criterion 4: changed times saved after midnight apply from the day the edit was started', async () => {
    const db = await openScreen();
    await press(screen.getByRole('button', { name: /^Edit/ }));
    await fireEvent.changeText(screen.getByDisplayValue('8:00 AM'), '9:00 PM');

    await passMidnight();
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('9:00 PM')).toBeNull(),
    );

    expect(
      (await getMedicationsForDate(db, D))[0]!.doses.map((d) => d.timeOfDay),
    ).toEqual(['21:00']);
  });
});
