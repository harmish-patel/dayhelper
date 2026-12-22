import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { assertPatientProfileDates } from '../../shared/rules/profile/patientProfile';

import LocalSetupScreen from './LocalSetupScreen';
import { openDatabase } from '../../localdb/expoSqlite';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';

// First launch: the setup screen, on a real (Node-backed) database.

// The native picker cannot run in Jest: this stand-in "picks" whatever `mockPicked.date` holds.
const mockPicked = { date: new Date(1958, 2, 14, 12) };
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable onPress={() => onValueChange({}, mockPicked.date)}>
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

async function renderSetup() {
  await render(
    <LocalDbHarness>
      <LocalSetupScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Create your care profile');
}

async function patientRows() {
  const db = await openDatabase(DATABASE_FILE);
  return db.all<Record<string, unknown>>('SELECT * FROM profile');
}

async function totalRows() {
  const db = await openDatabase(DATABASE_FILE);
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  let total = 0;
  for (const { name } of tables) {
    total += (await db.get<{ n: number }>(`SELECT count(*) AS n FROM ${name}`))!
      .n;
  }
  return total;
}

const field = (label: string) => screen.getByLabelText(label);
const create = () => fireEvent.press(screen.getByLabelText('Create profile'));

beforeEach(() => {
  resetLocalDataForTests();
  mockPicked.date = new Date(1958, 2, 14, 12);
});
afterAll(restoreLocalClock);

it('criterion 6 (issue #49): once the number pad is up the date of birth is measured again, to clear the "Done" bar', async () => {
  const addListener = jest.requireMock('react-native-keyboard-controller')
    .KeyboardEvents.addListener;
  const assure = jest.fn();
  const proto = ScrollView.prototype as unknown as Record<string, unknown>;
  proto.assureFocusedInputVisible = assure;
  try {
    await renderSetup();
    const shown = addListener.mock.calls.filter(
      ([name]: [string]) => name === 'keyboardDidShow',
    );
    await act(async () =>
      shown.at(-1)![1]({ height: 346, type: 'number-pad' }),
    );
    expect(assure).toHaveBeenCalledTimes(1);
  } finally {
    delete proto.assureFocusedInputVisible;
  }
});

describe('local setup screen (issue #74)', () => {
  it('criterion 1: shows the title, the promise, the two choices, the fields and the button', async () => {
    await renderSetup();

    for (const text of [
      'Create your care profile',
      'What you enter stays on your phone, unless you export it or your phone backs it up.',
      'For myself',
      'With or for someone',
      'FULL NAME *',
      'DATE OF BIRTH (optional)',
      'Create profile',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText('For myself')).toBeSelected();
    expect(screen.getByLabelText('With or for someone')).not.toBeSelected();
  });

  it('criterion 1 (#144): the photo hint says where the photo is shown', async () => {
    await renderSetup();

    expect(
      screen.getByText('Shown in the header and on your profile.'),
    ).toBeOnTheScreen();
  });

  it('criterion 5 (#144): first launch does not offer "Care professional"', async () => {
    await renderSetup();
    await fireEvent.press(screen.getByLabelText('With or for someone'));

    expect(screen.queryByText('Care professional')).toBeNull();
  });

  it('criterion 2: has no Sign in, account email, sample profile or HIPAA wording', async () => {
    await renderSetup();

    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(screen.queryByText(/account email/i)).toBeNull();
    expect(screen.queryByText(/already have a profile/i)).toBeNull();
    expect(screen.queryByText(/margaret chen/i)).toBeNull();
    expect(screen.queryByText(/sample/i)).toBeNull();
    expect(screen.queryByText(/hipaa/i)).toBeNull();
    expect(screen.queryByLabelText(/email/i)).toBeNull();
  });

  it('criterion 3: with the name empty, "Create profile" stays, asks for a name and creates nothing', async () => {
    await renderSetup();

    await create();

    expect(
      await screen.findByText('Please enter a name to continue'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
    expect(await totalRows()).toBe(0);

    // A name that is only spaces is still no name.
    await fireEvent.changeText(field('Full name'), '   ');
    await create();
    expect(await totalRows()).toBe(0);
  });

  it('criterion 4: "For myself" with a name creates the patient and nothing else', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), ' David Morales ');

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      name: 'David Morales',
      care_partner_name: null,
      care_partner_relation: null,
    });
    expect(await totalRows()).toBe(1);
  });

  it('criterion 5: "With or for someone" shows Your name and Relationship, and stores the other person as the care partner', async () => {
    await renderSetup();
    expect(screen.queryByLabelText('Your name')).toBeNull();

    await fireEvent.press(screen.getByLabelText('With or for someone'));

    expect(screen.getByText('YOUR NAME (optional)')).toBeOnTheScreen();
    expect(screen.getByText('RELATIONSHIP')).toBeOnTheScreen();
    for (const label of [
      'Spouse / Partner',
      'Family member',
      'Friend / Advocate',
    ]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Care professional')).toBeNull();
    await fireEvent.changeText(field('Full name'), 'David Morales');
    await fireEvent.changeText(field('Your name'), 'Elena Morales');
    await fireEvent.press(screen.getByText('Family member'));

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      name: 'David Morales',
      care_partner_name: 'Elena Morales',
      care_partner_relation: 'FAMILY_MEMBER',
    });
  });

  it('criterion 5: switching back to "For myself" stores no care partner even after typing one', async () => {
    await renderSetup();
    await fireEvent.press(screen.getByLabelText('With or for someone'));
    await fireEvent.changeText(field('Your name'), 'Elena Morales');
    await fireEvent.press(screen.getByLabelText('For myself'));
    await fireEvent.changeText(field('Full name'), 'David Morales');

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      care_partner_name: null,
      care_partner_relation: null,
    });
  });

  it('criterion 7: a date of birth after today stays on the screen with the shared message and creates nothing', async () => {
    let expected = '';
    try {
      assertPatientProfileDates({ dateOfBirth: '2026-12-06' }, '2026-12-05');
    } catch (error) {
      expected = (error as Error).message;
    }
    expect(expected).toBe('The date of birth cannot be in the future.');
    mockPicked.date = new Date(2026, 11, 6, 12);
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));
    await fireEvent.press(await screen.findByText('Pick date'));

    await create();

    expect(await screen.findByText(expected)).toBeOnTheScreen();
    expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
    expect(await totalRows()).toBe(0);
  });

  it('a date of birth that is allowed is stored', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));
    await fireEvent.press(await screen.findByText('Pick date'));
    expect(field('Date of birth month').props.value).toBe('03');
    expect(field('Date of birth day').props.value).toBe('14');
    expect(field('Date of birth year').props.value).toBe('1958');

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      date_of_birth: '1958-03-14',
    });
  });

  it('criterion 1: the calendar fills the Month / Day / Year boxes, which stay editable and are what is stored', async () => {
    mockPicked.date = new Date(1961, 6, 13, 12);
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.press(field('Open date of birth calendar'));
    await fireEvent.press(await screen.findByText('Pick date'));
    expect(field('Date of birth month').props.value).toBe('07');
    expect(field('Date of birth day').props.value).toBe('13');
    expect(field('Date of birth year').props.value).toBe('1961');

    await fireEvent.changeText(field('Date of birth day'), '14');
    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      date_of_birth: '1961-07-14',
    });
  });

  it('criterion 3: a typed date of birth (month and day without a leading zero) is stored as ISO', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.changeText(field('Date of birth month'), '7');
    await fireEvent.changeText(field('Date of birth day'), '3');
    await fireEvent.changeText(field('Date of birth year'), '1961');
    expect(screen.queryByText('Enter a real date')).toBeNull();

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      date_of_birth: '1961-07-03',
    });
  });

  it('criterion 3: typing 02/30/1961 shows "Enter a real date" and creates nothing', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.changeText(field('Date of birth month'), '02');
    await fireEvent.changeText(field('Date of birth day'), '30');
    await fireEvent.changeText(field('Date of birth year'), '1961');
    expect(screen.getByText('Enter a real date')).toBeOnTheScreen();

    await create();

    expect(screen.getByText('Create your care profile')).toBeOnTheScreen();
    expect(await totalRows()).toBe(0);
  });

  it('criterion 3: a half-typed date is refused on Create, not while still typing', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.changeText(field('Date of birth month'), '07');
    expect(screen.queryByText('Enter a real date')).toBeNull();

    await create();

    expect(await screen.findByText('Enter a real date')).toBeOnTheScreen();
    // Also by the button, where the person is after filling the rest of the form.
    expect(
      screen.getByText('Fix the date of birth above first.'),
    ).toBeOnTheScreen();
    expect(await totalRows()).toBe(0);
  });

  it('criterion 3: typing a future date shows the shared "cannot be in the future" message', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Date of birth month'), '12');
    await fireEvent.changeText(field('Date of birth day'), '31');
    await fireEvent.changeText(field('Date of birth year'), '2999');
    expect(
      screen.getByText('The date of birth cannot be in the future.'),
    ).toBeOnTheScreen();
  });

  it('criterion 3: an empty date of birth is allowed and clearing the boxes empties it', async () => {
    await renderSetup();
    await fireEvent.changeText(field('Full name'), 'David');
    await fireEvent.changeText(field('Date of birth year'), '19');
    await fireEvent.press(screen.getByLabelText('Clear date of birth'));
    expect(field('Date of birth year').props.value).toBe('');

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({ date_of_birth: null });
  });
});

describe('setup asks nothing about an illness (issue #9)', () => {
  const REMOVED = /condition|diagnos|evaluation/i;
  const expectNoneOfIt = () => {
    expect(screen.queryByText(REMOVED)).toBeNull();
    expect(screen.queryByLabelText(REMOVED)).toBeNull();
    expect(screen.queryByPlaceholderText(REMOVED)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  };

  it('criterion 1: no condition, diagnosis date or evaluation is asked, and filling the remaining fields completes setup', async () => {
    await renderSetup();
    expectNoneOfIt();
    await fireEvent.press(screen.getByLabelText('With or for someone'));
    expectNoneOfIt();

    await fireEvent.changeText(field('Full name'), 'David Morales');
    await fireEvent.changeText(field('Your name'), 'Elena Morales');
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));
    await fireEvent.press(await screen.findByText('Pick date'));
    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      name: 'David Morales',
      date_of_birth: '1958-03-14',
      care_partner_name: 'Elena Morales',
      care_partner_relation: 'SPOUSE_PARTNER',
    });
  });
});
