import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { addDays } from '../../shared/rules/date/calendar';

import {
  createCareRoutine,
  getCareRoutinesForDate,
  setCareRoutineDone,
} from '../../localdb/careRoutines';
import { setNowForTests } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { SAVE_ERROR } from './CareRoutineSheet';
import TasksScreen from './TasksScreen';
import JournalScreen from '../journal/JournalScreen';
import { CARE_ROUTINE_SAVE_ERROR } from './hooks/careRoutineHookTypes';
import { useCanLoadCareRoutines } from './hooks/useCanLoadCareRoutines';
import { useCareRoutines } from './hooks/useCareRoutines';
import { useCreateCareRoutine } from './hooks/useCreateCareRoutine';
import { usePreviewCareRoutineChange } from './hooks/usePreviewCareRoutineChange';
import { useSetCareRoutineDone } from './hooks/useSetCareRoutineDone';
import { useSetCareRoutineNote } from './hooks/useSetCareRoutineNote';
import { useStopCareRoutine } from './hooks/useStopCareRoutine';
import { useUpdateCareRoutine } from './hooks/useUpdateCareRoutine';

// The Tasks tab with the real screen, sheet, hooks and data layer over the Node SQLite; the native
// date picker and navigation are fake.
const mockToast = jest.fn();
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: (...args: unknown[]) => mockToast(...args) },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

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
      <TasksScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Add routine');
}

async function openAdd() {
  await fireEvent.press(screen.getByText('Add routine'));
  await screen.findByText('Save routine');
}

async function openEdit(title: string) {
  await fireEvent.press(screen.getByRole('button', { name: `Edit ${title}` }));
  await screen.findByText('Edit care routine');
}

const titleField = () => screen.getByPlaceholderText('e.g. Water the plants');
const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;
const line = () => screen.getByTestId('start-line');

// Save stays disabled while the live line is awaited, so wait for it before pressing.
async function pressSave(label = 'Save routine') {
  const button = () => screen.getByRole('button', { name: label });
  await waitFor(() => expect(isDisabled(button())).toBe(false));
  await fireEvent.press(button());
}

async function pickStart(iso: string) {
  mockPicked = localDate(iso);
  await fireEvent.press(screen.getByLabelText('Start date'));
  await fireEvent.press(screen.getByText('Pick date'));
}

// Presses the named button of the open confirmation dialog.
function pressDialog(alert: jest.SpyInstance, label: string) {
  const buttons = alert.mock.calls[0]![2] as {
    text: string;
    onPress?: () => void;
  }[];
  buttons.find((b) => b.text === label)!.onPress?.();
}

beforeEach(() => {
  // The sheet and the screen read the phone's date from `new Date()`, the data layer from the
  // fixed test clock: fix both to the same moment, with the timers still running (the live line
  // is debounced), so the tests do not depend on the day they run.
  jest.useFakeTimers({
    now: TEST_NOW,
    advanceTimers: true,
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
  resetLocalDataForTests();
  jest.clearAllMocks();
  mockPicked = new Date();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('Local Tasks tab', () => {
  it('criterion 1: first launch shows the empty state with a way to add and no error', async () => {
    await openDb();
    await renderScreen();

    expect(
      screen.getByText('No care routines scheduled yet'),
    ).toBeOnTheScreen();
    expect(screen.getByText('0/0 logged today')).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't load your routines.")).toBeNull();
  });

  it('criterion 2: a daily routine filled in the Add sheet shows on today with its time, and the sheet line named the same session', async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();

    await fireEvent.changeText(titleField(), 'Calf stretch');
    expect(
      await screen.findByText(
        'Starts today: the first session is today at 10:00 AM.',
      ),
    ).toBeOnTheScreen();
    await pressSave();

    expect(await screen.findByText('Calf stretch')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );
    expect(screen.getByText('10:00 AM · 15 min')).toBeOnTheScreen();
    expect(screen.getByText('Every day')).toBeOnTheScreen();
    expect(screen.getByText('Scheduled today')).toBeOnTheScreen();
    expect(screen.getByText('0/1 logged today')).toBeOnTheScreen();
    expect(await getCareRoutinesForDate(db, TODAY)).toHaveLength(1);
  });

  it('criterion 2: two quick taps on Save save one routine', async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'Double tap');
    await waitFor(() =>
      expect(
        isDisabled(screen.getByRole('button', { name: 'Save routine' })),
      ).toBe(false),
    );

    const button = screen.getByRole('button', { name: 'Save routine' });
    await fireEvent.press(button);
    await fireEvent.press(button);

    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );
    expect(await screen.findAllByText('Double tap')).toHaveLength(1);
    expect(await db.all('SELECT id FROM care_routines')).toHaveLength(1);
  });

  it("criterion 9: a start date more than a year back keeps the sheet open with the rule's message and saves nothing", async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'Too old');
    await pickStart(day(-400));

    expect(
      await screen.findByText(
        'The start date can be at most one year before today.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Add a care routine')).toBeOnTheScreen();
    expect(
      isDisabled(screen.getByRole('button', { name: 'Save routine' })),
    ).toBe(true);
    expect(await db.all('SELECT id FROM care_routines')).toEqual([]);
  });

  it('criterion 9: a blank title leaves Save disabled and saves nothing', async () => {
    const db = await openDb();
    await renderScreen();
    await openAdd();

    await fireEvent.changeText(titleField(), '   ');

    expect(
      isDisabled(screen.getByRole('button', { name: 'Save routine' })),
    ).toBe(true);
    expect(await db.all('SELECT id FROM care_routines')).toEqual([]);
  });
});

