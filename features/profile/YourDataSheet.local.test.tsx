import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

import { photoFiles } from '../../localdb/expoFiles';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { cacheFileUris, cacheText } from '../../localdb/testing/nodeFiles';
import ProfileScreen from './ProfileScreen';

jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

// Issue #84, criteria 1, 2 and 6 and the share sheet's file: the Profile tab's "Your data" row
// and its sheet, over the real provider and a Node database.

async function renderProfile() {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Margaret Chen' });
  await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Margaret Chen');
}

const openSheet = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
  await screen.findByText('PROFILE');
};

beforeEach(() => {
  resetLocalDataForTests();
  (Sharing.isAvailableAsync as jest.Mock).mockReset().mockResolvedValue(true);
  (Sharing.shareAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
});
afterAll(restoreLocalClock);

const ORIGINAL_OS = Platform.OS;
afterEach(() => {
  Platform.OS = ORIGINAL_OS;
});

describe('Your data (issue #84)', () => {
  it('criterion 1: the Profile tab has a "Your data" entry that opens a screen with "Export my data"', async () => {
    await renderProfile();

    expect(screen.getByText('Your data')).toBeOnTheScreen();
    await openSheet();

    expect(
      screen.getByRole('button', { name: 'Export my data' }),
    ).toBeOnTheScreen();
  });

  it('criterion 3 (#144): the export hint says email, Files or another app, and names no Google service', async () => {
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText(/share it to email, Files or another app\./),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Drive|Google/)).toBeNull();
  });

  it('criterion 2: the sheet says plainly that the file is not encrypted and anyone who has it can read it', async () => {
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText(
        'The file is not encrypted. Anyone who has it can read it, so keep it somewhere private.',
      ),
    ).toBeOnTheScreen();
  });

  it('the sheet says in one line that Android may back up the data (issue #86)', async () => {
    Platform.OS = 'android';
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText(
        "Android may back up your data (the records and your photo) with your phone's own backup.",
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 5: on iOS the backup line says iOS may back up the data with the iPhone, not Android, and names no iCloud feature', async () => {
    Platform.OS = 'ios';
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText(
        "iOS may back up your data (the records and your photo) with your iPhone's own backup.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Android/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/iCloud|sync/i)).not.toBeOnTheScreen();
  });

  it('criterion 3: tapping "Export my data" opens the share sheet with dayhelper-<today>.json holding the export, and the cache copy is gone after', async () => {
    let text = '';
    let uriSeen = '';
    (Sharing.shareAsync as jest.Mock).mockImplementation(async (uri) => {
      uriSeen = uri;
      text = cacheText(uri) ?? '';
    });
    await renderProfile();
    await openSheet();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Export my data' }),
    );

    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
    expect(uriSeen).toBe('file:///cache/dayhelper-2026-12-05.json');
    // iOS needs the type to show the file as JSON in Files.
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      uriSeen,
      expect.objectContaining({
        mimeType: 'application/json',
        UTI: 'public.json',
      }),
    );
    expect(JSON.parse(text)).toMatchObject({
      format: 'dayhelper-export',
      tables: { patient: [{ name: 'Margaret Chen' }] },
    });
    await waitFor(() => expect(cacheFileUris()).toEqual([]));
  });

  it('criterion 6: while the export runs the button shows it is working and a second tap starts no second export', async () => {
    let finish: () => void = () => {};
    (Sharing.shareAsync as jest.Mock).mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    await renderProfile();
    await openSheet();

    // Not awaited: the press's handler waits for the share sheet, which stays open here.
    void fireEvent.press(
      screen.getByRole('button', { name: 'Export my data' }),
    );
    expect(await screen.findByText('Making your file...')).toBeOnTheScreen();
    void fireEvent.press(screen.getByText('Making your file...'));
    void fireEvent.press(screen.getByText('Making your file...'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));

    finish();
    expect(
      await screen.findByRole('button', { name: 'Export my data' }),
    ).toBeOnTheScreen();
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  it('a failed export says so and can be tried again', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (Sharing.shareAsync as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await renderProfile();
    await openSheet();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Export my data' }),
    );

    expect(
      await screen.findByText('Could not export your data. Try again.'),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Export my data' }),
    );
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(2));
  });

  it('a failure message does not come back when the sheet is closed and opened again', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (Sharing.shareAsync as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await renderProfile();
    await openSheet();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Export my data' }),
    );
    await screen.findByText('Could not export your data. Try again.');

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('PROFILE')).toBeNull());
    await openSheet();

    expect(
      screen.queryByText('Could not export your data. Try again.'),
    ).toBeNull();
  });
});

