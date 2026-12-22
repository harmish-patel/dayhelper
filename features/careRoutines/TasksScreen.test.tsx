import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';

import { useJournalRequests } from '../journal/journalStore';
import { expectPrimaryAddButton } from '../../shared/test-utils/primaryAddButton';
import { toISODateString } from '../../shared/utils/date';
import TasksScreen from './TasksScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as routineData from '../../localdb/careRoutines';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const TODAY = toISODateString(new Date());

const BREATHING = {
  id: 'r1',
  title: 'Diaphragmatic breathing',
  category: 'BREATHING',
  timeOfDay: '09:00',
  durationMinutes: 10,
  instructions: 'Five slow cycles, resting between each set.',
  repeat: { frequency: 'DAILY', interval: 1, weekdays: [] },
};
const PHYSIO = {
  id: 'r2',
  title: 'Physiotherapy home program',
  category: 'MOBILITY',
  timeOfDay: '10:30',
  durationMinutes: 20,
  instructions: 'Assisted range-of-motion for shoulders.',
  repeat: {
    frequency: 'WEEKLY',
    interval: 1,
    weekdays: ['MONDAY', 'WEDNESDAY', 'FRIDAY'],
  },
};
const SPEECH = {
  id: 'r3',
  title: 'Speech and voice exercises',
  category: 'SPEECH',
  timeOfDay: '14:00',
  durationMinutes: 15,
  instructions: 'Use the pacing board.',
  repeat: {
    frequency: 'WEEKLY',
    interval: 1,
    weekdays: ['TUESDAY', 'THURSDAY'],
  },
};
const CALF = {
  id: 'r4',
  title: 'Evening calf stretch',
  category: 'MOBILITY',
  timeOfDay: '19:00',
  durationMinutes: 10,
  instructions: 'Caregiver-assisted.',
  repeat: { frequency: 'DAILY', interval: 1, weekdays: [] },
};
const SELF_CARE = {
  id: 'r5',
  title: 'Skin check',
  category: 'SELF_CARE',
  timeOfDay: '20:00',
  durationMinutes: null,
  instructions: null,
  repeat: { frequency: 'DAILY', interval: 1, weekdays: [] },
};

// What the phone holds: the routines, the ids with a session today and the banner's counts.
type Held = {
  routines: unknown[];
  todayIds: string[];
  logged: number;
  scheduled: number;
};
function result(
  routines: unknown[],
  todayIds: string[],
  logged: number,
  scheduled = todayIds.length,
): Held {
  return { routines, todayIds, logged, scheduled };
}

// One entry per read of the list, the last one for every read after it. An Error fails that read.
function renderScreen(reads: readonly (Held | Error)[]) {
  let next = 0;
  let held: Held;
  fake(routineData, 'getCareRoutines', async () => {
    const read = reads[Math.min(next++, reads.length - 1)];
    if (read instanceof Error) throw read;
    held = read;
    return held.routines;
  });
  fake(routineData, 'getCareRoutinesForDate', async () =>
    held.todayIds.map((id) => ({ id: `s-${id}`, routine: { id } })),
  );
  fake(routineData, 'summarizeSessions', () => ({
    date: TODAY,
    scheduled: held.scheduled,
    logged: held.logged,
  }));
  return render(
    <LocalDbHarness>
      <TasksScreen />
    </LocalDbHarness>,
  );
}

function card(title: string) {
  // The card is the title's ancestor that also holds the routine's other lines.
  let node = screen.getByText(title).parent;
  while (node && !within(node).queryByText(/min|AM|PM/)) node = node.parent;
  return within(node!);
}

beforeEach(() => {
  mockNavigate.mockClear();
  useJournalRequests.setState({ request: 0, date: null });
});
afterEach(() => jest.restoreAllMocks());

