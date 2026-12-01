import { GraphQLError } from 'graphql';
import { StyleSheet, Text } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import Toast from 'react-native-toast-message';
import { SESSION_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/occurrence/sessionNote';

import JournalScreen from './JournalScreen';
import { CARE_ROUTINES_QUERY } from '../hooks/careRoutines/careRoutineQueries';
import {
  SET_CARE_ROUTINE_DONE_MUTATION,
  SET_CARE_ROUTINE_NOTE_MUTATION,
} from '../hooks/careRoutines/careRoutineOperations';
import { useCareRoutines } from '../hooks/careRoutines/useCareRoutines';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
} from '../hooks/journal/journalQueries';

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

// Saturday 2026-11-28: the week strip is Sun 22 .. Sat 28 and tomorrow (29) is in the next week.
// Only Date is faked; timers stay real so Apollo's mock link keeps working.
const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';
const THREE_WEEKS_AGO = '2026-11-07';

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

const BREATHING = {
  __typename: 'CareRoutine',
  id: 'r1',
  title: 'Diaphragmatic breathing',
  category: 'BREATHING',
};
const CALF = {
  __typename: 'CareRoutine',
  id: 'r2',
  title: 'Evening calf stretch',
  category: 'MOBILITY',
};

type SessionState = { done: boolean; note?: string | null };

function session(
  routine: typeof BREATHING,
  date: string,
  { done, note = null }: SessionState,
) {
  const breathing = routine.id === 'r1';
  return {
    __typename: 'CareRoutineOccurrence',
    id: `${routine.id}:${date}`,
    date,
    timeOfDay: breathing ? '09:00' : '18:00',
    durationMinutes: breathing ? 10 : null,
    done,
    note,
    routine,
  };
}

function dayMock(date: string, sessions: readonly unknown[]) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date } },
    result: {
      data: {
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date,
          scheduled: 0,
          logged: 0,
        },
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          appointments: [],
          careRoutines: sessions,
        },
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

