import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import ProfileScreen from './ProfileScreen';
import { LocalDbHarness } from '../../localdb/testing/localDbTestUtils';
import { fakeProfile } from '../../localdb/testing/fakeProfile';

// The Profile tab: editing the profile. The screen is real; the data
// layer's reads and writes are fake.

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

type Patient = Record<string, unknown>;
const SEED: Patient = {
  id: 'p1',
  name: 'Margaret Chen',
  avatarUrl: null,
  dateOfBirth: '1958-03-14',
};

type Sent = { input: Record<string, unknown> };

// The patient is kept: a save replaces it, and the profile read reads it back.
async function renderScreen(
  options: { start?: Patient; sent?: Sent[]; network?: boolean } = {},
) {
  const { start = SEED, sent = [], network = false } = options;
  const data = fakeProfile({ patient: start });
  const keep = data.savePatient.getMockImplementation()!;
  data.savePatient.mockImplementation(async (db, files, input, photo) => {
    if (network) throw new Error('Unavailable');
    sent.push({ input });
    await keep(db, files, input, photo);
  });
  return await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
}

async function openSheet() {
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Edit profile' }),
  );
  await screen.findByText('Save profile');
}

async function save() {
  await fireEvent.press(screen.getByText('Save profile'));
}

const field = (label: string) => screen.getByLabelText(label);

afterEach(() => jest.restoreAllMocks());

describe('Profile tab, edit the profile (issue #21)', () => {
  it('criterion 2: the sheet shows every field and button, filled in', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('PROFILE')).toBeOnTheScreen();
    for (const text of [
      'FULL NAME *',
      'DATE OF BIRTH',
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
  });

  it('criterion 5 (issue #49): an impossible date of birth says why the save failed above the form, not at its end', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(field('Date of birth month'), '13');
    await save();

    const message = 'Fix the date of birth above first.';
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('sheet-body')).queryByText(message),
    ).not.toBeOnTheScreen();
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
    expect(screen.getByTestId('sheet-header')).toBeOnTheScreen();
    expect(screen.getByText('Save profile')).toBeOnTheScreen();
    expect(sent).toHaveLength(0);
  });

  it('criterion 3: clearing the full name disables "Save profile"', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeEnabled();

    await fireEvent.changeText(field('Full name'), '');

    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
  });

  it('criterion 6: clearing the date of birth takes the birth line away; setting it back shows the birth line', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    expect(
      await screen.findByText(/^Born March 14, 1958 · \d+ years old$/),
    ).toBeOnTheScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Clear date of birth'));
    await save();

    await waitFor(() =>
      expect(screen.queryByText(/^Born /)).not.toBeOnTheScreen(),
    );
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

      await close();

      expect(sent).toHaveLength(0);
      expect(screen.getByText('Margaret Chen')).toBeOnTheScreen();
      await openSheet();
      expect(field('Full name').props.value).toBe('Margaret Chen');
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

  it("criterion 4 (#51): a failed save shows its message in the title's place, keeps the form and what was typed, and typing clears it", async () => {
    await renderScreen({ network: true });
    await openSheet();
    await fireEvent.changeText(field('Full name'), 'Margaret Q Chen');
    await save();
    const header = () => within(screen.getByTestId('sheet-header'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save your profile. Try again.',
    );
    expect(header().getByRole('alert')).toBeOnTheScreen();
    expect(header().queryByText('Edit profile')).not.toBeOnTheScreen();
    expect(field('Full name').props.value).toBe('Margaret Q Chen');

    await fireEvent.changeText(field('Full name'), 'Margaret Chen');
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(header().getByText('Edit profile')).toBeOnTheScreen();
  });
});