describe('TasksScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    fake(routineData, 'getCareRoutinesForDate', async () => []);
    fake(routineData, 'getCareRoutines', () => new Promise(() => {}));
    await render(
      <LocalDbHarness>
        <TasksScreen />
      </LocalDbHarness>,
    );
    expect(await screen.findByText('Loading routines…')).toBeOnTheScreen();
  });

  it('criterion 1: shows the title, its line, the banner and the cards in the server order', async () => {
    await renderScreen([
      result([BREATHING, PHYSIO, SPEECH, CALF], ['r1', 'r4'], 0),
    ]);
    await screen.findByText('Diaphragmatic breathing');

    expect(screen.getByText('Care routines')).toBeOnTheScreen();
    expect(
      screen.getByText('Manage your exercises and recurring schedules'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Daily check-offs & session notes live in Journal'),
    ).toBeOnTheScreen();
    const titles = screen
      .getAllByText(
        /^(Diaphragmatic breathing|Physiotherapy home program|Speech and voice exercises|Evening calf stretch)$/,
      )
      .map((node) => node.props.children);
    expect(titles).toEqual([
      'Diaphragmatic breathing',
      'Physiotherapy home program',
      'Speech and voice exercises',
      'Evening calf stretch',
    ]);
  });

  it('criterion 2: the Diaphragmatic breathing card shows its chip, time and duration, repeat line and instructions', async () => {
    await renderScreen([result([BREATHING], ['r1'], 0)]);
    await screen.findByText('Diaphragmatic breathing');

    const c = card('Diaphragmatic breathing');
    expect(c.getByText('Breathing')).toBeOnTheScreen();
    expect(c.getByText('9:00 AM · 10 min')).toBeOnTheScreen();
    expect(c.getByText('Every day')).toBeOnTheScreen();
    expect(
      c.getByText('Five slow cycles, resting between each set.'),
    ).toBeOnTheScreen();
  });

  it('criterion 3: Physiotherapy and Speech show their chips, times and weekday lines', async () => {
    await renderScreen([result([PHYSIO, SPEECH], [], 0)]);
    await screen.findByText('Physiotherapy home program');

    const physio = card('Physiotherapy home program');
    expect(physio.getByText('Mobility')).toBeOnTheScreen();
    expect(physio.getByText('10:30 AM · 20 min')).toBeOnTheScreen();
    expect(physio.getByText('Every Mon, Wed, Fri')).toBeOnTheScreen();

    const speech = card('Speech and voice exercises');
    expect(speech.getByText('Speech')).toBeOnTheScreen();
    expect(speech.getByText('2:00 PM · 15 min')).toBeOnTheScreen();
    expect(speech.getByText('Every Tue, Thu')).toBeOnTheScreen();
  });

  it('criterion 4: only routines the data layer has a session for today get the Scheduled today chip', async () => {
    await renderScreen([
      result([BREATHING, PHYSIO, SPEECH, CALF], ['r1', 'r3', 'r4'], 0),
    ]);
    await screen.findByText('Diaphragmatic breathing');

    expect(screen.getAllByText('Scheduled today')).toHaveLength(3);
    expect(
      card('Diaphragmatic breathing').getByText('Scheduled today'),
    ).toBeOnTheScreen();
    expect(
      card('Speech and voice exercises').getByText('Scheduled today'),
    ).toBeOnTheScreen();
    expect(
      card('Physiotherapy home program').queryByText('Scheduled today'),
    ).not.toBeOnTheScreen();
  });

  it('criterion 5: the banner shows the data layer count, its line and the Open Journal button', async () => {
    await renderScreen([
      result([BREATHING, SPEECH, CALF], ['r1', 'r3', 'r4'], 0),
    ]);

    expect(await screen.findByText('0/3 logged today')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Mark routines complete or skipped and record session notes for today or any past date from your daily timeline.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Open Journal →')).toBeOnTheScreen();
  });

  it('criterion 6: Open Journal opens the Journal on today', async () => {
    useJournalRequests.setState({ request: 0, date: '2026-01-01' });
    await renderScreen([result([BREATHING], ['r1'], 0)]);

    await fireEvent.press(await screen.findByText('Open Journal →'));

    expect(useJournalRequests.getState().date).toBeNull();
    expect(useJournalRequests.getState().request).toBe(1);
    expect(mockNavigate).toHaveBeenCalledWith('Journal');
  });

  it('criterion 7: a failed load says it could not load, and Try again shows the list', async () => {
    await renderScreen([
      new Error('Unavailable'),
      result([BREATHING], ['r1'], 0),
    ]);

    expect(
      await screen.findByText("Couldn't load your routines."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Try again'));

    expect(
      await screen.findByText('Diaphragmatic breathing'),
    ).toBeOnTheScreen();
  });

  it('criterion 8: each category has its own chip colour', async () => {
    await renderScreen([result([BREATHING, PHYSIO, SPEECH, SELF_CARE], [], 0)]);
    await screen.findByText('Diaphragmatic breathing');

    const background = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`category-chip-${id}`).props.style)
        .backgroundColor;
    expect(background('r1')).toBe('rgba(46, 114, 100, 0.12)'); // Breathing: green
    expect(background('r2')).toBe('#E6E2DA'); // Mobility: grey
    expect(background('r3')).toBe('rgba(232, 168, 124, 0.2)'); // Speech: orange
    expect(background('r5')).toBe('#E6E2DA'); // Self-care: grey
    expect(card('Skin check').getByText('Self-care')).toBeOnTheScreen();
  });

  it('stops the pull-to-refresh spinner when the refresh fails', async () => {
    const failure = new Error('Unavailable');
    await renderScreen([
      result([BREATHING], ['r1'], 0),
      failure,
      result([BREATHING], ['r1'], 0),
    ]);
    await screen.findByText('Diaphragmatic breathing');

    await act(async () => {
      screen
        .getByTestId('routines-scroll')
        .props.refreshControl.props.onRefresh();
    });
    await screen.findByText("Couldn't load your routines.");
    await fireEvent.press(screen.getByText('Try again'));
    await screen.findByText('Diaphragmatic breathing');

    expect(
      screen.getByTestId('routines-scroll').props.refreshControl.props
        .refreshing,
    ).toBe(false);
  });

  it('criterion 3: Add routine is the primary button and opens the new routine sheet', async () => {
    await renderScreen([result([BREATHING], ['r1'], 0)]);
    await screen.findByText('Diaphragmatic breathing');
    await fireEvent.press(expectPrimaryAddButton('Add routine'));
    expect(await screen.findByText('Save routine')).toBeOnTheScreen();
  });

  it('has an Add routine button and an Edit button on each card', async () => {
    await renderScreen([result([BREATHING], ['r1'], 0)]);
    await screen.findByText('Diaphragmatic breathing');
    expect(screen.getByText('Add routine')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Edit Diaphragmatic breathing' }),
    ).toBeOnTheScreen();
  });
});
