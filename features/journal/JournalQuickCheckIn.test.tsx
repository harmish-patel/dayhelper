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

import JournalScreen from './JournalScreen';
import {
  GET_CALENDAR_STRIP,
  GET_DAY_VIEW,
  SAVE_DAY_FEELING,
} from './hooks/journalQueries';
import { QUICK_CHECK_IN_ERROR } from './hooks/journalHookTypes';
import { MIN_TOUCH_SIZE } from '../../shared/ui/Touchable';

jest.mock('../session/SessionContext', () => ({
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
const THREE_DAYS_AGO = '2026-11-25';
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

const FATIGUE_LINE = 'Quick check-in: Fatigue higher than usual.';
const BREATHING_LINE = 'Quick check-in: Breathing felt harder today.';

type Entry = {
  overallFeeling: 'GOOD' | 'MODERATE' | 'DIFFICULT';
  notes: string | null;
  energyLevel: number | null;
  symptoms: string[];
  topics: string[];
};

type Store = Record<string, Entry | null>;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function press(element: ReturnType<typeof screen.getByText>) {
  fireEvent.press(element);
  await settle();
}
const button = (name: string) => screen.getByRole('button', { name });

// Each date's day view reads `store[date]` when the query runs; a save writes into it, so the
// refetch after a save shows the saved entry, as the real services would.
function dayMock(date: string, store: Store) {
  return {
    request: { query: GET_DAY_VIEW, variables: { date } },
    result: () => ({
      data: {
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date,
          scheduled: 0,
          logged: 0,
        },
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: store[date]
            ? { __typename: 'JournalEntry', id: `e-${date}`, ...store[date] }
            : null,
          medications: [
            {
              __typename: 'MedicationForDate',
              id: `m1:${date}`,
              medication: {
                __typename: 'Medication',
                id: 'm1',
                name: 'Riluzole',
              },
              note: null,
              doses: [],
            },
          ],
          appointments: [],
          careRoutines: [
            {
              __typename: 'CareRoutineOccurrence',
              id: `r1:${date}`,
              date,
              timeOfDay: '09:00',
              durationMinutes: 10,
              done: false,
              note: null,
              routine: {
                __typename: 'CareRoutine',
                id: 'r1',
                title: 'Diaphragmatic breathing',
                category: 'BREATHING',
              },
            },
          ],
        },
      },
    }),
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

// The save the screen should send, as the upsert the services run: it stores what it receives.
function saveMock(store: Store, expectedInput?: Record<string, unknown>) {
  const sent = jest.fn();
  return {
    sent,
    mock: {
      request: {
        query: SAVE_DAY_FEELING,
        variables: expectedInput
          ? { today: TODAY, input: expectedInput }
          : () => true,
      },
      result: (variables: {
        input: {
          entryDate: string;
          overallFeeling: Entry['overallFeeling'];
          notes: string | null;
          energyLevel: number | null;
          symptoms: string[];
          topics: string[];
        };
      }) => {
        sent(variables.input);
        const { entryDate, ...rest } = variables.input;
        store[entryDate] = rest;
        return {
          data: {
            saveJournalEntry: {
              __typename: 'JournalEntry',
              id: `e-${entryDate}`,
              entryDate,
              ...rest,
              createdAt: '2026-11-28T12:00:00.000Z',
              updatedAt: '2026-11-28T12:00:00.000Z',
            },
          },
        };
      },
      maxUsageCount: Number.POSITIVE_INFINITY,
    },
  };
}

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider
      mocks={
        [
          {
            request: { query: GET_CALENDAR_STRIP, variables: () => true },
            result: {
              data: { calendarStrip: [], stripVisits: [], stripRoutines: [] },
            },
            maxUsageCount: Number.POSITIVE_INFINITY,
          },
          ...mocks,
        ] as never
      }
      cache={new InMemoryCache()}
    >
      <JournalScreen />
    </MockedProvider>,
  );
}

const PRESET_LABELS = [
  'Good energy today',
  'Fatigue higher than usual',
  'Breathing felt harder',
  'Swallowing / speech difficulty',
  'Muscle cramps / stiffness',
  'Hand weakness noticed',
];

describe('JournalScreen one-tap check-in (issue #68)', () => {
  it('criterion 1: the card with six presets sits above "New reflection"', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);

    const card = await screen.findByText('ONE-TAP CHECK-IN');
    expect(screen.getByText('Quick-action presets')).toBeOnTheScreen();
    expect(
      screen.getByText('Tap once to log without typing'),
    ).toBeOnTheScreen();
    for (const label of PRESET_LABELS) {
      expect(button(label)).toBeOnTheScreen();
    }
    // Document order: every Text in the tree, top to bottom.
    const texts = screen.getAllByText(/./).map((node) => node.props.children);
    expect(texts.indexOf('ONE-TAP CHECK-IN')).toBeGreaterThanOrEqual(0);
    expect(texts.indexOf('ONE-TAP CHECK-IN')).toBeLessThan(
      texts.indexOf('NEW REFLECTION'),
    );
    expect(card).toBeOnTheScreen();
  });

  it('criterion 2: a preset saves the day at once with its feeling, energy, symptom and note, and shows as logged', async () => {
    const store: Store = {};
    const save = saveMock(store, {
      entryDate: TODAY,
      overallFeeling: 'MODERATE',
      notes: FATIGUE_LINE,
      energyLevel: 2,
      symptoms: ['Fatigue'],
      topics: [],
    });
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Fatigue higher than usual'));

    expect(
      await screen.findByText('Moderate · Energy 2 / 5'),
    ).toBeOnTheScreen();
    expect(save.sent).toHaveBeenCalledTimes(1);
    expect(screen.getByText(FATIGUE_LINE)).toBeOnTheScreen();
    const tapped = button('Fatigue higher than usual');
    expect(
      within(tapped).getByTestId('quick-check-in-logged'),
    ).toBeOnTheScreen();
    expect(StyleSheet.flatten(tapped.props.style).borderColor).toBe('#2E7264');
  });

  it('criterion 3: a second preset adds its chip and line, keeps the first line, and sets the new feeling', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'MODERATE',
        notes: FATIGUE_LINE,
        energyLevel: 2,
        symptoms: ['Fatigue'],
        topics: [],
      },
    };
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Breathing felt harder'));

    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith({
      entryDate: TODAY,
      overallFeeling: 'DIFFICULT',
      notes: `${FATIGUE_LINE}\n${BREATHING_LINE}`,
      energyLevel: 2,
      symptoms: ['Fatigue', 'Breathlessness'],
      topics: [],
    });
  });

  it('criterion 4: what the user wrote stays and the preset line comes after it', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'GOOD',
        notes: 'Slept badly',
        energyLevel: 3,
        symptoms: [],
        topics: ['Sleep'],
      },
    };
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Fatigue higher than usual'));

    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith(
      expect.objectContaining({
        notes: `Slept badly\n${FATIGUE_LINE}`,
        topics: ['Sleep'],
      }),
    );
  });

  it('criterion 5: tapping a preset that is already logged changes nothing and sends no save', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'MODERATE',
        notes: FATIGUE_LINE,
        energyLevel: 2,
        symptoms: ['Fatigue'],
        topics: [],
      },
    };
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Fatigue higher than usual'));
    await settle();

    expect(save.sent).not.toHaveBeenCalled();
    expect(store[TODAY]?.notes).toBe(FATIGUE_LINE);
  });

  it('criterion 6: the logged marker comes from the saved entry, so it is there when the day is read again', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'MODERATE',
        notes: FATIGUE_LINE,
        energyLevel: 2,
        symptoms: ['Fatigue'],
        topics: [],
      },
    };
    await renderScreen([dayMock(TODAY, store)]);
    await screen.findByText('ONE-TAP CHECK-IN');

    expect(
      within(button('Fatigue higher than usual')).getByTestId(
        'quick-check-in-logged',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByTestId('quick-check-in-logged')).toHaveLength(1);
  });

  it('criterion 7: a past day saves that day, not today', async () => {
    const store: Store = {};
    const save = saveMock(store);
    await renderScreen([
      dayMock(TODAY, store),
      dayMock(THREE_DAYS_AGO, store),
      save.mock,
    ]);
    await screen.findByText('ONE-TAP CHECK-IN');
    await press(screen.getByText('25'));
    await screen.findByText('Write about November 25');

    await press(button('Good energy today'));

    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith(
      expect.objectContaining({
        entryDate: THREE_DAYS_AGO,
        overallFeeling: 'GOOD',
        energyLevel: 4,
      }),
    );
  });

  it('criterion 8: a future day shows no one-tap card', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store), dayMock(TOMORROW, store)]);
    await screen.findByText('ONE-TAP CHECK-IN');
    fireEvent.press(screen.getByLabelText('Next week'));
    await settle();
    await press(screen.getByText('29'));

    await screen.findByTestId('journal-future-card');
    expect(screen.queryByText('ONE-TAP CHECK-IN')).toBeNull();
    expect(screen.queryByText('Good energy today')).toBeNull();
  });

  it('criterion 9: when the save fails a message says so and the button is not marked logged', async () => {
    const store: Store = {};
    await renderScreen([
      dayMock(TODAY, store),
      {
        request: { query: SAVE_DAY_FEELING, variables: () => true },
        error: new Error('Network request failed'),
      },
    ]);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Fatigue higher than usual'));

    expect(await screen.findByText(QUICK_CHECK_IN_ERROR)).toBeOnTheScreen();
    expect(screen.queryByTestId('quick-check-in-logged')).toBeNull();
  });

  it('criterion 12: every preset button is at least 44 high and its text at least 14 sp', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);
    await screen.findByText('ONE-TAP CHECK-IN');

    for (const label of PRESET_LABELS) {
      const style = StyleSheet.flatten(button(label).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
      const textStyle = StyleSheet.flatten(screen.getByText(label).props.style);
      expect(textStyle.fontSize).toBeGreaterThanOrEqual(14);
    }
  });

  it('criterion 12: the medication and routine note preset buttons are at least 44 high and their text at least 14 sp', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);
    const groups = [
      [
        'Add note for Riluzole',
        ['Held dose', 'Swallowing difficulty', 'Took late', 'Need refill'],
      ],
      [
        'Add note for Diaphragmatic breathing',
        ['Completed with assistance', 'Fatigue - modified', 'Skipped today'],
      ],
    ] as const;
    for (const [opener, labels] of groups) {
      await press(await screen.findByLabelText(opener));
      for (const label of labels) {
        const style = StyleSheet.flatten(button(label).props.style);
        expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
        const textStyle = StyleSheet.flatten(
          screen.getByText(label).props.style,
        );
        expect(textStyle.fontSize).toBeGreaterThanOrEqual(14);
      }
      await press(button('Cancel'));
    }
  });
});

