import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { TextInput } from 'react-native';
import type { ReactNode } from 'react';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';

import {
  createAppointment,
  getUpcomingAppointments,
} from '../../localdb/appointments';
import { loadDevSeed } from '../../localdb/devSeed';
import { photoFiles } from '../../localdb/expoFiles';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { formatVisitDateTime } from '../../shared/utils/date';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { useProfile } from '../profile/hooks/useProfile';
import AppointmentsScreen from './AppointmentsScreen';
import { VISIT_SAVE_ERROR } from './hooks/appointmentHookTypes';
import { useAppointments } from './hooks/useAppointments';
import { useLogVisitOutcome } from './hooks/useLogVisitOutcome';
import { usePreviewAppointmentChange } from './hooks/usePreviewAppointmentChange';
import { useSaveAppointment } from './hooks/useSaveAppointment';
import { useSetAppointmentPrepNotes } from './hooks/useSetAppointmentPrepNotes';

// The local app's Appointments tab with the real screen, sheets, hooks and data layer over the
// Node SQLite; the native date picker and navigation are fake. No ApolloProvider and no
// SessionProvider are mounted, as in App.local.tsx.
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

// The native picker cannot run in Jest: this stand-in "picks" `mockPicked` when pressed.
let mockPicked = new Date();
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (props: { onValueChange: (e: unknown, d: Date) => void }) => (
      <Pressable onPress={() => props.onValueChange({}, mockPicked)}>
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

// 5 December 2026, a Saturday (TEST_NOW).
const TODAY = '2026-12-05';
const day = (offset: number) => addDays(TODAY, offset);
const localDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d, 12);
};

async function openDb(): Promise<LocalDb> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

async function seededDb(): Promise<LocalDb> {
  const db = await openDb();
  await loadDevSeed(db, TODAY);
  return db;
}

function wrapper({ children }: { children: ReactNode }) {
  return <LocalDbHarness>{children}</LocalDbHarness>;
}