const STRIP_MOCK = {
  request: { query: GET_CALENDAR_STRIP, variables: () => true },
  result: { data: { calendarStrip: [], stripVisits: [], stripRoutines: [] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

function doneMock(
  routine: typeof BREATHING,
  date: string,
  done: boolean,
  saved: jest.Mock = jest.fn(),
) {
  return {
    request: {
      query: SET_CARE_ROUTINE_DONE_MUTATION,
      variables: { occurrenceId: `${routine.id}:${date}`, today: TODAY, done },
    },
    result: () => {
      saved();
      return {
        data: { setCareRoutineDone: session(routine, date, { done }) },
      };
    },
  };
}

function noteMock(
  routine: typeof BREATHING,
  date: string,
  state: SessionState,
  sent: string | null,
) {
  return {
    request: {
      query: SET_CARE_ROUTINE_NOTE_MUTATION,
      variables: {
        occurrenceId: `${routine.id}:${date}`,
        today: TODAY,
        note: sent,
      },
    },
    result: {
      data: {
        setCareRoutineNote: session(routine, date, { ...state, note: sent }),
      },
    },
  };
}

function renderScreen(mocks: readonly unknown[], extra?: React.ReactNode) {
  return render(
    <MockedProvider
      mocks={[STRIP_MOCK, ...mocks] as never}
      cache={new InMemoryCache()}
    >
      <>
        <JournalScreen />
        {extra}
      </>
    </MockedProvider>,
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function press(element: ReturnType<typeof screen.getByText>) {
  fireEvent.press(element);
  await settle();
}

async function type(
  element: ReturnType<typeof screen.getByText>,
  text: string,
) {
  fireEvent.changeText(element, text);
  await settle();
}

function circle(title: string, done: boolean) {
  return screen.getByLabelText(
    done
      ? new RegExp(`^Mark ${title} (incomplete|skipped)$`)
      : `Mark ${title} complete`,
  );
}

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

describe('JournalScreen care tasks card (issue #13)', () => {
  it('criterion 1: today lists each routine with an empty circle, its detail line and "Add note", under a "<done>/<total> complete" header', async () => {
    await renderScreen([
      dayMock(TODAY, [
        session(BREATHING, TODAY, { done: false }),
        session(CALF, TODAY, { done: true }),
      ]),
    ]);

    expect(await screen.findByText('Care tasks')).toBeOnTheScreen();
    expect(screen.getByText('1/2 complete')).toBeOnTheScreen();
    expect(screen.getByText('Manage routines')).toBeOnTheScreen();
    expect(screen.getByText('Diaphragmatic breathing')).toBeOnTheScreen();
    expect(screen.getByText('9:00 AM · 10 min · Breathing')).toBeOnTheScreen();
    // A routine with no duration leaves that part out.
    expect(screen.getByText('6:00 PM · Mobility')).toBeOnTheScreen();
    expect(screen.getByTestId('care-circle-open')).toBeOnTheScreen();
    expect(screen.getAllByText('Add note')).toHaveLength(2);
  });

  it('criterion 2: tapping the circle or the title ticks a routine (green check, struck through, count up), and tapping again undoes it', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: false })]),
      doneMock(BREATHING, TODAY, true),
      doneMock(BREATHING, TODAY, false),
      doneMock(BREATHING, TODAY, true),
    ]);
    await screen.findByText('0/1 complete');

    await press(circle('Diaphragmatic breathing', false));
    expect(await screen.findByText('1/1 complete')).toBeOnTheScreen();
    expect(screen.getByTestId('care-circle-done')).toBeOnTheScreen();
    expect(
      StyleSheet.flatten(
        screen.getByText('Diaphragmatic breathing').props.style,
      ).textDecorationLine,
    ).toBe('line-through');

    await press(circle('Diaphragmatic breathing', true));
    expect(await screen.findByText('0/1 complete')).toBeOnTheScreen();

    await press(screen.getByText('Diaphragmatic breathing'));
    expect(await screen.findByText('1/1 complete')).toBeOnTheScreen();
  });

  it('criterion 3: yesterday shows Skipped for an unticked routine and Completed once its circle is tapped', async () => {
    await renderScreen([
      dayMock(TODAY, []),
      dayMock(YESTERDAY, [session(CALF, YESTERDAY, { done: false })]),
      doneMock(CALF, YESTERDAY, true),
    ]);
    await screen.findByText('No care tasks scheduled.');
    await press(screen.getByText('27'));

    expect(await screen.findByText('Skipped')).toBeOnTheScreen();
    expect(screen.getByText('0/1 complete')).toBeOnTheScreen();

    await press(circle('Evening calf stretch', false));
    expect(await screen.findByText('Completed')).toBeOnTheScreen();
    expect(screen.getByText('1/1 complete')).toBeOnTheScreen();
    expect(screen.queryByText('Skipped')).toBeNull();
  });

  it('criterion 4: three weeks back a tick and an untick are sent for that day and flip Completed and Skipped', async () => {
    const ticked = jest.fn();
    await renderScreen([
      dayMock(TODAY, []),
      dayMock('2026-11-21', []),
      dayMock('2026-11-14', []),
      dayMock(THREE_WEEKS_AGO, [
        session(BREATHING, THREE_WEEKS_AGO, { done: false }),
      ]),
      doneMock(BREATHING, THREE_WEEKS_AGO, true, ticked),
      doneMock(BREATHING, THREE_WEEKS_AGO, false),
    ]);
    await screen.findByText('No care tasks scheduled.');
    await goBackThreeWeeks();
    await screen.findByText('Skipped');

    await press(circle('Diaphragmatic breathing', false));
    expect(await screen.findByText('Completed')).toBeOnTheScreen();
    await waitFor(() => expect(ticked).toHaveBeenCalledTimes(1));

    await press(circle('Diaphragmatic breathing', true));
    expect(await screen.findByText('Skipped')).toBeOnTheScreen();
  });

  it('criterion 5: on a done session "Add note" opens the "SESSION NOTE" editor, and saving shows the note and "Edit note"', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: true })]),
      noteMock(BREATHING, TODAY, { done: true }, 'Short of breath on cycle 4'),
    ]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );

    expect(screen.getByText('SESSION NOTE')).toBeOnTheScreen();
    const input = screen.getByPlaceholderText(
      'Note tolerance, modifications, fatigue, or caregiver assistance...',
    );
    expect(input.props.maxLength).toBe(SESSION_NOTE_MAX_LENGTH);
    await type(input, '  Short of breath on cycle 4 ');
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('Short of breath on cycle 4'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit note')).toBeOnTheScreen();
    expect(screen.queryByText('Save note')).toBeNull();
  });

  it('criterion 6: the label and placeholder follow the day and whether the session is done', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: false })]),
      dayMock(YESTERDAY, [session(CALF, YESTERDAY, { done: false })]),
    ]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );
    expect(screen.getByText('SESSION OR STATUS NOTE')).toBeOnTheScreen();

    await press(screen.getByText('27'));
    await screen.findByText('Evening calf stretch');
    await press(screen.getByLabelText('Add note for Evening calf stretch'));
    expect(screen.getByText('REASON SKIPPED')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText(
        'Note cramping, fatigue, or why this routine was skipped...',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 7: "Clear note" removes the note and the button reads "Add note"; "Cancel" changes nothing', async () => {
    await renderScreen([
      dayMock(TODAY, [
        session(BREATHING, TODAY, { done: true, note: 'Felt fine' }),
      ]),
      noteMock(BREATHING, TODAY, { done: true }, null),
    ]);
    await press(
      await screen.findByLabelText('Edit note for Diaphragmatic breathing'),
    );
    await type(screen.getByDisplayValue('Felt fine'), 'Changed');
    await press(screen.getByText('Cancel'));
    expect(screen.getByText('Felt fine')).toBeOnTheScreen();
    expect(screen.getByText('Edit note')).toBeOnTheScreen();

    await press(screen.getByLabelText('Edit note for Diaphragmatic breathing'));
    await press(screen.getByText('Clear note'));

    await waitFor(() => expect(screen.queryByText('Felt fine')).toBeNull());
    expect(await screen.findByText('Add note')).toBeOnTheScreen();
  });

  it('criterion 8: tomorrow shows grey circles that do nothing, a repeat icon instead of "Add note", and "<n> scheduled"', async () => {
    await renderScreen([
      dayMock(TODAY, []),
      dayMock('2026-11-29', [
        session(BREATHING, '2026-11-29', { done: false }),
        session(CALF, '2026-11-29', { done: false }),
      ]),
    ]);
    await screen.findByText('No care tasks scheduled.');
    fireEvent.press(screen.getByLabelText('Next week'));
    await press(await screen.findByText('29'));

    expect(await screen.findByText('2 scheduled')).toBeOnTheScreen();
    expect(screen.getAllByTestId('care-circle-future')).toHaveLength(2);
    expect(screen.getAllByTestId('care-repeat-icon')).toHaveLength(2);
    expect(screen.queryByText('Add note')).toBeNull();
    for (const circleNode of screen.getAllByTestId('care-circle-future')) {
      expect(circleNode.props.accessibilityState.disabled).toBe(true);
    }
    expect(screen.queryByText('Completed')).toBeNull();
    expect(screen.queryByText('Skipped')).toBeNull();
  });

  it('criterion 9: a day with no sessions says "No care tasks scheduled."', async () => {
    await renderScreen([dayMock(TODAY, [])]);
    expect(
      await screen.findByText('No care tasks scheduled.'),
    ).toBeOnTheScreen();
  });

  it('criterion 10: "Manage routines" opens the Tasks tab', async () => {
    await renderScreen([dayMock(TODAY, [])]);
    await press(await screen.findByText('Manage routines'));
    expect(mockNavigate).toHaveBeenCalledWith('Tasks');
  });

  it('criterion 11: after a tick the Tasks tab count is read again', async () => {
    function Probe() {
      const { loggedToday, scheduledToday } = useCareRoutines(false);
      return <Text>{`banner ${loggedToday}/${scheduledToday}`}</Text>;
    }
    const careQuery = (logged: number) => ({
      request: { query: CARE_ROUTINES_QUERY, variables: { today: TODAY } },
      result: {
        data: {
          careRoutines: [],
          careRoutinesForDate: [],
          careRoutineDaySummary: {
            __typename: 'CareRoutineDaySummary',
            date: TODAY,
            scheduled: 2,
            logged,
          },
        },
      },
    });
    await renderScreen(
      [
        dayMock(TODAY, [session(BREATHING, TODAY, { done: false })]),
        careQuery(0),
        careQuery(1),
        doneMock(BREATHING, TODAY, true),
      ],
      <Probe />,
    );
    await screen.findByText('banner 0/2');

    await press(
      await screen.findByLabelText('Mark Diaphragmatic breathing complete'),
    );

    expect(await screen.findByText('banner 1/2')).toBeOnTheScreen();
  });

  it('criterion 13: when a tick fails the circle goes back and a message says so', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: false })]),
      {
        request: {
          query: SET_CARE_ROUTINE_DONE_MUTATION,
          variables: () => true,
        },
        error: new Error('Network request failed'),
      },
    ]);
    await screen.findByText('0/1 complete');

    await press(circle('Diaphragmatic breathing', false));

    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith({
        type: 'error',
        text1: 'Could not save this routine. Try again.',
      }),
    );
    expect(screen.getByText('0/1 complete')).toBeOnTheScreen();
    expect(screen.getByTestId('care-circle-open')).toBeOnTheScreen();
  });

  it('criterion 13: when a note fails to save the editor stays open with the text and the same message', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: true })]),
      {
        request: {
          query: SET_CARE_ROUTINE_NOTE_MUTATION,
          variables: () => true,
        },
        error: new Error('Network request failed'),
      },
    ]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );
    await type(screen.getByLabelText('Session note'), 'Tired');
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('Could not save this routine. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Tired')).toBeOnTheScreen();
    expect(screen.getByText('Save note')).toBeOnTheScreen();
  });

  it('a refusal from the server keeps the editor but does not say to try again', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: true })]),
      {
        request: {
          query: SET_CARE_ROUTINE_NOTE_MUTATION,
          variables: () => true,
        },
        result: {
          errors: [
            new GraphQLError('The date is after today.', {
              extensions: { code: 'BAD_USER_INPUT' },
            }),
          ],
        },
      },
    ]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );
    await type(screen.getByLabelText('Session note'), 'Tired');
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('This note could not be saved.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Tired')).toBeOnTheScreen();
  });

  it('a GraphQL error with another code (a server fault) says to try again, not refused', async () => {
    await renderScreen([
      dayMock(TODAY, [session(BREATHING, TODAY, { done: true })]),
      {
        request: {
          query: SET_CARE_ROUTINE_NOTE_MUTATION,
          variables: () => true,
        },
        result: {
          errors: [
            new GraphQLError('Boom', {
              extensions: { code: 'INTERNAL_SERVER_ERROR' },
            }),
          ],
        },
      },
    ]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );
    await type(screen.getByLabelText('Session note'), 'Tired');
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('Could not save this routine. Try again.'),
    ).toBeOnTheScreen();
  });

  it('tapping a saved note does not tick the routine', async () => {
    await renderScreen([
      dayMock(TODAY, [
        session(BREATHING, TODAY, { done: false, note: 'Felt fine' }),
      ]),
    ]);
    await press(await screen.findByText('Felt fine'));
    expect(screen.getByText('0/1 complete')).toBeOnTheScreen();
  });

  it('a day with no sessions shows no "0/0 complete" count', async () => {
    await renderScreen([dayMock(TODAY, [])]);
    await screen.findByText('No care tasks scheduled.');
    expect(screen.queryByText(/complete/)).toBeNull();
  });
});
