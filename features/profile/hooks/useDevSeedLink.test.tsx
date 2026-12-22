import { Alert, Linking } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { openDatabase } from '../../../localdb/expoSqlite';
import { migrate } from '../../../localdb/migrate';
import { createPatientProfile } from '../../../localdb/profile';
import { photoFiles } from '../../../localdb/expoFiles';
import { DATABASE_FILE } from '../../../localdb/sqlite';
import { dumpDatabase } from '../../../localdb/dump';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../../localdb/testing/localDbTestUtils';
import * as devSeed from '../../../localdb/devSeed';
import { resetDevSeedLinkForTests } from './useDevSeedLink';
import { usePrefs } from '../../../shared/store/prefStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../../shared/ui/fonts', () => ({ useAppFonts: () => true }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
let mockVariant = 'dev';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: '1.0.0', extra: { variant: mockVariant } };
    },
  },
}));

const SEED_URL = 'dayhelper://dev/seed';

describe('dev seed link (local App)', () => {
  let handlers: ((event: { url: string }) => void)[];
  let initialUrl: string | null;

  beforeEach(() => {
    resetLocalDataForTests();
    resetDevSeedLinkForTests();
    usePrefs.setState({ hydrated: true, lastTab: 'Profile' });
    mockVariant = 'dev';
    initialUrl = null;
    handlers = [];
    jest
      .spyOn(Linking, 'getInitialURL')
      .mockImplementation(() => Promise.resolve(initialUrl));
    jest.spyOn(Linking, 'addEventListener').mockImplementation(((
      _: string,
      handler: (e: { url: string }) => void,
    ) => {
      handlers.push(handler);
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });
  afterAll(restoreLocalClock);

  async function openLink(url: string) {
    // Every `url` listener the app registered hears the link (the app has more than one).
    await waitFor(() => expect(handlers.length).toBeGreaterThan(0));
    await act(async () => handlers.forEach((handler) => handler({ url })));
  }

  it('criterion 1: the link on a first launch shows the Profile of Juniper Fernsby', async () => {
    await render(<App />);
    expect(
      await screen.findByText('Create your care profile'),
    ).toBeOnTheScreen();

    await openLink(SEED_URL);

    expect(
      (await screen.findAllByText('Juniper Fernsby')).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Create your care profile')).toBeNull();
  });

  it('criterion 1: the link that opened the app (cold start) loads the seed too', async () => {
    initialUrl = SEED_URL;

    await render(<App />);

    expect(
      (await screen.findAllByText('Juniper Fernsby')).length,
    ).toBeGreaterThan(0);
  });

  it('criterion 4: with a profile the link shows the plain message and changes nothing', async () => {
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await createPatientProfile(db, photoFiles, { name: 'David Morales' });
    const alert = jest.spyOn(Alert, 'alert');
    await render(<App />);
    await screen.findAllByText('David Morales');

    await openLink(SEED_URL);

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Sample data',
        'Sample data can only be loaded into an empty app.',
        expect.any(Array),
      ),
    );
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
    expect(
      (await db.get<{ n: number }>('SELECT count(*) AS n FROM profile'))!.n,
    ).toBe(1);
    expect(
      (await db.get<{ n: number }>('SELECT count(*) AS n FROM medications'))!.n,
    ).toBe(0);
  });

  it('criterion 4: the preview variant loads the seed', async () => {
    mockVariant = 'preview';
    await render(<App />);
    await screen.findByText('Create your care profile');

    await openLink(SEED_URL);

    expect(
      (await screen.findAllByText('Juniper Fernsby')).length,
    ).toBeGreaterThan(0);
  });

  it('criterion 4: the production build ignores the link and writes nothing to an empty app', async () => {
    mockVariant = 'production';
    initialUrl = SEED_URL;
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    const before = await dumpDatabase(db);
    const alert = jest.spyOn(Alert, 'alert');

    await render(<App />);

    expect(
      await screen.findByText('Create your care profile'),
    ).toBeOnTheScreen();
    // No listener at all, and the launch link is never read.
    expect(handlers).toHaveLength(0);
    expect(Linking.getInitialURL).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
    expect(await dumpDatabase(db)).toEqual(before);
  });

  it('criterion 4 (#144): a build without the dev-seed constant (production bundle) never loads the seed module', async () => {
    const saved = process.env.EXPO_PUBLIC_APP_VARIANT;
    process.env.EXPO_PUBLIC_APP_VARIANT = 'production';
    const load = jest.spyOn(devSeed, 'loadDevSeed');
    try {
      await render(<App />);
      await screen.findByText('Create your care profile');

      await openLink(SEED_URL);

      expect(screen.queryByText('Juniper Fernsby')).toBeNull();
      expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
      expect(load).not.toHaveBeenCalled();
    } finally {
      process.env.EXPO_PUBLIC_APP_VARIANT = saved;
    }
  });

  it('ignores other links', async () => {
    await render(<App />);
    await screen.findByText('Create your care profile');

    await openLink('dayhelper://dev/other');
    await openLink('dayhelper://somewhere/seed');

    expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
  });

  it('the launch link is handled once per process, not again when the app re-enters ready', async () => {
    initialUrl = SEED_URL;
    const { unmount } = await render(<App />);
    expect(
      (await screen.findAllByText('Juniper Fernsby')).length,
    ).toBeGreaterThan(0);
    expect(Linking.getInitialURL).toHaveBeenCalledTimes(1);

    // A fresh mount in the same process (the gate re-entering ready) must not read it again.
    unmount();
    resetLocalDataForTests();
    await render(<App />);
    expect(
      await screen.findByText('Create your care profile'),
    ).toBeOnTheScreen();
    expect(Linking.getInitialURL).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Juniper Fernsby')).toBeNull();
  });
});