async function renderScreen() {
  await render(
    <LocalDbHarness>
      <AppointmentsScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Add appointment');
}

async function openAdd() {
  await fireEvent.press(screen.getByText('Add appointment'));
  await screen.findByText('Save appointment');
}

const titleField = () => screen.getByPlaceholderText('Appointment title');
const saveButton = (label = 'Save appointment') =>
  screen.getByRole('button', { name: label });
const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;
const line = () => screen.getByTestId('start-line');

// Save stays disabled while the live line is awaited, so wait for it before pressing.
async function pressSave(label = 'Save appointment') {
  await waitFor(() => expect(isDisabled(saveButton(label))).toBe(false));
  await fireEvent.press(saveButton(label));
}

async function pickDate(iso: string) {
  mockPicked = localDate(iso);
  await fireEvent.press(screen.getByLabelText('Date'));
  await fireEvent.press(screen.getByText('Pick date'));
}

async function pickTime(hours: number) {
  mockPicked = new Date(2026, 0, 1, hours, 0);
  await fireEvent.press(screen.getByLabelText('Time'));
  await fireEvent.press(screen.getByText('Pick date'));
}

beforeEach(() => {
  resetLocalDataForTests();
  jest.clearAllMocks();
  mockPicked = new Date();
});
afterAll(restoreLocalClock);

describe('Local Appointments tab', () => {
  it('criterion 1: first launch shows both empty states and a way to add, with no error and no banner count', async () => {
    await openDb();
    await renderScreen();

    expect(
      screen.getByText('No upcoming appointments scheduled.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/needs? summary/)).toBeNull();
    expect(
      screen.queryByText('Something went wrong. Please try again.'),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: /Past appointments/ }),
    );
    expect(
      screen.getByText('No past appointments have been recorded.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/needs? summary/)).toBeNull();
  });

  it('criterion 2: a one-off filled in the Add sheet shows under Upcoming with its date, time, provider and place, and the sheet line named the same day', async () => {
    await openDb();
    await renderScreen();
    await openAdd();

    await fireEvent.changeText(titleField(), 'Neurology follow-up');
    await fireEvent.changeText(
      screen.getByPlaceholderText('Provider or care team'),
      'Dr. Rivera',
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText('Clinic or address'),
      'Stanford Clinic, Lane 4B',
    );
    await pickDate(day(3));
    await pickTime(14);
    await waitFor(() => expect(line()).toHaveTextContent(/Tue, Dec 8/));
    const preview = line().props.children;
    expect(JSON.stringify(preview)).toContain('Dec 8');
    await pressSave();

    expect(await screen.findByText('Neurology follow-up')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
    );
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('Stanford Clinic, Lane 4B')).toBeOnTheScreen();
    expect(
      screen.getByText(formatVisitDateTime(day(3), '14:00')),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText('No upcoming appointments scheduled.'),
    ).toBeNull();
  });

  it('criterion 3: a weekly series ending after 4 visits is one Upcoming line, and its Edit sheet counts the visits that remain', async () => {
    await openDb();
    await renderScreen();
    await openAdd();

    await fireEvent.changeText(titleField(), 'Physio');
    await pickDate(day(2));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Repeat Weekly' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Ends After' }));
    await fireEvent.changeText(
      screen.getByLabelText('Number of occurrences'),
      '4',
    );
    await pressSave();

    expect(await screen.findByText('Physio')).toBeOnTheScreen();
    expect(screen.getAllByText('Physio')).toHaveLength(1);
    expect(screen.getByText(/Weekly on Mon · 4 occurrences/)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /Upcoming/, selected: true }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Edit'));
    await screen.findByText('Save changes');
    expect(screen.getByLabelText('Number of occurrences').props.value).toBe(
      '4',
    );
  });

  it("#136 criterion 3: the keyboard's Next key moves from Title to Provider to Location to Notes, keeping what was typed", async () => {
    await openDb();
    await renderScreen();
    await openAdd();

    // Jest's TextInput stand-in shares one focus() mock; `this` names the field it was called on.
    const focus = (TextInput.prototype as unknown as { focus: jest.Mock })
      .focus;
    const placeholders = [
      'Appointment title',
      'Provider or care team',
      'Clinic or address',
      'Preparation notes, questions, or reminders...',
    ];
    await fireEvent.changeText(titleField(), '  Neuro check  ');
    for (let i = 0; i < placeholders.length - 1; i++) {
      const from = screen.getByPlaceholderText(placeholders[i]!);
      expect(from.props.returnKeyType).toBe('next');
      expect(from.props.submitBehavior).toBe('submit');
      focus.mockClear();
      await fireEvent(from, 'submitEditing');
      expect(focus).toHaveBeenCalledTimes(1);
      expect(
        (focus.mock.contexts[0] as { props: { placeholder?: string } }).props
          .placeholder,
      ).toBe(placeholders[i + 1]);
    }
    // Presentation only: nothing is trimmed or checked on the way, and the sheet stays open.
    expect(titleField().props.value).toBe('  Neuro check  ');
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
    // Notes is multi-line: its return key adds a new line, it does not move on.
    expect(
      screen.getByPlaceholderText(placeholders[3]!).props.returnKeyType,
    ).toBeUndefined();
  });

  it('criterion 10: two quick taps on Save save one appointment', async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'Double tap');
    await pickDate(day(3));
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    // The second tap lands on the sheet while it slides away, after the first save is done.
    const button = saveButton();
    await fireEvent.press(button);
    await fireEvent.press(button);

    await waitFor(() =>
      expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
    );
    expect(await screen.findAllByText('Double tap')).toHaveLength(1);
    const rows = await db.all('SELECT id FROM appointments');
    expect(rows).toHaveLength(1);
  });

  it("criterion 8: a series cannot be saved with a start date a year back: the sheet stays open with the rule's message and nothing is saved", async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'Too old');
    await fireEvent.press(screen.getByRole('button', { name: 'Repeat Daily' }));
    await pickDate(day(-400));

    expect(
      await screen.findByText(
        'The start date can be at most one year before today.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(await db.all('SELECT id FROM appointments')).toEqual([]);
  });
});

