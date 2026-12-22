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
  it('criterion 1: the profile card, care team card, Your data and About show, and no score or weight', async () => {
    await renderDemoProfile();

    for (const text of [
      /^Born March 14, 1958/,
      'Edit profile',
      /^Care partner: Rowan Fernsby/,
      'PHYSICIAN',
      'CENTER',
      'NEXT VISIT',
      '+1 (555) 555-0142',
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
    await screen.findByText('Edit profile and care team');
    for (const label of [
      'Full name',
      'Doctor or clinician',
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

describe('Profile without condition or diagnosis (issue #9)', () => {
  const ILLNESS = /condition|diagnos|evaluation/i;
  const field = (label: string) => screen.getByLabelText(label);
  const openSheet = async () => {
    await fireEvent.press(screen.getByText('Edit profile'));
    await screen.findByText('Edit profile and care team');
  };
  const expectNoneOfIt = () => {
    expect(screen.queryByText(ILLNESS)).toBeNull();
    expect(screen.queryByLabelText(ILLNESS)).toBeNull();
    expect(screen.queryByPlaceholderText(ILLNESS)).toBeNull();
  };

  it('criterion 2: the tab and the edit sheet show none of it, and the name, date of birth, care contacts and care partner show and save', async () => {
    const db = await renderDemoProfile();
    expectNoneOfIt();
    for (const text of [
      /^Born March 14, 1958/,
      '+1 (555) 555-0142',
      /^Care partner: Rowan Fernsby/,
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }

    await openSheet();
    expectNoneOfIt();
    await fireEvent.changeText(field('Full name'), 'Maggie Chen');
    await fireEvent.changeText(field('Date of birth year'), '1960');
    await fireEvent.changeText(field('Doctor or clinician'), 'Dr. Osei');
    await fireEvent.changeText(field('Clinic / center'), 'Harbor Clinic');
    await fireEvent.changeText(field('Clinic phone'), '+1 650 723 4000');
    await fireEvent.changeText(field('Care partner name'), 'Ana Lopez');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Friend / Advocate' }),
    );
    await fireEvent.press(screen.getByText('Save profile'));

    expect(await screen.findByText('Maggie Chen')).toBeOnTheScreen();
    expect(screen.getByText(/^Born March 14, 1960/)).toBeOnTheScreen();
    expect(screen.getAllByText('Dr. Osei').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Harbor Clinic').length).toBeGreaterThan(0);
    expect(screen.getByText('+1 650 723 4000')).toBeOnTheScreen();
    expect(
      screen.getByText('Care partner: Ana Lopez (Friend / Advocate)'),
    ).toBeOnTheScreen();
    expect(await getPatient(db)).toMatchObject({
      name: 'Maggie Chen',
      dateOfBirth: '1960-03-14',
      physicianName: 'Dr. Osei',
      careCenterName: 'Harbor Clinic',
      physicianPhone: '+1 650 723 4000',
      carePartnerName: 'Ana Lopez',
      carePartnerRelation: 'FRIEND_ADVOCATE',
    });
    expectNoneOfIt();
  });

  it('criterion 3: Cancel discards the changes, and the sheet reopens with the old values', async () => {
    const db = await renderDemoProfile();
    const before = await getPatient(db);
    await openSheet();
    await fireEvent.changeText(field('Full name'), 'Someone Else');
    await fireEvent.changeText(field('Date of birth year'), '1970');
    await fireEvent.changeText(field('Clinic / center'), 'Harbor Clinic');
    await fireEvent.changeText(field('Care partner name'), 'Ana Lopez');

    await fireEvent.press(screen.getByText('Cancel'));

    expect(await getPatient(db)).toEqual(before);
    await openSheet();
    expect(field('Full name').props.value).toBe('Juniper Fernsby');
    expect(field('Date of birth year').props.value).toBe('1958');
    expect(field('Clinic / center').props.value).toBe(
      'Quillmoor Health Center',
    );
    expect(field('Care partner name').props.value).toBe('Rowan Fernsby');
  });
});
