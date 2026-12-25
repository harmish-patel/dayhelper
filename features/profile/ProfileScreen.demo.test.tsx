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
  await screen.findByText('Juniper Fernsby');
  return db;
}

describe('Profile with the demo data (issue #6)', () => {
  it('criterion 1: the profile card, Your data and About show, and no score or weight', async () => {
    await renderDemoProfile();

    for (const text of [
      /^Born March 14, 1958/,
      'Edit profile',
      'Your data',
      'About',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(REMOVED)).toBeNull();
  });

  it('criterion 1: the edit sheet has no score or weight field, and an edit is saved and shown', async () => {
    const db = await renderDemoProfile();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
    await screen.findByText('Save profile');
    expect(screen.getByLabelText('Full name')).toBeOnTheScreen();
    expect(screen.queryByText(REMOVED)).toBeNull();
    expect(screen.queryByLabelText(REMOVED)).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText('Full name'),
      'Juniper Q Fernsby',
    );
    await fireEvent.press(screen.getByText('Save profile'));

    await waitFor(async () =>
      expect((await getPatient(db))?.name).toBe('Juniper Q Fernsby'),
    );
    expect(await screen.findByText('Juniper Q Fernsby')).toBeOnTheScreen();
  });
});

describe('Profile without condition or diagnosis (issue #9)', () => {
  const ILLNESS = /condition|diagnos|evaluation/i;
  const field = (label: string) => screen.getByLabelText(label);
  const openSheet = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
    await screen.findByText('Save profile');
  };
  const expectNoneOfIt = () => {
    expect(screen.queryByText(ILLNESS)).toBeNull();
    expect(screen.queryByLabelText(ILLNESS)).toBeNull();
    expect(screen.queryByPlaceholderText(ILLNESS)).toBeNull();
  };

  it('criterion 2: the tab and the edit sheet show none of it, and the name and date of birth show and save', async () => {
    const db = await renderDemoProfile();
    expectNoneOfIt();
    expect(screen.getByText(/^Born March 14, 1958/)).toBeOnTheScreen();

    await openSheet();
    expectNoneOfIt();
    await fireEvent.changeText(field('Full name'), 'Maggie Chen');
    await fireEvent.changeText(field('Date of birth year'), '1960');
    await fireEvent.press(screen.getByText('Save profile'));

    expect(await screen.findByText('Maggie Chen')).toBeOnTheScreen();
    expect(screen.getByText(/^Born March 14, 1960/)).toBeOnTheScreen();
    expect(await getPatient(db)).toMatchObject({
      name: 'Maggie Chen',
      dateOfBirth: '1960-03-14',
    });
    expectNoneOfIt();
  });

  it('criterion 3: Cancel discards the changes, and the sheet reopens with the old values', async () => {
    const db = await renderDemoProfile();
    const before = await getPatient(db);
    await openSheet();
    await fireEvent.changeText(field('Full name'), 'Someone Else');
    await fireEvent.changeText(field('Date of birth year'), '1970');

    await fireEvent.press(screen.getByText('Cancel'));

    expect(await getPatient(db)).toEqual(before);
    await openSheet();
    expect(field('Full name').props.value).toBe('Juniper Fernsby');
    expect(field('Date of birth year').props.value).toBe('1958');
  });
});
