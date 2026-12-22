import { AccessibilityInfo, StyleSheet } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import JournalScreen from './JournalScreen';
import { MIN_TOUCH_SIZE } from '../../shared/ui/Touchable';
import { LocalDbHarness } from '../../localdb/testing/localDbTestUtils';
import { fakeJournal } from '../../localdb/testing/fakeJournal';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

// Saturday 2026-11-28. Only Date is faked; timers stay real.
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
afterEach(() => jest.restoreAllMocks());
beforeEach(() => jest.clearAllMocks());

const TIRED_LINE = 'Quick check-in: Tired today.';
const SLEPT_LINE = 'Quick check-in: Slept badly.';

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

// Each date's day view reads `store[date]` when it is read; a save writes into it, so the read
// after a save shows the saved entry.
function dayMock(date: string, store: Store) {
  return {
    date,
    store,
    day: () => ({
      journalEntry: store[date] ? { id: `e-${date}`, ...store[date] } : null,
      medications: [
        {
          medication: { id: 'm1', name: 'Riluzole' },
          note: null,
          doses: [],
        },
      ],
      appointments: [],
      careRoutines: [
        {
          id: `r1:${date}`,
          date,
          timeOfDay: '09:00',
          durationMinutes: 10,
          done: false,
          note: null,
          routine: {
            id: 'r1',
            title: 'Morning walk',
            category: 'HEALTH',
          },
        },
      ],
    }),
  };
}

// What the screen saves as the day's entry, and how long the save takes.
type Save = { sent: jest.Mock; delay?: number };
const saveMock = (): Save => ({ sent: jest.fn() });

function renderScreen(
  mocks: readonly ReturnType<typeof dayMock>[],
  save: Save = saveMock(),
) {
  const days = {};
  for (const { date, day } of mocks) {
    Object.defineProperty(days, date, { enumerable: true, get: day });
  }
  const data = fakeJournal(days);
  const { store } = mocks[0];
  data.saveEntry.mockImplementation(async (_db, input) => {
    if (save.delay) {
      await new Promise((resolve) => setTimeout(resolve, save.delay));
    }
    save.sent(input);
    const { entryDate, ...rest } = input;
    store[entryDate] = rest;
  });
  return render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
  );
}

const CARD_HINT =
  'Tap to add a line to your reflection, then choose how the day felt';

const PRESET_LABELS = [
  'Good energy today',
  'Tired today',
  'Slept badly',
  'Stressed today',
  'Headache',
  'Pain or soreness',
];