describe('JournalScreen one-tap card and open reflection (issue #68 review)', () => {
  it('review: typing in the new reflection disables the presets, so a tap cannot drop the text', async () => {
    const store: Store = {};
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');
    expect(button('Fatigue higher than usual')).toBeEnabled();

    fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      'Slept badly',
    );
    await settle();

    await press(button('Fatigue higher than usual'));
    expect(save.sent).not.toHaveBeenCalled();
    expect(
      screen.getByText('Save or cancel your reflection below to use a preset.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Slept badly')).toBeOnTheScreen();
  });

  it('review: while an entry is being edited the presets are disabled, and come back after Cancel', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'GOOD',
        notes: 'Slept badly',
        energyLevel: 3,
        symptoms: [],
        topics: [],
      },
    };
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await screen.findByText('ONE-TAP CHECK-IN');
    expect(button('Fatigue higher than usual')).toBeEnabled();

    await press(button('Edit entry'));
    await press(button('Fatigue higher than usual'));
    expect(save.sent).not.toHaveBeenCalled();

    await press(button('Cancel'));
    expect(button('Fatigue higher than usual')).toBeEnabled();
    await press(button('Fatigue higher than usual'));
    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
  });
});

describe('JournalScreen preset notes (issue #68)', () => {
  it('criterion 10: medication note presets fill the box on a new line and save nothing until Save', async () => {
    const store: Store = {};
    const save = saveMock(store);
    await renderScreen([dayMock(TODAY, store), save.mock]);
    await press(await screen.findByLabelText('Add note for Riluzole'));

    for (const label of [
      'Held dose',
      'Swallowing difficulty',
      'Took late',
      'Need refill',
    ]) {
      expect(button(label)).toBeOnTheScreen();
    }
    const input = screen.getByLabelText('Dose or tolerance note');
    await press(button('Held dose'));
    expect(input.props.value).toBe('Held dose');
    await press(button('Need refill'));
    expect(input.props.value).toBe('Held dose\nNeed refill');
    expect(save.sent).not.toHaveBeenCalled();
    expect(screen.getByText('Save note')).toBeOnTheScreen();
  });

  it('criterion 11: routine note presets fill the box the same way and do not tick the routine', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);
    await press(
      await screen.findByLabelText('Add note for Diaphragmatic breathing'),
    );

    for (const label of [
      'Completed with assistance',
      'Fatigue - modified',
      'Skipped today',
    ]) {
      expect(button(label)).toBeOnTheScreen();
    }
    const input = screen.getByLabelText('Session note');
    await press(button('Skipped today'));
    await press(button('Fatigue - modified'));
    expect(input.props.value).toBe('Skipped today\nFatigue - modified');
    // The routine is still open (not ticked) and nothing was saved.
    expect(
      screen.getByLabelText('Mark Diaphragmatic breathing complete'),
    ).toBeOnTheScreen();
    expect(screen.getByText('SESSION OR STATUS NOTE')).toBeOnTheScreen();
  });
});
