import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { Alert, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  LOAD_PROFILE_QUERY,
  UPDATE_PATIENT_PROFILE_MUTATION,
} from './hooks/profileQueries';
import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from './ProfileScreen';

// Issue #21, the Profile tab: editing the profile, care team and care partner. The screen is
// real; the session and the GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));

// The native picker cannot run in Jest: this stand-in "picks" 14 March 1958. It records the
// maximumDate it was given.
const pickerProps: { maximumDate?: Date } = {};
let mockPickedDate = new Date(1958, 2, 14, 12);
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
      maximumDate,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
      maximumDate?: Date;
    }) => {
      pickerProps.maximumDate = maximumDate;
      return (
        <Pressable onPress={() => onValueChange({}, mockPickedDate)}>
          <Text>Pick date</Text>
        </Pressable>
      );
    },
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const TODAY = toISODateString(new Date());
const FOREVER = Number.POSITIVE_INFINITY;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

type Patient = Record<string, unknown>;
const SEED: Patient = {
  __typename: 'Patient',
  id: 'p1',
  name: 'Margaret Chen',
  avatarUrl: null,
  dateOfBirth: '1958-03-14',
  condition: 'ALS',
  diagnosisYearMonth: '2025-05',
  underEvaluation: false,
  physicianName: 'Dr. Amara Osei-Bonsu',
  careCenterName: 'Stanford ALS Center',
  physicianPhone: '+1 (650) 723-4000',
  carePartnerName: 'James Chen',
  carePartnerRelation: 'SPOUSE_PARTNER',
};

type Sent = { input: Record<string, unknown> };

