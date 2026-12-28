import { Alert, StatusBar } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import App from './App';
import { openDatabase } from './localdb/expoSqlite';
import { migrate } from './localdb/migrate';
import { createPatientProfile } from './localdb/profile';
import { photoFiles } from './localdb/expoFiles';
import {
  profileFileNames,
  putCachedFile,
  putProfileFile,
} from './localdb/testing/nodeFiles';
import { DATABASE_FILE } from './localdb/sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './localdb/testing/localDbTestUtils';
import { usePrefs } from './shared/store/prefStore';

// The real provider renders nothing until the phone reports its insets, which Jest never does.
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

// The whole app on an empty phone: the database opens before anything reads it, the gate is "a
// patient exists", and nothing asks anyone to sign in.
describe('App', () => {
  beforeEach(() => {
    resetLocalDataForTests();
    usePrefs.setState({ hydrated: true, lastTab: 'Profile' });
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(restoreLocalClock);

  it('first launch shows the setup screen, not a login', async () => {
    await render(<App />);

    expect(await screen.findByText('Create your profile')).toBeOnTheScreen();
    expect(screen.queryByText(/welcome back/i)).toBeNull();
    expect(screen.queryByText(/sign in/i)).toBeNull();
  });

  it('the status bar has dark icons, readable on the pale background', async () => {
    const pushed = jest.spyOn(StatusBar, 'pushStackEntry');
    await render(<App />);
    await screen.findByText('Create your profile');

    expect(pushed.mock.calls.map(([props]) => props.barStyle)).toEqual([
      'dark-content',
    ]);
  });

  it('criterion 4: the first screen mentions no account, login, server, password or username', async () => {
    await render(<App />);
    await screen.findByText('Create your profile');

    const text = JSON.stringify(screen.toJSON());
    expect(text).not.toMatch(
      /account|log ?in|sign ?in|server|password|username|e-?mail/i,
    );
  });

  it('criterion 4: creating the profile shows the start screen with the typed name', async () => {
    await render(<App />);
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'David Morales',
    );

    await fireEvent.press(screen.getByLabelText('Create profile'));

    expect(await screen.findByText('David Morales')).toBeOnTheScreen();
    expect(screen.queryByText('Create your profile')).toBeNull();
  });

  it('criterion 8: reopening the app on the same database does not show the setup again', async () => {
    const first = await render(<App />);
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'David Morales',
    );
    await fireEvent.press(screen.getByLabelText('Create profile'));
    await screen.findByText('David Morales');

    // Closing the app completely: everything in memory is gone, the file stays.
    await first.unmount();
    await render(<App />);

    expect(await screen.findByText('David Morales')).toBeOnTheScreen();
    expect(screen.queryByText('Create your profile')).toBeNull();
  });

  it('criterion 2: an empty database opens on profile setup, a reopen after setup opens the app, and neither shows a sign-in screen', async () => {
    const signIn = () => screen.queryByText(/sign ?in|log ?in|password/i);

    const first = await render(<App />);
    expect(await screen.findByText('Create your profile')).toBeOnTheScreen();
    expect(signIn()).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText('Full name'),
      'David Morales',
    );
    await fireEvent.press(screen.getByLabelText('Create profile'));
    await screen.findByText('David Morales');
    await first.unmount();
    await render(<App />);

    expect(await screen.findByText('David Morales')).toBeOnTheScreen();
    expect(screen.queryByText('Create your profile')).toBeNull();
    expect(signIn()).toBeNull();
  });

  async function renderWithProfile(name = 'David Morales') {
    await render(<App />);
    await fireEvent.changeText(await screen.findByLabelText('Full name'), name);
    await fireEvent.press(screen.getByLabelText('Create profile'));
    await screen.findAllByText(name);
  }

  it('criterion 1: a created profile shows the five tabs in order, the initials, and no sign-out or Log out? dialog', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderWithProfile();

    const tabs = ['Journal', 'Medications', 'Tasks', 'Appointments', 'Profile'];
    tabs.forEach((tab, i) =>
      expect(
        screen.getByLabelText(`Tab ${i + 1} of 5, ${tab}`),
      ).toBeOnTheScreen(),
    );
    expect(screen.getByTestId('header-initials-badge')).toHaveTextContent('DM');
    expect(screen.getByText('DayHelper')).toBeOnTheScreen();
    for (const tab of tabs) {
      await fireEvent.press(screen.getByLabelText(new RegExp(`, ${tab}$`)));
      expect(screen.queryByLabelText('Sign out')).toBeNull();
    }
    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText('Log out?')).toBeNull();
  });

  it('criterion 1: the tabs read Journal, Meds, Tasks, Appts, Profile, first launch opens on Journal, and a relaunch opens on the tab used last', async () => {
    usePrefs.setState({ lastTab: usePrefs.getInitialState().lastTab });
    const first = await render(<App />);
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'David Morales',
    );
    await fireEvent.press(screen.getByLabelText('Create profile'));

    expect(await screen.findByText('How was today?')).toBeOnTheScreen();
    expect(
      screen
        .getAllByLabelText(/^Tab \d of 5, /)
        .map((tab) => tab.props.accessibilityLabel),
    ).toEqual(
      ['Journal', 'Medications', 'Tasks', 'Appointments', 'Profile'].map(
        (name, i) => `Tab ${i + 1} of 5, ${name}`,
      ),
    );
    for (const label of ['Meds', 'Appts']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }

    await fireEvent.press(screen.getByLabelText(/, Tasks$/));
    await screen.findByText('Your everyday tasks and routines.');
    await first.unmount();
    await render(<App />);

    expect(
      await screen.findByText('Your everyday tasks and routines.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('How was today?')).toBeNull();
  });

  it('criterion 2: Profile shows the name in the profile card, Journal, Medications, Tasks and Appointments their own empty states', async () => {
    await renderWithProfile();
    expect(screen.getAllByText('David Morales').length).toBeGreaterThan(0);

    // Journal has its own data now: a first-launch day shows the empty reflection form.
    await fireEvent.press(screen.getByLabelText(/, Journal$/));
    expect(await screen.findByText('How was today?')).toBeOnTheScreen();
    expect(
      screen.getByText('No medications scheduled for this day.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/something went wrong|try again/i)).toBeNull();
    expect(screen.queryByText('Loading…')).toBeNull();

    // Tasks has its own data now: with none added it shows its empty state.
    await fireEvent.press(screen.getByLabelText(/, Tasks$/));
    expect(await screen.findByText('No tasks yet')).toBeOnTheScreen();

    // Medications has its own data now: with none added it shows its empty state.
    await fireEvent.press(screen.getByLabelText(/, Medications$/));
    expect(await screen.findByText('No medicines yet')).toBeOnTheScreen();

    // So does Appointments.
    await fireEvent.press(screen.getByLabelText(/, Appointments$/));
    expect(
      await screen.findByText('No upcoming appointments scheduled.'),
    ).toBeOnTheScreen();
  });

  it('criterion 3: going to Journal and back shows the name at once, with no spinner', async () => {
    await renderWithProfile();
    await fireEvent.press(screen.getByLabelText(/, Journal$/));
    await screen.findByText('How was today?');

    await fireEvent.press(screen.getByLabelText(/, Profile$/));

    expect(screen.getAllByText('David Morales').length).toBeGreaterThan(0);
    expect(screen.queryByText('Loading…')).toBeNull();
  });

  it('a data file with a patient but an unreachable update shows only the problem screen', async () => {
    // The failing update is the point here; reportError would print it.
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const db = await openDatabase(DATABASE_FILE);
    await db.exec(
      "CREATE TABLE profile (note TEXT); INSERT INTO profile VALUES ('x');",
    );

    await render(<App />);

    expect(
      await screen.findByText("DayHelper couldn't finish updating your data."),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Create your profile')).toBeNull();
    expect(screen.queryByText('x')).toBeNull();
  });

  describe('the orphan photo sweep', () => {
    async function withPhoto() {
      const db = await openDatabase(DATABASE_FILE);
      await migrate(db);
      putCachedFile('cache://a.jpg');
      const patient = await createPatientProfile(
        db,
        photoFiles,
        { name: 'David Morales' },
        'cache://a.jpg',
      );
      return patient.photoFile as string;
    }

    it('at launch deletes the photo files no profile names and keeps the profile photo', async () => {
      const kept = await withPhoto();
      putProfileFile('photo-orphan.jpg');

      await render(<App />);
      await screen.findAllByText('David Morales');

      await waitFor(() => expect(profileFileNames()).toEqual([kept]));
    });

    it('never runs when the patient cannot be read: the files stay', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const kept = await withPhoto();
      const db = await openDatabase(DATABASE_FILE);
      await db.exec('DROP TABLE profile');

      await render(<App />);
      await screen.findByText('Something went wrong. Please try again.');

      expect(profileFileNames()).toEqual([kept]);
    });

    it('never runs on the data problem screen: the files stay', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const kept = await withPhoto();
      const db = await openDatabase(DATABASE_FILE);
      await db.exec('PRAGMA user_version = 999');

      await render(<App />);
      await screen.findByText(/newer/i);

      expect(profileFileNames()).toEqual([kept]);
    });
  });
});
