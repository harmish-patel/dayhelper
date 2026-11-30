import { StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import Toast from 'react-native-toast-message';

import JournalScreen from './JournalScreen';
import { useJournalRequests } from '../store/journalStore';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
} from '../hooks/journal/journalQueries';
import { SET_DOSE_TAKEN_MUTATION } from '../hooks/medications/setDoseTaken';

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

// Saturday 2026-11-28, so the week strip is Sun 22 .. Sat 28 and "tomorrow" (29) is in the next
// week. Only Date is faked; timers stay real so Apollo's mock link keeps working.
const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';
const TOMORROW = '2026-11-29';

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 10, 28, 12, 0, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
});
afterAll(() => jest.useRealTimers());
beforeEach(() => jest.clearAllMocks());

type Taken = boolean[];

// Each dose row's id is "<slot>:<date>", as unique per day as the server's row ids.
function doseId(slot: string, date: string) {
  return `${slot}:${date}`;
}

function doseRow(
  slot: string,
  date: string,
  timeOfDay: string,
  dosage: string,
  taken: boolean,
) {
  return {
    __typename: 'MedicationDose',
    id: doseId(slot, date),
    date,
    timeOfDay,
    dosage,
    taken,
    takenAt: taken ? `${date}T12:00:00.000Z` : null,
  };
}

// Riluzole 8:00 AM / 8:00 PM and Baclofen 7:00 AM / 1:00 PM / 7:00 PM: five doses. Baclofen's
// rows carry `baclofenDosage`, the dose that applied that day.
function dayView(
  date: string,
  riluzole: Taken,
  baclofen: Taken,
  baclofenDosage = '10 mg',
) {
  return {
    dayView: {
      __typename: 'JournalDayView',
      journalEntry: null,
      medications: [
        {
          __typename: 'MedicationForDate',
          id: `m-ril:${date}`,
          medication: {
            __typename: 'Medication',
            id: 'm-ril',
            name: 'Riluzole',
          },
          doses: [
            doseRow('ril-am', date, '08:00', '50 mg', riluzole[0]),
            doseRow('ril-pm', date, '20:00', '50 mg', riluzole[1]),
          ],
        },
        {
          __typename: 'MedicationForDate',
          id: `m-bac:${date}`,
          medication: {
            __typename: 'Medication',
            id: 'm-bac',
            name: 'Baclofen',
          },
          doses: [
            doseRow('bac-am', date, '07:00', baclofenDosage, baclofen[0]),
            doseRow('bac-noon', date, '13:00', baclofenDosage, baclofen[1]),
            doseRow('bac-pm', date, '19:00', baclofenDosage, baclofen[2]),
          ],
        },
      ],
      appointments: [],
    },
  };
}

const STRIP_MOCK = {
  request: { query: GET_CALENDAR_STRIP, variables: () => true },
  result: { data: { calendarStrip: [] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

function dayMock(
  date: string,
  riluzole: Taken,
  baclofen: Taken,
  baclofenDosage?: string,
) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date } },
    result: { data: dayView(date, riluzole, baclofen, baclofenDosage) },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider
      mocks={[STRIP_MOCK, ...mocks] as never}
      // The app's cache has no type policies: dose rows are normalised by their id.
      cache={new InMemoryCache()}
    >
      <JournalScreen />
    </MockedProvider>,
  );
}

function iconName(chip: Parameters<typeof within>[0]) {
  return within(chip).getByTestId('dose-chip-icon').props.name;
}

function doseChip(medication: string, time: string, taken: boolean) {
  return screen.getByLabelText(
    `Mark ${medication} ${time} dose ${taken ? 'not taken' : 'taken'}`,
  );
}

