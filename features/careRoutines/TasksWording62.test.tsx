import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { createCareRoutine } from '../../localdb/careRoutines';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import TasksScreen from './TasksScreen';

// The Tasks tab of a personal organizer (issue #62).
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), jumpTo: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => resetLocalDataForTests());
afterEach(() => jest.restoreAllMocks());
afterAll(restoreLocalClock);

const OLD_WORDS =
  /recurring care|care routine|session|logged|routine title|add routine/i;
// Kept word for word by the story, although it says "routines".
const EMPTY_BODY =
  'Create recurring health, home, errand, or personal routines to check off from your daily Journal.';

async function renderScreen(withTask = false) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (withTask) {
    await createCareRoutine(db, {
      title: 'Water the plants',
      category: 'HOME',
      scheduleFrom: '2026-12-01',
      timeOfDay: '09:00',
      durationMinutes: null,
      instructions: null,
      repeat: { frequency: 'DAILY', interval: 1 },
    });
  }
  await render(
    <LocalDbHarness>
      <TasksScreen />
    </LocalDbHarness>,
  );
  await screen.findByText(withTask ? 'Water the plants' : 'No tasks yet');
}

describe('Tasks wording (issue #62)', () => {
  it('criterion 15: the title, the button and the empty title say "task"', async () => {
    await renderScreen();

    for (const text of ['Tasks', 'Add task', 'No tasks yet']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  it('criterion 15: the add form', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByText('Add task'));

    for (const text of [
      'Add a task',
      'REPEATING TASK',
      'TASK NAME',
      'STARTS',
      'NOTES',
      'Save task',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText(OLD_WORDS)).toBeNull();
    expect(screen.queryByText('INSTRUCTIONS')).toBeNull();
    expect(screen.getByLabelText('Notes').props.placeholder).toBe(
      'Anything you want to remember...',
    );
  });

  it('criterion 15: the edit form and the message before a task is ended', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen(true);
    await fireEvent.press(screen.getByText('Edit'));

    for (const text of [
      'Edit task',
      'End task',
      'STARTS',
      'TASK NAME',
      'NOTES',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByText('End task'));
    expect(alert.mock.calls[0]![0]).toBe('End Water the plants?');
    expect(alert.mock.calls[0]![1]).toBe(
      'It stops from today. Past tasks stay in your Journal.',
    );
  });

  it('criterion 16: the banner says where tasks are ticked off', async () => {
    await renderScreen();

    expect(
      screen.getByText('Ticking off your tasks lives in Journal'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tick off your tasks, or add a note, for today or any past date from your daily timeline.',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 17: the subtitle, empty-list text, categories, time, duration and repeat schedule are unchanged', async () => {
    await renderScreen();
    expect(
      screen.getByText('Your everyday tasks and routines.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(EMPTY_BODY)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Add task'));
    for (const text of [
      'CATEGORY',
      'Health',
      'Home',
      'Errands',
      'Personal',
      'TIME',
      'DURATION',
      'Repeat schedule',
      'Daily',
      'Weekly',
      'Monthly',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });
});
