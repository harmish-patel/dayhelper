import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';

import {
  createCareRoutine,
  getCareRoutines,
  getCareRoutinesForDate,
} from '../../localdb/careRoutines';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  LATER,
  NEXT_DAY,
  goTo,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import { initialForm, toCareRoutineInput } from './hooks/careRoutineForm';
import TasksScreen from './TasksScreen';

// The task sheet left open past midnight, over the real hooks and data layer.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

async function openScreen(startDate: string = D): Promise<LocalDb> {
  const db = await openTestDb();
  await createCareRoutine(
    db,
    toCareRoutineInput({ ...initialForm(startDate), title: 'Stretch' })!,
    D,
  );
  await render(
    <LocalDbHarness>
      <TasksScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Stretch');
  return db;
}

const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);
const openEdit = () =>
  press(screen.getByRole('button', { name: 'Edit Stretch' }));

async function pressSave(name: string) {
  const save = () => screen.getByRole('button', { name });
  await waitFor(() =>
    expect(save().props.accessibilityState?.disabled).not.toBe(true),
  );
  await press(save());
}

async function addWaterPlants() {
  await press(screen.getByRole('button', { name: 'Add task' }));
  await fireEvent.changeText(
    screen.getByPlaceholderText('e.g. Water the plants'),
    'Water plants',
  );
}

// Answers the phone's confirmation the sheet opened.
function answer(alert: jest.SpyInstance, verb: string) {
  const buttons = alert.mock.calls.at(-1)![2] as {
    text: string;
    onPress?: () => void;
  }[];
  return act(async () => buttons.find((b) => b.text === verb)!.onPress!());
}

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  restoreLocalClock();
});

describe('Task sheet left open past midnight (story #55)', () => {
  it('criterion 4: a half-entered new task stays open and starts on the day it was started', async () => {
    const db = await openScreen();
    await addWaterPlants();

    await passMidnight();

    expect(screen.getByDisplayValue('Water plants')).toBeOnTheScreen();
    await pressSave('Save task');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Water plants')).toBeNull(),
    );
    expect(
      (await getCareRoutinesForDate(db, D)).map((s) => s.routine.title),
    ).toContain('Water plants');
  });

  it.each(LATER)(
    'criterion 4: a new task from before midnight can be saved %s',
    async (_when, at) => {
      const db = await openScreen();
      await addWaterPlants();

      await goTo(at);
      await pressSave('Save task');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Water plants')).toBeNull(),
      );
      expect(
        (await getCareRoutines(db)).find((r) => r.title === 'Water plants')
          ?.startDate,
      ).toBe(D);
    },
  );

  it.each(LATER)(
    'criterion 4: a task edit from before midnight can be saved %s',
    async (_when, at) => {
      const db = await openScreen();
      await openEdit();
      await fireEvent.changeText(
        screen.getByDisplayValue('Stretch'),
        'Stretch well',
      );

      await goTo(at);
      await pressSave('Save changes');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Stretch well')).toBeNull(),
      );
      expect((await getCareRoutines(db))[0]!.title).toBe('Stretch well');
    },
  );

  it.each([
    ['Remove', 'started that day', D],
    ['End task', 'started earlier', '2026-12-02'],
  ])(
    'criterion 4: "%s" tapped after midnight on a task %s ends it from the new day and keeps the finished day',
    async (label, _case, startDate) => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const db = await openScreen(startDate);
      await openEdit();
      screen.getByRole('button', { name: label });

      await passMidnight();
      await press(screen.getByRole('button', { name: 'End task' }));
      expect(alert.mock.calls.at(-1)![0]).toBe('End Stretch?');
      await answer(alert, 'End task');

      await waitFor(async () =>
        expect(await getCareRoutinesForDate(db, NEXT_DAY)).toHaveLength(0),
      );
      expect(await getCareRoutinesForDate(db, D)).toHaveLength(1);
    },
  );

  it('criterion 4: a "Remove" question left up over midnight is asked again, and nothing is deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await openScreen();
    await openEdit();
    await press(screen.getByRole('button', { name: 'Remove' }));
    expect(alert.mock.calls.at(-1)![0]).toBe('Remove Stretch?');

    await passMidnight();
    await answer(alert, 'Remove');

    expect(alert.mock.calls.at(-1)![0]).toBe('End Stretch?');
    expect(await getCareRoutinesForDate(db, D)).toHaveLength(1);
  });
});
