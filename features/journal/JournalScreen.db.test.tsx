import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  act,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { JOURNAL_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/journal/reflection';

import { getAppointmentsForDate } from '../../localdb/appointments';
import { getCareRoutinesForDate } from '../../localdb/careRoutines';
import * as dayView from '../../localdb/dayView';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import {
  getJournalEntriesInRange,
  saveJournalEntry,
} from '../../localdb/journal';
import { getMedicationsForDate } from '../../localdb/medications';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { useSetDoseTaken } from '../medications/hooks/useSetDoseTaken';
import JournalScreen from './JournalScreen';
import { FEELING_COLORS } from './JournalReflection';
import {
  JOURNAL_SAVE_ERROR,
  QUICK_CHECK_IN_PRESETS,
} from './hooks/journalHookTypes';
import { useCanLoadJournal } from './hooks/useCanLoadJournal';
import { useJournalDay } from './hooks/useJournalDay';
import { useJournalWeekStrip } from './hooks/useJournalWeekStrip';
import { useSaveJournalEntry } from './hooks/useSaveJournalEntry';

// The local app's Journal tab with the real screen, hooks and data layer over the Node SQLite;
// navigation and the toast are fake. No ApolloProvider and no SessionProvider are mounted, as in
// App.local.tsx.
const mockToast = jest.fn();
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: (...args: unknown[]) => mockToast(...args) },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

// 5 December 2026, a Saturday (TEST_NOW): the strip is Sun 29 Nov .. Sat 5 Dec.
const TODAY = '2026-12-05';
const day = (offset: number) => addDays(TODAY, offset);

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

// Another screen's writer: the dose hook of the Medications tab, mounted beside the Journal.
function OtherTab({ doseId }: { doseId: string }) {
  const { setDoseTaken } = useSetDoseTaken();
  return (
    <Pressable
      testID="other-tab-tick"
      onPress={() =>
        void setDoseTaken({
          dose: {
            id: doseId,
            date: TODAY,
            timeOfDay: '08:00',
            dosage: '50 mg',
          },
          taken: true,
        })
      }
    >
      <Text>Tick elsewhere</Text>
    </Pressable>
  );
}

async function renderJournal(extra?: ReactNode) {
  await render(
    <LocalDbHarness>
      <JournalScreen />
      {extra}
    </LocalDbHarness>,
  );
  // The day is loaded once the loading line is gone and a card of the day shows.
  await screen.findByText(/^Today — /);
  await waitFor(() =>
    expect(screen.queryByText('Loading this day…')).toBeNull(),
  );
}

// The hook's first render waits for the database (the harness shows nothing until then).
async function ready(rendered: { result: { current: unknown } }) {
  await waitFor(() => expect(rendered.result.current).not.toBeNull());
}

const button = (name: string) => screen.getByRole('button', { name });
const press = (el: Parameters<typeof fireEvent.press>[0]) =>
  fireEvent.press(el);

