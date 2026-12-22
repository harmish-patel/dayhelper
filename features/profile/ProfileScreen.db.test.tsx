import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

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
import {
  profileFileNames,
  putCachedFile,
} from '../../localdb/testing/nodeFiles';
import TabHeader from '../../shared/components/TabHeader';
import ProfileScreen from './ProfileScreen';

// The header avatar navigates; the test renders no navigator.
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));

let mockPickedDate = new Date(1958, 2, 14, 12);
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable onPress={() => onValueChange({}, mockPickedDate)}>
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

// The picker and the resizer are native; these stand-ins answer like them.
const mockLibrary = jest.fn();
const mockCamera = jest.fn();
const mockCameraPermission = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: () => mockCameraPermission(),
  launchCameraAsync: () => mockCamera(),
  launchImageLibraryAsync: () => mockLibrary(),
}));
let mockResized = 0;
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: jest.fn(),
      renderAsync: async () => ({
        saveAsync: async () => ({
          uri: `cache://resized-${++mockResized}.jpg`,
        }),
      }),
    }),
  },
}));

function picked(name: string) {
  return {
    canceled: false,
    assets: [{ uri: `cache://${name}.jpg`, width: 2000, height: 1000 }],
  };
}

async function seed(
  input: Record<string, unknown> = { name: 'Margaret Chen' },
  photo?: string,
) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (photo) putCachedFile(photo);
  await createPatientProfile(db, photoFiles, input, photo);
  return db;
}

async function renderScreen() {
  return await render(
    <LocalDbHarness>
      <TabHeader />
      <ProfileScreen />
    </LocalDbHarness>,
  );
}

async function openSheet() {
  await fireEvent.press(await screen.findByText('Edit profile'));
  await screen.findByText('Edit patient & care team details');
}
const field = (label: string) => screen.getByLabelText(label);
const save = () => fireEvent.press(screen.getByText('Save profile'));
const headerBadge = () => screen.getByTestId('header-initials-badge');

beforeEach(() => {
  resetLocalDataForTests();
  mockLibrary.mockReset();
  mockCamera.mockReset();
  mockCameraPermission.mockReset();
  mockResized = 0;
  mockPickedDate = new Date(1958, 2, 14, 12);
});
afterAll(restoreLocalClock);

