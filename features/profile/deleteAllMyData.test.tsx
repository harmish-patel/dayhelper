import { Alert, Linking, type AlertButton } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import App from '../../App';
import { photoFiles } from '../../localdb/expoFiles';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  cacheFileUris,
  profileFileNames,
  putProfileFile,
} from '../../localdb/testing/nodeFiles';
import { listDatabases } from '../../localdb/testing/nodeSqlite';
import { usePrefs } from '../../shared/store/prefStore';
import { resetDevSeedLinkForTests } from './hooks/useDevSeedLink';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../shared/ui/fonts', () => ({ useAppFonts: () => true }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: '1.0.0', extra: { variant: 'dev' } };
    },
  },
}));

// Delete all my data on the whole app: the Profile tab's "Your data" sheet, the two Android
// dialogs, and what the app shows after the delete.

const FIRST_TITLE = 'Delete all your data?';
const LAST_TITLE = 'Delete everything?';
let handlers: ((event: { url: string }) => void)[];
let alert: jest.SpyInstance;

type Shown = { title: string; message?: string; buttons: AlertButton[] };
const shown = (): Shown[] =>
  alert.mock.calls.map(([title, message, buttons]) => ({
    title,
    message,
    buttons: buttons ?? [],
  }));
const last = () => shown()[shown().length - 1];
const press = async (title: string, text: string) => {
  const dialog = shown()
    .filter((d) => d.title === title)
    .pop();
  const button = dialog?.buttons.find((b) => b.text === text);
  if (!button) throw new Error(`No "${text}" button on "${title}"`);
  await act(async () => {
    await button.onPress?.();
  });
};

async function setUpAndOpenSheet() {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
  putProfileFile('photo-aaaa.jpg');
  await db.run("UPDATE profile SET photo_file = 'photo-aaaa.jpg'");
  await db.snapshot('dayhelper.pre-v1.db');
  await render(<App />);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Your data' }),
  );
  await screen.findByText('PROFILE');
}

