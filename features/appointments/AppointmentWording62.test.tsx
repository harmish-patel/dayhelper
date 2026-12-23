import { fireEvent, render, screen } from '@testing-library/react-native';

import { createAppointment } from '../../localdb/appointments';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import AppointmentsScreen from './AppointmentsScreen';

// The Appointments tab of a personal organizer (issue #62).
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => resetLocalDataForTests());
afterAll(restoreLocalClock);

const OLD_WORDS = /visit|telehealth|provider|\bcare\b|clinic|logged/i;

// Days around 5 December 2026 (TEST_NOW).
async function renderScreen(days: string[]) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  for (const [i, scheduleFrom] of days.entries()) {
    await createAppointment(db, {
      title: `Tuning ${i + 1}`,
      notes: null,
      scheduleFrom,
      timeOfDay: '10:00',
      providerName: 'Sorrel Finch',
      location: 'At home',
      modality: 'IN_PERSON',
      repeat: null,
    });
  }
  await render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Add appointment');
}

const openPast = () =>
  fireEvent.press(screen.getByRole('button', { name: /Past appointments/ }));

describe('Appointments wording (issue #62)', () => {
  it('criterion 18: an upcoming appointment has "Notes"', async () => {
    await renderScreen(['2026-12-20']);

    expect(await screen.findByText('Notes')).toBeOnTheScreen();
    expect(screen.queryByText(OLD_WORDS)).toBeNull();
  });

  it('criterion 18: a past appointment is filled in with "Add outcome", then offers "Edit outcome"', async () => {
    await renderScreen(['2026-12-01']);
    await openPast();

    expect(await screen.findByText('Not filled in yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Add outcome'));

    for (const text of [
      'PAST APPOINTMENT',
      'Update summary',
      'DID IT HAPPEN?',
      'Attended',
      'Cancelled',
      'Missed',
      'SUMMARY AND NOTES',
      'Save summary',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    await fireEvent.changeText(
      screen.getByLabelText('Summary and notes'),
      'All well',
    );
    await fireEvent.press(screen.getByText('Save summary'));

    expect(await screen.findByText('Edit outcome')).toBeOnTheScreen();
    expect(screen.getAllByText('SUMMARY AND NOTES').length).toBeGreaterThan(0);
    expect(screen.getAllByText('All well').length).toBeGreaterThan(0);
    expect(screen.queryByText(/next steps|update medications/i)).toBeNull();
  });

  it('criterion 20: with nothing to fill in, the banner shows only its title', async () => {
    await renderScreen([]);

    expect(
      screen.getByText(
        "Plan what's coming up and look back at past appointments",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Add outcomes here or directly from your daily Journal'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/needs? a note/)).toBeNull();
    expect(screen.queryByText('See past appointments →')).toBeNull();
    expect(screen.queryByText(/before your visit|attendance/i)).toBeNull();
  });

  it('criterion 20: one appointment "needs a note"', async () => {
    await renderScreen(['2026-12-01']);

    expect(
      await screen.findByText('1 appointment needs a note'),
    ).toBeOnTheScreen();
    expect(screen.getByText('See past appointments →')).toBeOnTheScreen();
  });

  it('criterion 20: two appointments "need a note"', async () => {
    await renderScreen(['2026-12-01', '2026-12-02']);

    expect(
      await screen.findByText('2 appointments need a note'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('See past appointments →'));
    expect(screen.getByText('Tuning 1')).toBeOnTheScreen();
  });

  it('criterion 21: the form and its messages say "appointment", "With" and "Online"', async () => {
    await renderScreen([]);
    await fireEvent.press(screen.getByText('Add appointment'));

    for (const text of ['APPOINTMENT', 'WITH', 'Online']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByPlaceholderText("Who it's with")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Place or address')).toBeOnTheScreen();
    expect(screen.getByText('Repeat this appointment')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Anything to prepare or remember...'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(OLD_WORDS)).toBeNull();
    expect(screen.queryByPlaceholderText(OLD_WORDS)).toBeNull();

    await fireEvent.press(screen.getByText('Online'));
    expect(
      screen.getByPlaceholderText('Meeting link or platform'),
    ).toBeOnTheScreen();
  });
});
