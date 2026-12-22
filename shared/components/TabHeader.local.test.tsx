import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { createPatientProfile } from '../../localdb/profile';
import { openDatabase } from '../../localdb/expoSqlite';
import { photoFiles } from '../../localdb/expoFiles';
import { DATABASE_FILE } from '../../localdb/sqlite';
import { migrate } from '../../localdb/migrate';
import TabHeader from './TabHeader';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

describe('TabHeader (local)', () => {
  beforeEach(() => resetLocalDataForTests());
  afterAll(restoreLocalClock);

  it('criterion 1: shows the app name and the initials, with no sign-out icon and no dialog', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await createPatientProfile(db, photoFiles, {
      name: 'Margaret Chen',
    } as never);

    await render(
      <LocalDbHarness>
        <TabHeader />
      </LocalDbHarness>,
    );

    expect(await screen.findByText('MC')).toBeOnTheScreen();
    expect(screen.getByText('DayHelper')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Sign out')).toBeNull();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('criterion 1: tapping the avatar opens the Profile tab, with the name in the label', async () => {
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await createPatientProfile(db, photoFiles, {
      name: 'Margaret Chen',
    } as never);

    await render(
      <LocalDbHarness>
        <TabHeader />
      </LocalDbHarness>,
    );

    await fireEvent.press(
      await screen.findByLabelText('Open profile, Margaret Chen'),
    );
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
  });
});
