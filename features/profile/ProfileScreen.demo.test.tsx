import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { localToday } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { getPatient } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import ProfileScreen from './ProfileScreen';

// The Profile tab over the demo data: what stays on it, and what is gone (issue #6).
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const REMOVED = /als.?frs|weight|score|function by domain|check-?in/i;

beforeEach(() => resetLocalDataForTests());
afterAll(restoreLocalClock);

async function renderDemoProfile() {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await loadDevSeed(db, localToday());
  await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Margaret Chen');
  return db;
}

describe('Profile with the demo data (issue #6)', () => {
  it('criterion 1: the profile card, care team card, Your data and About show, and no score or weight', async () => {
    await renderDemoProfile();

    for (const text of [
      /^Born March 14, 1958/,
      'Diagnosed May 2025',
      'Edit profile',
      /^Care partner: James Chen/,
      'PHYSICIAN',
      'CENTER',
      'NEXT VISIT',
      '+1 (555) 010-0142',
      'Your data',
      'About',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText('Dr. Marlow Ashby').length).toBeGreaterThan(0);
    expect(screen.queryByText('None scheduled')).toBeNull();
    expect(screen.queryByText(REMOVED)).toBeNull();
  });

  it('criterion 1: the edit sheet has no score or weight field, and an edit is saved and shown', async () => {
    const db = await renderDemoProfile();

    await fireEvent.press(screen.getByText('Edit profile'));
    await screen.findByText('Edit patient & care team details');
    for (const label of [
      'Full name',
      'Lead neurologist / clinician',
      'Clinic / center',
      'Clinic phone',
      'Care partner name',
    ]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    expect(screen.queryByText(REMOVED)).toBeNull();
    expect(screen.queryByLabelText(REMOVED)).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText('Clinic / center'),
      'Harbor Clinic',
    );
    await fireEvent.press(screen.getByText('Save profile'));

    await waitFor(async () =>
      expect((await getPatient(db))?.careCenterName).toBe('Harbor Clinic'),
    );
    expect(
      (await screen.findAllByText('Harbor Clinic')).length,
    ).toBeGreaterThan(0);
  });
});