describe('JournalScreen medications card', () => {
  it('shows a loading message while the day loads', async () => {
    await renderScreen([dayMock(TODAY, [true, false], [true, false, false])]);
    expect(screen.getByText('Loading this day…')).toBeOnTheScreen();
  });

  it('shows an error with a retry button when the day fails to load', async () => {
    await renderScreen([
      {
        request: { query: GET_DAY_VIEW, variables: { date: TODAY } },
        error: new Error('Network request failed'),
      },
    ]);
    expect(
      await screen.findByText("Couldn't load this day."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('today: one chip per dose with its time, a count and a progress bar (story #1 criterion 1)', async () => {
    await renderScreen([dayMock(TODAY, [true, false], [true, false, false])]);

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(screen.getByText('8:00 AM')).toBeOnTheScreen();
    expect(screen.getByText('8:00 PM')).toBeOnTheScreen();
    expect(screen.getByText('7:00 AM')).toBeOnTheScreen();
    expect(screen.getByText('1:00 PM')).toBeOnTheScreen();
    expect(screen.getByText('7:00 PM')).toBeOnTheScreen();

    expect(screen.getAllByTestId('dose-chip-taken')).toHaveLength(2);
    expect(screen.getAllByTestId('dose-chip-pending')).toHaveLength(3);
    expect(iconName(doseChip('Riluzole', '8:00 AM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(iconName(doseChip('Riluzole', '8:00 PM', false))).toBe(
      'ellipse-outline',
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('journal-progress-fill').props.style,
      ),
    ).toEqual(expect.objectContaining({ width: '40%' }));
    // Nothing is missed or future today.
    expect(screen.queryByText(/missed/i)).toBeNull();
    expect(screen.queryByText('Future')).toBeNull();
  });

  it("today: tapping an unticked chip ticks it, sending the dose's id and today (story #1 criterion 2)", async () => {
    const saved = jest.fn(() => ({
      data: {
        setDoseTaken: doseRow('bac-noon', TODAY, '13:00', '10 mg', true),
      },
    }));
    await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            doseId: doseId('bac-noon', TODAY),
            today: TODAY,
            taken: true,
          },
        },
        result: saved,
      },
    ]);
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    expect(await screen.findByText('3/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('journal-progress-fill').props.style,
      ),
    ).toEqual(expect.objectContaining({ width: '60%' }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  });

  it('today: tapping a ticked chip unticks it (story #1 criterion 3)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, false], [true, true, false]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            doseId: doseId('bac-noon', TODAY),
            today: TODAY,
            taken: false,
          },
        },
        result: {
          data: {
            setDoseTaken: doseRow('bac-noon', TODAY, '13:00', '10 mg', false),
          },
        },
      },
    ]);
    await screen.findByText('3/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', true));

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
  });

  it('a past day: unticked doses are missed, with "n missed" / "Missed" tags (story #1 criteria 4 and 5)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, true, true]),
    ]);
    await screen.findByText('5/5 taken');

    fireEvent.press(screen.getByText('27'));

    expect(await screen.findByText('1 missed')).toBeOnTheScreen();
    expect(screen.getAllByTestId('dose-chip-missed')).toHaveLength(1);
    expect(iconName(doseChip('Baclofen', '7:00 AM', false))).toBe(
      'alert-circle-outline',
    );
    expect(screen.getByText('4/5 taken')).toBeOnTheScreen();
  });

  it('a past day: "Missed" replaces the number when every dose of a medication is untaken (story #1 criterion 5)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, false, false]),
    ]);
    await screen.findByText('5/5 taken');

    fireEvent.press(screen.getByText('27'));

    expect(await screen.findByText('Missed')).toBeOnTheScreen();
    expect(screen.queryByText(/\d missed/)).toBeNull();
  });

  it('a past day: tapping a missed chip ticks it and clears the tag (story #1 criterion 4)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, true, true]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            doseId: doseId('bac-am', YESTERDAY),
            today: TODAY,
            taken: true,
          },
        },
        result: {
          data: {
            setDoseTaken: doseRow('bac-am', YESTERDAY, '07:00', '10 mg', true),
          },
        },
      },
    ]);
    await screen.findByText('5/5 taken');
    fireEvent.press(screen.getByText('27'));
    await screen.findByText('1 missed');

    fireEvent.press(doseChip('Baclofen', '7:00 AM', false));

    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(screen.queryByText('1 missed')).toBeNull();
    expect(screen.queryByTestId('dose-chip-missed')).toBeNull();
  });

  it('a future day: Future tag, clock icons, "n scheduled", no bar, taps do nothing (story #1 criterion 9)', async () => {
    const sent = jest.fn(() => ({ data: {} }));
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-12-05', [false, false], [false, false, false]),
      dayMock(TOMORROW, [false, false], [false, false, false]),
      {
        request: { query: SET_DOSE_TAKEN_MUTATION, variables: () => true },
        result: sent,
      },
    ]);
    await screen.findByText('5/5 taken');

    // Tomorrow (Sunday 29) is in the next week: step forward a week, then pick the 29th.
    fireEvent.press(screen.getByLabelText('Next week'));
    await screen.findByText('5 scheduled');
    fireEvent.press(screen.getByText('29'));
    await screen.findByText('Sunday, November 29, 2026');
    expect(await screen.findByText('5 scheduled')).toBeOnTheScreen();
    expect(screen.getByText('Future')).toBeOnTheScreen();
    expect(screen.queryByText(/taken$/)).toBeNull();
    expect(screen.queryByTestId('journal-progress-fill')).toBeNull();
    expect(screen.getAllByTestId('dose-chip-future')).toHaveLength(5);
    expect(screen.queryByTestId('dose-chip-taken')).toBeNull();
    expect(screen.queryByTestId('dose-chip-pending')).toBeNull();

    fireEvent.press(screen.getAllByTestId('dose-chip-future')[0]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sent).not.toHaveBeenCalled();
    expect(screen.getByText('5 scheduled')).toBeOnTheScreen();
  });

  it('when the save fails the chip goes back and a message says so (story #1 criterion 12)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
      {
        request: { query: SET_DOSE_TAKEN_MUTATION, variables: () => true },
        error: new Error('Network request failed'),
      },
    ]);
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith({
        type: 'error',
        text1: 'Could not save this dose. Try again.',
      }),
    );
    expect(screen.getByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
  });
});

