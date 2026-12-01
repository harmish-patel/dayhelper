import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';

import JournalScreen from './JournalScreen';
import { useJournalRequests } from '../store/journalStore';
import { LOG_APPOINTMENT_OUTCOME_MUTATION } from '../hooks/appointments/appointmentOperations';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
} from '../hooks/journal/journalQueries';

// Issue #18, the Journal: a visit's outcome buttons and summary editor. The screen is real, the
// session and the GraphQL server are fake.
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

// Saturday 2026-11-28. Only Date is faked; timers stay real so Apollo's mock link keeps working.
const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';
const TOMORROW = '2026-11-29';
const FOREVER = Number.POSITIVE_INFINITY;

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

type Outcome = 'ATTENDED' | 'CANCELLED' | 'MISSED' | null;
type Stored = { outcome: Outcome; visitSummary: string | null };
type Saved = {
  occurrenceId: string;
  today: string;
  outcome: Outcome;
  visitSummary: string | null;
};

function isLogged(stored: Stored) {
  return stored.outcome !== null || Boolean(stored.visitSummary?.trim());
}

// The day as the server sends it: one visit, "<logged>/1" counted from what is stored.
function dayMock(date: string, stored: Stored) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date } },
    result: () => ({
      data: {
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date,
          scheduled: 1,
          logged: isLogged(stored) ? 1 : 0,
        },
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          careRoutines: [],
          appointments: [
            {
              __typename: 'AppointmentOccurrence',
              providerName: 'Dr. Test',
              id: 'v1',
              timeOfDay: '10:00',
              outcome: stored.outcome,
              visitSummary: stored.visitSummary,
              logged: isLogged(stored),
              prepNotes: null,
              appointment: {
                __typename: 'Appointment',
                id: 'a1',
                title: 'Pulmonary Baseline',
                notes: null,
              },
            },
          ],
        },
      },
    }),
    maxUsageCount: FOREVER,
  };
}

let saveDelayMs = 0;

// The mutation: records each call and, unless `fail`, stores what it was sent.
function saveMock(stored: Stored, calls: Saved[], fail = false) {
  return {
    request: {
      query: LOG_APPOINTMENT_OUTCOME_MUTATION,
      variables: () => true,
    },
    ...(fail
      ? { error: new Error('Network request failed') }
      : {
          result: (variables: Saved) => {
            calls.push(variables);
            stored.outcome = variables.outcome;
            stored.visitSummary = variables.visitSummary;
            return {
              data: {
                logAppointmentOutcome: {
                  __typename: 'AppointmentOccurrence',
                  id: variables.occurrenceId,
                  outcome: variables.outcome,
                  visitSummary: variables.visitSummary,
                  logged: isLogged(stored),
                },
              },
            };
          },
        }),
    ...(saveDelayMs ? { delay: saveDelayMs } : {}),
    maxUsageCount: FOREVER,
  };
}

const STRIP_MOCK = {
  request: { query: GET_CALENDAR_STRIP, variables: () => true },
  result: { data: { calendarStrip: [], stripVisits: [], stripRoutines: [] } },
  maxUsageCount: FOREVER,
};

function renderDay(
  date: string,
  stored: Stored,
  calls: Saved[] = [],
  fail = false,
) {
  // The tab opens on the day another tab asked for.
  useJournalRequests.setState({ request: 0, date });
  return render(
    <MockedProvider
      mocks={
        [
          STRIP_MOCK,
          dayMock(date, stored),
          saveMock(stored, calls, fail),
        ] as never
      }
      cache={new InMemoryCache()}
    >
      <JournalScreen />
    </MockedProvider>,
  );
}

const NONE: Stored = { outcome: null, visitSummary: null };

function outcomeButton(name: string) {
  return screen.getByRole('button', { name });
}

