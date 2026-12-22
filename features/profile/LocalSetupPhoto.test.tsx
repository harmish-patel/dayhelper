import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { getPatient } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { profileFileNames } from '../../localdb/testing/nodeFiles';
import LocalSetupScreen from './LocalSetupScreen';

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
const mockLibrary = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: () => mockLibrary(),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: jest.fn(),
      renderAsync: async () => ({
        saveAsync: async () => ({ uri: 'cache://resized.jpg' }),
      }),
    }),
  },
}));

beforeEach(resetLocalDataForTests);
afterAll(restoreLocalClock);

describe('Local setup photo', () => {
  it('criterion 5: a photo picked on the setup screen shows as the badge and is stored with the profile', async () => {
    mockLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'cache://a.jpg', width: 800, height: 800 }],
    });
    await render(
      <LocalDbHarness>
        <LocalSetupScreen />
      </LocalDbHarness>,
    );
    await fireEvent.changeText(
      await screen.findByLabelText('Full name'),
      'David Morales',
    );
    expect(
      within(screen.getByTestId('photo-badge')).getByText('DM'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Choose photo'));
    expect(
      await within(screen.getByTestId('photo-badge')).findByLabelText(
        'Profile photo',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Create profile'));

    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await waitFor(async () => {
      const patient = await getPatient(db);
      expect(patient?.photoFile).toBeTruthy();
      expect(profileFileNames()).toEqual([patient?.photoFile]);
    });
  });
});