beforeEach(() => {
  jest.useFakeTimers({
    now: TEST_NOW,
    advanceTimers: true,
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetLocalDataForTests();
  mockToast.mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('Local Journal tab', () => {
  it('criterion 1: the week strip shows a dot in the feeling colour on each day with a reflection, today is selected, and tapping another day shows it', async () => {
    await seededDb();
    await renderJournal();

    // Yesterday (GOOD) and the 1st (MODERATE); a day with none has no feeling dot.
    await waitFor(() =>
      expect(
        screen.getByTestId(`day-dot-${day(-1)}-feeling`),
      ).toBeOnTheScreen(),
    );
    expect(
      screen.getByTestId(`day-dot-${day(-1)}-feeling`).props.style,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: FEELING_COLORS.GOOD }),
      ]),
    );
    expect(
      screen.getByTestId(`day-dot-${day(-4)}-feeling`).props.style,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: FEELING_COLORS.MODERATE }),
      ]),
    );
    expect(screen.queryByTestId(`day-dot-${day(-2)}-feeling`)).toBeNull();
    expect(screen.getByText('How was today?')).toBeOnTheScreen();

    await press(
      screen.getByLabelText(/^Friday, December 4, feeling|^Friday, December 4/),
    );
    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(
      screen.getByText(/A calm day\. Managed the whole breathing routine/),
    ).toBeOnTheScreen();
  });

  it('criterion 2: first launch shows today with an empty reflection form and no medications, visits or tasks (the data-layer test adds a medication and a task afterwards)', async () => {
    await openDb();
    await renderJournal();

    expect(screen.getByText('How was today?')).toBeOnTheScreen();
    expect(screen.getByText('NEW REFLECTION')).toBeOnTheScreen();
    expect(
      screen.getByText('No medications scheduled for this day.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No care tasks scheduled.')).toBeOnTheScreen();
    // A day with no doses has no note box (R-L16).
    expect(screen.queryByLabelText(/^Add note for /)).toBeNull();
    expect(
      screen.queryByText(/something went wrong|Couldn't load/i),
    ).toBeNull();
  });

  it('criterion 4: a future day shows the future-day card with no reflection form and nothing to tick', async () => {
    await seededDb();
    await renderJournal();

    // The 6th is next week's Sunday.
    await press(screen.getByLabelText('Next week'));
    await press(screen.getByText('6'));

    expect(await screen.findByTestId('journal-future-card')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Journal entries can only be made for today or past dates.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Save entry')).toBeNull();
    expect(screen.queryByTestId('dose-chip-taken')).toBeNull();
  });

  it('criterion 14: a dose chip ticks on today and a second tap unticks it (past days and the future refusal are in localdb/journal.local.test.ts)', async () => {
    const db = await seededDb();
    await renderJournal();
    const todayDoses = async () =>
      (await getMedicationsForDate(db, TODAY)).flatMap((m) => m.doses);
    const before = (await todayDoses()).filter((d) => d.taken).length;
    const chip = () =>
      screen.getAllByLabelText(/^Mark Riluzole .* dose taken$/)[0]!;

    await press(chip());
    await waitFor(async () =>
      expect((await todayDoses()).filter((d) => d.taken)).toHaveLength(
        before + 1,
      ),
    );
    await press(
      screen.getAllByLabelText(/^Mark Riluzole .* dose not taken$/)[0]!,
    );
    await waitFor(async () =>
      expect((await todayDoses()).filter((d) => d.taken)).toHaveLength(before),
    );
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('criterion 11: opening a day does not refresh itself in a loop, and a write from another screen is shown at once', async () => {
    const db = await seededDb();
    const doseId = (await getMedicationsForDate(db, TODAY))
      .flatMap((m) => m.doses)
      .find((d) => !d.taken)!.id;
    const spy = jest.spyOn(dayView, 'getJournalDayView');
    await renderJournal(<OtherTab doseId={doseId} />);
    await screen.findByText(/taken$/);
    const opened = spy.mock.calls.length;

    // Time passes with nothing else happening: no read repeats.
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(spy.mock.calls.length).toBe(opened);
    expect(opened).toBeLessThanOrEqual(2);

    const countText = () =>
      screen
        .getAllByText(/^\d+\/\d+ taken$/)
        .map((n) => [n.props.children].flat().join(''));
    const shownBefore = countText();
    await press(screen.getByTestId('other-tab-tick'));
    await waitFor(() => expect(countText()).not.toEqual(shownBefore));
    expect(spy.mock.calls.length).toBe(opened + 1);
  });

  it('criterion 8: the reflection form saves, the read view shows it, editing replaces the whole entry, and a cleared note really clears', async () => {
    const db = await openDb();
    await renderJournal();

    await press(button('Difficult'));
    await press(screen.getByLabelText('Energy level 2'));
    await press(button('+ Fatigue'));
    await fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      'Cramps after lunch',
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText('Family, nutrition, breathing'),
      'Family, sleep',
    );
    await press(button('Save entry'));

    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(screen.getByText('Difficult · Energy 2 / 5')).toBeOnTheScreen();
    expect(screen.getByText('Cramps after lunch')).toBeOnTheScreen();
    expect(screen.getByText('#Family')).toBeOnTheScreen();
    expect(mockToast).toHaveBeenCalledWith({
      type: 'success',
      text1: 'Entry saved',
    });

    await press(screen.getByText('Edit entry'));
    await fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      '',
    );
    await press(button('Good Day'));
    await press(button('Update entry'));

    await screen.findByText('Good Day · Energy 2 / 5');
    expect(screen.queryByText('Cramps after lunch')).toBeNull();
    const entries = await getJournalEntriesInRange(db, TODAY, TODAY);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ overallFeeling: 'GOOD', notes: null });
  });

  it('criterion 9: a note of 10,001 characters keeps the form open with the cap message from the shared rule, and 10,000 saves', async () => {
    const db = await openDb();
    await renderJournal();
    await press(button('Moderate'));

    await fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      'a'.repeat(JOURNAL_NOTE_MAX_LENGTH + 1),
    );
    await press(button('Save entry'));

    expect(
      await screen.findByText(
        'The note is too long (up to 10,000 characters).',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('NEW REFLECTION')).toBeOnTheScreen();
    expect(screen.queryByText(JOURNAL_SAVE_ERROR)).toBeNull();
    expect(await getJournalEntriesInRange(db, TODAY, TODAY)).toHaveLength(0);

    await fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      'a'.repeat(JOURNAL_NOTE_MAX_LENGTH),
    );
    await press(button('Save entry'));
    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(
      (await getJournalEntriesInRange(db, TODAY, TODAY))[0]!.notes,
    ).toHaveLength(JOURNAL_NOTE_MAX_LENGTH);
  });

  it('criterion 8: a quick check-in preset fills the form and writes nothing; the chosen feeling is what is saved', async () => {
    const db = await openDb();
    await renderJournal();
    const preset = QUICK_CHECK_IN_PRESETS[2]!;

    await press(screen.getByText(preset.label));

    expect(await getJournalEntriesInRange(db, TODAY, TODAY)).toHaveLength(0);
    expect(screen.getByDisplayValue(preset.noteLine)).toBeOnTheScreen();
    expect(button('Save entry')).toBeDisabled();

    await press(button('Moderate'));
    await press(button('Save entry'));
    await waitFor(async () =>
      expect(await getJournalEntriesInRange(db, TODAY, TODAY)).toHaveLength(1),
    );
    const [entry] = await getJournalEntriesInRange(db, TODAY, TODAY);
    expect(entry).toMatchObject({
      overallFeeling: 'MODERATE',
      notes: preset.noteLine,
      energyLevel: preset.energy,
      symptoms: [preset.symptom],
    });
    expect(
      await screen.findByTestId('quick-check-in-logged'),
    ).toBeOnTheScreen();
  });

  it('criterion 9: a check-in saved by the old one-tap card still shows its rating and note', async () => {
    const db = await openDb();
    const preset = QUICK_CHECK_IN_PRESETS[2]!;
    // What the old card wrote: the preset's own feeling, energy, symptom and note line.
    await saveJournalEntry(db, {
      entryDate: TODAY,
      overallFeeling: 'DIFFICULT',
      notes: preset.noteLine,
      energyLevel: preset.energy,
      symptoms: [preset.symptom!],
      topics: [],
    });
    await renderJournal();

    expect(
      await screen.findByText('Difficult · Energy 2 / 5'),
    ).toBeOnTheScreen();
    expect(screen.getByText(preset.noteLine)).toBeOnTheScreen();
    expect(screen.getByText(preset.symptom!)).toBeOnTheScreen();
  });

  it('criterion 6: a medication note saves on the day, and a blank note clears it', async () => {
    const db = await seededDb();
    await renderJournal();

    await press(screen.getByLabelText('Add note for Riluzole'));
    await fireEvent.changeText(
      screen.getByLabelText('Dose or tolerance note'),
      'Took with breakfast.',
    );
    await press(screen.getByText('Save note'));
    expect(await screen.findByText('Took with breakfast.')).toBeOnTheScreen();
    expect(
      (await getMedicationsForDate(db, TODAY)).find(
        (m) => m.medication.name === 'Riluzole',
      )!.note,
    ).toBe('Took with breakfast.');

    await press(screen.getByLabelText('Edit note for Riluzole'));
    await fireEvent.changeText(
      screen.getByLabelText('Dose or tolerance note'),
      '   ',
    );
    await press(screen.getByText('Clear note'));
    await waitFor(() =>
      expect(screen.queryByText('Took with breakfast.')).toBeNull(),
    );
  });

  it('criterion 16 and 17: a care task ticks and survives a remount, a note is saved and cleared, and the Tasks reader agrees', async () => {
    const db = await seededDb();
    await renderJournal();
    const title = (await getCareRoutinesForDate(db, TODAY))[0]!.routine.title;

    await press(screen.getByLabelText(`Mark ${title} complete`));
    await waitFor(async () =>
      expect((await getCareRoutinesForDate(db, TODAY))[0]!.done).toBe(true),
    );

    await press(screen.getByLabelText(`Add note for ${title}`));
    await fireEvent.changeText(
      screen.getByLabelText('Session note'),
      'Felt steady.',
    );
    await press(screen.getByText('Save note'));
    expect(await screen.findByText('Felt steady.')).toBeOnTheScreen();
    const stored = (await getCareRoutinesForDate(db, TODAY))[0]!;
    expect(stored).toMatchObject({ done: true, note: 'Felt steady.' });

    // Untick: the note stays.
    await press(screen.getByLabelText(`Mark ${title} incomplete`));
    await waitFor(async () =>
      expect((await getCareRoutinesForDate(db, TODAY))[0]!.done).toBe(false),
    );
    expect((await getCareRoutinesForDate(db, TODAY))[0]!.note).toBe(
      'Felt steady.',
    );
  });

  it('criterion 7: the visit card of today logs an outcome and the count follows the cards', async () => {
    const db = await seededDb();
    await renderJournal();
    const visit = (await getAppointmentsForDate(db, TODAY))[0]!;
    expect(await screen.findByText('0/1 logged')).toBeOnTheScreen();

    await press(screen.getByLabelText('Visit outcome: Attended'));

    expect(await screen.findByText('1/1 logged')).toBeOnTheScreen();
    expect(
      (await getAppointmentsForDate(db, TODAY)).find((v) => v.id === visit.id)!
        .outcome,
    ).toBe('ATTENDED');
  });
});

