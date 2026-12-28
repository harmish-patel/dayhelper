import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import {
  createAppointment,
  getPastAppointmentOccurrences,
  getUpcomingAppointments,
} from '../../localdb/appointments';
import type { LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  D,
  LATER,
  NEXT_DAY,
  goTo,
  openTestDb,
  passMidnight,
  startBeforeMidnight,
} from '../../localdb/testing/midnight';
import AppointmentsScreen from './AppointmentsScreen';
import { initialForm, toAppointmentInput } from './hooks/appointmentForm';

// The Appointments tab left open past midnight, over the real hooks and data layer.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

async function add(db: LocalDb, title: string, date: string, time = '23:59') {
  await createAppointment(
    db,
    toAppointmentInput({ ...initialForm(date), title, time }, D)!,
  );
}

async function openScreen(): Promise<LocalDb> {
  const db = await openTestDb();
  await add(db, 'Last week', '2026-11-30');
  await add(db, 'Tonight', D);
  await add(db, 'Next week', '2026-12-09');
  await render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Tonight');
  return db;
}

const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);
const option = (name: RegExp) => screen.getByRole('button', { name });
const expectCounts = (upcoming: number, past: number) => {
  expect(
    within(option(/^Upcoming/)).getByText(String(upcoming)),
  ).toBeOnTheScreen();
  expect(
    within(option(/^Past appointments \d/)).getByText(String(past)),
  ).toBeOnTheScreen();
};

async function pressSave(name: string) {
  const save = () => screen.getByRole('button', { name });
  await waitFor(() =>
    expect(save().props.accessibilityState?.disabled).not.toBe(true),
  );
  await press(save());
}

beforeEach(startBeforeMidnight);
afterEach(() => {
  jest.useRealTimers();
  restoreLocalClock();
});