describe('Your data on iOS (issue #101)', () => {
  it('criterion 6: on iOS the sheet names DayHelper, says not medical advice, and its backup line is the iOS one', async () => {
    Platform.OS = 'ios';
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText(/Remove everything DayHelper holds on this phone/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('DayHelper is not medical advice.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "iOS may back up your data (the records and your photo) with your iPhone's own backup.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Android/)).not.toBeOnTheScreen();
  });
});

describe('Privacy policy link (issue #89)', () => {
  it('criterion 2: the sheet shows the "Privacy policy" link, which opens the published address, and the not-medical-advice line', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderProfile();
    await openSheet();

    expect(
      screen.getByText('DayHelper is not medical advice.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));

    expect(open).toHaveBeenCalledWith(
      'https://profile.harmishpatel.com/dayhelper-privacy/',
    );
    open.mockRestore();
  });

  it('criterion 2: when the phone cannot open the address the sheet says so and stays', async () => {
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('x'));
    await renderProfile();
    await openSheet();

    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));

    expect(
      await screen.findByText(
        'Could not open the privacy policy on this phone.',
      ),
    ).toBeOnTheScreen();
    // The sheet stays, and the message is the one by the link, not under Export.
    expect(
      screen.getByRole('link', { name: 'Privacy policy' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Export my data' }),
    ).toBeOnTheScreen();
    expect(
      screen.getAllByText(/Could not open the privacy policy/),
    ).toHaveLength(1);
    open.mockRestore();
  });

  it('criterion 2: a second tap while the address is still opening does nothing', async () => {
    let finish: (v: boolean) => void = () => {};
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockImplementation(
        () => new Promise<boolean>((resolve) => (finish = resolve)),
      );
    await renderProfile();
    await openSheet();

    const link = screen.getByRole('link', { name: 'Privacy policy' });
    // Not awaited: the handler's promise stays pending until `finish` is called.
    void fireEvent.press(link);
    await new Promise((r) => setTimeout(r, 0));
    void fireEvent.press(link);
    await new Promise((r) => setTimeout(r, 0));
    expect(open).toHaveBeenCalledTimes(1);

    open.mockResolvedValue(true);
    finish(true);
    await new Promise((r) => setTimeout(r, 0));
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(open).toHaveBeenCalledTimes(2);
    open.mockRestore();
  });

  it('criterion 3: "Terms of use" is in the sheet next to "Privacy policy" and opens the terms address', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderProfile();
    await openSheet();

    expect(
      screen.getByRole('link', { name: 'Privacy policy' }),
    ).toBeOnTheScreen();
    const terms = screen.getByRole('link', { name: 'Terms of use' });
    expect(terms).toBeOnTheScreen();
    // Same row: both links share one parent.
    expect(terms.parent).toBe(
      screen.getByRole('link', { name: 'Privacy policy' }).parent,
    );
    await fireEvent.press(terms);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(
      'https://profile.harmishpatel.com/dayhelper-privacy/terms/',
    );
    open.mockRestore();
  });

  it('criterion 3: when the terms cannot be opened the sheet says so, once, and not the policy message', async () => {
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('x'));
    await renderProfile();
    await openSheet();

    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));

    expect(
      await screen.findByText('Could not open the terms of use on this phone.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/privacy policy on this phone/)).toBeNull();
    expect(screen.getAllByText(/Could not open/)).toHaveLength(1);

    // The policy failing next replaces the message (last failure wins).
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(
      await screen.findByText(
        'Could not open the privacy policy on this phone.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/terms of use on this phone/)).toBeNull();
    open.mockRestore();
  });
});
