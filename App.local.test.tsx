import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import App from './App';
import { openDatabase } from './localdb/expoSqlite';
import { DATABASE_FILE } from './localdb/sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './localdb/testing/localDbTestUtils';
import { usePrefs } from './shared/store/prefStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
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

// Proves the local flavor's resolution end to end: `./App` here is App.local.tsx, the database
// opens before anything reads it, and the gate is "a patient exists". Nothing it renders needs
// Apollo or a signed-in session.
describe('local App', () => {
  beforeEach(() => {
    resetLocalDataForTests();
    usePrefs.setState({ hydrated: true, lastTab: 'Profile' });
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(restoreLocalClock);

  it('first launch shows the setup screen, not a login', async () => {
    await render(<App />);

    expect(
      await screen.findByText('Create your care profile'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/welcome back/i)).toBeNull();
    expect(screen.queryByText(/sign in/i)).toBeNull();
  });

  it('criterion 4: creating the profile shows the start screen with the typed name', async () => {
    await render(<App />);
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'David Morales',
    );

    await fireEvent.press(screen.getByLabelText('Create profile'));

    expect(await screen.findByText('David Morales')).toBeOnTheScreen();
    expect(screen.queryByText('Create your care profile')).toBeNull();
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
    expect(screen.queryByText('Create your care profile')).toBeNull();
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

    const tabs = ['Profile', 'Journal', 'Medications', 'Tasks', 'Appointments'];
    tabs.forEach((tab, i) =>
      expect(
        screen.getByLabelText(`Tab ${i + 1} of 5, ${tab}`),
      ).toBeOnTheScreen(),
    );
    expect(screen.getByTestId('header-initials-badge')).toHaveTextContent('DM');
    expect(screen.getByText('ALSLI')).toBeOnTheScreen();
    for (const tab of tabs) {
      await fireEvent.press(screen.getByLabelText(new RegExp(`, ${tab}$`)));
      expect(screen.queryByLabelText('Sign out')).toBeNull();
    }
    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText('Log out?')).toBeNull();
  });

  it('criterion 2: Profile shows the name in the profile card, the other tabs a plain note', async () => {
    await renderWithProfile();
    expect(screen.getAllByText('David Morales').length).toBeGreaterThan(0);

    for (const tab of ['Journal', 'Medications', 'Tasks', 'Appointments']) {
      await fireEvent.press(screen.getByLabelText(new RegExp(`, ${tab}$`)));
      expect(
        await screen.findByText('Coming to this app soon'),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/something went wrong|try again/i)).toBeNull();
      expect(screen.queryByText('Loading…')).toBeNull();
    }
  });

  it('criterion 3: going to Journal and back shows the name at once, with no spinner', async () => {
    await renderWithProfile();
    await fireEvent.press(screen.getByLabelText(/, Journal$/));
    await screen.findByText('Coming to this app soon');

    await fireEvent.press(screen.getByLabelText(/, Profile$/));

    expect(screen.getAllByText('David Morales').length).toBeGreaterThan(0);
    expect(screen.queryByText('Loading…')).toBeNull();
  });

  it('a data file with a patient but an unreachable update shows only the problem screen', async () => {
    // The failing update is the point here; reportError would print it.
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const db = await openDatabase(DATABASE_FILE);
    await db.exec(
      "CREATE TABLE patient (note TEXT); INSERT INTO patient VALUES ('x');",
    );

    await render(<App />);

    expect(
      await screen.findByText("ALSLI-Lite couldn't finish updating your data."),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Create your care profile')).toBeNull();
    expect(screen.queryByText('x')).toBeNull();
  });
});