beforeEach(() => {
  resetLocalDataForTests();
  resetDevSeedLinkForTests();
  usePrefs.setState({ hydrated: true, lastTab: 'Profile' });
  handlers = [];
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((
    _: string,
    handler: (e: { url: string }) => void,
  ) => {
    handlers.push(handler);
    return {
      remove: () => {
        handlers = handlers.filter((h) => h !== handler);
      },
    };
  }) as never);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (Sharing.isAvailableAsync as jest.Mock).mockReset().mockResolvedValue(true);
  (Sharing.shareAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(restoreLocalClock);

describe('Delete all my data (issue #87)', () => {
  it('criterion 1: "Delete all my data" opens a dialog that says everything on this phone will be removed and offers "Export my data first", "Cancel" and "Continue"', async () => {
    await setUpAndOpenSheet();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );

    expect(last().title).toBe(FIRST_TITLE);
    expect(last().message).toMatch(
      /^Everything recorded in DayHelper on this phone will be removed/,
    );
    expect(last().buttons.map((b) => b.text)).toEqual([
      'Export my data first',
      'Cancel',
      'Continue',
    ]);
  });

  it('criterion 2: "Export my data first" runs the export and comes back to the confirmation', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );

    await press(FIRST_TITLE, 'Export my data first');

    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(shown().filter((d) => d.title === FIRST_TITLE)).toHaveLength(2);
    expect(await listDatabases()).toContain(DATABASE_FILE);
    await waitFor(() => expect(cacheFileUris()).toEqual([]));
  });

  it('criterion 2: when the export fails the person is told and comes back to the confirmation, and nothing is deleted', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (Sharing.shareAsync as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );

    await press(FIRST_TITLE, 'Export my data first');
    expect(last().title).toBe('Could not export your data. Try again.');
    await press('Could not export your data. Try again.', 'OK');

    expect(last().title).toBe(FIRST_TITLE);
    expect(profileFileNames()).toEqual(['photo-aaaa.jpg']);
  });

  it('criterion 3: "Continue" shows the second confirmation; "Cancel" there leaves all data as it was', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );

    await press(FIRST_TITLE, 'Continue');
    expect(last().title).toBe(LAST_TITLE);
    expect(last().message).toBe(
      'This removes everything on this phone from DayHelper. This cannot be undone.',
    );
    await press(LAST_TITLE, 'Cancel');

    expect(profileFileNames()).toEqual(['photo-aaaa.jpg']);
    expect(await listDatabases()).toContain('dayhelper.pre-v1.db');
    expect(screen.getByText('Juniper Fernsby')).toBeOnTheScreen();
  });

  it('criterion 3: "Cancel" on the first confirmation leaves all data as it was', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );

    await press(FIRST_TITLE, 'Cancel');

    expect(shown().filter((d) => d.title === LAST_TITLE)).toHaveLength(0);
    expect(profileFileNames()).toEqual(['photo-aaaa.jpg']);
  });

  it('criterion 4: after the destructive button the app shows "Create your profile", no old record, no photo or snapshot, and the dev seed link works again', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );
    await press(FIRST_TITLE, 'Continue');

    await press(LAST_TITLE, 'Delete everything');

    expect(await screen.findByText('Create your profile')).toBeOnTheScreen();
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
    expect(profileFileNames()).toEqual([]);
    expect(await listDatabases()).toEqual([DATABASE_FILE]);

    // A seed link heard now loads the demo record again.
    await act(async () =>
      handlers.forEach((handler) => handler({ url: 'dayhelper://dev/seed' })),
    );
    await fireEvent.press(await screen.findByLabelText(/, Profile$/));
    expect(
      (await screen.findAllByText('Juniper Fernsby')).length,
    ).toBeGreaterThan(0);
  });

  it('criterion 5: after a delete, closing and reopening the app opens on the setup screen', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );
    await press(FIRST_TITLE, 'Continue');
    await press(LAST_TITLE, 'Delete everything');
    await screen.findByText('Create your profile');

    // A relaunch: the screen tree goes, the files stay.
    await screen.unmount();
    await render(<App />);

    expect(await screen.findByText('Create your profile')).toBeOnTheScreen();
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
  });

  it('a delete that cannot start tells the person nothing was changed, and the data is still there', async () => {
    await setUpAndOpenSheet();
    const sqlite = require('../../localdb/testing/nodeSqlite');
    jest
      .spyOn(sqlite, 'renameDatabase')
      .mockRejectedValueOnce(new Error('disk error'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );
    await press(FIRST_TITLE, 'Continue');

    await press(LAST_TITLE, 'Delete everything');

    expect(last()).toMatchObject({
      title: 'Could not delete your data',
      message: 'Nothing on this phone was changed.',
    });
    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-aaaa.jpg']);
    // Nothing was deleted, so the remembered tab stays.
    expect(usePrefs.getState().lastTab).toBe('Profile');
  });
});

describe('the setup title (issue #58)', () => {
  it('criterion 3: a fresh install opens on "Create your profile"', async () => {
    await render(<App />);

    expect(
      await screen.findByRole('header', { name: 'Create your profile' }),
    ).toBeOnTheScreen();
  });

  it('criterion 3: after "Delete all my data" the title is "Create your profile" again', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );
    await press(FIRST_TITLE, 'Continue');
    await press(LAST_TITLE, 'Delete everything');

    expect(
      await screen.findByRole('header', { name: 'Create your profile' }),
    ).toBeOnTheScreen();
  });

  it('criterion 1: the first launch after "Delete all my data" ends on the Journal, not the tab used last', async () => {
    await setUpAndOpenSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Delete all my data' }),
    );
    await press(FIRST_TITLE, 'Continue');
    await press(LAST_TITLE, 'Delete everything');
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'Sam Lee',
    );
    await fireEvent.press(screen.getByLabelText('Create profile'));

    expect(await screen.findByText('How was today?')).toBeOnTheScreen();
    expect(usePrefs.getState().lastTab).toBe('Journal');
  });
});
