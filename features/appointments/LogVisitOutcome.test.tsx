import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import { toISODateString } from '../../shared/utils/date';
import AppointmentsScreen from './AppointmentsScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as appointmentData from '../../localdb/appointments';

// The Appointments tab: logging a visit's outcome from its card. The screen is real, the
// navigation and what the data layer holds are fake.
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const TODAY = toISODateString(new Date());

type Outcome = 'ATTENDED' | 'CANCELLED' | 'MISSED' | null;

const QA_OUTCOME = {
  id: 'v1',
  date: TODAY,
  timeOfDay: '09:30',
  providerName: 'Dr. Rivera',
  location: 'City Clinic, Room 4',
  modality: 'IN_PERSON',
  prepNotes: null,
  logged: false,
  appointment: {
    id: 'a1',
    title: 'QA outcome',
    notes: 'Bring the swallow log',
    repeat: null,
  },
};

// What the phone holds for the past Lab Work visit: edited by the mutation below.
type Stored = { outcome: Outcome; visitSummary: string | null };

function pastVisit(stored: Stored) {
  return {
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
      id: 'a3',
      title: 'Lab Work',
      notes: null,
      repeat: null,
    },
  };
}

type Saved = {
  occurrenceId: string;
  outcome: Outcome;
  visitSummary: string | null;
};

// Stands in for the three reads and the save, which records each call in `calls` and, unless
// `fail`, stores what it was sent.
function phone(options: {
  upcoming: unknown[];
  stored: Stored;
  calls: Saved[];
  fail?: boolean;
}) {
  const { upcoming, stored, calls, fail } = options;
  return () => {
    fake(appointmentData, 'getUpcomingAppointments', async () => upcoming);
    fake(appointmentData, 'getPastAppointmentOccurrences', async () => [
      pastVisit(stored),
    ]);
    fake(appointmentData, 'getVisitsNeedingOutcomeCount', async () =>
      stored.outcome === null && !stored.visitSummary ? 1 : 0,
    );
    fake(
      appointmentData,
      'logAppointmentOutcome',
      async (
        _db,
        occurrenceId: string,
        outcome: Outcome,
        visitSummary: string | null,
      ) => {
        if (fail) throw new Error('Unavailable');
        calls.push({ occurrenceId, outcome, visitSummary });
        stored.outcome = outcome;
        stored.visitSummary = visitSummary;
      },
    );
  };
}

function renderScreen(install: () => void) {
  install();
  return render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
}

afterEach(() => jest.restoreAllMocks());

describe('Appointments tab, logging a visit outcome (issue #18)', () => {
  it('criterion 1: the card of a visit today with nothing logged says "Log visit outcome" first, not "View in Journal"', async () => {
    await renderScreen(
      phone({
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
      phone({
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
      phone({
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
      phone({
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
    expect(screen.getByText('POST-VISIT SUMMARY & NOTES')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save visit summary')).toBeOnTheScreen();
  });

  it('criterion 6: the visit-outcome sheet labels its attendance and summary fields, also when the visit was not held', async () => {
    await renderScreen(
      phone({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    expect(screen.getByText('ATTENDANCE STATUS')).toBeOnTheScreen();
    expect(screen.getByText('POST-VISIT SUMMARY & NOTES')).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Visit outcome: Cancelled' }),
    );
    expect(screen.getByText('ATTENDANCE STATUS')).toBeOnTheScreen();
    expect(screen.getByText('REASON OR FOLLOW-UP PLAN')).toBeOnTheScreen();
  });

  it('criterion 4: choosing Cancelled or Missed changes the summary placeholder, and Attended brings it back', async () => {
    await renderScreen(
      phone({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    const attendedPlaceholder =
      'Notes: what I want to remember from this visit...';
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
      phone({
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
      phone({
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
      phone({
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
      phone({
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
      // The sheet hands over an empty box; the data layer stores none.
      expect.objectContaining({ outcome: 'MISSED', visitSummary: '' }),
    );
  });

  it('criterion 13: a failed save keeps the sheet open with what was typed and says "Could not save this visit. Try again."', async () => {
    const calls: Saved[] = [];
    await renderScreen(
      phone({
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
    expect(screen.getByTestId('sheet-header')).toBeOnTheScreen();
    expect(screen.getByText('Save visit summary')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Swallow study booked')).toBeOnTheScreen();
  });

  it("criterion 4 (#51): a failed save shows its message in the title's place, keeps the form and what was typed, and typing clears it", async () => {
    await renderScreen(
      phone({
        upcoming: [QA_OUTCOME],
        stored: { outcome: null, visitSummary: null },
        calls: [],
        fail: true,
      }),
    );
    await fireEvent.press(await screen.findByText('Log visit outcome'));
    const field = () => screen.getByLabelText('Visit summary');
    await fireEvent.changeText(field(), 'Swallow study booked');
    await fireEvent.press(screen.getByText('Save visit summary'));
    const header = () => within(screen.getByTestId('sheet-header'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save this visit. Try again.',
    );
    expect(header().getByRole('alert')).toBeOnTheScreen();
    expect(header().queryByText('Update visit summary')).not.toBeOnTheScreen();
    expect(field().props.value).toBe('Swallow study booked');

    await fireEvent.changeText(field(), 'Swallow study booked for May');
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(header().getByText('Update visit summary')).toBeOnTheScreen();
  });
});