// Issue #3: each day lists its own stored dose rows; ticking is by the row's id.
const THREE_WEEKS_AGO = '2026-11-07';

function setDoseMock(
  slot: string,
  date: string,
  timeOfDay: string,
  dosage: string,
  taken: boolean,
) {
  const result = jest.fn(() => ({
    data: { setDoseTaken: doseRow(slot, date, timeOfDay, dosage, taken) },
  }));
  return {
    result,
    mock: {
      request: {
        query: SET_DOSE_TAKEN_MUTATION,
        variables: { doseId: doseId(slot, date), today: TODAY, taken },
      },
      result,
    },
  };
}

// Steps back a week at a time, waiting for each week before the next tap (each tap reads the
// selected day of the last render).
async function goBackThreeWeeks() {
  for (const label of [
    'Saturday, November 21, 2026',
    'Saturday, November 14, 2026',
    'Saturday, November 7, 2026',
  ]) {
    fireEvent.press(screen.getByLabelText('Previous week'));
    await screen.findByText(label);
  }
}

describe('JournalScreen medications card, dose rows (issue #3)', () => {
  it('criterion 5: on today, tapping an unticked dose ticks it and the count goes up by one; tapping again unticks it', async () => {
    const tick = setDoseMock('bac-noon', TODAY, '13:00', '10 mg', true);
    const untick = setDoseMock('bac-noon', TODAY, '13:00', '10 mg', false);
    await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
      tick.mock,
      untick.mock,
    ]);
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    expect(await screen.findByText('3/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', true))).toBe(
      'checkmark-circle-outline',
    );
    await waitFor(() => expect(tick.result).toHaveBeenCalledTimes(1));

    fireEvent.press(doseChip('Baclofen', '1:00 PM', true));

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
    await waitFor(() => expect(untick.result).toHaveBeenCalledTimes(1));
  });

  it('dose rows: a past day shows the dose that applied that day, from its own rows (criteria 1 and 2 on the device)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-11-21', [true, true], [true, true, true], '10 mg'),
      dayMock('2026-11-14', [true, true], [true, true, true], '5 mg'),
      dayMock(THREE_WEEKS_AGO, [true, true], [true, true, true], '5 mg'),
    ]);
    await screen.findByText('5/5 taken');
    expect(screen.getByText('10 mg')).toBeOnTheScreen();

    await goBackThreeWeeks();

    expect(
      await screen.findByText('Saturday, November 7, 2026'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('5 mg')).toBeOnTheScreen();
    expect(screen.queryByText('10 mg')).toBeNull();
    expect(screen.getByText('50 mg')).toBeOnTheScreen();
  });

  it("dose rows: ticking a past dose keeps that day's dosage, also after leaving the day and coming back (criterion 4 on the device)", async () => {
    const tick = setDoseMock('bac-am', THREE_WEEKS_AGO, '07:00', '5 mg', true);
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-11-21', [true, true], [true, true, true], '10 mg'),
      dayMock('2026-11-14', [true, true], [true, true, true], '5 mg'),
      dayMock(THREE_WEEKS_AGO, [true, true], [false, true, true], '5 mg'),
      tick.mock,
    ]);
    await screen.findByText('5/5 taken');
    await goBackThreeWeeks();
    await screen.findByText('4/5 taken');

    fireEvent.press(doseChip('Baclofen', '7:00 AM', false));

    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(screen.getByText('5 mg')).toBeOnTheScreen();
    await waitFor(() => expect(tick.result).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByLabelText('Next week'));
    await screen.findByText('Saturday, November 14, 2026');
    fireEvent.press(screen.getByLabelText('Previous week'));

    expect(
      await screen.findByText('Saturday, November 7, 2026'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '7:00 AM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(screen.getByText('5 mg')).toBeOnTheScreen();
  });
});

