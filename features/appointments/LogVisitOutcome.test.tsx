import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LOG_APPOINTMENT_OUTCOME_MUTATION } from './hooks/appointmentOperations';
import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from './hooks/appointmentQueries';
import { toISODateString } from '../../shared/utils/date';
import AppointmentsScreen from './AppointmentsScreen';

// Issue #18, the Appointments tab: logging a visit's outcome from its card. The screen is real, the
// session and the GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const TODAY = toISODateString(new Date());
const FOREVER = Number.POSITIVE_INFINITY;

type Outcome = 'ATTENDED' | 'CANCELLED' | 'MISSED' | null;

const QA_OUTCOME = {
  __typename: 'AppointmentOccurrence',
  id: 'v1',
  date: TODAY,
  timeOfDay: '09:30',
  providerName: 'Dr. Rivera',
  location: 'City Clinic, Room 4',
  modality: 'IN_PERSON',
  prepNotes: null,
  logged: false,
  appointment: {
    __typename: 'Appointment',
    id: 'a1',
    title: 'QA outcome',
    notes: 'Bring the swallow log',
    repeat: null,
  },
};

// What the server holds for the past Lab Work visit: edited by the mutation below.
type Stored = { outcome: Outcome; visitSummary: string | null };

function pastVisit(stored: Stored) {
  return {
    __typename: 'AppointmentOccurrence',
    id: 'p1',
    date: '2026-11-20',
    timeOfDay: '09:00',
    providerName: 'Quest Diagnostics',
    location: 'Quest Lab, 12 Main St',
    modality: 'IN_PERSON',
    outcome: stored.outcome,
    visitSummary: stored.visitSummary,
    prepNotes: null,
    logged: stored.outcome !== null || Boolean(stored.visitSummary),
    needsOutcome: stored.outcome === null && !stored.visitSummary,
    appointment: {
      __typename: 'Appointment',
      id: 'a3',
      title: 'Lab Work',
      notes: null,
      repeat: null,
    },
  };
}

type Saved = {
  occurrenceId: string;
  today: string;
  outcome: Outcome;
  visitSummary: string | null;
};

// The three reads (any number of times: a save reads them again) and the mutation, which records
// each call in `calls` and, unless `fail`, stores what it was sent.
function server(options: {
  upcoming: unknown[];
  stored: Stored;
  calls: Saved[];
  fail?: boolean;
}) {
  const { upcoming, stored, calls, fail } = options;
  return [
    {
      request: {
        query: UPCOMING_APPOINTMENTS_QUERY,
        variables: { today: TODAY },
      },
      result: () => ({ data: { upcomingAppointments: upcoming } }),
      maxUsageCount: FOREVER,
    },
    {
      request: { query: PAST_APPOINTMENTS_QUERY, variables: { today: TODAY } },
      result: () => ({
        data: { pastAppointmentOccurrences: [pastVisit(stored)] },
      }),
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: VISITS_NEEDING_OUTCOME_COUNT_QUERY,
        variables: { today: TODAY },
      },
      result: () => ({
        data: {
          visitsNeedingOutcomeCount:
            stored.outcome === null && !stored.visitSummary ? 1 : 0,
        },
      }),
      maxUsageCount: FOREVER,
    },
    {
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
                    logged: true,
                  },
                },
              };
            },
          }),
      maxUsageCount: FOREVER,
    },
  ];
}

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentsScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

