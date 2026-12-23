import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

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
import { HEADING_MAX_SCALE } from '../../shared/ui';
import MedicationsScreen from '../medications/MedicationsScreen';
import LocalSetupScreen from './LocalSetupScreen';
import ProfileScreen from './ProfileScreen';

// Issue #17: the notices and links in the app match the published pages. The wording is written
// out here rather than imported, so a changed constant cannot agree with itself.
const NOTICE =
  'A record-keeping tool. Not a medical device and not medical advice. It shows only what you entered. Check with a doctor in addition to using this app and before making medical decisions.';
const PURPOSE = 'A personal record of your days and your health.';
const PRIVACY_LINE =
  'What you enter stays on your phone, unless you export it or your phone backs it up.';
const PHOTO_HINT = 'Shown in the header and on your profile.';
// The old privacy wording, which must not be left on any screen.
const OLD_PRIVACY = /Nothing you enter is sent anywhere/;
const BASE = 'https://profile.harmishpatel.com/dayhelper-privacy/';
const EMAIL = 'harmish.apps@gmail.com';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => resetLocalDataForTests());
afterEach(() => jest.restoreAllMocks());
afterAll(restoreLocalClock);

async function renderWithProfile(node: React.ReactElement) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Margaret Chen' });
  await render(<LocalDbHarness>{node}</LocalDbHarness>);
}

async function openRow(name: 'About' | 'Your data') {
  await renderWithProfile(<ProfileScreen />);
  await screen.findByText('Margaret Chen');
  await fireEvent.press(screen.getByRole('button', { name }));
  await screen.findByText('PROFILE');
}

const ABOUT_LINKS = [
  ['Privacy policy', BASE, 'the privacy policy'],
  ['Terms of use', `${BASE}terms/`, 'the terms of use'],
  ['Health data notice', `${BASE}health-data/`, 'the health data notice'],
  ['Support page', `${BASE}support/`, 'the support page'],
] as const;
const YOUR_DATA_LINKS = ABOUT_LINKS.slice(0, 3);

describe('published notices (issue #17)', () => {
  it('criterion 1: first launch shows the approved privacy line and medical notice', async () => {
    await render(
      <LocalDbHarness>
        <LocalSetupScreen />
      </LocalDbHarness>,
    );

    expect(await screen.findByText(PRIVACY_LINE)).toBeOnTheScreen();
    expect(screen.getByText(NOTICE)).toBeOnTheScreen();
    expect(screen.getByText(PHOTO_HINT)).toBeOnTheScreen();
    expect(screen.queryByText(OLD_PRIVACY)).toBeNull();
    expect(screen.queryByText(/your care team/)).toBeNull();
  });

  it('criterion 1: Edit profile shows the same photo hint and not the old privacy wording', async () => {
    await renderWithProfile(<ProfileScreen />);
    await fireEvent.press(await screen.findByText('Edit profile'));
    await screen.findByText('Edit profile and care team');

    expect(screen.getByText(PHOTO_HINT)).toBeOnTheScreen();
    expect(screen.queryByText(OLD_PRIVACY)).toBeNull();
  });

  it('criterion 2: About shows the approved medical notice, purpose line and support email', async () => {
    await openRow('About');

    expect(screen.getByText(NOTICE)).toBeOnTheScreen();
    expect(screen.getByText(PURPOSE)).toBeOnTheScreen();
    expect(screen.getByText(EMAIL)).toBeOnTheScreen();
    expect(screen.queryByText(/your care team/)).toBeNull();
  });

  it('criterion 2: Your data keeps "DayHelper is not medical advice."', async () => {
    await openRow('Your data');

    expect(
      screen.getByText('DayHelper is not medical advice.'),
    ).toBeOnTheScreen();
  });

  it('criterion 2: Medications shows the approved medical notice', async () => {
    await renderWithProfile(<MedicationsScreen />);

    expect(await screen.findByText(NOTICE)).toBeOnTheScreen();
  });

  it('criterion 3: each link on About opens its page, and the email opens mail', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openRow('About');

    for (const [name, url] of ABOUT_LINKS) {
      await fireEvent.press(screen.getByRole('link', { name }));
      expect(open).toHaveBeenLastCalledWith(url);
    }
    await fireEvent.press(screen.getByRole('link', { name: `Email ${EMAIL}` }));
    expect(open).toHaveBeenLastCalledWith(`mailto:${EMAIL}`);
  });

  it('criterion 3: on About a link that cannot open shows its own plain message', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    await openRow('About');

    for (const [name, , what] of ABOUT_LINKS) {
      await fireEvent.press(screen.getByRole('link', { name }));
      expect(
        await screen.findByText(`Could not open ${what} on this phone.`),
      ).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByRole('link', { name: `Email ${EMAIL}` }));
    expect(
      await screen.findByText(
        `Could not open your mail app. Write to ${EMAIL}.`,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 3: each legal link on Your data opens its page', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openRow('Your data');

    for (const [name, url] of YOUR_DATA_LINKS) {
      await fireEvent.press(screen.getByRole('link', { name }));
      expect(open).toHaveBeenLastCalledWith(url);
    }
  });

  it('criterion 3: on Your data a link that cannot open shows its own plain message', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    await openRow('Your data');

    for (const [name, , what] of YOUR_DATA_LINKS) {
      await fireEvent.press(screen.getByRole('link', { name }));
      expect(
        await screen.findByText(`Could not open ${what} on this phone.`),
      ).toBeOnTheScreen();
    }
  });

  it('criterion 4: the name on About stops growing where headings do, so it does not break mid-word', async () => {
    await openRow('About');

    const name = screen.getByText('DayHelper');
    expect(name.props.maxFontSizeMultiplier).toBe(HEADING_MAX_SCALE);
    expect(StyleSheet.flatten(name.props.style).fontSize).toBe(20);
  });
});