describe('JournalScreen one-tap check-in (issue #68)', () => {
  it('criterion 1: the card with six presets sits above "New reflection"', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);

    const card = await screen.findByText('ONE-TAP CHECK-IN');
    expect(screen.getByText('Quick-action presets')).toBeOnTheScreen();
    expect(screen.getByText(CARD_HINT)).toBeOnTheScreen();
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

  it('criterion 8: a preset tap fills the form and sends no save, and the day stays unrated', async () => {
    const store: Store = {};
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Slept badly'));

    expect(save.sent).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue(SLEPT_LINE)).toBeOnTheScreen();
    expect(button('✓ Poor sleep').props.accessibilityState).toMatchObject({
      selected: true,
    });
    for (const feeling of ['Good Day', 'Moderate', 'Difficult']) {
      expect(button(feeling).props.accessibilityState).toMatchObject({
        selected: false,
      });
    }
    expect(button('Save entry')).toBeDisabled();
    expect(store[TODAY]).toBeUndefined();
  });

  it('criterion 8: the feeling the person chooses after a preset is the one saved', async () => {
    const store: Store = {};
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Slept badly'));
    await press(button('Good Day'));
    await press(button('Save entry'));

    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith({
      entryDate: TODAY,
      overallFeeling: 'GOOD',
      notes: SLEPT_LINE,
      energyLevel: 2,
      symptoms: ['Poor sleep'],
      topics: [],
    });
    expect(
      await screen.findByText('Good Day · Energy 2 / 5'),
    ).toBeOnTheScreen();
  });

  it('criterion 8: a preset tapped while the save is in flight is ignored, not lost silently', async () => {
    const store: Store = {};
    const save = saveMock();
    // A slow save, so the tap lands while it is still in flight.
    await renderScreen([dayMock(TODAY, store)], { ...save, delay: 100 });
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Good Day'));
    await press(button('Save entry'));
    expect(save.sent).not.toHaveBeenCalled();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    expect(button('Slept badly')).toBeDisabled();
    await press(button('Slept badly'));
    expect(announce).not.toHaveBeenCalled();

    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Good Day · Energy 3 / 5'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Poor sleep')).not.toBeOnTheScreen();
    expect(screen.queryByText(SLEPT_LINE)).not.toBeOnTheScreen();
  });

  it('criterion 8: a feeling chosen before a preset is kept, and a second preset adds to the same draft', async () => {
    const store: Store = {};
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Moderate'));
    fireEvent.changeText(
      screen.getByPlaceholderText(/Start writing/),
      'Slept badly',
    );
    await settle();
    await press(button('Tired today'));
    await press(button('Slept badly'));

    expect(save.sent).not.toHaveBeenCalled();
    expect(button('Moderate').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(
      screen.getByDisplayValue(`Slept badly\n${TIRED_LINE}\n${SLEPT_LINE}`),
    ).toBeOnTheScreen();
    await press(button('Save entry'));
    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith(
      expect.objectContaining({
        overallFeeling: 'MODERATE',
        symptoms: ['Fatigue', 'Poor sleep'],
      }),
    );
  });

  it('criterion 8: a preset on a saved day opens the entry for editing and keeps its feeling', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'GOOD',
        notes: 'Slept badly',
        energyLevel: 3,
        symptoms: [],
        topics: ['Sleep'],
      },
    };
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Tired today'));

    expect(await screen.findByText('EDITING SAVED ENTRY')).toBeOnTheScreen();
    expect(save.sent).not.toHaveBeenCalled();
    expect(
      screen.getByDisplayValue(`Slept badly\n${TIRED_LINE}`),
    ).toBeOnTheScreen();
    expect(button('Good Day').props.accessibilityState).toMatchObject({
      selected: true,
    });
    await press(button('Update entry'));
    await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(1));
    expect(save.sent).toHaveBeenCalledWith(
      expect.objectContaining({
        overallFeeling: 'GOOD',
        topics: ['Sleep'],
        notes: `Slept badly\n${TIRED_LINE}`,
      }),
    );
  });

  it('criterion 8: tapping a preset whose line is already saved changes nothing', async () => {
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'MODERATE',
        notes: TIRED_LINE,
        energyLevel: 2,
        symptoms: ['Fatigue'],
        topics: [],
      },
    };
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await screen.findByText('ONE-TAP CHECK-IN');

    await press(button('Tired today'));
    await settle();

    expect(save.sent).not.toHaveBeenCalled();
    expect(screen.queryByText('EDITING SAVED ENTRY')).toBeNull();
  });

  it('criterion 9: a check-in saved before this change still shows its rating and note', async () => {
    // Saved by the old one-tap card: a preset's feeling, energy, symptom and note line.
    const store: Store = {
      [TODAY]: {
        overallFeeling: 'DIFFICULT',
        notes: SLEPT_LINE,
        energyLevel: 2,
        symptoms: ['Poor sleep'],
        topics: [],
      },
    };
    await renderScreen([dayMock(TODAY, store)]);

    expect(
      await screen.findByText('Difficult · Energy 2 / 5'),
    ).toBeOnTheScreen();
    expect(screen.getByText(SLEPT_LINE)).toBeOnTheScreen();
    expect(screen.getByText('Poor sleep')).toBeOnTheScreen();
    expect(
      within(button('Slept badly')).getByTestId('quick-check-in-logged'),
    ).toBeOnTheScreen();
  });

  it("a past day takes the preset into that day's form", async () => {
    const store: Store = {};
    const save = saveMock();
    await renderScreen(
      [dayMock(TODAY, store), dayMock(THREE_DAYS_AGO, store)],
      save,
    );
    await screen.findByText('ONE-TAP CHECK-IN');
    await press(screen.getByText('25'));
    await screen.findByText('Write about November 25');

    await press(button('Good energy today'));

    expect(save.sent).not.toHaveBeenCalled();
    expect(
      screen.getByDisplayValue('Quick check-in: Good energy today.'),
    ).toBeOnTheScreen();
  });

  it('a future day shows no one-tap card', async () => {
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
      ['Add note for Riluzole', ['Skipped', 'Took late', 'Need refill']],
      [
        'Add note for Morning walk',
        ['Completed with help', 'Changed today', 'Skipped today'],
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

describe('JournalScreen preset notes (issue #68)', () => {
  it('criterion 10: medication note presets fill the box on a new line and save nothing until Save', async () => {
    const store: Store = {};
    const save = saveMock();
    await renderScreen([dayMock(TODAY, store)], save);
    await press(await screen.findByLabelText('Add note for Riluzole'));

    for (const label of ['Skipped', 'Took late', 'Need refill']) {
      expect(button(label)).toBeOnTheScreen();
    }
    const input = screen.getByLabelText('Dose note');
    await press(button('Skipped'));
    expect(input.props.value).toBe('Skipped');
    await press(button('Need refill'));
    expect(input.props.value).toBe('Skipped\nNeed refill');
    expect(save.sent).not.toHaveBeenCalled();
    expect(screen.getByText('Save note')).toBeOnTheScreen();
  });

  it('criterion 11: routine note presets fill the box the same way and do not tick the routine', async () => {
    const store: Store = {};
    await renderScreen([dayMock(TODAY, store)]);
    await press(await screen.findByLabelText('Add note for Morning walk'));

    for (const label of [
      'Completed with help',
      'Changed today',
      'Skipped today',
    ]) {
      expect(button(label)).toBeOnTheScreen();
    }
    const input = screen.getByLabelText('Session note');
    await press(button('Skipped today'));
    await press(button('Changed today'));
    expect(input.props.value).toBe('Skipped today\nChanged today');
    // The routine is still open (not ticked) and nothing was saved.
    expect(
      screen.getByLabelText('Mark Morning walk complete'),
    ).toBeOnTheScreen();
    expect(screen.getByText('SESSION OR STATUS NOTE')).toBeOnTheScreen();
  });
});

describe('JournalScreen everyday choices', () => {
  const CHECK_INS: [string, number, string | null][] = [
    ['Good energy today', 4, null],
    ['Tired today', 2, 'Fatigue'],
    ['Slept badly', 2, 'Poor sleep'],
    ['Stressed today', 3, 'Stress'],
    ['Headache', 3, 'Headache'],
    ['Pain or soreness', 3, 'Pain'],
  ];
  const SYMPTOMS = [
    'Fatigue',
    'Headache',
    'Pain',
    'Poor sleep',
    'Stress',
    'Nausea',
  ];
  const chosenSymptoms = () =>
    SYMPTOMS.filter((name) =>
      screen.queryByRole('button', { name: `✓ ${name}` }),
    );
  const isSelected = (name: string) =>
    button(name).props.accessibilityState.selected;

  it.each(CHECK_INS)(
    'criterion 1: "%s" adds its line, energy %s and symptom to an empty form and chooses no feeling',
    async (label, energy, symptom) => {
      const save = saveMock();
      await renderScreen([dayMock(TODAY, {})], save);
      await screen.findByText('ONE-TAP CHECK-IN');

      await press(button(label));

      expect(
        screen.getByDisplayValue(`Quick check-in: ${label}.`),
      ).toBeOnTheScreen();
      expect(screen.getByText(`${energy} / 5`)).toBeOnTheScreen();
      expect(chosenSymptoms()).toEqual(symptom === null ? [] : [symptom]);
      for (const feeling of ['Good Day', 'Moderate', 'Difficult']) {
        expect(isSelected(feeling)).toBe(false);
      }
      expect(save.sent).not.toHaveBeenCalled();
    },
  );

  it('criterion 2: the symptom choices are exactly these six, in order', async () => {
    await renderScreen([dayMock(TODAY, {})]);
    await screen.findByText('NEW REFLECTION');

    expect(
      screen
        .getAllByRole('button', { name: /^\+ / })
        .map((chip) => chip.props.accessibilityLabel),
    ).toEqual(SYMPTOMS.map((name) => `+ ${name}`));
  });

  it.each([
    [
      'medication',
      'Add note for Riluzole',
      ['Skipped', 'Took late', 'Need refill'],
    ],
    [
      'task',
      'Add note for Morning walk',
      ['Completed with help', 'Changed today', 'Skipped today'],
    ],
  ])(
    'criterion 4: the %s note offers exactly its three phrases, and each adds its text',
    async (_kind, opener, phrases) => {
      await renderScreen([dayMock(TODAY, {})]);
      await press(await screen.findByLabelText(opener));

      const row = within(screen.getByTestId('note-presets'));
      expect(row.getAllByRole('button')).toHaveLength(phrases.length);
      for (const phrase of phrases) {
        await press(row.getByRole('button', { name: phrase }));
      }
      expect(screen.getByDisplayValue(phrases.join('\n'))).toBeOnTheScreen();
    },
  );

  it.each([
    ['Tired today', 2, ['Fatigue']],
    ['Good energy today', 4, []],
  ])(
    'criterion 6: "%s" tapped again on the saved entry adds nothing and keeps the energy',
    async (label, energy, symptoms) => {
      const save = saveMock();
      await renderScreen([dayMock(TODAY, {})], save);
      await screen.findByText('ONE-TAP CHECK-IN');
      await press(button(label));
      await press(button('Moderate'));
      await press(button('Save entry'));
      await screen.findByText('WRITTEN REFLECTION');

      await press(button('Edit entry'));
      await press(button(label));
      await press(button('Update entry'));

      await waitFor(() => expect(save.sent).toHaveBeenCalledTimes(2));
      expect(save.sent).toHaveBeenLastCalledWith(
        expect.objectContaining({
          overallFeeling: 'MODERATE',
          notes: `Quick check-in: ${label}.`,
          energyLevel: energy,
          symptoms,
        }),
      );
    },
  );
});