describe('Appointments left open past midnight (story #55)', () => {
  it('criterion 5: the upcoming list and both counts move to the new day without a tap', async () => {
    await openScreen();
    expectCounts(2, 1);

    await passMidnight();

    await waitFor(() => expect(screen.queryByText('Tonight')).toBeNull());
    expect(screen.getByText('Next week')).toBeOnTheScreen();
    expectCounts(1, 2);
  });

  it('criterion 5: the past list gets the visit of the day that ended', async () => {
    await openScreen();
    await press(option(/^Past appointments \d/));
    expect(screen.queryByText('Tonight')).toBeNull();

    await passMidnight();

    expect(await screen.findByText('Tonight')).toBeOnTheScreen();
    expectCounts(1, 2);
  });

  it('criterion 4: a half-entered new appointment stays open and is saved on the day it was started', async () => {
    const db = await openScreen();
    await press(screen.getByText('Add appointment'));
    await fireEvent.changeText(
      await screen.findByLabelText('Appointment title'),
      'Physio',
    );

    await passMidnight();

    expect(screen.getByDisplayValue('Physio')).toBeOnTheScreen();
    await pressSave('Save appointment');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Physio')).toBeNull(),
    );
    await waitFor(async () =>
      expect(
        (await getPastAppointmentOccurrences(db)).find(
          (v) => v.appointment.title === 'Physio',
        )?.date,
      ).toBe(D),
    );
  });

  it('criterion 4: a new appointment opened after midnight starts on the new day', async () => {
    const db = await openScreen();
    await passMidnight();
    // The new day's lists are on screen.
    await waitFor(() => expect(screen.queryByText('Tonight')).toBeNull());
    await press(screen.getByText('Add appointment'));
    await fireEvent.changeText(
      await screen.findByLabelText('Appointment title'),
      'Physio',
    );

    await pressSave('Save appointment');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Physio')).toBeNull(),
    );

    await waitFor(async () =>
      expect(
        (await getUpcomingAppointments(db)).find(
          (v) => v.appointment.title === 'Physio',
        )?.date,
      ).toBe(NEXT_DAY),
    );
  });

  it("criterion 4: an edit of tonight's appointment is saved on that visit, with no second one", async () => {
    const db = await openScreen();
    // "Tonight" is the first card.
    await press(screen.getAllByRole('button', { name: 'Edit' })[0]!);
    await fireEvent.changeText(
      await screen.findByLabelText('Appointment title'),
      'Tonight, moved room',
    );

    await passMidnight();

    expect(screen.getByDisplayValue('Tonight, moved room')).toBeOnTheScreen();
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Tonight, moved room')).toBeNull(),
    );
    const visits = [
      ...(await getPastAppointmentOccurrences(db)),
      ...(await getUpcomingAppointments(db)),
    ].filter((v) => v.appointment.title.startsWith('Tonight'));
    expect(visits.map((v) => [v.appointment.title, v.date])).toEqual([
      ['Tonight, moved room', D],
    ]);
  });

  it("criterion 4: a changed place saved after midnight is kept on tonight's visit", async () => {
    const db = await openScreen();
    await press(screen.getAllByRole('button', { name: 'Edit' })[0]!);
    await fireEvent.changeText(
      await screen.findByPlaceholderText('Place or address'),
      'Room 4',
    );

    await passMidnight();
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Room 4')).toBeNull(),
    );

    const visits = [
      ...(await getPastAppointmentOccurrences(db)),
      ...(await getUpcomingAppointments(db)),
    ].filter((v) => v.appointment.title === 'Tonight');
    expect(visits.map((v) => [v.date, v.location])).toEqual([[D, 'Room 4']]);
  });

  it('criterion 4: a half-written outcome stays open and is saved on its visit', async () => {
    const db = await openScreen();
    await press(option(/^Past appointments \d/));
    await press(screen.getByRole('button', { name: 'Add outcome' }));
    await fireEvent.changeText(
      await screen.findByLabelText('Summary and notes'),
      'Went well',
    );

    await passMidnight();

    expect(screen.getByDisplayValue('Went well')).toBeOnTheScreen();
    await pressSave('Save summary');
    await waitFor(() =>
      expect(screen.queryByDisplayValue('Went well')).toBeNull(),
    );
    await waitFor(async () =>
      expect(
        (await getPastAppointmentOccurrences(db)).find(
          (v) => v.appointment.title === 'Last week',
        )?.visitSummary,
      ).toBe('Went well'),
    );
  });

  it.each(LATER)(
    'criterion 4: a new appointment from before midnight can be saved %s',
    async (_when, at) => {
      const db = await openScreen();
      await press(screen.getByText('Add appointment'));
      await fireEvent.changeText(
        await screen.findByLabelText('Appointment title'),
        'Physio',
      );

      await goTo(at);
      await pressSave('Save appointment');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Physio')).toBeNull(),
      );
      expect(
        (await getPastAppointmentOccurrences(db))
          .filter((v) => v.appointment.title === 'Physio')
          .map((v) => v.date),
      ).toEqual([D]);
    },
  );

  it.each(LATER)(
    'criterion 4: an appointment edit from before midnight can be saved %s',
    async (_when, at) => {
      const db = await openScreen();
      await press(screen.getAllByRole('button', { name: 'Edit' })[0]!);
      await fireEvent.changeText(
        await screen.findByPlaceholderText('Place or address'),
        'Room 4',
      );

      await goTo(at);
      await pressSave('Save changes');

      await waitFor(() =>
        expect(screen.queryByDisplayValue('Room 4')).toBeNull(),
      );
      expect(
        (await getPastAppointmentOccurrences(db))
          .filter((v) => v.appointment.title === 'Tonight')
          .map((v) => [v.date, v.location]),
      ).toEqual([[D, 'Room 4']]);
    },
  );

  it('criterion 4: a sheet opened just after midnight, before the list has moved, takes the new day', async () => {
    const db = await openScreen();
    jest.setSystemTime(new Date(2026, 11, 6, 0, 0, 1));

    await press(screen.getByText('Add appointment'));
    await fireEvent.changeText(
      await screen.findByLabelText('Appointment title'),
      'Physio',
    );
    await pressSave('Save appointment');

    await waitFor(() =>
      expect(screen.queryByDisplayValue('Physio')).toBeNull(),
    );
    expect(
      (await getUpcomingAppointments(db))
        .filter((v) => v.appointment.title === 'Physio')
        .map((v) => v.date),
    ).toEqual([NEXT_DAY]);
  });
});