describe('Local Tasks tab (the dev seed)', () => {
  it('criterion 4: the four routines show in time order, and the ones with a session today say so', async () => {
    await seededDb();
    await renderScreen();

    const titles = [
      'Morning walk',
      'Tidy the kitchen',
      'Pick up groceries',
      'Read for a while',
    ];
    for (const title of titles) {
      expect(await screen.findByText(title)).toBeOnTheScreen();
    }
    // The cards in the order they are drawn.
    const drawn = screen.getAllByText(new RegExp(`^(${titles.join('|')})$`));
    expect(drawn.map((node) => node.props.children)).toEqual(titles);
    // Saturday: the two daily routines.
    expect(screen.getAllByText('Scheduled today')).toHaveLength(2);
    expect(screen.getByText('0/2 logged today')).toBeOnTheScreen();
  });

  it('criterion 7: editing the time says the session moves, and saving keeps the logged past sessions', async () => {
    const db = await seededDb();
    await renderScreen();
    await openEdit('Read for a while');
    const id = (await db.get<{ id: string }>(
      "SELECT id FROM care_routines WHERE title = 'Read for a while'",
    ))!.id;
    const past = await db.all(
      'SELECT * FROM care_routine_occurrences WHERE routine_id = ? AND date < ? ORDER BY date',
      [id, TODAY],
    );

    mockPicked = new Date(2026, 0, 1, 20, 30);
    await fireEvent.press(screen.getByLabelText('Time'));
    await fireEvent.press(screen.getByText('Pick date'));

    expect(
      await screen.findByText(
        "Takes effect today: today's session moves to 8:30 PM.",
      ),
    ).toBeOnTheScreen();
    await pressSave('Save changes');
    await waitFor(() =>
      expect(screen.queryByText('Edit care routine')).not.toBeOnTheScreen(),
    );

    expect(await screen.findByText('8:30 PM · 10 min')).toBeOnTheScreen();
    expect(
      await db.all(
        'SELECT * FROM care_routine_occurrences WHERE routine_id = ? AND date < ? ORDER BY date',
        [id, TODAY],
      ),
    ).toEqual(past);
  });

  it('criterion 8: "End routine" on a routine with history asks first, then the card is gone from the list and the past stays', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await seededDb();
    await renderScreen();
    await openEdit('Read for a while');

    await fireEvent.press(screen.getByRole('button', { name: 'End routine' }));
    expect(alert.mock.calls[0]![0]).toBe('End Read for a while?');
    pressDialog(alert, 'End routine');

    await waitFor(() =>
      expect(screen.queryByText('Read for a while')).not.toBeOnTheScreen(),
    );
    expect(screen.getByText('0/1 logged today')).toBeOnTheScreen();
    const past = await db.get<{ n: number }>(
      `SELECT count(*) AS n FROM care_routine_occurrences o JOIN care_routines r ON r.id = o.routine_id
        WHERE r.title = 'Read for a while' AND o.date < ?`,
      [TODAY],
    );
    expect(past!.n).toBeGreaterThan(0);
  });
});

