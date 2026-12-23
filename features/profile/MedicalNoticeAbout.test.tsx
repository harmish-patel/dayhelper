import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { Linking, Share } from 'react-native';

import { setNowForTests, localToday } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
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
import MedicationsScreen from '../medications/MedicationsScreen';
import { createMedication } from '../../localdb/medications';
import LocalSetupScreen from './LocalSetupScreen';
import ProfileScreen from './ProfileScreen';
import {
  INTENDED_PURPOSE_SHORT,
  MEDICAL_NOTICE,
  SUPPORT_EMAIL,
} from '../../shared/appInfo';
import {
  PRIVACY_POLICY_URL,
  TERMS_OF_USE_URL,
} from '../../shared/privacyPolicy';

// The medical notice, the About sheet, the support contact in the problem report.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => {
  resetLocalDataForTests();
  setNowForTests(null);
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());
afterAll(restoreLocalClock);

async function seedProfile(withEntries: boolean) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (withEntries) await loadDevSeed(db, localToday());
  else await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
  return db;
}

async function renderProfile(withEntries = false) {
  await seedProfile(withEntries);
  await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Your data');
}

const openAbout = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'About' }));
  await screen.findByText('Support');
};

describe('Medical notice and About (issue #141)', () => {
  it('criterion 1: the notice carries all five ideas and shows on the first-launch setup screen', async () => {
    await render(
      <LocalDbHarness>
        <LocalSetupScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Create your profile');

    expect(screen.getByText(MEDICAL_NOTICE)).toBeOnTheScreen();
    expect(MEDICAL_NOTICE).toContain('record-keeping tool');
    expect(MEDICAL_NOTICE.toLowerCase()).toContain('not a medical device');
    expect(MEDICAL_NOTICE.toLowerCase()).toContain('not medical advice');
    expect(MEDICAL_NOTICE.toLowerCase()).toContain(
      'shows only what you entered',
    );
    expect(MEDICAL_NOTICE).toContain('Talk to a health professional');
  });

  it('criterion 3: the Medications tab shows the notice with no medicines and with a medicine', async () => {
    const db = await seedProfile(false);
    const first = await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('No medicines yet');
    expect(screen.getByText(MEDICAL_NOTICE)).toBeOnTheScreen();
    await first.unmount();

    await createMedication(db, {
      name: 'Gabapentin',
      frequencyLabel: 'Once daily',
      scheduleTimes: ['08:00'],
      startDate: localToday(),
      prescriber: null,
      instructions: null,
      refillDate: null,
    });
    await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Gabapentin');
    expect(screen.getByText(MEDICAL_NOTICE)).toBeOnTheScreen();
  });

  it('criterion 4: About shows the app name, the version, the support contact and the legal links', async () => {
    await renderProfile();
    await openAbout();

    expect(screen.getByText('DayHelper')).toBeOnTheScreen();
    // The header's mark is not on the Profile screen alone, so this is About's (issue #14).
    expect(screen.getByTestId('brand-mark')).toBeOnTheScreen();
    expect(screen.getByText('Version 1.2.3')).toBeOnTheScreen();
    expect(screen.getByText(SUPPORT_EMAIL)).toBeOnTheScreen();
    expect(screen.getByText('Support page')).toBeOnTheScreen();
    expect(screen.getByText('Privacy policy')).toBeOnTheScreen();
    expect(screen.getByText('Terms of use')).toBeOnTheScreen();
  });

  it('criterion 5: Privacy policy and Terms of use open in the phone browser; when nothing can open them a plain message shows and the sheet stays', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderProfile();
    await openAbout();

    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));
    expect(open).toHaveBeenNthCalledWith(1, PRIVACY_POLICY_URL);
    expect(open).toHaveBeenNthCalledWith(2, TERMS_OF_USE_URL);

    open.mockRejectedValue(new Error('no browser'));
    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));
    expect(
      await screen.findByText('Could not open the terms of use on this phone.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Support')).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('link', { name: `Email ${SUPPORT_EMAIL}` }),
    );
    expect(
      await screen.findByText(
        `Could not open your mail app. Write to ${SUPPORT_EMAIL}.`,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 6: "Send a problem report" hands the share sheet a report whose first line names the support email', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'dismissedAction' });
    await renderProfile();
    await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Send a problem report' }),
    );

    await waitFor(() => expect(share).toHaveBeenCalled());
    const args = share.mock.calls[0][0];
    expect((args.message ?? '').split('\n')[0]).toContain(SUPPORT_EMAIL);
    expect(args.title).toBe('DayHelper problem report');
  });

  it('the Support page link says so when the browser cannot open it', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    await renderProfile();
    await openAbout();

    await fireEvent.press(screen.getByRole('link', { name: 'Support page' }));
    expect(
      await screen.findByText('Could not open the support page on this phone.'),
    ).toBeOnTheScreen();
  });

  it('a link failure that comes back after About was closed does not show when About opens again', async () => {
    let fail: (e: Error) => void = () => {};
    jest
      .spyOn(Linking, 'openURL')
      .mockImplementation(() => new Promise((_, reject) => (fail = reject)));
    await renderProfile();
    await openAbout();

    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));
    await fireEvent.press(screen.getByLabelText('Close'));
    await act(async () => {
      fail(new Error('slow'));
    });
    await openAbout();

    expect(
      screen.queryByText('Could not open the terms of use on this phone.'),
    ).toBeNull();
  });

  it('two quick taps on Send a problem report present the share sheet once', async () => {
    let done: () => void = () => {};
    const share = jest.spyOn(Share, 'share').mockImplementation(
      () =>
        new Promise((resolve) => {
          done = () => resolve({ action: 'dismissedAction' });
        }),
    );
    await renderProfile();
    await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
    const send = await screen.findByRole('button', {
      name: 'Send a problem report',
    });
    await fireEvent.press(send);
    await fireEvent.press(send);
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share).toHaveBeenCalledTimes(1);
    await act(async () => {
      done();
    });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Send a problem report' }),
      ).toBeEnabled(),
    );
  });

  it('criterion 7: Your data still has working Privacy policy and Terms of use links', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderProfile();
    await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
    await fireEvent.press(
      await screen.findByRole('link', { name: 'Privacy policy' }),
    );
    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));

    expect(open).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
    expect(open).toHaveBeenCalledWith(TERMS_OF_USE_URL);
  });

  it('criterion 8: About is a row on the Profile list, reachable without opening Your data', async () => {
    await renderProfile();

    expect(screen.getByRole('button', { name: 'About' })).toBeOnTheScreen();
    await openAbout();
    expect(screen.getByText(MEDICAL_NOTICE)).toBeOnTheScreen();
    expect(screen.queryByText('Export my data')).toBeNull();
  });

  it('criterion 1: About shows the intended-purpose line directly under the app name', async () => {
    await renderProfile();
    await openAbout();

    expect(INTENDED_PURPOSE_SHORT).toBe(
      'A personal record of your days and your health.',
    );
    const line = screen.getByText(INTENDED_PURPOSE_SHORT);
    expect(line).toBeOnTheScreen();
    expect(line.props.numberOfLines).toBeUndefined();
    const texts = screen
      .getAllByText(/.+/)
      .map((t) => [t.props.children].flat().join(''));
    const i = texts.indexOf('DayHelper');
    expect(texts[i + 1]).toBe(INTENDED_PURPOSE_SHORT);
    expect(texts[i + 2]).toBe('Version 1.2.3');
  });

  it('criterion 2: the medical notice and the rest of About are unchanged', async () => {
    await renderProfile();
    await openAbout();

    expect(MEDICAL_NOTICE).toBe(
      'A record-keeping tool. Not a medical device and not medical advice. It shows only what you entered. Talk to a health professional about your care and before making medical decisions.',
    );
    expect(screen.getByText(MEDICAL_NOTICE)).toBeOnTheScreen();
    expect(screen.getByText('Version 1.2.3')).toBeOnTheScreen();
    expect(screen.getByText('Terms of use')).toBeOnTheScreen();
  });

  it('criterion 4: the About line is the shared constant, so a copy change there changes the screen', async () => {
    await renderProfile();
    await openAbout();

    expect(screen.getAllByText(INTENDED_PURPOSE_SHORT)).toHaveLength(1);
    expect(INTENDED_PURPOSE_SHORT.length).toBeGreaterThan(0);
  });
});

