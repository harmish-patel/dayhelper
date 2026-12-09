import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { assertPatientProfileDates } from '@alsli-lite/shared/dist/profile/patientProfile';

import LocalSetupScreen from './LocalSetupScreen';
import { openDatabase } from '../../localdb/expoSqlite';
import { setNowForTests } from '../../localdb/clock';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';

// First launch of the local app (issue #74): the setup screen, on a real (Node-backed) database.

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
  return db.all<Record<string, unknown>>('SELECT * FROM patient');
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

describe('local setup screen (issue #74)', () => {
  it('criterion 1: shows the title, the promise, the two choices, the fields and the button', async () => {
    await renderSetup();

    for (const text of [
      'Create your care profile',
      'Nothing you enter is sent anywhere.',
      'For myself',
      'With or for someone',
      'FULL NAME *',
      'DATE OF BIRTH (optional)',
      'DIAGNOSIS DATE (optional)',
      'Under diagnostic evaluation',
      'Month',
      'Year',
      'Create profile',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText('For myself')).toBeSelected();
    expect(screen.getByLabelText('With or for someone')).not.toBeSelected();
  });

  it('criterion 1 (#144): the privacy line says nothing is sent anywhere, not that data stays on the phone', async () => {
    await renderSetup();

    expect(
      screen.getByText('Nothing you enter is sent anywhere.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/stays on this phone/)).toBeNull();
    expect(screen.queryByText(/It stays on this phone/)).toBeNull();
    expect(
      screen.getByText(
        /Shown in the header and on your profile\. Nothing you enter is sent anywhere\./,
      ),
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

  it('criterion 6: "Under diagnostic evaluation" disables Month and Year; unticking and choosing keeps the choice', async () => {
    await renderSetup();

    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    expect(screen.getByLabelText('Diagnosis month')).toBeDisabled();
    expect(screen.getByLabelText('Diagnosis year')).toBeDisabled();

    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    expect(screen.getByLabelText('Diagnosis month')).toBeEnabled();
    await fireEvent.press(screen.getByLabelText('Diagnosis month'));
    await fireEvent.press(screen.getByText('June'));
    await fireEvent.press(screen.getByLabelText('Diagnosis year'));
    await fireEvent.press(screen.getByText('2024'));

    expect(screen.getByLabelText('Diagnosis month')).toHaveTextContent('June');
    expect(screen.getByLabelText('Diagnosis year')).toHaveTextContent('2024');

    // And it is what gets stored.
    await fireEvent.changeText(field('Full name'), 'David');
    await create();
    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      diagnosis_year_month: '2024-06',
      under_evaluation: 0,
    });
  });

  it('criterion 6: ticking "Under diagnostic evaluation" stores no month', async () => {
    await renderSetup();
    await fireEvent.press(screen.getByLabelText('Diagnosis month'));
    await fireEvent.press(screen.getByText('June'));
    await fireEvent.press(screen.getByLabelText('Under diagnostic evaluation'));
    await fireEvent.changeText(field('Full name'), 'David');

    await create();

    await waitFor(async () => expect(await patientRows()).toHaveLength(1));
    expect((await patientRows())[0]).toMatchObject({
      diagnosis_year_month: null,
      under_evaluation: 1,
    });
  });

  it('criterion 6: the Year choice stops at the current year and the Month choice at the current month', async () => {
    setNowForTests(() => new Date(2026, 5, 15, 12));
    await renderSetup();
    const thisYear = 2026;

    await fireEvent.press(screen.getByLabelText('Diagnosis year'));
    expect(screen.getByText(String(thisYear))).toBeOnTheScreen();
    expect(screen.queryByText(String(thisYear + 1))).toBeNull();
    await fireEvent.press(screen.getByText(String(thisYear)));

    // 15 June 2026: June is open, July is not.
    await fireEvent.press(screen.getByLabelText('Diagnosis month'));
    expect(screen.getByRole('button', { name: 'June' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'July' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'December' })).toBeDisabled();

    // Choosing a late month and then this year again keeps it within the limit.
    await fireEvent.press(screen.getByRole('button', { name: 'June' }));
    await fireEvent.press(screen.getByLabelText('Diagnosis year'));
    await fireEvent.press(screen.getByText(String(thisYear - 1)));
    await fireEvent.press(screen.getByLabelText('Diagnosis month'));
    expect(screen.getByRole('button', { name: 'December' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'December' }));
    await fireEvent.press(screen.getByLabelText('Diagnosis year'));
    await fireEvent.press(screen.getByText(String(thisYear)));
    expect(screen.getByLabelText('Diagnosis month')).toHaveTextContent('June');
  });

  it('criterion 6: with no year chosen, a month after this month cannot be picked', async () => {
    setNowForTests(() => new Date(2026, 5, 15, 12));
    await renderSetup();

    await fireEvent.press(screen.getByLabelText('Diagnosis month'));
    expect(screen.getByRole('button', { name: 'June' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'July' })).toBeDisabled();
  });

  it('criterion 7: a date of birth after today stays on the screen with the shared message and creates nothing', async () => {
    let expected = '';
    try {
      assertPatientProfileDates(
        { dateOfBirth: '2026-12-06', diagnosisYearMonth: null },
        '2026-12-05',
      );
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
