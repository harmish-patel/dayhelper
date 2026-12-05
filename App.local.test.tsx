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
    usePrefs.setState({ hydrated: true });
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
