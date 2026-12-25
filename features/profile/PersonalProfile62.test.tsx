import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { KeyboardEvents } from 'react-native-keyboard-controller';

import { openDatabase } from '../../localdb/expoSqlite';
import { photoFiles } from '../../localdb/expoFiles';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile, getPatient } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { putCachedFile } from '../../localdb/testing/nodeFiles';
import AboutSheet from './AboutSheet';
import ImportConfirmSheet from './ImportConfirmSheet';
import LocalSetupScreen from './LocalSetupScreen';
import ProfileScreen from './ProfileScreen';

// The app is for one person's own records (issue #62): first launch, Profile, Edit profile, About
// and the import summary.
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const GONE =
  /care partner|care profile|physician|center|clinic|doctor|next visit|call|relationship|setting up|someone|your name/i;

beforeEach(() => resetLocalDataForTests());
afterAll(restoreLocalClock);

async function profileDb(input: Record<string, unknown>, photo?: string) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (photo) putCachedFile(photo);
  await createPatientProfile(db, photoFiles, input, photo);
  return db;
}

const show = (ui: React.ReactElement) =>
  render(<LocalDbHarness>{ui}</LocalDbHarness>);

function expectNothingGone() {
  expect(screen.queryByText(GONE)).toBeNull();
  expect(screen.queryByLabelText(GONE)).toBeNull();
  expect(screen.queryByPlaceholderText(GONE)).toBeNull();
}