describe("About's links (issue #3)", () => {
  it('criterion 7: privacy policy, terms and support each open an address under the DayHelper pages', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderProfile();
    await openAbout();
    open.mockClear();

    for (const name of ['Privacy policy', 'Terms of use', 'Support page']) {
      await fireEvent.press(screen.getByRole('link', { name }));
    }

    expect(open).toHaveBeenCalledTimes(3);
    for (const [url] of open.mock.calls) {
      expect(url).toMatch(
        /^https:\/\/profile\.harmishpatel\.com\/dayhelper-privacy\//,
      );
    }
  });
});

describe('the medical notice wording (issue #58)', () => {
  // Written out, not imported, so a changed constant cannot agree with itself.
  const NOTICE =
    'A record-keeping tool. Not a medical device and not medical advice. It shows only what you entered. Talk to a health professional about your care and before making medical decisions.';

  it('criterion 4: the first-launch screen shows the notice', async () => {
    await render(
      <LocalDbHarness>
        <LocalSetupScreen />
      </LocalDbHarness>,
    );

    expect(await screen.findByText(NOTICE)).toBeOnTheScreen();
  });

  it('criterion 4: the Medications tab shows the notice', async () => {
    await seedProfile(false);
    await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );

    expect(await screen.findByText(NOTICE)).toBeOnTheScreen();
  });

  it('criterion 4: About shows the notice', async () => {
    await renderProfile();
    await openAbout();

    expect(screen.getByText(NOTICE)).toBeOnTheScreen();
  });
});