// The fake server keeps the patient: a save replaces it, and the profile query reads it.
async function renderScreen(
  options: { start?: Patient; sent?: Sent[]; network?: boolean } = {},
) {
  const { start = SEED, sent = [], network = false } = options;
  let stored = start;
  const mocks = [
    {
      request: { query: LOAD_PROFILE_QUERY, variables: { today: TODAY } },
      result: () => ({
        data: {
          patient: stored,
          functionalAssessments: [],
          upcomingAppointments: [
            {
              __typename: 'AppointmentOccurrence',
              id: 'v1',
              date: '2026-12-04',
            },
          ],
        },
      }),
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: UPDATE_PATIENT_PROFILE_MUTATION,
        variables: () => true,
      },
      ...(network
        ? { error: new Error('Network request failed') }
        : {
            result: (variables: Sent) => {
              sent.push(variables);
              stored = { ...stored, ...variables.input };
              return { data: { updatePatientProfile: stored } };
            },
          }),
      maxUsageCount: FOREVER,
    },
  ];
  return await render(
    <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ProfileScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

async function openSheet() {
  await fireEvent.press(await screen.findByText('Edit profile'));
  await screen.findByText('Edit patient & care team details');
}

async function save() {
  await fireEvent.press(screen.getByText('Save profile'));
}

const field = (label: string) => screen.getByLabelText(label);

describe('Profile tab, edit the profile (issue #21)', () => {
  it('criterion 2: the sheet shows every section, field and button, filled in', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('CARE PROFILE')).toBeOnTheScreen();
    for (const text of [
      'FULL NAME *',
      'DATE OF BIRTH',
      'DIAGNOSIS TIMELINE',
      'Under diagnostic evaluation',
      'ALS CARE TEAM',
      'Lead neurologist / clinician',
      'ALS clinic / center',
      'Clinic phone',
      'PRIMARY CAREGIVER / CARE PARTNER (optional)',
      'Spouse / Partner',
      'Family member',
      'Friend / Advocate',
      'Cancel',
      'Save profile',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText('Close')).toBeOnTheScreen();
    expect(field('Full name').props.value).toBe('Margaret Chen');
    expect(field('Date of birth month').props.value).toBe('03');
    expect(field('Date of birth day').props.value).toBe('14');
    expect(field('Date of birth year').props.value).toBe('1958');
    expect(screen.getByText('May')).toBeOnTheScreen();
    expect(screen.getByText('2025')).toBeOnTheScreen();
    expect(field('Lead neurologist / clinician').props.value).toBe(
      'Dr. Amara Osei-Bonsu',
    );
    expect(field('ALS clinic / center').props.value).toBe(
      'Stanford ALS Center',
    );
    expect(field('Clinic phone').props.value).toBe('+1 (650) 723-4000');
    expect(field('Care partner name').props.value).toBe('James Chen');
    expect(
      screen.getByRole('button', { name: 'Spouse / Partner' }),
    ).toBeSelected();
  });

  it('criterion 3: a date of birth after today keeps the sheet open with the "not in the future" message and sends nothing', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    mockPickedDate = tomorrow;
    try {
      await fireEvent.press(field('Open date of birth calendar'));
      await fireEvent.press(screen.getByText('Pick date'));
      await save();
    } finally {
      mockPickedDate = new Date(1958, 2, 14, 12);
    }

    expect(
      await screen.findByText('The date of birth cannot be in the future.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Edit patient & care team details'),
    ).toBeOnTheScreen();
    expect(sent).toHaveLength(0);
  });

  it('the connected sheet has no photo controls', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.queryByLabelText('Choose photo')).toBeNull();
    expect(screen.queryByLabelText('Remove photo')).toBeNull();
  });

  it('criterion 3: clearing the full name disables "Save profile"', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeEnabled();

    await fireEvent.changeText(field('Full name'), '');

    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
  });

  it('criterion 4: changing the diagnosis to June 2025 and saving changes the chip', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    expect(
      await screen.findByText('ALS · Diagnosed May 2025'),
    ).toBeOnTheScreen();
    await openSheet();

    await fireEvent.press(field('Diagnosis month'));
    await fireEvent.press(screen.getByText('June'));
    await save();

    expect(
      await screen.findByText('ALS · Diagnosed Jun 2025'),
    ).toBeOnTheScreen();
    expect(sent[0].input).toMatchObject({
      diagnosisYearMonth: '2025-06',
      underEvaluation: false,
    });
  });

  it('criterion 5: ticking "Under diagnostic evaluation" disables the pickers and changes the chip; unticking and choosing May 2025 restores it', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    expect(field('Diagnosis month')).toBeDisabled();
    expect(field('Diagnosis year')).toBeDisabled();
    await save();

    expect(
      await screen.findByText('ALS · Diagnostic evaluation'),
    ).toBeOnTheScreen();
    expect(sent[0].input).toMatchObject({
      diagnosisYearMonth: null,
      underEvaluation: true,
    });

    await openSheet();
    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    expect(field('Diagnosis month')).toBeEnabled();
    await fireEvent.press(field('Diagnosis month'));
    await fireEvent.press(screen.getByText('May'));
    await fireEvent.press(field('Diagnosis year'));
    await fireEvent.press(screen.getByText('2025'));
    await save();

    expect(
      await screen.findByText('ALS · Diagnosed May 2025'),
    ).toBeOnTheScreen();
  });

  it('criterion 6: clearing the date of birth shows "Primary patient care profile"; setting it back shows the birth line', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    expect(
      await screen.findByText(/^Born March 14, 1958 · \d+ years old$/),
    ).toBeOnTheScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Clear date of birth'));
    await save();

    expect(
      await screen.findByText('Primary patient care profile'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^Born /)).not.toBeOnTheScreen();
    expect(sent[0].input).toMatchObject({ dateOfBirth: null });

    await openSheet();
    await fireEvent.press(field('Open date of birth calendar'));
    await fireEvent.press(screen.getByText('Pick date'));
    await save();

    expect(
      await screen.findByText(/^Born March 14, 1958 · \d+ years old$/),
    ).toBeOnTheScreen();
  });

  it('criterion 3: in the sheet, typing 02/30/1961 shows "Enter a real date" and sends nothing; a typed real date is sent', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();

    await fireEvent.changeText(field('Date of birth month'), '02');
    await fireEvent.changeText(field('Date of birth day'), '30');
    await fireEvent.changeText(field('Date of birth year'), '1961');
    await save();

    expect(await screen.findByText('Enter a real date')).toBeOnTheScreen();
    expect(sent).toHaveLength(0);

    await fireEvent.changeText(field('Date of birth month'), '7');
    await fireEvent.changeText(field('Date of birth day'), '13');
    await save();

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].input).toMatchObject({ dateOfBirth: '1961-07-13' });
  });

  it('criterion 7: changing the care partner changes the chip; clearing the name removes it', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();

    await fireEvent.changeText(field('Care partner name'), 'Ana Lopez');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Friend / Advocate' }),
    );
    await save();

    expect(
      await screen.findByText('Care partner: Ana Lopez (Friend / Advocate)'),
    ).toBeOnTheScreen();
    expect(sent[0].input).toMatchObject({
      carePartnerName: 'Ana Lopez',
      carePartnerRelation: 'FRIEND_ADVOCATE',
    });

    await openSheet();
    await fireEvent.changeText(field('Care partner name'), '');
    await save();

    await waitFor(() =>
      expect(screen.queryByText(/^Care partner:/)).not.toBeOnTheScreen(),
    );
    expect(sent[1].input).toMatchObject({
      carePartnerName: null,
      carePartnerRelation: null,
    });
  });

  it('criterion 8: the neurologist shows on the card and the care team card; clearing both shows "Not added yet" and the "Add care team" card, which opens the sheet', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(field('Lead neurologist / clinician'), 'Dr. QA');
    await save();

    await waitFor(() => expect(screen.getAllByText('Dr. QA')).toHaveLength(2));

    await openSheet();
    await fireEvent.changeText(field('Lead neurologist / clinician'), '');
    await fireEvent.changeText(field('ALS clinic / center'), '');
    await save();

    expect(await screen.findAllByText('Not added yet')).toHaveLength(2);
    expect(
      screen.getByText('Add your ALS clinic or neurologist'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Keep your clinic's phone number and your clinician's name one tap away",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Add care team'));
    expect(
      await screen.findByText('Edit patient & care team details'),
    ).toBeOnTheScreen();
  });

  it('criterion 5 (#144): Edit profile does not offer "Care professional"', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.queryByText('Care professional')).toBeNull();
  });

  it('criterion 5 (#144): a patient saved as Care professional still sees it selected in Edit profile', async () => {
    await renderScreen({
      start: { ...SEED, carePartnerRelation: 'CARE_PROFESSIONAL' },
    });
    await openSheet();

    expect(
      screen.getByRole('button', { name: 'Care professional' }),
    ).toBeOnTheScreen();
  });

  it('criterion 6 (#144): where tel: cannot be opened (iPad, even in Designed for iPhone mode) a message shows', async () => {
    // Platform.isPad stays false here, as on an iPad running the iPhone idiom.
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();

    await fireEvent.press(await screen.findByText('+1 (650) 723-4000'));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Calling isn't available on this device",
      ),
    );
    expect(open).not.toHaveBeenCalled();
  });

  it('criterion 6 (#144): on an iPhone a rejected call (Cancel on the Call prompt) shows no message', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('cancelled'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    await renderScreen();

    await fireEvent.press(await screen.findByText('+1 (650) 723-4000'));

    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });

  it('criterion 9: the phone button shows the number and opens the dialer; with no phone it reads "Add clinic phone" and opens the sheet', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderScreen();

    await fireEvent.press(await screen.findByText('+1 (650) 723-4000'));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith('tel:+16507234000'),
    );

    await openSheet();
    await fireEvent.changeText(field('Clinic phone'), '');
    await save();

    await fireEvent.press(await screen.findByText('Add clinic phone'));
    expect(
      await screen.findByText('Edit patient & care team details'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('+1 (650) 723-4000')).not.toBeOnTheScreen();
    open.mockRestore();
  });

  it.each([
    ['Cancel', () => fireEvent.press(screen.getByText('Cancel'))],
    ['X', () => fireEvent.press(screen.getByLabelText('Close'))],
    [
      'the dimmed area',
      () => fireEvent.press(screen.getByTestId('sheet-backdrop')),
    ],
  ])(
    'criterion 10: %s leaves the profile unchanged and sends nothing',
    async (_name, close) => {
      const sent: Sent[] = [];
      await renderScreen({ sent });
      await openSheet();
      await fireEvent.changeText(field('Full name'), 'Someone Else');
      await fireEvent.changeText(field('Care partner name'), 'Ana Lopez');

      await close();

      expect(sent).toHaveLength(0);
      expect(screen.getByText('Margaret Chen')).toBeOnTheScreen();
      expect(
        screen.getByText('Care partner: James Chen (Spouse / Partner)'),
      ).toBeOnTheScreen();
      await openSheet();
      expect(field('Full name').props.value).toBe('Margaret Chen');
      expect(field('Care partner name').props.value).toBe('James Chen');
    },
  );

  it('criterion 12: when the save fails the sheet stays open with the changes and a message', async () => {
    await renderScreen({ network: true });
    await openSheet();
    await fireEvent.changeText(field('Full name'), 'Margaret Q Chen');

    await save();

    expect(
      await screen.findByText('Could not save your profile. Try again.'),
    ).toBeOnTheScreen();
    expect(field('Full name').props.value).toBe('Margaret Q Chen');
  });

  it('criterion 12: editing a field clears the save error', async () => {
    await renderScreen({ network: true });
    await openSheet();
    await fireEvent.changeText(field('Full name'), 'Margaret Q Chen');
    await save();
    await screen.findByText('Could not save your profile. Try again.');

    await fireEvent.changeText(field('Full name'), 'Margaret Chen');

    expect(
      screen.queryByText('Could not save your profile. Try again.'),
    ).not.toBeOnTheScreen();
  });
});
