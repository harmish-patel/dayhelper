import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';

import {
  createMedication,
  getMedications,
  getMedicationsForDate,
  setMedicationNote,
} from '../../localdb/medications';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  LATER,
  goTo,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import MedicationsScreen from './MedicationsScreen';

// The medication sheet left open past midnight, over the real hooks and data layer.
// No `waitFor` here takes an async callback: with fake timers it can resolve while its own `act()`
// is still open, and the next test then renders nothing new.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

async function openScreen(startDate: string = D): Promise<LocalDb> {
  const db = await openTestDb();
  await createMedication(db, {
    name: 'Aspirin',
    refillDate: null,
    frequencyLabel: null,
    instructions: null,
    scheduleTimes: ['08:00'],
    startDate,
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
    expect(
      (await getMedicationsForDate(db, D)).map((m) => m.medication.name),
    ).toContain('Zinc');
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
    expect((await getMedications(db))[0]!.name).toBe('Aspirin 75');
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

  it.each(LATER)(
    'criterion 4: a new medication from before midnight can be saved %s',
    async (_when, at) => {
      const db = await openScreen();
      await press(screen.getByRole('button', { name: 'Add medication' }));
      await fireEvent.changeText(nameField(), 'Zinc');

      await goTo(at);
      await pressSave('Save medication');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Zinc')).toBeNull(),
      );
      expect(
        (await getMedications(db)).find((m) => m.name === 'Zinc')?.startDate,
      ).toBe(D);
    },
  );

  it.each(LATER)(
    'criterion 4: changed times from before midnight can be saved %s, from the day of the edit',
    async (_when, at) => {
      const db = await openScreen();
      await press(screen.getByRole('button', { name: /^Edit/ }));
      await fireEvent.changeText(
        screen.getByDisplayValue('8:00 AM'),
        '9:00 PM',
      );

      await goTo(at);
      await pressSave('Save changes');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('9:00 PM')).toBeNull(),
      );
      expect(
        (await getMedicationsForDate(db, D))[0]!.doses.map((d) => d.timeOfDay),
      ).toEqual(['21:00']);
    },
  );

  it('criterion 4: an edit can be saved after the phone has moved to a day behind the sheet', async () => {
    const db = await openScreen('2026-12-02');
    await press(screen.getByRole('button', { name: /^Edit/ }));

    // Westward with the sheet open: the phone's date is now 4 December, the sheet's is the 5th.
    await goTo(new Date(2026, 11, 4, 20, 0));
    await fireEvent.changeText(screen.getByDisplayValue('8:00 AM'), '9:00 PM');
    await pressSave('Save changes');

    await waitFor(() =>
      expect(screen.queryByDisplayValue('9:00 PM')).toBeNull(),
    );
    const times = async (date: string) =>
      (await getMedicationsForDate(db, date))[0]!.doses.map((d) => d.timeOfDay);
    expect(await times('2026-12-03')).toEqual(['08:00']);
    expect(await times('2026-12-04')).toEqual(['21:00']);
    expect(await times(D)).toEqual(['21:00']);
  });

  // Answers the phone's confirmation the sheet opened.
  function answer(alert: jest.SpyInstance, verb: string) {
    const buttons = alert.mock.calls.at(-1)![2] as {
      text: string;
      onPress?: () => void;
    }[];
    return act(async () => buttons.find((b) => b.text === verb)!.onPress!());
  }

  async function expectDayKept(db: LocalDb) {
    const [medication] = await getMedicationsForDate(db, D);
    expect(medication?.doses.map((d) => d.timeOfDay)).toEqual(['08:00']);
    expect(medication?.note).toBe('Skipped');
  }

  it.each([
    ['Remove', 'started that day', D],
    ['Stop taking', 'started earlier', '2026-12-02'],
  ])(
    'criterion 4: "%s" tapped after midnight on a medicine %s stops it from the new day and keeps the finished day',
    async (label, _case, startDate) => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const db = await openScreen(startDate);
      const id = (await getMedications(db))[0]!.id;
      await setMedicationNote(db, id, D, 'Skipped');
      await press(screen.getByRole('button', { name: /^Edit/ }));
      screen.getByRole('button', { name: label });

      await passMidnight();
      await press(screen.getByRole('button', { name: 'Stop taking' }));
      expect(alert.mock.calls.at(-1)![0]).toBe('Stop taking Aspirin?');
      await answer(alert, 'Stop taking');

      // The sheet closes once the write is done.
      await waitFor(() =>
        expect(screen.queryByDisplayValue('Aspirin')).toBeNull(),
      );
      expect(await getMedicationsForDate(db, '2026-12-06')).toHaveLength(0);
      await expectDayKept(db);
    },
  );

  it('criterion 4: a "Remove" question left up over midnight is asked again, and nothing is deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await openScreen();
    await press(screen.getByRole('button', { name: /^Edit/ }));
    await press(screen.getByRole('button', { name: 'Remove' }));
    expect(alert.mock.calls.at(-1)![0]).toBe('Remove Aspirin?');

    await passMidnight();
    await answer(alert, 'Remove');

    expect(alert.mock.calls.at(-1)![0]).toBe('Stop taking Aspirin?');
    expect((await getMedicationsForDate(db, D))[0]!.doses).toHaveLength(1);
  });
});
