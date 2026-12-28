import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  createCareRoutine,
  getCareRoutinesForDate,
} from '../../localdb/careRoutines';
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

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.useRealTimers();
  restoreLocalClock();
});

describe('Task sheet left open past midnight (story #55)', () => {
  it('criterion 4: a half-entered new task stays open and starts on the day it was started', async () => {
    const db = await openTestDb();
    await createCareRoutine(
      db,
      toCareRoutineInput({ ...initialForm(D), title: 'Stretch' })!,
      D,
    );
    await render(
      <LocalDbHarness>
        <TasksScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Stretch');
    await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Water the plants'),
      'Water plants',
    );

    await passMidnight();

    expect(screen.getByDisplayValue('Water plants')).toBeOnTheScreen();
    const save = () => screen.getByRole('button', { name: 'Save task' });
    await waitFor(() =>
      expect(save().props.accessibilityState?.disabled).not.toBe(true),
    );
    await fireEvent.press(save());
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Water plants')).toBeNull(),
    );
    await waitFor(async () =>
      expect(
        (await getCareRoutinesForDate(db, D)).map((s) => s.routine.title),
      ).toContain('Water plants'),
    );
  });
});
