import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform, type AlertButton } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import App from './App';
import { openDatabase } from './localdb/expoSqlite';
import { devSeedDummy } from './localdb/importTestHelpers';
import { photoFiles } from './localdb/expoFiles';
import { migrate } from './localdb/migrate';
import { createPatientProfile } from './localdb/profile';
import { DATABASE_FILE } from './localdb/sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './localdb/testing/localDbTestUtils';
import * as platformFeatures from './shared/platformFeatures';
import { usePrefs } from './shared/store/prefStore';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('./shared/ui/fonts', () => ({ useAppFonts: () => true }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: '1.0.0', extra: { variant: 'dev' } };
    },
  },
}));

// The whole app as the Android app (issue #72): no Meds tab, and nothing it says is about
// medications. The clock is 5 December 2026.

const ABOUT_MEDICATIONS = /medication|medicine|\bmeds?\b/i;
const realOS = Platform.OS;

async function phone(records: 'none' | 'demo') {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (records === 'demo') await devSeedDummy(db);
  else await createPatientProfile(db, photoFiles, { name: 'Sam Reed' });
  return db;
}

// Everything on screen, as drawn and as a screen reader is told.
function said(): string {
  const words: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === 'string') words.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      const { props = {}, children } = node as {
        props?: Record<string, unknown>;
        children?: unknown;
      };
      for (const [key, value] of Object.entries(props)) {
        const spoken = /label|hint|placeholder|title|value|message/i.test(key);
        if (spoken && typeof value === 'string') words.push(value);
      }
      walk(children);
    }
  };
  walk(screen.toJSON());
  return words.join('\n');
}

const tabLabels = () =>
  screen
    .getAllByLabelText(/^Tab \d of \d, /)
    .map((tab) => tab.props.accessibilityLabel);

const openTab = async (name: string) =>
  fireEvent.press(
    screen.getByLabelText(new RegExp(`^Tab \\d of \\d, ${name}$`)),
  );

async function start(records: 'none' | 'demo') {
  const db = await phone(records);
  await render(<App />);
  await screen.findByTestId('journal-scroll');
  await screen.findByText('Manage tasks');
  return db;
}

const dayCell = (day: number) =>
  screen.getByLabelText(new RegExp(`December ${day}(,|$)`));

