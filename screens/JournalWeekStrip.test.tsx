import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';

import { colors } from '../ui/theme';
import { SELECTED } from '../utils/dayDots';
import JournalScreen from './JournalScreen';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
} from '../hooks/journal/journalQueries';

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

// Saturday 2026-11-28, so the week strip is Sun 22 .. Sat 28 and "tomorrow" (29) is in the next
// week. Only Date is faked; timers stay real so Apollo's mock link keeps working.
const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';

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

const EMPTY_DAY = {
  dayView: {
    __typename: 'JournalDayView',
    journalEntry: null,
    medications: [],
    appointments: [],
    careRoutines: [],
  },
  appointmentSummary: {
    __typename: 'AppointmentDaySummary',
    date: TODAY,
    scheduled: 0,
    logged: 0,
  },
};

const dayMock = (date: string) => ({
  request: { query: GET_DAY_VIEW, variables: { date } },
  result: { data: EMPTY_DAY },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

function stripMock(result: { data: object } | { error: Error }) {
  return {
    request: { query: GET_CALENDAR_STRIP, variables: () => true },
    ...('error' in result ? result : { result }),
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

function renderScreen(strip: ReturnType<typeof stripMock>) {
  return render(
    <MockedProvider
      mocks={[strip, dayMock(TODAY), dayMock(YESTERDAY)] as never}
      cache={new InMemoryCache()}
    >
      <JournalScreen />
    </MockedProvider>,
  );
}

const dotIds = (date: string) =>
  screen
    .queryAllByTestId(new RegExp(`^day-dot-${date}-`))
    .map((node) => String(node.props.testID).split('-').pop());

describe('JournalScreen week strip dots (issue #16)', () => {
  it('criterion 1: yesterday shows the feeling, appointment and routine dots in order', async () => {
    await renderScreen(
      stripMock({
        data: {
          calendarStrip: [
            {
              __typename: 'JournalEntry',
              entryDate: YESTERDAY,
              overallFeeling: 'GOOD',
            },
          ],
          stripVisits: [
            { __typename: 'AppointmentOccurrence', id: 'v1', date: YESTERDAY },
          ],
          stripRoutines: [
            { __typename: 'CareRoutineOccurrence', id: 'r1', date: YESTERDAY },
          ],
        },
      }),
    );
    await screen.findByTestId(`day-dot-${YESTERDAY}-routine`);
    expect(dotIds(YESTERDAY)).toEqual(['feeling', 'appointment', 'routine']);
    expect(
      screen.getByLabelText('Friday, November 27, reflection, visit, routine'),
    ).toBeOnTheScreen();
  });

  it('criterion 4: a past day with no rows shows one grey dot, a future day none', async () => {
    await renderScreen(
      stripMock({
        data: { calendarStrip: [], stripVisits: [], stripRoutines: [] },
      }),
    );
    await screen.findByTestId(`day-dot-${YESTERDAY}-none`);
    expect(dotIds(YESTERDAY)).toEqual(['none']);
    expect(dotIds(TODAY)).toEqual(['none']);
  });

  it('criterion 5: the selected day shows its dots in light colours', async () => {
    await renderScreen(
      stripMock({
        data: {
          calendarStrip: [],
          stripVisits: [
            { __typename: 'AppointmentOccurrence', id: 'v1', date: YESTERDAY },
          ],
          stripRoutines: [],
        },
      }),
    );
    const dot = await screen.findByTestId(`day-dot-${YESTERDAY}-appointment`);
    expect(dot.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: colors.accent }),
      ]),
    );
    fireEvent.press(screen.getByText('27'));
    await waitFor(() =>
      expect(
        screen.getByTestId(`day-dot-${YESTERDAY}-appointment`).props.style,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ backgroundColor: SELECTED.appointment }),
        ]),
      ),
    );
  });

  it('criterion 7: when the dots fail to load, no dots and the error line show', async () => {
    await renderScreen(
      stripMock({ error: new Error('Network request failed') }),
    );
    expect(
      await screen.findByText('Could not load the calendar dots.'),
    ).toBeOnTheScreen();
    expect(dotIds(YESTERDAY)).toEqual([]);
    expect(dotIds(TODAY)).toEqual([]);
  });

  it('bug #55: Try again on a failed day also reloads the failed week strip dots', async () => {
    const failOnce = (request: object) => ({
      request,
      error: new Error('Network request failed'),
    });
    const stripRequest = { query: GET_CALENDAR_STRIP, variables: () => true };
    const mocks = [
      failOnce({ query: GET_DAY_VIEW, variables: { date: TODAY } }),
      dayMock(TODAY),
      failOnce(stripRequest),
      {
        request: stripRequest,
        result: {
          data: {
            calendarStrip: [],
            stripVisits: [
              {
                __typename: 'AppointmentOccurrence',
                id: 'v1',
                date: YESTERDAY,
              },
            ],
            stripRoutines: [],
          },
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
    ];
    await render(
      <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
        <JournalScreen />
      </MockedProvider>,
    );
    await screen.findByText("Couldn't load this day.");
    expect(
      await screen.findByText('Could not load the calendar dots.'),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Try again'));

    await screen.findByTestId(`day-dot-${YESTERDAY}-appointment`);
    expect(
      screen.queryByText('Could not load the calendar dots.'),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText("Couldn't load this day.")).not.toBeOnTheScreen();
  });
});
