// Issue #49. The icon set is replaced by a stand-in that keeps the icon's name, which the real one
// turns into a font glyph.
import { render, screen, within } from '@testing-library/react-native';

import TasksScreen from './TasksScreen';
import JournalScreen from '../journal/JournalScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import { emptyDay, fakeJournal } from '../../localdb/testing/fakeJournal';
import * as routineData from '../../localdb/careRoutines';
import { toISODateString } from '../../shared/utils/date';

jest.mock('@expo/vector-icons', () => {
  const { createElement } = jest.requireActual('react');
  const Icon = (props: object) => createElement('View', props);
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const TODAY = toISODateString(new Date());

const ICONS = {
  HEALTH: 'heart-outline',
  HOME: 'home-outline',
  ERRANDS: 'cart-outline',
  PERSONAL: 'person-outline',
} as const;
const ROUTINES = Object.keys(ICONS).map((category) => ({
  id: category,
  title: `Task for ${category}`,
  category,
  timeOfDay: '09:00',
  durationMinutes: 10,
  instructions: null,
  repeat: { frequency: 'DAILY', interval: 1, weekdays: [] },
}));

afterEach(() => jest.restoreAllMocks());

async function renderTasks() {
  fake(routineData, 'getCareRoutines', async () => ROUTINES);
  fake(routineData, 'getCareRoutinesForDate', async () => []);
  fake(routineData, 'summarizeSessions', () => ({
    date: TODAY,
    scheduled: 0,
    logged: 0,
  }));
  await render(
    <LocalDbHarness>
      <TasksScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Task for HEALTH');
}

function expectCategoryIcons() {
  for (const [category, icon] of Object.entries(ICONS)) {
    const found = screen.getByTestId(`category-icon-${category}`, {
      includeHiddenElements: true,
    });
    expect(found.props.name).toBe(icon);
    // The category is read out in words, so the icon is not.
    expect(found.props.accessibilityElementsHidden).toBe(true);
  }
  const names = screen.root!.queryAll(
    (node) => node.props.name === 'barbell-outline',
  );
  expect(names).toHaveLength(0);
}

describe('task category icons (issue #49)', () => {
  it('criterion 1: every card on Tasks shows its own category icon, never a dumbbell', async () => {
    await renderTasks();
    expectCategoryIcons();
    const chip = screen.getByTestId('category-chip-ERRANDS');
    expect(within(chip).getByText('Errands')).toBeOnTheScreen();
  });

  it('criterion 1: every task row in the Journal shows its own category icon, never a dumbbell', async () => {
    fakeJournal({
      [TODAY]: {
        ...emptyDay(),
        careRoutines: ROUTINES.map((routine) => ({
          id: `${routine.id}:${TODAY}`,
          date: TODAY,
          timeOfDay: '09:00',
          durationMinutes: 10,
          done: true,
          note: null,
          routine,
        })),
      },
    });
    await render(
      <LocalDbHarness>
        <JournalScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Task for HEALTH');
    expectCategoryIcons();
  });

  it('criterion 2: the line under the Tasks title reads "Your everyday tasks and routines."', async () => {
    await renderTasks();
    expect(
      screen.getByText('Your everyday tasks and routines.'),
    ).toBeOnTheScreen();
  });
});