beforeEach(async () => {
  resetLocalDataForTests();
  await AsyncStorage.clear();
  usePrefs.setState({ hydrated: true, lastTab: 'Journal' });
  Platform.OS = 'android';
});
afterEach(() => {
  Platform.OS = realOS;
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('the Android app (issue #72)', () => {
  it('criterion 1: the tab bar has four tabs in order, each announced out of 4', async () => {
    await start('none');

    expect(tabLabels()).toEqual([
      'Tab 1 of 4, Journal',
      'Tab 2 of 4, Tasks',
      'Tab 3 of 4, Appointments',
      'Tab 4 of 4, Profile',
    ]);
    expect(screen.queryByText('Meds')).toBeNull();
  });

  it.each(['none', 'demo'] as const)(
    'criterion 2: the Journal has no medications card on a past day, today and a future day (%s records)',
    async (records) => {
      await start(records);

      // Friday 4 is past, Saturday 5 is today, Sunday 6 is still to come.
      for (const step of ['past', 'today', 'future']) {
        if (step === 'past') await fireEvent.press(dayCell(4));
        if (step === 'today') await fireEvent.press(screen.getByText('Today'));
        if (step === 'future') {
          await fireEvent.press(screen.getByLabelText('Next week'));
          await screen.findByText('Future');
        }
        await screen.findByText('Manage tasks');
        expect(screen.getByText('Manage appointments')).toBeOnTheScreen();
        expect(said()).not.toMatch(ABOUT_MEDICATIONS);
        expect(said()).not.toMatch(/\btaken\b/i);
        expect(screen.queryByTestId('journal-progress-fill')).toBeNull();
        expect(screen.queryByLabelText(/^Mark .* (not )?taken$/)).toBeNull();
      }
    },
  );

  it('criterion 2: the calendar dots are the same as on iPhone', async () => {
    const week = () =>
      screen
        .getAllByLabelText(/day, (November|December) \d+/)
        .map((cell) => cell.props.accessibilityLabel);
    await start('demo');
    await waitFor(() => expect(week().join()).toMatch(/task/));
    const android = week();
    await screen.unmount();

    Platform.OS = 'ios';
    await render(<App />);
    await screen.findByText('Manage medications');
    await waitFor(() => expect(week()).toEqual(android));
  });

  it('criterion 3: first launch says nothing about medications', async () => {
    await render(<App />);
    await screen.findByText('Create your profile');

    expect(said()).not.toMatch(ABOUT_MEDICATIONS);
  });

  it.each(['none', 'demo'] as const)(
    'criterion 3: no tab, sheet or empty state says anything about medications (%s records)',
    async (records) => {
      await start(records);
      const check = () => expect(said()).not.toMatch(ABOUT_MEDICATIONS);
      const closers = () =>
        screen.queryAllByRole('button', { name: /^(Close|Cancel)$/ });
      const closeSheet = async () => {
        await fireEvent.press(closers()[0]!);
        await waitFor(() => expect(closers().length).toBe(0));
      };
      check();

      await openTab('Tasks');
      await screen.findByRole('button', { name: 'Add task' });
      check();
      await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
      await screen.findByText('TASK NAME');
      check();
      await closeSheet();
      if (records === 'demo') {
        await fireEvent.press(screen.getByLabelText('Edit Morning walk'));
        await screen.findByText('TASK NAME');
        check();
        await closeSheet();
      }

      await openTab('Appointments');
      await screen.findByRole('button', { name: 'Add appointment' });
      check();
      await fireEvent.press(
        screen.getByRole('button', { name: 'Add appointment' }),
      );
      check();
      await closeSheet();
      if (records === 'demo') {
        await fireEvent.press(screen.getAllByText('Edit')[0]!);
        check();
        await closeSheet();
      }

      await openTab('Profile');
      await screen.findByRole('button', { name: 'Your data' });
      check();
      await fireEvent.press(
        screen.getByRole('button', { name: 'Edit profile' }),
      );
      check();
      await closeSheet();
      await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
      await screen.findByRole('button', { name: 'Delete all my data' });
      check();
      await closeSheet();
      await fireEvent.press(screen.getByRole('button', { name: 'About' }));
      await screen.findByText('Support page');
      check();
    },
  );

  it('criterion 4: deleting says what Android keeps; Cancel changes nothing and Confirm removes everything', async () => {
    const alert = jest
      .spyOn(Alert, 'alert')
      .mockImplementation(() => undefined);
    const press = async (title: string, text: string) => {
      const dialog = alert.mock.calls.filter((c) => c[0] === title).pop();
      const button = (dialog?.[2] as AlertButton[]).find(
        (b) => b.text === text,
      );
      await act(async () => {
        await button?.onPress?.();
      });
    };
    const db = await start('demo');
    const count = async (table: string) =>
      (await (
        await openDatabase(DATABASE_FILE)
      ).get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))!.n;
    const before = await db.get('SELECT count(*) AS n FROM care_routines');
    await openTab('Profile');
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Your data' }),
    );
    const askToDelete = async () =>
      fireEvent.press(
        await screen.findByRole('button', { name: 'Delete all my data' }),
      );

    await askToDelete();
    expect(alert.mock.calls[0]![1]).toBe(
      'Everything recorded in DayHelper on this phone will be removed: your profile and photo, appointments, tasks and journal.',
    );
    await press('Delete all your data?', 'Cancel');
    expect(await db.get('SELECT count(*) AS n FROM care_routines')).toEqual(
      before,
    );

    await askToDelete();
    await press('Delete all your data?', 'Continue');
    await press('Delete everything?', 'Delete everything');

    expect(await screen.findByText('Create your profile')).toBeOnTheScreen();
    for (const table of [
      'profile',
      'medications',
      'medication_doses',
      'appointments',
      'care_routines',
      'journal_entries',
    ]) {
      expect(await count(table)).toBe(0);
    }
  });

  it('criterion 5: an install last closed on the Meds tab opens on the Journal', async () => {
    await phone('none');
    await AsyncStorage.setItem(
      'dayhelper-prefs',
      JSON.stringify({ state: { lastTab: 'Medications' }, version: 0 }),
    );
    usePrefs.setState({ lastTab: 'Journal' });
    await act(async () => {
      await usePrefs.persist.rehydrate();
    });
    expect(usePrefs.getState().lastTab).toBe('Journal');

    await render(<App />);

    expect(await screen.findByTestId('journal-scroll')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Tab 1 of 4, Journal').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('criterion 16: a Health task is called "Self-care" everywhere and stays stored as HEALTH', async () => {
    const db = await start('demo');
    const stored = () =>
      db.get<{ category: string }>(
        "SELECT category FROM care_routines WHERE title = 'Morning walk'",
      );
    // The Journal's line under the task, which is also what a screen reader reads.
    expect(screen.getByText('9:00 AM · 10 min · Self-care')).toBeOnTheScreen();
    expect(screen.queryByText(/\bHealth$/)).toBeNull();

    await openTab('Tasks');
    await screen.findByRole('button', { name: 'Add task' });
    expect(screen.getByText('Self-care')).toBeOnTheScreen();
    expect(screen.queryByText('Health')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
    expect(
      await screen.findByRole('button', { name: 'Self-care' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Health' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    await fireEvent.press(screen.getByLabelText('Edit Morning walk'));
    expect(
      (await screen.findByRole('button', { name: 'Self-care' })).props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(await stored()).toEqual({ category: 'health' });
  });

  it('criterion 16: the empty Tasks tab says "self-care" too', async () => {
    await start('none');
    await openTab('Tasks');
    expect(
      await screen.findByText(
        'Create recurring self-care, home, errand, or personal routines to check off from your daily Journal.',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 15: turning the one setting on brings the tab and the medication texts back', async () => {
    jest.spyOn(platformFeatures, 'hasMedications').mockReturnValue(true);
    await start('demo');

    expect(tabLabels()).toContain('Tab 2 of 5, Medications');
    expect(await screen.findByText('Manage medications')).toBeOnTheScreen();
    // The same reading the tests above rely on does hear them.
    expect(said()).toMatch(ABOUT_MEDICATIONS);
  });
});