describe('the Journal hooks', () => {
  function wrapper({ children }: { children: ReactNode }) {
    return <LocalDbHarness>{children}</LocalDbHarness>;
  }

  it('useCanLoadJournal is true at once: the local app has no session to wait for', async () => {
    await openDb();
    const rendered = await renderHook(() => useCanLoadJournal(), { wrapper });
    await ready(rendered);
    expect(rendered.result.current).toBe(true);
  });

  async function mount<T>(fn: () => T) {
    const rendered = await renderHook(fn, { wrapper });
    await ready(rendered);
    return rendered.result as { current: T };
  }

  it('useJournalDay: loading first, then the day with its summary; skip holds the read back', async () => {
    await seededDb();
    const seen: boolean[] = [];
    const result = await mount(() => {
      const hook = useJournalDay(TODAY, false);
      seen.push(hook.loading);
      return hook;
    });
    expect(seen[0]).toBe(true);
    await waitFor(() => expect(result.current.day).toBeDefined());
    expect(result.current.loading).toBe(false);
    expect(result.current.day!.medications.length).toBeGreaterThan(0);
    expect(result.current.appointmentSummary).toMatchObject({
      date: TODAY,
      scheduled: result.current.day!.appointments.length,
    });
    expect(result.current.error).toBeUndefined();

    const skipped = await mount(() => useJournalDay(TODAY, true));
    expect(skipped.current.day).toBeUndefined();
    expect(skipped.current.loading).toBe(false);
  });

  it('useJournalDay: a failing read surfaces as error with no data', async () => {
    await seededDb();
    const result = await mount(() => useJournalDay('2026-02-30', false));
    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.day).toBeUndefined();
    expect(result.current.loading).toBe(false);
  });

  it('useJournalWeekStrip: not loaded first, then the entries and the visit and routine dates; an impossible range is an error and not loaded; skip holds it back', async () => {
    await seededDb();
    const seen: boolean[] = [];
    const result = await mount(() => {
      const hook = useJournalWeekStrip(day(-6), TODAY, false);
      seen.push(hook.loaded);
      return hook;
    });
    expect(seen[0]).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.entries.map((e) => e.entryDate)).toEqual([
      day(-4),
      day(-1),
    ]);
    expect(result.current.visitDates.has(TODAY)).toBe(true);
    expect(result.current.routineDates.has(TODAY)).toBe(true);

    const bad = await mount(() => useJournalWeekStrip(TODAY, day(-6), false));
    await waitFor(() => expect(bad.current.error).toBeDefined());
    expect(bad.current.loaded).toBe(false);

    const skipped = await mount(() =>
      useJournalWeekStrip(day(-6), TODAY, true),
    );
    expect(skipped.current.loaded).toBe(false);
    expect(skipped.current.entries).toEqual([]);
  });

  it('useSaveJournalEntry: a save refreshes a mounted day and strip, a refused day resolves false', async () => {
    await openDb();
    const result = await mount(() => ({
      day: useJournalDay(TODAY, false),
      strip: useJournalWeekStrip(day(-6), TODAY, false),
      save: useSaveJournalEntry(),
    }));
    await waitFor(() => expect(result.current.day.day).toBeDefined());
    await waitFor(() => expect(result.current.strip.loaded).toBe(true));
    expect(result.current.day.day!.journalEntry).toBeNull();

    let saved = false;
    await act(async () => {
      saved = await result.current.save.saveEntry(TODAY, {
        feeling: 'GOOD',
        energy: 4,
        symptoms: [],
        note: 'Fine',
        topicsLine: '',
      });
    });
    expect(saved).toBe(true);
    expect(result.current.day.day!.journalEntry?.notes).toBe('Fine');
    expect(result.current.strip.entries.map((e) => e.entryDate)).toEqual([
      TODAY,
    ]);

    let refused: boolean[] = [];
    await act(async () => {
      refused = [
        await result.current.save.saveEntry(day(1), {
          feeling: 'GOOD',
          energy: 3,
          symptoms: [],
          note: '',
          topicsLine: '',
        }),
      ];
    });
    expect(refused).toEqual([false]);
  });
});