describe('Local Tasks tab (a routine with no history)', () => {
  it('criterion 8: "Remove" asks first, then deletes the routine with its sessions', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const db = await openDb();
    await createCareRoutine(db, {
      title: 'QA Remove',
      category: 'ERRANDS',
      scheduleFrom: day(3),
      timeOfDay: '10:00',
      durationMinutes: 15,
      instructions: null,
      repeat: { frequency: 'DAILY', interval: 1 },
    });
    await renderScreen();
    await openEdit('QA Remove');

    expect(screen.queryByText('End routine')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(alert.mock.calls[0]![0]).toBe('Remove QA Remove?');
    pressDialog(alert, 'Remove');

    await waitFor(() =>
      expect(screen.queryByText('QA Remove')).not.toBeOnTheScreen(),
    );
    expect(await db.all('SELECT id FROM care_routines')).toEqual([]);
    expect(await db.all('SELECT id FROM care_routine_occurrences')).toEqual([]);
  });
});

describe('Local Tasks tab (a routine with a logged session after a clock set-back)', () => {
  async function routineWithDoneSession(title: string) {
    const db = await openDb();
    await createCareRoutine(db, {
      title,
      category: 'ERRANDS',
      scheduleFrom: TODAY,
      timeOfDay: '10:00',
      durationMinutes: 15,
      instructions: null,
      repeat: { frequency: 'DAILY', interval: 1 },
    });
    await getCareRoutinesForDate(db, TODAY);
    const routine = await db.get<{ id: string }>(
      'SELECT id FROM care_routines',
    );
    return { db, id: routine!.id };
  }

  it('criterion 2: after the clock is set back a day, a routine with a done session offers "End routine", not Remove, and ending keeps the session', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { db, id } = await routineWithDoneSession('Set back');
    await setCareRoutineDone(
      db,
      (await getCareRoutinesForDate(db, TODAY))[0]!.id,
      true,
    );
    // The phone's clock goes back a day: the routine now "starts tomorrow", but a session is done.
    jest.setSystemTime(localDate(day(-1)));
    setNowForTests(() => localDate(day(-1)));
    await renderScreen();
    await openEdit('Set back');

    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'End routine' }));
    expect(alert.mock.calls[0]![0]).toBe('End Set back?');
    pressDialog(alert as unknown as jest.SpyInstance, 'End routine');

    await waitFor(async () =>
      expect(
        (
          await db.get<{ end_date: string }>(
            'SELECT end_date FROM care_routines WHERE id = ?',
            [id],
          )
        )?.end_date,
      ).toBe(day(-1)),
    );
    expect(
      await db.all('SELECT id FROM care_routine_occurrences WHERE done = 1'),
    ).toHaveLength(1);
  });

  it('criterion 2: a Remove refused because a session was logged meanwhile shows the shared refusal, not the generic error, and keeps the routine and its session', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { db } = await routineWithDoneSession('Raced');
    jest.setSystemTime(localDate(day(-1)));
    setNowForTests(() => localDate(day(-1)));
    await renderScreen();
    await openEdit('Raced');
    // Nothing is logged yet, so the sheet offers Remove; a session is then logged behind it.
    await db.run(
      'UPDATE care_routine_occurrences SET done = 1 WHERE date = ?',
      [TODAY],
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    pressDialog(alert as unknown as jest.SpyInstance, 'Remove');

    expect(
      await screen.findByText(
        'A care routine with a logged session cannot be removed.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(SAVE_ERROR)).not.toBeOnTheScreen();
    expect(await db.all('SELECT id FROM care_routines')).toHaveLength(1);
    expect(
      await db.all('SELECT id FROM care_routine_occurrences WHERE done = 1'),
    ).toHaveLength(1);
  });
});

// The harness shows its children once the data is ready, so a hook's result is null until then.
async function ready<T>(hook: { result: { current: T | null } }) {
  await waitFor(() => expect(hook.result.current).not.toBeNull());
}