describe('first launch (issue #62)', () => {
  it('criterion 3: asks for a full name, a photo and a date of birth, keeps the title, privacy line and medical notice, and saves with a name alone', async () => {
    await show(<LocalSetupScreen />);

    for (const text of [
      'Create your profile',
      'What you enter stays on your phone, unless you export it or your phone backs it up.',
      'FULL NAME *',
      'DATE OF BIRTH (optional)',
      /not a medical device/i,
    ]) {
      expect(await screen.findByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText('Choose photo')).toBeOnTheScreen();
    expectNothingGone();

    await fireEvent.press(screen.getByLabelText('Create profile'));
    expect(
      await screen.findByText('Please enter a name to continue'),
    ).toBeOnTheScreen();
    const db = await openDatabase(DATABASE_FILE);
    expect(await getPatient(db)).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Sam Lee');
    await fireEvent.press(screen.getByLabelText('Create profile'));

    await screen.findByLabelText('Create profile');
    expect(await getPatient(db)).toMatchObject({
      name: 'Sam Lee',
      dateOfBirth: null,
      photoFile: null,
    });
  });
});

describe('Profile (issue #62)', () => {
  async function expectProfile() {
    for (const text of ['Edit profile', 'Your data', 'About']) {
      expect(await screen.findByText(text)).toBeOnTheScreen();
    }
    expectNothingGone();
  }

  it('criterion 4: with a name only it shows the initials and name, no birth line, and nothing of the removed cards', async () => {
    await profileDb({ name: 'Sam Lee' });
    await show(<ProfileScreen />);

    expect(await screen.findByText('Sam Lee')).toBeOnTheScreen();
    expect(screen.getByText('SL')).toBeOnTheScreen();
    expect(screen.queryByText(/born|years old/i)).toBeNull();
    await expectProfile();
  });

  it('criterion 4: with a photo and a date of birth it shows the photo and the birth date with the age', async () => {
    await profileDb(
      { name: 'Sam Lee', dateOfBirth: '1960-03-14' },
      'cache://a.jpg',
    );
    await show(<ProfileScreen />);

    expect(
      await screen.findByText('Born March 14, 1960 · 66 years old'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Profile photo')).toBeOnTheScreen();
    expect(screen.queryByText('SL')).toBeNull();
    await expectProfile();
  });

  it('criterion 5: "Edit profile" holds only the photo, name and date of birth', async () => {
    await profileDb({ name: 'Sam Lee' });
    await show(<ProfileScreen />);
    await fireEvent.press(await screen.findByText('Edit profile'));
    await screen.findByText('Save profile');

    const fields = screen
      .getByTestId('sheet-body')
      .queryAll((node) => node.type === 'TextInput')
      .map((node) => node.props.accessibilityLabel);
    expect(fields).toEqual([
      'Full name',
      'Date of birth month',
      'Date of birth day',
      'Date of birth year',
    ]);
    // In that order, with the photo last.
    const order = screen
      .getByTestId('sheet-body')
      .queryAll((node) =>
        [
          'Full name',
          'Date of birth year',
          'Choose photo',
          'Take photo',
        ].includes(node.props.accessibilityLabel),
      )
      .map((node) => node.props.accessibilityLabel as string);
    expect([...new Set(order)]).toEqual([
      'Full name',
      'Date of birth year',
      'Choose photo',
      'Take photo',
    ]);
    expectNothingGone();
  });
});

describe('Edit profile with the keyboard open (issue #62)', () => {
  // Jest lays nothing out, so this pins what keeps the date of birth in view: a sheet only as tall
  // as this short form has no room left between its header and the buttons on the keyboard.
  it('criterion 5: the sheet takes its full height, so the date of birth can be scrolled above the keyboard and the buttons', async () => {
    await profileDb({ name: 'Sam Lee' });
    await show(<ProfileScreen />);
    await fireEvent.press(await screen.findByText('Edit profile'));
    await screen.findByText('Save profile');

    const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
    expect(style.maxHeight).toBeGreaterThan(0);
    expect(style.minHeight).toBe(style.maxHeight);
  });

  it('criterion 5: when the keyboard is up, the focused box is brought into view again', async () => {
    const listeners: { event: string; callback: () => void }[] = [];
    jest.spyOn(KeyboardEvents, 'addListener').mockImplementation(((
      event: string,
      callback: () => void,
    ) => {
      listeners.push({ event, callback });
      return { remove: () => {} };
    }) as never);
    const assure = jest.fn();
    // The jest stand-in for the library's scroller is a plain ScrollView: give it the method the
    // real one has.
    const proto = ScrollView.prototype as unknown as Record<string, unknown>;
    proto.assureFocusedInputVisible = assure;
    await profileDb({ name: 'Sam Lee' });
    await show(<ProfileScreen />);
    await fireEvent.press(await screen.findByText('Edit profile'));
    await screen.findByText('Save profile');
    assure.mockClear();

    await act(async () => {
      listeners
        .filter((l) => l.event === 'keyboardDidShow')
        .forEach((l) => l.callback());
    });

    delete proto.assureFocusedInputVisible;
    expect(assure).toHaveBeenCalled();
  });
});

describe('About and the import summary (issue #62)', () => {
  it('criterion 6: About says it is a personal record of your days and keeps the notice and legal links', async () => {
    await show(<AboutSheet visible onClose={jest.fn()} />);

    expect(
      await screen.findByText('A personal record of your days.'),
    ).toBeOnTheScreen();
    for (const text of [
      /not a medical device/i,
      'Privacy policy',
      'Terms of use',
      'Health data notice',
      'Support page',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  it('criterion 6: the import summary says "Appointments" and "Times ticked off"', async () => {
    await show(
      <ImportConfirmSheet
        counts={{
          profiles: 1,
          medications: 2,
          doses: 3,
          appointments: 4,
          careRoutines: 5,
          sessions: 6,
          reflections: 7,
          hasPhoto: false,
        }}
        summary="summary"
        replacing={false}
        exporting={false}
        onExportFirst={jest.fn()}
        onReplace={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    expect(screen.getByText('Appointments')).toBeOnTheScreen();
    expect(screen.getByText('Times ticked off')).toBeOnTheScreen();
    expect(screen.queryByText(/visit|dose|session|routine/i)).toBeNull();
  });
});
