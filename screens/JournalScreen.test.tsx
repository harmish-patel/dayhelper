import { StyleSheet } from 'react-native';
import {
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

// Riluzole 8:00 AM / 8:00 PM and Baclofen 7:00 AM / 1:00 PM / 7:00 PM: five doses.
function dayView(date: string, riluzole: Taken, baclofen: Taken) {
  const dose = (id: string, timeOfDay: string, taken: boolean) => ({
    __typename: 'IntakeStatus',
    scheduleTimeId: id,
    timeOfDay,
    taken,
    date,
  });
  return {
    dayView: {
      __typename: 'JournalDayView',
      journalEntry: null,
      medications: [
        {
          __typename: 'MedicationDay',
          medication: {
            __typename: 'Medication',
            id: 'm-ril',
            name: 'Riluzole',
            dosage: '50 mg',
          },
          doses: [
            dose('ril-am', '08:00', riluzole[0]),
            dose('ril-pm', '20:00', riluzole[1]),
          ],
        },
        {
          __typename: 'MedicationDay',
          medication: {
            __typename: 'Medication',
            id: 'm-bac',
            name: 'Baclofen',
            dosage: '10 mg',
          },
          doses: [
            dose('bac-am', '07:00', baclofen[0]),
            dose('bac-noon', '13:00', baclofen[1]),
            dose('bac-pm', '19:00', baclofen[2]),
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

function dayMock(date: string, riluzole: Taken, baclofen: Taken) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date } },
    result: { data: dayView(date, riluzole, baclofen) },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider
      mocks={[STRIP_MOCK, ...mocks] as never}
      cache={
        new InMemoryCache({
          typePolicies: {
            IntakeStatus: { keyFields: ['scheduleTimeId', 'date'] },
          },
        })
      }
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

  it('today: one chip per dose with its time, a count and a progress bar (criterion 1)', async () => {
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

  it('today: tapping an unticked chip ticks it, sending today and the day (criterion 2)', async () => {
    const saved = jest.fn(() => ({
      data: {
        setDoseTaken: {
          __typename: 'IntakeStatus',
          scheduleTimeId: 'bac-noon',
          timeOfDay: '13:00',
          date: TODAY,
          taken: true,
          takenAt: '2026-11-28T12:00:00.000Z',
        },
      },
    }));
    await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            scheduleTimeId: 'bac-noon',
            date: TODAY,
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

  it('today: tapping a ticked chip unticks it (criterion 3)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, false], [true, true, false]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            scheduleTimeId: 'bac-noon',
            date: TODAY,
            today: TODAY,
            taken: false,
          },
        },
        result: {
          data: {
            setDoseTaken: {
              __typename: 'IntakeStatus',
              scheduleTimeId: 'bac-noon',
              timeOfDay: '13:00',
              date: TODAY,
              taken: false,
              takenAt: null,
            },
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

  it('a past day: unticked doses are missed, with "n missed" / "Missed" tags (criteria 4 and 5)', async () => {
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

  it('a past day: "Missed" replaces the number when every dose of a medication is untaken (criterion 5)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, false, false]),
    ]);
    await screen.findByText('5/5 taken');

    fireEvent.press(screen.getByText('27'));

    expect(await screen.findByText('Missed')).toBeOnTheScreen();
    expect(screen.queryByText(/\d missed/)).toBeNull();
  });

  it('a past day: tapping a missed chip ticks it and clears the tag (criterion 4)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, true, true]),
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          variables: {
            scheduleTimeId: 'bac-am',
            date: YESTERDAY,
            today: TODAY,
            taken: true,
          },
        },
        result: {
          data: {
            setDoseTaken: {
              __typename: 'IntakeStatus',
              scheduleTimeId: 'bac-am',
              timeOfDay: '07:00',
              date: YESTERDAY,
              taken: true,
              takenAt: '2026-11-28T12:00:00.000Z',
            },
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

  it('a future day: Future tag, clock icons, "n scheduled", no bar, taps do nothing (criterion 9)', async () => {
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

  it('when the save fails the chip goes back and a message says so (criterion 12)', async () => {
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