describe('Local Profile tab', () => {
  it('criterion 1: a name-only profile shows the name and initials and nothing else, with no "undefined"', async () => {
    await seed();
    await renderScreen();

    expect(await screen.findByText('Margaret Chen')).toBeOnTheScreen();
    expect(within(headerBadge()).getByText('MC')).toBeOnTheScreen();
    expect(screen.getAllByText('Not added yet').length).toBeGreaterThanOrEqual(
      2,
    );
    expect(screen.getByText('None scheduled')).toBeOnTheScreen();
    expect(screen.getByText('Primary patient care profile')).toBeOnTheScreen();
    expect(screen.queryByText(/\bALS\b/)).toBeNull();
    expect(screen.queryByText(/undefined|null/)).toBeNull();
    expect(screen.queryByText(/^Born /)).toBeNull();
  });

  it('round 1: a new profile without a diagnosis date shows no condition pill', async () => {
    await seed();
    await renderScreen();

    expect(await screen.findByText('Margaret Chen')).toBeOnTheScreen();
    expect(screen.queryByTestId('condition-pill')).toBeNull();
  });

  it('round 1: the condition pill shows the diagnosis month once there is one', async () => {
    await seed({ name: 'Margaret Chen', diagnosisYearMonth: '2025-06' });
    await renderScreen();

    expect(
      within(await screen.findByTestId('condition-pill')).getByText(
        'Diagnosed Jun 2025',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 7: with no ALSFRS-R entry and no appointments the profile loads with no error', async () => {
    await seed();
    await renderScreen();

    expect(await screen.findByText('Margaret Chen')).toBeOnTheScreen();
    expect(
      screen.queryByText('Something went wrong. Please try again.'),
    ).toBeNull();
    expect(screen.queryByText("Couldn't load your profile.")).toBeNull();
  });

  it('criterion 2: the sheet opens with the saved values; every field saved shows on the card and survives a reopen', async () => {
    await seed();
    const first = await renderScreen();
    await openSheet();
    expect(field('Full name').props.value).toBe('Margaret Chen');

    await fireEvent.changeText(field('Full name'), 'Maggie Chen');
    await fireEvent.press(field('Open date of birth calendar'));
    await fireEvent.press(screen.getByText('Pick date'));
    await fireEvent.press(field('Diagnosis month'));
    await fireEvent.press(screen.getByText('June'));
    await fireEvent.press(field('Diagnosis year'));
    await fireEvent.press(screen.getByText('2025'));
    await fireEvent.changeText(
      field('Lead neurologist / clinician'),
      'Dr. Osei',
    );
    await fireEvent.changeText(field('Clinic / center'), 'Stanford');
    await fireEvent.changeText(field('Clinic phone'), '+1 650 723 4000');
    await fireEvent.changeText(field('Care partner name'), 'James');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Friend / Advocate' }),
    );
    await save();

    const expectCard = async () => {
      expect(await screen.findByText('Maggie Chen')).toBeOnTheScreen();
      expect(screen.getByText(/^Born March 14, 1958/)).toBeOnTheScreen();
      expect(screen.getByText('Diagnosed Jun 2025')).toBeOnTheScreen();
      expect(screen.getAllByText('Dr. Osei').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Stanford').length).toBeGreaterThan(0);
      expect(screen.getByText('+1 650 723 4000')).toBeOnTheScreen();
      expect(
        screen.getByText('Care partner: James (Friend / Advocate)'),
      ).toBeOnTheScreen();
    };
    await expectCard();
    await waitFor(() =>
      expect(
        screen.queryByText('Edit patient & care team details'),
      ).not.toBeVisible(),
    );

    // Closing the app completely: the file stays.
    await first.unmount();
    await renderScreen();
    await expectCard();
  });

  it('criterion 3: clearing the name disables Save and saves nothing', async () => {
    const db = await seed();
    await renderScreen();
    await openSheet();

    await fireEvent.changeText(field('Full name'), '   ');

    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
    expect((await getPatient(db))?.name).toBe('Margaret Chen');
  });

  it('criterion 3: a date of birth after today keeps the sheet open with the "not in the future" message and saves nothing', async () => {
    const db = await seed();
    await renderScreen();
    await openSheet();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    mockPickedDate = tomorrow;

    await fireEvent.press(field('Open date of birth calendar'));
    await fireEvent.press(screen.getByText('Pick date'));
    await save();

    expect(
      await screen.findByText('The date of birth cannot be in the future.'),
    ).toBeOnTheScreen();
    expect((await getPatient(db))?.dateOfBirth).toBeNull();
  });

  it('criterion 4: "Under diagnostic evaluation" stores no diagnosis month', async () => {
    const db = await seed({
      name: 'Margaret Chen',
      diagnosisYearMonth: '2025-05',
    });
    await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    await save();

    await waitFor(async () =>
      expect(await getPatient(db)).toMatchObject({
        underEvaluation: true,
        diagnosisYearMonth: null,
      }),
    );
    expect(await screen.findByText('Diagnostic evaluation')).toBeOnTheScreen();
  });

  it('criterion 4: clearing the care partner name removes the relation too', async () => {
    const db = await seed({
      name: 'Margaret Chen',
      carePartnerName: 'Sam',
      carePartnerRelation: 'FAMILY_MEMBER',
    });
    await renderScreen();
    await openSheet();

    await fireEvent.changeText(field('Care partner name'), '');
    await save();

    await waitFor(async () =>
      expect(await getPatient(db)).toMatchObject({
        carePartnerName: null,
        carePartnerRelation: null,
      }),
    );
  });

  it('criterion 5: a picked photo shows as the badge in the sheet, on the card and in the header, and survives a reopen; Remove brings the initials back', async () => {
    mockLibrary.mockResolvedValue(picked('a'));
    await seed();
    const first = await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Choose photo'));
    expect(
      await within(screen.getByTestId('photo-badge')).findByLabelText(
        'Profile photo',
      ),
    ).toBeOnTheScreen();
    await save();

    await waitFor(() =>
      expect(
        within(headerBadge()).getByLabelText('Profile photo'),
      ).toBeOnTheScreen(),
    );
    expect(within(headerBadge()).queryByText('MC')).toBeNull();

    await first.unmount();
    await renderScreen();
    expect(
      await within(
        await screen.findByTestId('header-initials-badge'),
      ).findByLabelText('Profile photo'),
    ).toBeOnTheScreen();

    await openSheet();
    await fireEvent.press(screen.getByLabelText('Remove photo'));
    await save();
    await waitFor(() =>
      expect(within(headerBadge()).getByText('MC')).toBeOnTheScreen(),
    );
    expect(profileFileNames()).toEqual([]);
  });

  it('criterion 5: denying the camera shows a plain message and keeps the initials', async () => {
    mockCameraPermission.mockResolvedValue({ granted: false });
    await seed();
    await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Take photo'));

    expect(await screen.findByText(/needs the camera/)).toBeOnTheScreen();
    expect(mockCamera).not.toHaveBeenCalled();
    expect(within(headerBadge()).getByText('MC')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('photo-badge')).getByText('MC'),
    ).toBeOnTheScreen();
  });

  it('criterion 6: replacing the photo leaves only the new picture', async () => {
    await seed({ name: 'Margaret Chen' }, 'cache://old.jpg');
    mockLibrary.mockResolvedValue(picked('new'));
    await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Choose photo'));
    await within(screen.getByTestId('photo-badge')).findByLabelText(
      'Profile photo',
    );
    await save();

    const db = await openDatabase(DATABASE_FILE);
    await waitFor(async () => {
      const patient = await getPatient(db);
      expect(profileFileNames()).toEqual([patient?.photoFile]);
    });
    const patient = await getPatient(db);
    expect(patient?.photoFile).toBe(
      'photo-00000000-0000-4000-8000-000000000003.jpg',
    );
    expect(
      within(headerBadge()).getByLabelText('Profile photo').props.source.uri,
    ).toContain(patient?.photoFile);
  });
});

describe('Local Profile tab, ALSFRS-R empty state (issue #77)', () => {
  it('criterion 1: from first launch the empty ALSFRS-R card shows, with no chart, score or "Update after visit"', async () => {
    await seed();
    await renderScreen();

    expect(await screen.findByText('No scores recorded yet')).toBeOnTheScreen();
    expect(screen.getByText('ALSFRS-R')).toBeOnTheScreen();
    expect(screen.getByText('Add first check-in')).toBeOnTheScreen();
    expect(screen.queryByText('Update after visit')).toBeNull();
    expect(screen.queryByText(/current score:/)).toBeNull();
  });

  it('criterion 2: "Add first check-in" opens the score sheet without Prior hints, and criterion 3: closing leaves the card', async () => {
    await seed();
    await renderScreen();

    await fireEvent.press(await screen.findByText('Add first check-in'));
    expect(
      await screen.findByText('Update scores after a visit'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^Prior:/)).toBeNull();
    expect(screen.queryByText(/^Prev \d+\/12$/)).toBeNull();

    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() =>
      expect(
        screen.queryByText('Update scores after a visit'),
      ).not.toBeVisible(),
    );
    expect(screen.getByText('No scores recorded yet')).toBeOnTheScreen();
  });
});