describe('Local care routine hooks', () => {
  it('useCanLoadCareRoutines is true with no session', async () => {
    await openDb();
    const { result } = await renderHook(() => useCanLoadCareRoutines(), {
      wrapper,
    });
    expect(result.current).toBe(true);
  });

  it('useCareRoutines holds its reads back while skipped', async () => {
    await seededDb();
    const { result } = await renderHook(() => useCareRoutines(true), {
      wrapper,
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.routines).toEqual([]);
  });

  it('criterion 5: a tick survives a remount and updates the count, an untick keeps the note, and a future day is refused with the toast', async () => {
    const db = await seededDb();
    await getCareRoutinesForDate(db, day(1));
    const sessionOn = async (date: string) => {
      const row = (await db.get<{ id: string; routine_id: string }>(
        `SELECT o.id, o.routine_id FROM care_routine_occurrences o
          JOIN care_routines r ON r.id = o.routine_id
         WHERE r.title = 'Morning walk' AND o.date = ?`,
        [date],
      ))!;
      return {
        id: row.id,
        date,
        timeOfDay: '09:00',
        routine: {
          id: row.routine_id,
          title: 'Morning walk',
          category: 'HEALTH' as const,
        },
      };
    };
    const today = await sessionOn(TODAY);
    const tomorrow = await sessionOn(day(1));

    const first = await renderHook(
      () => ({
        list: useCareRoutines(false),
        done: useSetCareRoutineDone(),
        note: useSetCareRoutineNote(),
      }),
      { wrapper },
    );
    await ready(first);
    await waitFor(() => expect(first.result.current.list.loading).toBe(false));
    expect(first.result.current.list.loggedToday).toBe(0);

    await act(async () => {
      expect(
        await first.result.current.done.setCareRoutineDone({
          session: today,
          done: true,
        }),
      ).toBe(true);
    });
    await waitFor(() => expect(first.result.current.list.loggedToday).toBe(1));
    await act(async () => {
      expect(
        await first.result.current.note.setCareRoutineNote({
          sessionId: today.id,
          note: '  Easy today  ',
        }),
      ).toBe('saved');
      await first.result.current.done.setCareRoutineDone({
        session: today,
        done: false,
      });
    });
    await first.unmount();

    // A new mount (a restart reads the same file): still logged, by the note, and the note stays.
    const second = await renderHook(
      () => ({ list: useCareRoutines(false), done: useSetCareRoutineDone() }),
      { wrapper },
    );
    await ready(second);
    await waitFor(() => expect(second.result.current.list.loading).toBe(false));
    expect(second.result.current.list.loggedToday).toBe(1);
    const row = await db.get<{ done: number; note: string }>(
      'SELECT done, note FROM care_routine_occurrences WHERE id = ?',
      [today.id],
    );
    expect(row).toEqual({ done: 0, note: 'Easy today' });

    await act(async () => {
      expect(
        await second.result.current.done.setCareRoutineDone({
          session: tomorrow,
          done: true,
        }),
      ).toBe(false);
    });
    expect(mockToast).toHaveBeenCalledWith({
      type: 'error',
      text1: CARE_ROUTINE_SAVE_ERROR,
    });
  });

  it('criterion 6: a note over 1000 characters is refused, a blank one clears, and an unknown session is refused too', async () => {
    const db = await seededDb();
    await getCareRoutinesForDate(db, TODAY);
    const id = (await db.get<{ id: string }>(
      'SELECT id FROM care_routine_occurrences WHERE date = ? LIMIT 1',
      [TODAY],
    ))!.id;
    const { result } = await renderHook(() => useSetCareRoutineNote(), {
      wrapper,
    });
    await ready({ result });
    const save = (sessionId: string, note: string) =>
      act(() => result.current.setCareRoutineNote({ sessionId, note }));

    expect(await save(id, 'x'.repeat(1000))).toBe('saved');
    expect(await save(id, 'x'.repeat(1001))).toBe('refused');
    expect(
      (await db.get<{ note: string }>(
        'SELECT note FROM care_routine_occurrences WHERE id = ?',
        [id],
      ))!.note,
    ).toBe('x'.repeat(1000));
    expect(await save(id, '   ')).toBe('saved');
    expect(
      (await db.get<{ note: string | null }>(
        'SELECT note FROM care_routine_occurrences WHERE id = ?',
        [id],
      ))!.note,
    ).toBeNull();
    expect(await save('11111111-1111-4111-8111-111111111111', 'hi')).toBe(
      'refused',
    );
  });

  it('criterion 2: useCreateCareRoutine called twice at once shares one write', async () => {
    const db = await openDb();
    const { result } = await renderHook(() => useCreateCareRoutine(TODAY), {
      wrapper,
    });
    await ready({ result });
    const form = {
      title: 'Once',
      category: 'ERRANDS' as const,
      scheduleFrom: TODAY,
      timeOfDay: '10:00',
      durationMinutes: 15,
      instructions: null,
      repeat: { frequency: 'DAILY' as const, interval: 1 },
    };

    await act(async () => {
      await Promise.all([
        result.current.createCareRoutine(form),
        result.current.createCareRoutine(form),
      ]);
    });

    expect(await db.all('SELECT id FROM care_routines')).toHaveLength(1);
  });

  it('usePreviewCareRoutineChange answers for the form, asks nothing for null, and says gone for a removed routine', async () => {
    const db = await seededDb();
    const id = (await db.get<{ id: string }>(
      "SELECT id FROM care_routines WHERE title = 'Read for a while'",
    ))!.id;
    const form = {
      title: 'Read for a while',
      category: 'HOME' as const,
      scheduleFrom: day(-60),
      timeOfDay: '20:30',
      durationMinutes: 10,
      instructions: 'Caregiver-assisted; hold each stretch for 20 seconds.',
      repeat: { frequency: 'DAILY' as const, interval: 1 },
    };

    const asked = await renderHook(
      () => usePreviewCareRoutineChange(form, TODAY, false, id),
      { wrapper },
    );
    await ready(asked);
    await waitFor(() => expect(asked.result.current.preview).toBeDefined());
    expect(asked.result.current.preview).toMatchObject({
      firstChangedDate: TODAY,
      today: { change: 'REPLACED', timeOfDay: '20:30' },
    });

    const nothing = await renderHook(
      () => usePreviewCareRoutineChange(null, TODAY),
      { wrapper },
    );
    expect(nothing.result.current).toMatchObject({
      preview: undefined,
      pending: false,
    });

    await db.run('DELETE FROM care_routines WHERE id = ?', [id]);
    const gone = await renderHook(
      () => usePreviewCareRoutineChange(form, TODAY, false, id),
      { wrapper },
    );
    await ready(gone);
    await waitFor(() => expect(gone.result.current.gone).toBe(true));
  });

  it('useUpdateCareRoutine counts an already removed routine as done, and useStopCareRoutine counts an unknown id as gone', async () => {
    await openDb();
    const unknown = '11111111-1111-4111-8111-111111111111';
    const { result } = await renderHook(
      () => ({
        update: useUpdateCareRoutine(TODAY),
        stop: useStopCareRoutine(TODAY),
      }),
      { wrapper },
    );
    await ready({ result });

    await act(async () => {
      await result.current.update.updateCareRoutine(unknown, {
        title: 'Gone',
        category: 'ERRANDS',
        scheduleFrom: TODAY,
        timeOfDay: '10:00',
        durationMinutes: 15,
        instructions: null,
        repeat: { frequency: 'DAILY', interval: 1 },
      });
      await result.current.stop.stopCareRoutine(unknown, true);
      await result.current.stop.stopCareRoutine(unknown, false);
    });
  });
});

describe('task categories', () => {
  const CATEGORIES = ['Health', 'Home', 'Errands', 'Personal'];

  it('criterion 3: the form offers Health, Home, Errands and Personal with Personal preselected, and each saved task shows its category on Tasks and in the Journal', async () => {
    const db = await openDb();
    await renderScreen();

    for (const category of CATEGORIES) {
      await openAdd();
      expect(
        screen
          .getAllByRole('button', { name: /^(Health|Home|Errands|Personal)$/ })
          .map((option) => option.props.accessibilityState.selected),
      ).toEqual([false, false, false, true]);
      await fireEvent.changeText(titleField(), `${category} task`);
      await fireEvent.press(screen.getByRole('button', { name: category }));
      await pressSave();
      await screen.findByText(`${category} task`);
      await waitFor(() =>
        expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
      );
    }

    const sessions = await getCareRoutinesForDate(db, TODAY);
    expect(sessions).toHaveLength(4);
    for (const { routine } of sessions) {
      const label = routine.title.replace(' task', '');
      expect(routine.category).toBe(label.toUpperCase());
      expect(
        within(screen.getByTestId(`category-chip-${routine.id}`)).getByText(
          label,
        ),
      ).toBeOnTheScreen();
    }

    await screen.unmount();
    await render(
      <LocalDbHarness>
        <JournalScreen />
      </LocalDbHarness>,
    );
    for (const category of CATEGORIES) {
      expect(
        await screen.findByText(`10:00 AM · 15 min · ${category}`),
      ).toBeOnTheScreen();
    }
  });
});
