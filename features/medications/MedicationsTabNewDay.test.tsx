import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import * as medicationsData from '../../localdb/medications';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  NEXT_DAY,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import MedicationsScreen from './MedicationsScreen';

// The Meds tab left open past midnight, in a real tab navigator over the real hooks and data layer.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

const Tab = createBottomTabNavigator();
const OtherTab = () => <Text>Another tab</Text>;

const AFTER_NEXT = '2026-12-07';

function add(db: LocalDb, name: string, startDate: string) {
  return medicationsData.createMedication(db, {
    name,
    startDate,
    scheduleTimes: ['08:00'],
    frequencyLabel: null,
    instructions: null,
    refillDate: null,
  });
}

// Aspirin, ticked on D; Tomorrow starts on D+1 and Later on D+2.
async function seed(db: LocalDb) {
  await add(db, 'Aspirin', D);
  await add(db, 'Tomorrow', NEXT_DAY);
  await add(db, 'Later', AFTER_NEXT);
  const [aspirin] = await medicationsData.getMedicationsForDate(db, D);
  await medicationsData.setDoseTaken(db, aspirin!.doses[0]!.id, true);
}

async function openApp() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <LocalDbHarness>
        <NavigationContainer>
          <Tab.Navigator>
            <Tab.Screen name="Medications" component={MedicationsScreen} />
            <Tab.Screen name="Other" component={OtherTab} />
          </Tab.Navigator>
        </NavigationContainer>
      </LocalDbHarness>
    </SafeAreaProvider>,
  );
}

const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);
const openTab = (name: string) =>
  press(screen.getByRole('button', { name: new RegExp(`${name}, tab`) }));

// Midnight passes on the Meds tab, or on another tab that the Meds tab is then opened from.
const WHERE = [
  [
    'on the Meds tab',
    async () => {
      await passMidnight();
    },
  ],
  [
    'on coming from another tab',
    async () => {
      await openTab('Other');
      await passMidnight();
      await openTab('Medications');
    },
  ],
] as const;

// Holds the new day's list read until `release` is called.
function holdNewDay() {
  const read = medicationsData.getMedications;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const spy = jest
    .spyOn(medicationsData, 'getMedications')
    .mockImplementation(async (db, activeOn) => {
      if (activeOn === NEXT_DAY) await gate;
      return read(db, activeOn);
    });
  return {
    asked: () => spy.mock.calls.some(([, activeOn]) => activeOn === NEXT_DAY),
    release: () => act(async () => release()),
  };
}

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  restoreLocalClock();
});

describe('Meds tab left open past midnight (story #80)', () => {
  it.each(WHERE)(
    "criterion 1: the count becomes the new day's %s",
    async (_where, midnight) => {
      const db = await openTestDb();
      await seed(db);
      await openApp();
      await screen.findByText('1/1 ticked off today');

      await midnight();

      expect(await screen.findByText('0/2 ticked off today')).toBeOnTheScreen();
      expect(screen.queryByText('1/1 ticked off today')).toBeNull();
      // The number of times the Journal reads for the new day.
      const day = await medicationsData.getMedicationsForDate(db, NEXT_DAY);
      expect(day.flatMap((m) => m.doses)).toHaveLength(2);
    },
  );

  it.each(WHERE)(
    'criterion 2: a medicine starting that day loses its tag %s, and a later one keeps it',
    async (_where, midnight) => {
      const db = await openTestDb();
      await seed(db);
      await openApp();
      await screen.findByText('Starts Dec 6');
      screen.getByText('Starts Dec 7');

      await midnight();

      await waitFor(() =>
        expect(screen.queryByText('Starts Dec 6')).toBeNull(),
      );
      expect(screen.getByText('Tomorrow')).toBeOnTheScreen();
      expect(screen.getByText('Starts Dec 7')).toBeOnTheScreen();
    },
  );

  it('criterion 4: the list stays while the new day is read, without the old count', async () => {
    const db = await openTestDb();
    await seed(db);
    await openApp();
    await screen.findByText('1/1 ticked off today');
    const held = holdNewDay();

    await passMidnight();

    expect(held.asked()).toBe(true);
    expect(screen.getByText('Aspirin')).toBeOnTheScreen();
    expect(screen.queryByText('Loading medications…')).toBeNull();
    expect(screen.queryByText(/ticked off today/)).toBeNull();

    await held.release();

    expect(await screen.findByText('0/2 ticked off today')).toBeOnTheScreen();
    expect(screen.queryByText('Loading medications…')).toBeNull();
  });

  it('criterion 4: "No medicines yet" stays while the new day is read', async () => {
    await openTestDb();
    await openApp();
    await screen.findByText('No medicines yet');
    const held = holdNewDay();

    await passMidnight();

    expect(held.asked()).toBe(true);
    expect(screen.getByText('No medicines yet')).toBeOnTheScreen();
    expect(screen.queryByText('Loading medications…')).toBeNull();

    await held.release();

    expect(screen.getByText('No medicines yet')).toBeOnTheScreen();
    expect(screen.queryByText('Loading medications…')).toBeNull();
  });
});