describe('Appointments tab, logging a visit outcome (issue #18)', () => {
  it('criterion 1: the card of a visit today with nothing logged says "Log visit outcome" first, not "View in Journal"', async () => {
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );

    expect(await screen.findByText('Log visit outcome')).toBeOnTheScreen();
    expect(screen.queryByText('View in Journal')).not.toBeOnTheScreen();
    // The other two buttons stay.
    expect(screen.getByText('Prep notes')).toBeOnTheScreen();
    expect(screen.getByText('Edit')).toBeOnTheScreen();
  });

  it('criterion 1: a visit on a later day keeps "View in Journal"', async () => {
    await renderScreen(
      server({
        upcoming: [{ ...QA_OUTCOME, date: '2999-01-01' }],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );

    expect(await screen.findByText('View in Journal')).toBeOnTheScreen();
    expect(screen.queryByText('Log visit outcome')).not.toBeOnTheScreen();
  });

  it('issue #52: opening the outcome sheet after the Edit sheet does not warn about duplicate keys', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );

    // Both sheets count their opens from 1, so their keys must not collide in the same parent.
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(await screen.findByText('Log visit outcome'));

    expect(screen.getByText('Update visit summary')).toBeOnTheScreen();
    const duplicateKeyWarnings = errors.mock.calls.filter((call) =>
      String(call[0]).includes('two children with the same key'),
    );
    errors.mockRestore();
    expect(duplicateKeyWarnings).toEqual([]);
  });

  it('criterion 2: "Log visit outcome" opens the sheet with the locked details, Attended selected, the summary field and both buttons', async () => {
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );

    await fireEvent.press(await screen.findByText('Log visit outcome'));

    expect(screen.getByText('COMPLETED VISIT RECORD')).toBeOnTheScreen();
    expect(screen.getByText('Update visit summary')).toBeOnTheScreen();
    expect(screen.getByText('LOCKED APPOINTMENT DETAILS')).toBeOnTheScreen();
    expect(screen.getAllByText('In-person').length).toBeGreaterThan(1);
    expect(screen.getAllByText('QA outcome').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dr. Rivera').length).toBeGreaterThan(0);
    expect(screen.getByText('Occurred')).toBeOnTheScreen();
    expect(screen.getByText(/ · 9:30 AM$/)).toBeOnTheScreen();
    expect(screen.getByText('Original pre-visit prep notes')).toBeOnTheScreen();
    expect(screen.getByText('ATTENDANCE STATUS')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Visit outcome: Attended',
        selected: true,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Visit outcome: Cancelled',
        selected: false,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Visit outcome: Missed',
        selected: false,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('POST-VISIT SUMMARY & TAKEAWAYS'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save visit summary')).toBeOnTheScreen();
  });

  it('criterion 6: the visit-outcome sheet labels its attendance and summary fields, also when the visit was not held', async () => {
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    expect(screen.getByText('ATTENDANCE STATUS')).toBeOnTheScreen();
    expect(
      screen.getByText('POST-VISIT SUMMARY & TAKEAWAYS'),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Cancelled' }),
    );
    expect(screen.getByText('ATTENDANCE STATUS')).toBeOnTheScreen();
    expect(screen.getByText('REASON OR FOLLOW-UP PLAN')).toBeOnTheScreen();
  });

  it('criterion 4: choosing Cancelled or Missed changes the summary placeholder, and Attended brings it back', async () => {
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    const attendedPlaceholder =
      'Record test results, clinician guidance, medication or BiPAP adjustments, and next steps...';
    const notHeldPlaceholder =
      'Note why the visit did not occur and whether it needs to be rebooked...';
    expect(screen.getByPlaceholderText(attendedPlaceholder)).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Cancelled' }),
    );
    expect(screen.getByPlaceholderText(notHeldPlaceholder)).toBeOnTheScreen();
    expect(
      screen.queryByPlaceholderText(attendedPlaceholder),
    ).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Attended' }),
    );
    expect(screen.getByPlaceholderText(attendedPlaceholder)).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Missed' }),
    );
    expect(screen.getByPlaceholderText(notHeldPlaceholder)).toBeOnTheScreen();
  });

  it('criterion 6: "Edit visit log" opens filled in, and saving a changed summary shows it on the card', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      server({
        upcoming: [],
        stored: { outcome: 'ATTENDED', visitSummary: 'Liver enzymes normal.' },
        calls,
      }),
    );
    await fireEvent.press(await screen.findByText('Past appointments'));
    expect(screen.getByText('Liver enzymes normal.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Edit visit log'));
    expect(screen.getByDisplayValue('Liver enzymes normal.')).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Repeat the panel in March.',
    );
    await fireEvent.press(screen.getByText('Save visit summary'));

    await waitFor(() =>
      expect(screen.queryByText('Update visit summary')).not.toBeOnTheScreen(),
    );
    expect(calls).toEqual([
      {
        occurrenceId: 'p1',
        today: TODAY,
        outcome: 'ATTENDED',
        visitSummary: 'Repeat the panel in March.',
      },
    ]);
    expect(
      await screen.findByText('Repeat the panel in March.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Liver enzymes normal.')).not.toBeOnTheScreen();
  });

  it('criterion 6: "Cancel" instead of saving sends nothing and leaves the card unchanged', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      server({
        upcoming: [],
        stored: { outcome: 'ATTENDED', visitSummary: 'Liver enzymes normal.' },
        calls,
      }),
    );
    await fireEvent.press(await screen.findByText('Past appointments'));
    await fireEvent.press(screen.getByText('Edit visit log'));
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Something else entirely',
    );

    await fireEvent.press(screen.getByText('Cancel'));

    await waitFor(() =>
      expect(screen.queryByText('Update visit summary')).not.toBeOnTheScreen(),
    );
    expect(calls).toEqual([]);
    expect(screen.getByText('Liver enzymes normal.')).toBeOnTheScreen();
  });

  it('criterion 6: editing the summary of a visit that has no outcome keeps the outcome empty', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      server({
        upcoming: [],
        stored: { outcome: null, visitSummary: 'Only a note.' },
        calls,
      }),
    );
    await fireEvent.press(await screen.findByText('Past appointments'));
    await fireEvent.press(screen.getByText('Edit visit log'));
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'A longer note.',
    );

    await fireEvent.press(screen.getByText('Save visit summary'));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual(
      expect.objectContaining({
        outcome: null,
        visitSummary: 'A longer note.',
      }),
    );
  });

  it('criterion 5: a past visit with nothing logged says "Log outcome & summary", and Missed shows a Missed chip, drops "Needs outcome log" and reads "Edit visit log"', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      server({
        upcoming: [],
        stored: { outcome: null, visitSummary: null },
        calls,
      }),
    );
    await fireEvent.press(await screen.findByText('Past appointments'));
    expect(screen.getByText('Needs outcome log')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Log outcome & summary'));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Missed' }),
    );
    await fireEvent.press(screen.getByText('Save visit summary'));

    expect(await screen.findByText('Missed')).toBeOnTheScreen();
    expect(screen.queryByText('Needs outcome log')).not.toBeOnTheScreen();
    expect(screen.getByText('Edit visit log')).toBeOnTheScreen();
    expect(calls[0]).toEqual(
      expect.objectContaining({ outcome: 'MISSED', visitSummary: null }),
    );
  });

  it('criterion 13: a failed save keeps the sheet open with what was typed and says "Could not save this visit. Try again."', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      server({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls,
        fail: true,
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Swallow study booked',
    );

    await fireEvent.press(screen.getByText('Save visit summary'));

    expect(
      await screen.findByText('Could not save this visit. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update visit summary')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Swallow study booked')).toBeOnTheScreen();
  });
});