describe('JournalScreen "Open Journal" request (issue #5)', () => {
  it('shows today again when another tab asks for it, and keeps its day otherwise', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [true, true, true]),
    ]);
    await screen.findByText('5/5 taken');
    await fireEvent.press(screen.getByText('27'));
    expect(
      await screen.findByText('Friday, November 27, 2026'),
    ).toBeOnTheScreen();

    // Rendering again without a request keeps the day.
    await act(async () => {});
    expect(screen.getByText('Friday, November 27, 2026')).toBeOnTheScreen();

    await act(async () => {
      useJournalRequests.getState().showToday();
    });

    expect(
      await screen.findByText('Today — Saturday, November 28, 2026'),
    ).toBeOnTheScreen();

    // The request is spent: picking another day afterwards sticks.
    await act(async () => {});
    await fireEvent.press(screen.getByText('27'));
    expect(
      await screen.findByText('Friday, November 27, 2026'),
    ).toBeOnTheScreen();
  });
});

describe('JournalScreen appointments card (issue #4)', () => {
  it('criterion 5: a visit shows on its day with its title and its local time of day', async () => {
    const day = dayView(TODAY, [true, false], [true, false, false]);
    await renderScreen([
      {
        request: { query: GET_DAY_VIEW, variables: { date: TODAY } },
        result: {
          data: {
            ...day,
            dayView: {
              ...day.dayView,
              appointments: [
                {
                  __typename: 'AppointmentOccurrence',
                  id: 'v1',
                  timeOfDay: '10:00',
                  appointment: {
                    __typename: 'Appointment',
                    id: 'a1',
                    title: 'QA one-off',
                  },
                },
              ],
            },
          },
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
    ]);

    expect(await screen.findByText('QA one-off')).toBeOnTheScreen();
    expect(screen.getByText('10:00 AM')).toBeOnTheScreen();
    expect(
      screen.queryByText('No appointments scheduled for this day.'),
    ).not.toBeOnTheScreen();
  });
});