describe('Local Appointments tab (the dev seed)', () => {
  it('criterion 4: Past lists the visits newest first, and the banner count equals the "Needs outcome log" chips', async () => {
    await seededDb();
    await renderScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: /Past appointments/ }),
    );
    const chips = await screen.findAllByText('Needs outcome log');
    expect(chips.length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(
        chips.length === 1
          ? '1 visit needs summary'
          : `${chips.length} visits need summary`,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 5: logging Attended with a summary on a past visit moves it to logged and drops the banner count by one', async () => {
    await seededDb();
    await renderScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: /Past appointments/ }),
    );
    const before = (await screen.findAllByText('Needs outcome log')).length;

    await fireEvent.press(screen.getAllByText('Log outcome & summary')[0]!);
    await screen.findByText('Update visit summary');
    await fireEvent.changeText(
      screen.getByLabelText('Visit summary'),
      'Mask fit checked.',
    );
    await fireEvent.press(screen.getByText('Save visit summary'));

    await waitFor(() =>
      expect(screen.queryByText('Update visit summary')).not.toBeOnTheScreen(),
    );
    await waitFor(() =>
      expect(screen.queryAllByText('Needs outcome log')).toHaveLength(
        before - 1,
      ),
    );
    expect(screen.getByText('Mask fit checked.')).toBeOnTheScreen();
    if (before - 1 > 0) {
      expect(
        screen.getByText(
          before - 1 === 1
            ? '1 visit needs summary'
            : `${before - 1} visits need summary`,
        ),
      ).toBeOnTheScreen();
    } else {
      expect(screen.queryByText(/needs? summary/)).toBeNull();
    }
  });

  it('criterion 7: editing the series time says it, saves, and keeps the logged past visits', async () => {
    const db = await seededDb();
    await renderScreen();
    // Upcoming is soonest first: the Nutrition visit today, then the Friday Physical Therapy.
    await fireEvent.press((await screen.findAllByText('Edit'))[1]!);
    await screen.findByText('Save changes');
    expect(titleField().props.value).toBe('Physical Therapy');

    await pickTime(15);
    await waitFor(() => expect(line()).toHaveTextContent(/3:00 PM/));
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByText('Edit appointment')).not.toBeOnTheScreen(),
    );

    const pt = (await db.get<{ id: string; time_of_day: string }>(
      "SELECT id, time_of_day FROM appointments WHERE title = 'Physical Therapy'",
    ))!;
    expect(pt.time_of_day).toBe('15:00');
    const past = await db.all<{ time_of_day: string; outcome: string | null }>(
      `SELECT time_of_day, outcome FROM appointment_occurrences WHERE appointment_id = ? AND date < '${TODAY}'`,
      [pt.id],
    );
    expect(past.length).toBeGreaterThanOrEqual(4);
    expect(past.every((v) => v.time_of_day === '14:00')).toBe(true);
    expect(past.every((v) => v.outcome === 'attended')).toBe(true);
  });

  it('"Update ALSFRS-R" in a logged past visit\'s follow-up opens the ALSFRS-R sheet without Apollo', async () => {
    await seededDb();
    await renderScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: /Past appointments/ }),
    );
    // From the care plan follow-up of a logged visit.
    const links = await screen.findAllByRole('button', {
      name: 'Update ALSFRS-R',
    });
    await fireEvent.press(links[0]!);
    expect(
      await screen.findByText('ALSFRS-R POST-VISIT CHECK-IN'),
    ).toBeOnTheScreen();
  });

  it('"Update ALSFRS-R" in the outcome sheet saves the visit, then opens the ALSFRS-R sheet without Apollo', async () => {
    await seededDb();
    await renderScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: /Past appointments/ }),
    );
    await fireEvent.press(
      (await screen.findAllByText('Log outcome & summary'))[0]!,
    );
    await screen.findByText('Update visit summary');

    // The sheet's own button comes after the follow-up links of the cards behind it.
    await fireEvent.press(
      screen.getAllByRole('button', { name: 'Update ALSFRS-R' }).at(-1)!,
    );

    await waitFor(() =>
      expect(screen.queryByText('Update visit summary')).not.toBeOnTheScreen(),
    );
    expect(
      await screen.findByText('ALSFRS-R POST-VISIT CHECK-IN'),
    ).toBeOnTheScreen();
  });
});