describe('Journal, logging a visit (issue #18)', () => {
  it('criterion 7: a past visit with nothing logged has the orange "Outcome unlogged" chip, the three buttons and "0/1 logged"', async () => {
    await renderDay(YESTERDAY, { ...NONE });

    expect(await screen.findByText('Outcome unlogged')).toBeOnTheScreen();
    expect(screen.getByText('0/1 logged')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Attended')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Cancelled')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Missed')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Attended')).not.toBeSelected();
    expect(
      screen.queryByText('Synced with Appointments history'),
    ).not.toBeOnTheScreen();
  });

  it('criterion 7: on today the chip of an unlogged visit reads "Today · Log outcome"', async () => {
    await renderDay(TODAY, { ...NONE });

    expect(await screen.findByText('Today · Log outcome')).toBeOnTheScreen();
    expect(screen.queryByText('Outcome unlogged')).not.toBeOnTheScreen();
    expect(screen.getByText('0/1 logged')).toBeOnTheScreen();
  });

  it('criterion 8: "Attended" selects it, the chip says Attended, the header "1/1 logged" and "Synced with Appointments history" appears; tapping it again clears it', async () => {
    const calls: Saved[] = [];
    await renderDay(YESTERDAY, { ...NONE }, calls);
    await screen.findByText('Outcome unlogged');

    await fireEvent.press(outcomeButton('Visit outcome: Attended'));

    expect(await screen.findByText('1/1 logged')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Attended')).toBeSelected();
    // The button and the chip.
    expect(screen.getAllByText('Attended')).toHaveLength(2);
    expect(screen.queryByText('Outcome unlogged')).not.toBeOnTheScreen();
    expect(
      screen.getByText('Synced with Appointments history'),
    ).toBeOnTheScreen();
    expect(calls).toEqual([
      {
        occurrenceId: 'v1',
        today: TODAY,
        outcome: 'ATTENDED',
        visitSummary: null,
      },
    ]);

    await fireEvent.press(outcomeButton('Visit outcome: Attended'));

    expect(await screen.findByText('0/1 logged')).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Attended')).not.toBeSelected();
    expect(screen.getByText('Outcome unlogged')).toBeOnTheScreen();
    expect(calls[1]).toEqual(
      expect.objectContaining({ outcome: null, visitSummary: null }),
    );
  });

  it('criterion 8: choosing another outcome keeps the summary and sends it with the new outcome', async () => {
    const calls: Saved[] = [];
    await renderDay(
      YESTERDAY,
      { outcome: 'ATTENDED', visitSummary: 'Swallow study booked' },
      calls,
    );
    await screen.findByText('Swallow study booked');

    await fireEvent.press(outcomeButton('Visit outcome: Missed'));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.getByText('Swallow study booked')).toBeOnTheScreen();
    expect(calls).toEqual([
      {
        occurrenceId: 'v1',
        today: TODAY,
        outcome: 'MISSED',
        visitSummary: 'Swallow study booked',
      },
    ]);
    expect(outcomeButton('Visit outcome: Missed')).toBeSelected();
    expect(outcomeButton('Visit outcome: Attended')).not.toBeSelected();
  });

  it('criterion 9: "Add summary" opens the editor labelled for takeaways; saving shows the summary under "VISIT SUMMARY & TAKEAWAYS" and the button reads "Edit summary"', async () => {
    const calls: Saved[] = [];
    await renderDay(YESTERDAY, { ...NONE }, calls);

    await fireEvent.press(await screen.findByText('Add summary'));

    expect(
      screen.getByText('POST-VISIT SUMMARY & CLINICAL TAKEAWAYS'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Clear summary')).not.toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Swallow study booked',
    );
    await fireEvent.press(screen.getByText('Save summary'));

    expect(await screen.findByText('Swallow study booked')).toBeOnTheScreen();
    expect(screen.getByText('VISIT SUMMARY & TAKEAWAYS')).toBeOnTheScreen();
    expect(screen.getByText('Edit summary')).toBeOnTheScreen();
    expect(
      screen.queryByText('POST-VISIT SUMMARY & CLINICAL TAKEAWAYS'),
    ).not.toBeOnTheScreen();
    expect(calls).toEqual([
      {
        occurrenceId: 'v1',
        today: TODAY,
        outcome: null,
        visitSummary: 'Swallow study booked',
      },
    ]);
    // A summary alone makes the visit logged.
    expect(await screen.findByText('1/1 logged')).toBeOnTheScreen();
  });

  it('criterion 9: with Cancelled or Missed the editor is labelled "REASON OR REBOOKING NOTE"', async () => {
    await renderDay(YESTERDAY, { outcome: 'CANCELLED', visitSummary: null });

    await fireEvent.press(await screen.findByText('Add summary'));

    expect(screen.getByText('REASON OR REBOOKING NOTE')).toBeOnTheScreen();
    expect(
      screen.queryByText('POST-VISIT SUMMARY & CLINICAL TAKEAWAYS'),
    ).not.toBeOnTheScreen();
  });

  it('criterion 9: "Clear summary" removes the summary and the button reads "Add summary"', async () => {
    const calls: Saved[] = [];
    await renderDay(
      YESTERDAY,
      { outcome: 'ATTENDED', visitSummary: 'Swallow study booked' },
      calls,
    );

    await fireEvent.press(await screen.findByText('Edit summary'));
    expect(screen.getByDisplayValue('Swallow study booked')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Clear summary'));

    expect(await screen.findByText('Add summary')).toBeOnTheScreen();
    expect(screen.queryByText('Swallow study booked')).not.toBeOnTheScreen();
    expect(calls).toEqual([
      {
        occurrenceId: 'v1',
        today: TODAY,
        outcome: 'ATTENDED',
        visitSummary: null,
      },
    ]);
  });

  it('criterion 9: "Cancel" in the editor closes it and changes nothing', async () => {
    const calls: Saved[] = [];
    await renderDay(
      YESTERDAY,
      { outcome: 'ATTENDED', visitSummary: 'Swallow study booked' },
      calls,
    );

    await fireEvent.press(await screen.findByText('Edit summary'));
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Something else entirely',
    );
    await fireEvent.press(screen.getByText('Cancel'));

    expect(screen.getByText('Swallow study booked')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Visit summary')).not.toBeOnTheScreen();
    expect(calls).toEqual([]);
  });

  it('criterion 11: a visit on a future day has no outcome buttons and no "Add summary"', async () => {
    await renderDay(TOMORROW, { ...NONE });

    expect(await screen.findByText('Pulmonary Baseline')).toBeOnTheScreen();
    expect(screen.getByText('1 scheduled')).toBeOnTheScreen();
    expect(screen.queryByText('Attended')).not.toBeOnTheScreen();
    expect(screen.queryByText('Cancelled')).not.toBeOnTheScreen();
    expect(screen.queryByText('Missed')).not.toBeOnTheScreen();
    expect(screen.queryByText('Add summary')).not.toBeOnTheScreen();
    expect(screen.queryByText('Outcome unlogged')).not.toBeOnTheScreen();
  });

  it('criterion 13: when saving fails an outcome button reverts and says "Could not save this visit. Try again."', async () => {
    await renderDay(YESTERDAY, { ...NONE }, [], true);
    await screen.findByText('Outcome unlogged');

    await fireEvent.press(outcomeButton('Visit outcome: Attended'));

    expect(
      await screen.findByText('Could not save this visit. Try again.'),
    ).toBeOnTheScreen();
    expect(outcomeButton('Visit outcome: Attended')).not.toBeSelected();
    expect(screen.getByText('Outcome unlogged')).toBeOnTheScreen();
  });

  it('criterion 13: when saving fails the summary editor stays open with what was typed and says "Could not save this visit. Try again."', async () => {
    await renderDay(YESTERDAY, { ...NONE }, [], true);

    await fireEvent.press(await screen.findByText('Add summary'));
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Swallow study booked',
    );
    await fireEvent.press(screen.getByText('Save summary'));

    expect(
      await screen.findByText('Could not save this visit. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Swallow study booked')).toBeOnTheScreen();
  });

  it('a visit takes one save at a time: while the summary saves, the outcome buttons are disabled', async () => {
    saveDelayMs = 200;
    try {
      await renderDay(YESTERDAY, { ...NONE });
      await fireEvent.press(await screen.findByText('Add summary'));
      await fireEvent.changeText(
        screen.getByLabelText('Visit summary'),
        'Swallow study booked',
      );
      const pressing = fireEvent.press(screen.getByText('Save summary'));

      await waitFor(() =>
        expect(outcomeButton('Visit outcome: Attended')).toBeDisabled(),
      );
      await waitFor(() =>
        expect(outcomeButton('Visit outcome: Attended')).toBeEnabled(),
      );
      await pressing;
    } finally {
      saveDelayMs = 0;
    }
  });
});