describe('Medication sheet open while the Meds tab moves to the new day (story #80)', () => {
  const nameField = () =>
    screen.getByPlaceholderText('e.g. the name on the label');

  async function pressSave(name: string) {
    const save = () => screen.getByRole('button', { name });
    await waitFor(() =>
      expect(save().props.accessibilityState?.disabled).not.toBe(true),
    );
    await press(save());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name })).toBeNull(),
    );
  }

  // The button that opens the sheet, and whether the list already holds a medicine.
  const ADD = [
    ['Add medication', true],
    ['Add first medication', false],
  ] as const;

  it.each(ADD)(
    'criterion 3: input typed after "%s" stays and is saved as starting on the day it was opened',
    async (button, withList) => {
      const db = await openTestDb();
      if (withList) await seed(db);
      await openApp();
      await press(await screen.findByRole('button', { name: button }));
      await fireEvent.changeText(nameField(), 'Zinc');

      await passMidnight();

      expect(screen.getByDisplayValue('Zinc')).toBeOnTheScreen();
      await pressSave('Save medication');
      const zinc = (await medicationsData.getMedications(db)).find(
        (m) => m.name === 'Zinc',
      );
      expect(zinc?.startDate).toBe(D);
    },
  );

  it('criterion 3: a changed time stays in the Edit sheet and applies from the day it was opened', async () => {
    const db = await openTestDb();
    await add(db, 'Aspirin', D);
    await openApp();
    await press(await screen.findByRole('button', { name: 'Edit Aspirin' }));
    await fireEvent.changeText(screen.getByDisplayValue('8:00 AM'), '9:00 PM');

    await passMidnight();

    expect(screen.getByDisplayValue('9:00 PM')).toBeOnTheScreen();
    await pressSave('Save changes');
    const [day] = await medicationsData.getMedicationsForDate(db, D);
    expect(day!.doses.map((d) => d.timeOfDay)).toEqual(['21:00']);
  });

  it.each([...ADD, ['Edit Aspirin', true]] as const)(
    'criterion 3: closing the sheet opened by "%s" after midnight changes nothing',
    async (button, withList) => {
      const db = await openTestDb();
      if (withList) await add(db, 'Aspirin', D);
      const before = await medicationsData.getMedications(db);
      await openApp();
      await press(await screen.findByRole('button', { name: button }));
      await fireEvent.changeText(nameField(), 'Zinc');

      await passMidnight();
      expect(screen.getByDisplayValue('Zinc')).toBeOnTheScreen();
      await press(screen.getByRole('button', { name: 'Cancel' }));

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Zinc')).toBeNull(),
      );
      expect(await medicationsData.getMedications(db)).toEqual(before);
    },
  );
});