describe('Local appointment hooks', () => {
  it("criterion 9: after an appointment on a later day, Profile's upcoming visits hold it", async () => {
    const db = await openDb();
    await createPatientProfile(db, photoFiles, { name: 'Alex Rivera' });
    await createAppointment(db, {
      title: 'Neurology follow-up',
      notes: null,
      scheduleFrom: day(4),
      timeOfDay: '10:00',
      providerName: 'Dr. Rivera',
      location: 'Clinic',
      modality: 'IN_PERSON',
      repeat: null,
    });

    const { result } = await renderHook(() => useProfile(false), { wrapper });

    await waitFor(() =>
      expect(result.current.data?.upcomingAppointments).toHaveLength(1),
    );
    expect(result.current.data?.upcomingAppointments[0]).toMatchObject({
      date: day(4),
      appointment: { title: 'Neurology follow-up' },
    });
  });

  it('useAppointments reads the lists and the count, and follows a write', async () => {
    await openDb();
    const { result } = await renderHook(
      () => ({
        list: useAppointments(false),
        save: useSaveAppointment(TODAY),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.loading).toBe(false));
    expect(result.current.list).toMatchObject({
      today: TODAY,
      upcoming: [],
      past: [],
      needsOutcomeCount: 0,
    });

    await act(async () => {
      await result.current.save.save({
        title: 'Past one',
        notes: null,
        scheduleFrom: day(-2),
        timeOfDay: '10:00',
        providerName: 'Dr. Rivera',
        location: 'Clinic',
        modality: 'IN_PERSON',
        repeat: null,
      });
    });

    await waitFor(() => expect(result.current.list.past).toHaveLength(1));
    expect(result.current.list.needsOutcomeCount).toBe(1);
  });

  it('useAppointments holds its reads back while skipped', async () => {
    await seededDb();
    const { result } = await renderHook(() => useAppointments(true), {
      wrapper,
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.upcoming).toEqual([]);
    expect(result.current.past).toEqual([]);
  });

  it('criterion 10: useSaveAppointment called twice at once shares one write', async () => {
    const db = await openDb();
    const { result } = await renderHook(() => useSaveAppointment(TODAY), {
      wrapper,
    });
    await waitFor(() => expect(result.current.saving).toBe(false));
    const form = {
      title: 'Twice',
      notes: null,
      scheduleFrom: day(3),
      timeOfDay: '10:00',
      providerName: 'Dr. Rivera',
      location: 'Clinic',
      modality: 'IN_PERSON' as const,
      repeat: null,
    };

    await act(async () => {
      await Promise.all([result.current.save(form), result.current.save(form)]);
    });

    expect(await db.all('SELECT id FROM appointments')).toHaveLength(1);
  });

  it("useSaveAppointment throws the rule's message when the data layer refuses", async () => {
    await openDb();
    const { result } = await renderHook(() => useSaveAppointment(TODAY), {
      wrapper,
    });
    await waitFor(() => expect(result.current.saving).toBe(false));

    await expect(
      result.current.save({
        title: 'Old series',
        notes: null,
        scheduleFrom: day(-400),
        timeOfDay: '10:00',
        providerName: 'Dr. Rivera',
        location: 'Clinic',
        modality: 'IN_PERSON',
        repeat: { frequency: 'DAILY', interval: 1 },
      }),
    ).rejects.toThrow('The start date can be at most one year before today.');
  });

  it('useLogVisitOutcome and useSetAppointmentPrepNotes resolve true on a save and false on a failure', async () => {
    const db = await seededDb();
    const visit = (await db.get<{ id: string }>(
      `SELECT id FROM appointment_occurrences WHERE date < '${TODAY}' AND outcome IS NULL AND visit_summary IS NULL`,
    ))!;
    const future = (await db.get<{ id: string }>(
      `SELECT id FROM appointment_occurrences WHERE date > '${TODAY}'`,
    ))!;
    const { result } = await renderHook(
      () => ({
        log: useLogVisitOutcome(),
        notes: useSetAppointmentPrepNotes(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.log.saving).toBe(false));

    let ok = false;
    await act(async () => {
      ok = await result.current.log.logVisitOutcome(
        { occurrenceId: visit.id, outcome: 'ATTENDED', visitSummary: 'Done' },
        'appointments',
      );
    });
    expect(ok).toBe(true);
    await act(async () => {
      ok = await result.current.log.logVisitOutcome(
        { occurrenceId: future.id, outcome: 'ATTENDED', visitSummary: null },
        'appointments',
      );
    });
    expect(ok).toBe(false);

    await act(async () => {
      ok = await result.current.notes.setPrepNotes(future.id, 'Bring list');
    });
    expect(ok).toBe(true);
    await act(async () => {
      ok = await result.current.notes.setPrepNotes('not-an-id', 'x');
    });
    expect(ok).toBe(false);
    expect(VISIT_SAVE_ERROR).toBe('Could not save this visit. Try again.');
    const stored = await db.get<{ prep_notes: string; outcome: string | null }>(
      'SELECT prep_notes, outcome FROM appointment_occurrences WHERE id = ?',
      [future.id],
    );
    expect(stored).toEqual({ prep_notes: 'Bring list', outcome: null });
  });

  it('usePreviewAppointmentChange answers after typing pauses, errors on a refusal and flags a gone appointment', async () => {
    await openDb();
    const form = {
      title: 'Preview me',
      notes: null,
      scheduleFrom: day(3),
      timeOfDay: '10:00',
      providerName: 'Dr. Rivera',
      location: 'Clinic',
      modality: 'IN_PERSON' as const,
      repeat: null,
    };
    const { result, rerender } = await renderHook(
      (props: { input: typeof form | null; id?: string }) =>
        usePreviewAppointmentChange(props.input, TODAY, false, props.id),
      { wrapper, initialProps: { input: form as typeof form | null } },
    );

    await waitFor(() => expect(result.current.preview).toBeDefined(), {
      timeout: 2000,
    });
    expect(result.current.preview).toMatchObject({
      firstChangedDate: day(3),
    });
    expect(result.current.pending).toBe(false);
    expect(result.current.gone).toBe(false);

    await rerender({
      input: {
        ...form,
        scheduleFrom: day(-400),
        repeat: { frequency: 'DAILY', interval: 1 },
      } as never,
    });
    await waitFor(() => expect(result.current.error).toBeDefined(), {
      timeout: 2000,
    });
    expect(result.current.error?.message).toBe(
      'The start date can be at most one year before today.',
    );
    expect(result.current.pending).toBe(false);

    await rerender({
      input: form,
      id: '11111111-1111-4111-8111-111111111111',
    });
    await waitFor(() => expect(result.current.gone).toBe(true), {
      timeout: 2000,
    });
  });

  it('the upcoming read names a series once whatever its length', async () => {
    const db = await seededDb();
    const titles = (await getUpcomingAppointments(db)).map(
      (v) => v.appointment.title,
    );
    expect(new Set(titles).size).toBe(titles.length);
  });
});
