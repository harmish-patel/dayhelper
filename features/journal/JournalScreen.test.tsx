import { AppState, StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import Toast from 'react-native-toast-message';
import { JOURNAL_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/journal/reflection';
import { MEDICATION_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/medication/dayNote';

import JournalScreen from './JournalScreen';
import { useJournalRequests } from './journalStore';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import { fakeJournal } from '../../localdb/testing/fakeJournal';
import { LocalDataError } from '../../localdb/errors';

// The release build hides the dose and the category; this file covers the behaviour with them on.
jest.mock('../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

// Saturday 2026-11-28, so the week strip is Sun 22 .. Sat 28 and "tomorrow" (29) is in the next
// week. Only Date is faked; timers stay real.
const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';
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

type Taken = boolean[];

// Each dose row's id is "<slot>:<date>", as unique per day as the real row ids.
function doseId(slot: string, date: string) {
  return `${slot}:${date}`;
}

function doseRow(
  slot: string,
  date: string,
  timeOfDay: string,
  dosage: string,
  taken: boolean,
) {
  return {
    id: doseId(slot, date),
    date,
    timeOfDay,
    dosage,
    taken,
    takenAt: taken ? `${date}T12:00:00.000Z` : null,
  };
}

// Riluzole 8:00 AM / 8:00 PM and Baclofen 7:00 AM / 1:00 PM / 7:00 PM: five doses. Baclofen's
// rows carry `baclofenDosage`, the dose that applied that day.
function dayView(
  date: string,
  riluzole: Taken,
  baclofen: Taken,
  baclofenDosage = '10 mg',
  notes: { riluzole?: string | null; baclofen?: string | null } = {},
) {
  return {
    journalEntry: null as unknown,
    medications: [
      {
        id: `m-ril:${date}`,
        medication: {
          id: 'm-ril',
          name: 'Riluzole',
        },
        note: notes.riluzole ?? null,
        doses: [
          doseRow('ril-am', date, '08:00', '50 mg', riluzole[0]),
          doseRow('ril-pm', date, '20:00', '50 mg', riluzole[1]),
        ],
      },
      {
        id: `m-bac:${date}`,
        medication: {
          id: 'm-bac',
          name: 'Baclofen',
        },
        note: notes.baclofen ?? null,
        doses: [
          doseRow('bac-am', date, '07:00', baclofenDosage, baclofen[0]),
          doseRow('bac-noon', date, '13:00', baclofenDosage, baclofen[1]),
          doseRow('bac-pm', date, '19:00', baclofenDosage, baclofen[2]),
        ],
      },
    ],
    appointments: [] as unknown[],
    careRoutines: [] as unknown[],
  };
}

// What a date's day view holds, read when the screen asks for it.
type Fixture = { date: string; day: () => ReturnType<typeof dayView> };

function dayMock(
  date: string,
  riluzole: Taken,
  baclofen: Taken,
  baclofenDosage?: string,
  notes?: { riluzole?: string | null; baclofen?: string | null },
): Fixture & { held: ReturnType<typeof dayView> } {
  const held = dayView(date, riluzole, baclofen, baclofenDosage, notes);
  return { date, held, day: () => held };
}

// The first fixture of a date wins. Returns the fakes, to check writes or make them fail.
async function renderScreen(fixtures: readonly Fixture[]) {
  const days = {};
  for (const { date, day } of fixtures) {
    if (!(date in days)) {
      Object.defineProperty(days, date, { enumerable: true, get: day });
    }
  }
  const data = fakeJournal(days);
  await render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
  );
  return data;
}

function iconName(chip: Parameters<typeof within>[0]) {
  return within(chip).getByTestId('dose-chip-icon').props.name;
}

function doseChip(medication: string, time: string, taken: boolean) {
  return screen.getByLabelText(
    `Mark ${medication} ${time} dose ${taken ? 'not taken' : 'taken'}`,
  );
}

describe('JournalScreen medications card', () => {
  it('shows a loading message while the day loads', async () => {
    const data = fakeJournal({});
    data.getDay.mockImplementation(() => new Promise(() => {}));
    await render(
      <LocalDbHarness>
        <JournalScreen />
      </LocalDbHarness>,
    );
    expect(await screen.findByText('Loading this day…')).toBeOnTheScreen();
  });

  it('shows an error with a retry button when the day fails to load', async () => {
    await renderScreen([]); // no day to read: the read fails
    expect(
      await screen.findByText("Couldn't load this day."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('today: one chip per dose with its time, a count and a progress bar (story #1 criterion 1)', async () => {
    await renderScreen([dayMock(TODAY, [true, false], [true, false, false])]);

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(screen.getByText('8:00 AM')).toBeOnTheScreen();
    expect(screen.getByText('8:00 PM')).toBeOnTheScreen();
    expect(screen.getByText('7:00 AM')).toBeOnTheScreen();
    expect(screen.getByText('1:00 PM')).toBeOnTheScreen();
    expect(screen.getByText('7:00 PM')).toBeOnTheScreen();

    expect(screen.getAllByTestId('dose-chip-taken')).toHaveLength(2);
    expect(screen.getAllByTestId('dose-chip-pending')).toHaveLength(3);
    expect(iconName(doseChip('Riluzole', '8:00 AM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(iconName(doseChip('Riluzole', '8:00 PM', false))).toBe(
      'ellipse-outline',
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('journal-progress-fill').props.style,
      ),
    ).toEqual(expect.objectContaining({ width: '40%' }));
    // Nothing is missed or future today.
    expect(screen.queryByText(/missed/i)).toBeNull();
    expect(screen.queryByText('Future')).toBeNull();
  });

  it("today: tapping an unticked chip ticks it, sending the dose's id (story #1 criterion 2)", async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
    ]);
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    expect(await screen.findByText('3/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('journal-progress-fill').props.style,
      ),
    ).toEqual(expect.objectContaining({ width: '60%' }));
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-noon', TODAY),
        true,
      ),
    );
  });

  it('today: tapping a ticked chip unticks it (story #1 criterion 3)', async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, false], [true, true, false]),
    ]);
    await screen.findByText('3/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', true));

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-noon', TODAY),
        false,
      ),
    );
  });

  it('criterion 9: a uniform day shows the dose beside the name, times only on the chips', async () => {
    await renderScreen([dayMock(TODAY, [true, false], [true, false, false])]);
    await screen.findByText('2/5 taken');

    expect(screen.getByText('10 mg')).toBeOnTheScreen();
    expect(screen.getByText('7:00 AM')).toBeOnTheScreen();
    expect(screen.queryByText('7:00 AM · 10 mg')).toBeNull();
  });

  it('criteria 4 and 9: a day with two doses shows each time with its own dose', async () => {
    const mixed = dayMock(TODAY, [true, false], [true, false, false]);
    const baclofen = mixed.held.medications[1];
    baclofen.doses[1] = doseRow('bac-noon', TODAY, '13:00', '20 mg', false);
    baclofen.doses[2] = doseRow('bac-pm', TODAY, '19:00', '20 mg', false);
    await renderScreen([mixed]);
    await screen.findByText('2/5 taken');

    expect(screen.getByText('7:00 AM · 10 mg')).toBeOnTheScreen();
    expect(screen.getByText('1:00 PM · 20 mg')).toBeOnTheScreen();
    expect(screen.getByText('7:00 PM · 20 mg')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Mark Baclofen 1:00 PM 20 mg dose taken'),
    ).toBeOnTheScreen();
    // Riluzole's day is uniform: its times stay bare.
    expect(screen.getByText('8:00 AM')).toBeOnTheScreen();
  });

  it('criterion 5: a past day with an unticked dose is neutral: no "missed" wording, no alert icon, no red', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, false, false]),
    ]);
    await screen.findByText('5/5 taken');

    fireEvent.press(screen.getByText('27'));

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(screen.queryByText(/missed/i)).toBeNull();
    expect(screen.queryByTestId('dose-chip-missed')).toBeNull();
    expect(screen.getAllByTestId('dose-chip-pending')).toHaveLength(3);
    expect(iconName(doseChip('Baclofen', '7:00 AM', false))).toBe(
      'ellipse-outline',
    );
  });

  it('a past day: tapping an unticked chip ticks it (story #1 criterion 4)', async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [false, true, true]),
    ]);
    await screen.findByText('5/5 taken');
    fireEvent.press(screen.getByText('27'));
    await screen.findByText('4/5 taken');

    fireEvent.press(doseChip('Baclofen', '7:00 AM', false));

    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(screen.queryByTestId('dose-chip-missed')).toBeNull();
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-am', YESTERDAY),
        true,
      ),
    );
  });

  it('a future day: Future tag, clock icons, "n scheduled", no bar, taps do nothing (story #1 criterion 9)', async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-12-05', [false, false], [false, false, false]),
      dayMock(TOMORROW, [false, false], [false, false, false]),
    ]);
    await screen.findByText('5/5 taken');

    // Tomorrow (Sunday 29) is in the next week: step forward a week, then pick the 29th.
    fireEvent.press(screen.getByLabelText('Next week'));
    await screen.findByText('5 scheduled');
    fireEvent.press(screen.getByText('29'));
    await screen.findByText('Sunday, November 29, 2026');
    expect(await screen.findByText('5 scheduled')).toBeOnTheScreen();
    expect(screen.getByText('Future')).toBeOnTheScreen();
    expect(screen.queryByText(/taken$/)).toBeNull();
    expect(screen.queryByTestId('journal-progress-fill')).toBeNull();
    expect(screen.getAllByTestId('dose-chip-future')).toHaveLength(5);
    expect(screen.queryByTestId('dose-chip-taken')).toBeNull();
    expect(screen.queryByTestId('dose-chip-pending')).toBeNull();

    fireEvent.press(screen.getAllByTestId('dose-chip-future')[0]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(data.setDoseTaken).not.toHaveBeenCalled();
    expect(screen.getByText('5 scheduled')).toBeOnTheScreen();
  });

  it('when the save fails the chip goes back and a message says so (story #1 criterion 12)', async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
    ]);
    data.setDoseTaken.mockRejectedValue(new Error('Unavailable'));
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith({
        type: 'error',
        text1: 'Could not save this dose. Try again.',
      }),
    );
    expect(screen.getByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
  });
});

// Each day lists its own stored dose rows; ticking is by the row's id.
const THREE_WEEKS_AGO = '2026-11-07';

// Steps back a week at a time, waiting for each week before the next tap (each tap reads the
// selected day of the last render).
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

describe('JournalScreen medications card, dose rows (issue #3)', () => {
  it('criterion 5: on today, tapping an unticked dose ticks it and the count goes up by one; tapping again unticks it', async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, false], [true, false, false]),
    ]);
    await screen.findByText('2/5 taken');

    fireEvent.press(doseChip('Baclofen', '1:00 PM', false));

    expect(await screen.findByText('3/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', true))).toBe(
      'checkmark-circle-outline',
    );
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-noon', TODAY),
        true,
      ),
    );

    fireEvent.press(doseChip('Baclofen', '1:00 PM', true));

    expect(await screen.findByText('2/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '1:00 PM', false))).toBe(
      'ellipse-outline',
    );
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-noon', TODAY),
        false,
      ),
    );
  });

  it('dose rows: a past day shows the dose that applied that day, from its own rows (criteria 1 and 2 on the device)', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-11-21', [true, true], [true, true, true], '10 mg'),
      dayMock('2026-11-14', [true, true], [true, true, true], '5 mg'),
      dayMock(THREE_WEEKS_AGO, [true, true], [true, true, true], '5 mg'),
    ]);
    await screen.findByText('5/5 taken');
    expect(screen.getByText('10 mg')).toBeOnTheScreen();

    await goBackThreeWeeks();

    expect(
      await screen.findByText('Saturday, November 7, 2026'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('5 mg')).toBeOnTheScreen();
    expect(screen.queryByText('10 mg')).toBeNull();
    expect(screen.getByText('50 mg')).toBeOnTheScreen();
  });

  it("dose rows: ticking a past dose keeps that day's dosage, also after leaving the day and coming back (criterion 4 on the device)", async () => {
    const data = await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock('2026-11-21', [true, true], [true, true, true], '10 mg'),
      dayMock('2026-11-14', [true, true], [true, true, true], '5 mg'),
      dayMock(THREE_WEEKS_AGO, [true, true], [false, true, true], '5 mg'),
    ]);
    await screen.findByText('5/5 taken');
    await goBackThreeWeeks();
    await screen.findByText('4/5 taken');

    fireEvent.press(doseChip('Baclofen', '7:00 AM', false));

    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(screen.getByText('5 mg')).toBeOnTheScreen();
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('bac-am', THREE_WEEKS_AGO),
        true,
      ),
    );

    fireEvent.press(screen.getByLabelText('Next week'));
    await screen.findByText('Saturday, November 14, 2026');
    fireEvent.press(screen.getByLabelText('Previous week'));

    expect(
      await screen.findByText('Saturday, November 7, 2026'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('5/5 taken')).toBeOnTheScreen();
    expect(iconName(doseChip('Baclofen', '7:00 AM', true))).toBe(
      'checkmark-circle-outline',
    );
    expect(screen.getByText('5 mg')).toBeOnTheScreen();
  });
});

describe('JournalScreen "Open Journal" request (issue #5)', () => {
  it('shows today again when another tab asks for it, and keeps its day otherwise', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [true, true, true]),
    ]);
    await screen.findByText('5/5 taken');
    await fireEvent.press(screen.getByText('27'));
    expect(
      await screen.findByText('Friday, November 27, 2026'),
    ).toBeOnTheScreen();

    // Rendering again without a request keeps the day.
    await act(async () => {});
    expect(screen.getByText('Friday, November 27, 2026')).toBeOnTheScreen();

    await act(async () => {
      useJournalRequests.getState().showToday();
    });

    expect(
      await screen.findByText('Today — Saturday, November 28, 2026'),
    ).toBeOnTheScreen();

    // The request is spent: picking another day afterwards sticks.
    await act(async () => {});
    await fireEvent.press(screen.getByText('27'));
    expect(
      await screen.findByText('Friday, November 27, 2026'),
    ).toBeOnTheScreen();
  });
});

describe('JournalScreen "View in Journal" request (issue #17)', () => {
  it('opens on the day another tab asks for, and a later "today" request returns to today', async () => {
    await renderScreen([
      dayMock(TODAY, [true, true], [true, true, true]),
      dayMock(YESTERDAY, [true, true], [true, true, true]),
    ]);
    await screen.findByText('5/5 taken');

    await act(async () => {
      useJournalRequests.getState().showDate(YESTERDAY);
    });
    expect(
      await screen.findByText('Friday, November 27, 2026'),
    ).toBeOnTheScreen();

    await act(async () => {
      useJournalRequests.getState().showToday();
    });
    expect(
      await screen.findByText('Today — Saturday, November 28, 2026'),
    ).toBeOnTheScreen();
  });
});

describe('JournalScreen appointments card (issue #4)', () => {
  it('criterion 5: a visit shows on its day with its title and its local time of day', async () => {
    const day = dayView(TODAY, [true, false], [true, false, false]);
    await renderScreen([
      {
        date: TODAY,
        day: () => ({
          ...day,
          appointments: [
            {
              providerName: 'Dr. Test',
              id: 'v1',
              timeOfDay: '10:00',
              outcome: null,
              visitSummary: null,
              logged: false,
              appointment: { id: 'a1', title: 'QA one-off' },
            },
          ],
        }),
      },
    ]);

    expect(await screen.findByText('QA one-off')).toBeOnTheScreen();
    expect(screen.getByText('10:00 AM')).toBeOnTheScreen();
    expect(
      screen.queryByText('No appointments scheduled for this day.'),
    ).not.toBeOnTheScreen();
  });
});

// The daily reflection form and read view.
type Entry = {
  overallFeeling: 'GOOD' | 'MODERATE' | 'DIFFICULT';
  notes: string | null;
  energyLevel: number | null;
  symptoms: string[];
  topics: string[];
};

// A day whose reflection is whatever `store.entry` holds when the day is read, so a save shows up
// in the read view.
function reflectionDay(date: string, store: { entry: Entry | null }): Fixture {
  return {
    date,
    day: () => ({
      ...dayView(date, [true, true], [true, true, true]),
      journalEntry: store.entry ? { id: 'e1', ...store.entry } : null,
    }),
  };
}

const SAVED: Entry = {
  overallFeeling: 'DIFFICULT',
  notes: 'Cramps after lunch',
  energyLevel: 2,
  symptoms: ['Fatigue', 'Cramping'],
  topics: ['Family', 'nutrition', 'breathing'],
};

async function openReflectionDay(
  date: string,
  store: { entry: Entry | null },
  extra: readonly Fixture[] = [],
) {
  const data = await renderScreen([
    reflectionDay(TODAY, { entry: null }),
    reflectionDay(date, store),
    ...extra,
  ]);
  await screen.findByText('5/5 taken');
  if (date !== TODAY) {
    await press(screen.getByText(String(Number(date.slice(8)))));
    // The day's own form or read view (today's form is on screen until this day has loaded).
    await screen.findByText(
      store.entry
        ? 'WRITTEN REFLECTION'
        : `Write about November ${Number(date.slice(8))}`,
    );
  }
  return data;
}

// Fire the event, then let React and the data layer settle (their updates land outside act otherwise).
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

function button(name: string) {
  return screen.getByRole('button', { name });
}

function selected(element: ReturnType<typeof screen.getByText>) {
  expect(element).toBeSelected();
}

describe('JournalScreen reflection (issue #10)', () => {
  it('criterion 1: a past day with no reflection shows the whole new-reflection form', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });

    expect(await screen.findByText('NEW REFLECTION')).toBeOnTheScreen();
    expect(screen.getByText('Write about November 27')).toBeOnTheScreen();
    for (const text of [
      'OVERALL FEELING',
      'Good Day',
      'Moderate',
      'Difficult',
      'ENERGY',
      '3 / 5',
      'SYMPTOMS NOTICED',
      '+ Fatigue',
      '+ Hand weakness',
      '+ Cramping',
      '+ Dysphagia',
      '+ Breathlessness',
      '+ Pain',
      'Saved to your private care timeline',
      'Save entry',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    for (let level = 1; level <= 5; level++) {
      expect(screen.getByLabelText(`Energy level ${level}`)).toBeOnTheScreen();
    }
    expect(
      screen.getByPlaceholderText(
        'Start writing… How did your body feel? What helped today? Note any changes, wins, or questions for your care team.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(/TOPICS/)).toBeOnTheScreen();
    expect(screen.getByText('(separate with commas)')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Family, nutrition, breathing'),
    ).toBeOnTheScreen();
  });

  it('criterion 2: "Save entry" is disabled until a feeling is chosen, then enabled and the feeling highlighted', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');

    expect(screen.getByText('Save entry')).toBeDisabled();
    await press(button('Moderate'));

    selected(button('Moderate'));
    expect(screen.getByText('Save entry')).toBeEnabled();
    expect(button('Good Day')).not.toBeSelected();
  });

  it('criterion 3: tapping an energy level highlights that button and every one below it and updates the label', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');
    const level = (n: number) => screen.getByLabelText(`Energy level ${n}`);

    await press(level(2));
    expect(screen.getByText('2 / 5')).toBeOnTheScreen();
    selected(level(1));
    selected(level(2));
    expect(level(3)).not.toBeSelected();

    await press(level(4));
    expect(screen.getByText('4 / 5')).toBeOnTheScreen();
    [1, 2, 3, 4].forEach((n) => selected(level(n)));
    expect(level(5)).not.toBeSelected();
  });

  it('criterion 4: a symptom chip turns solid with a tick and goes back when tapped again', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');

    await press(button('+ Fatigue'));
    await press(button('+ Pain'));
    expect(screen.getByText('✓ Fatigue')).toBeOnTheScreen();
    expect(screen.getByText('✓ Pain')).toBeOnTheScreen();
    selected(button('✓ Pain'));

    await press(button('✓ Pain'));
    expect(screen.getByText('+ Pain')).toBeOnTheScreen();
    expect(screen.queryByText('✓ Pain')).toBeNull();
    expect(screen.getByText('✓ Fatigue')).toBeOnTheScreen();
  });

  it("saving sends the cleaned values with the phone's today, then shows the read view (criterion 5 on the screen)", async () => {
    const store: { entry: Entry | null } = { entry: null };
    const data = await openReflectionDay(YESTERDAY, store);
    data.saveEntry.mockImplementation(async () => {
      store.entry = SAVED;
    });
    await screen.findByText('NEW REFLECTION');

    await press(button('Difficult'));
    await press(screen.getByLabelText('Energy level 2'));
    await press(button('+ Fatigue'));
    await press(button('+ Cramping'));
    await type(
      screen.getByPlaceholderText(/Start writing/),
      'Cramps after lunch',
    );
    await type(
      screen.getByPlaceholderText('Family, nutrition, breathing'),
      'Family, nutrition , , breathing',
    );
    await press(button('Save entry'));

    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(data.saveEntry).toHaveBeenCalledTimes(1);
    expect(data.saveEntry).toHaveBeenCalledWith(expect.anything(), {
      entryDate: YESTERDAY,
      overallFeeling: 'DIFFICULT',
      notes: 'Cramps after lunch',
      energyLevel: 2,
      symptoms: ['Fatigue', 'Cramping'],
      topics: ['Family', 'nutrition', 'breathing'],
    });
    expect(screen.getByText('Daily log')).toBeOnTheScreen();
    expect(screen.getByText('Difficult · Energy 2 / 5')).toBeOnTheScreen();
    expect(screen.getByText('Edit entry')).toBeOnTheScreen();
    expect(screen.getByText('SYMPTOMS')).toBeOnTheScreen();
    expect(screen.getByText('Fatigue')).toBeOnTheScreen();
    expect(screen.getByText('Cramping')).toBeOnTheScreen();
    expect(screen.getByText('Cramps after lunch')).toBeOnTheScreen();
    expect(screen.getByText('#Family')).toBeOnTheScreen();
    expect(screen.getByText('#nutrition')).toBeOnTheScreen();
    expect(screen.getByText('#breathing')).toBeOnTheScreen();
    expect(screen.queryByText('#')).toBeNull();
    expect(screen.queryByText('NEW REFLECTION')).toBeNull();
  });

  it('criterion 6: "Edit entry" opens the form prefilled, with Cancel and Update entry', async () => {
    await openReflectionDay(YESTERDAY, { entry: SAVED });
    await press(await screen.findByRole('button', { name: 'Edit entry' }));

    expect(screen.getByText('EDITING SAVED ENTRY')).toBeOnTheScreen();
    selected(button('Difficult'));
    expect(screen.getByText('2 / 5')).toBeOnTheScreen();
    expect(screen.getByText('✓ Fatigue')).toBeOnTheScreen();
    expect(screen.getByText('✓ Cramping')).toBeOnTheScreen();
    expect(screen.getByText('+ Pain')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Cramps after lunch')).toBeOnTheScreen();
    expect(
      screen.getByDisplayValue('Family, nutrition, breathing'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Update entry')).toBeOnTheScreen();
  });

  it('criterion 7: Cancel drops the changes and the read view shows the saved note', async () => {
    await openReflectionDay(YESTERDAY, { entry: SAVED });
    await press(await screen.findByRole('button', { name: 'Edit entry' }));

    await type(
      screen.getByDisplayValue('Cramps after lunch'),
      'Something else',
    );
    await press(button('Cancel'));

    expect(screen.getByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(screen.getByText('Cramps after lunch')).toBeOnTheScreen();
    expect(screen.queryByText('Something else')).toBeNull();
  });

  it('updating sends the changed values and the read view shows them (criterion 8 on the screen)', async () => {
    const store: { entry: Entry | null } = { entry: SAVED };
    const updated: Entry = {
      ...SAVED,
      energyLevel: 3,
      symptoms: ['Fatigue'],
    };
    const data = await openReflectionDay(YESTERDAY, store);
    data.saveEntry.mockImplementation(async () => {
      store.entry = updated;
    });
    await press(await screen.findByRole('button', { name: 'Edit entry' }));

    await press(screen.getByLabelText('Energy level 3'));
    await press(button('✓ Cramping'));
    await press(button('Update entry'));

    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(data.saveEntry).toHaveBeenCalledTimes(1);
    expect(data.saveEntry).toHaveBeenCalledWith(expect.anything(), {
      entryDate: YESTERDAY,
      overallFeeling: 'DIFFICULT',
      notes: 'Cramps after lunch',
      energyLevel: 3,
      symptoms: ['Fatigue'],
      topics: ['Family', 'nutrition', 'breathing'],
    });
    expect(screen.getByText('Difficult · Energy 3 / 5')).toBeOnTheScreen();
    expect(screen.getByText('Fatigue')).toBeOnTheScreen();
    expect(screen.queryByText('Cramping')).toBeNull();
  });

  it('criterion 9: on today the form title reads "How was today?"', async () => {
    await renderScreen([reflectionDay(TODAY, { entry: SAVED })]);
    await press(await screen.findByRole('button', { name: 'Edit entry' }));

    expect(screen.getByText('EDITING SAVED ENTRY')).toBeOnTheScreen();
    expect(screen.getByText('How was today?')).toBeOnTheScreen();
    expect(screen.queryByText(/Write about/)).toBeNull();
  });

  it('criterion 10: the form has no Dictate or Voice note button', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');

    expect(screen.queryByText(/dictate/i)).toBeNull();
    expect(screen.queryByText(/voice note/i)).toBeNull();
  });

  it('criterion 11: a reflection with no symptoms and no topics shows the line, with no SYMPTOMS label or tag row', async () => {
    await openReflectionDay(YESTERDAY, {
      entry: {
        overallFeeling: 'GOOD',
        notes: 'Quiet day',
        energyLevel: 4,
        symptoms: [],
        topics: [],
      },
    });

    expect(
      await screen.findByText('Good Day · Energy 4 / 5'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('SYMPTOMS')).toBeNull();
    expect(screen.queryByText(/^#/)).toBeNull();
  });

  it('a reflection saved before the energy field shows the feeling alone and edits with energy 3', async () => {
    await openReflectionDay(YESTERDAY, {
      entry: { ...SAVED, energyLevel: null },
    });

    expect(await screen.findByText('Difficult')).toBeOnTheScreen();
    expect(screen.queryByText(/Energy/)).toBeNull();
    await press(button('Edit entry'));
    expect(screen.getByText('3 / 5')).toBeOnTheScreen();
  });

  it('criterion 12: when the save fails the form stays filled in and a message says so', async () => {
    const data = await openReflectionDay(YESTERDAY, { entry: null });
    data.saveEntry.mockRejectedValue(new Error('Unavailable'));
    await screen.findByText('NEW REFLECTION');
    await press(button('Moderate'));
    await type(screen.getByPlaceholderText(/Start writing/), 'Tired today');
    await press(button('+ Pain'));

    await press(button('Save entry'));

    expect(
      await screen.findByText('Could not save your reflection. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Tired today')).toBeOnTheScreen();
    expect(screen.getByText('✓ Pain')).toBeOnTheScreen();
    selected(button('Moderate'));
    expect(screen.getByText('Save entry')).toBeEnabled();
    expect(screen.queryByText('WRITTEN REFLECTION')).toBeNull();
  });

  it('issue #72 criterion 1: a note of 10,001 characters is refused with the limit named, the form stays open and nothing is sent', async () => {
    const data = await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');
    await press(button('Moderate'));
    await type(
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
    expect(
      screen.queryByText('Could not save your reflection. Try again.'),
    ).toBeNull();
    expect(data.saveEntry).not.toHaveBeenCalled();
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('issue #72 criterion 1: editing the note clears the too-long message, and it replaces an earlier save error', async () => {
    const data = await openReflectionDay(YESTERDAY, { entry: null });
    data.saveEntry.mockRejectedValue(new Error('Unavailable'));
    await screen.findByText('NEW REFLECTION');
    await press(button('Moderate'));
    const input = screen.getByPlaceholderText(/Start writing/);
    await type(input, 'short');
    await press(button('Save entry'));
    await screen.findByText('Could not save your reflection. Try again.');

    await type(input, 'a'.repeat(JOURNAL_NOTE_MAX_LENGTH + 1));
    await press(button('Save entry'));
    expect(
      await screen.findByText(
        'The note is too long (up to 10,000 characters).',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText('Could not save your reflection. Try again.'),
    ).toBeNull();

    await type(input, 'shorter now');
    expect(
      screen.queryByText('The note is too long (up to 10,000 characters).'),
    ).toBeNull();
  });

  it('issue #72 criterion 1: a note of exactly 10,000 characters is saved', async () => {
    const data = await openReflectionDay(YESTERDAY, { entry: null });
    await screen.findByText('NEW REFLECTION');
    await press(button('Moderate'));
    await type(
      screen.getByPlaceholderText(/Start writing/),
      'a'.repeat(JOURNAL_NOTE_MAX_LENGTH),
    );

    await press(button('Save entry'));

    await waitFor(() =>
      expect(data.saveEntry).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          notes: 'a'.repeat(JOURNAL_NOTE_MAX_LENGTH),
        }),
      ),
    );
    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith({
        type: 'success',
        text1: 'Entry saved',
      }),
    );
    expect(screen.queryByText(/too long/)).toBeNull();
  });

  it('a failed refresh after a successful save does not report a failed save', async () => {
    // The day loads once, then every later read of it (the refresh after the save) fails.
    let reads = 0;
    const yesterday = reflectionDay(YESTERDAY, { entry: null });
    const data = await renderScreen([
      reflectionDay(TODAY, { entry: null }),
      {
        date: YESTERDAY,
        day: () => {
          reads += 1;
          if (reads > 1) throw new Error('Unavailable');
          return yesterday.day();
        },
      },
    ]);
    data.saveEntry.mockResolvedValue(undefined);
    await screen.findByText('5/5 taken');
    await press(screen.getByText(String(Number(YESTERDAY.slice(8)))));
    await screen.findByText('NEW REFLECTION');
    await press(button('Moderate'));

    await press(button('Save entry'));

    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith({
        type: 'success',
        text1: 'Entry saved',
      }),
    );
    expect(
      screen.queryByText('Could not save your reflection. Try again.'),
    ).toBeNull();
  });
});

describe('JournalScreen future day (issue #11)', () => {
  const MESSAGE = 'Journal entries can only be made for today or past dates.';

  function expectNoReflectionForm() {
    expect(screen.queryByText('NEW REFLECTION')).toBeNull();
    expect(screen.queryByText('Save entry')).toBeNull();
    expect(screen.queryByText('WRITTEN REFLECTION')).toBeNull();
    expect(screen.queryByPlaceholderText(/^Start writing/)).toBeNull();
  }

  it('criterion 1: tomorrow shows the shaded message and the Future tag, with no reflection form', async () => {
    await openReflectionDay(TODAY, { entry: null }, [
      reflectionDay(TOMORROW, { entry: null }),
    ]);
    fireEvent.press(screen.getByLabelText('Next week'));
    await settle();
    await press(screen.getByText('29'));

    expect(await screen.findByText(MESSAGE)).toBeOnTheScreen();
    expect(screen.getByTestId('journal-future-card')).toBeOnTheScreen();
    expect(screen.getByText('Future')).toBeOnTheScreen();
    expectNoReflectionForm();
  });

  it('criterion 2: a day in the next week shows the same message and nothing to type or save', async () => {
    await openReflectionDay(TODAY, { entry: null }, [
      reflectionDay('2026-12-02', { entry: null }),
      reflectionDay('2026-12-05', { entry: null }),
    ]);
    fireEvent.press(screen.getByLabelText('Next week'));
    await settle();
    await press(screen.getByText('2'));
    expect(await screen.findByText(MESSAGE)).toBeOnTheScreen();
    expect(screen.getByText('Future')).toBeOnTheScreen();
    expectNoReflectionForm();
    expect(screen.queryByRole('button', { name: 'Save entry' })).toBeNull();
  });

  it('criterion 3: today shows the reflection form, not the message', async () => {
    await openReflectionDay(TODAY, { entry: null });
    expect(await screen.findByText('How was today?')).toBeOnTheScreen();
    expect(screen.getByText('Save entry')).toBeOnTheScreen();
    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(screen.queryByText('Future')).toBeNull();
  });

  it("criterion 3: today's saved reflection shows in the read view, not the message", async () => {
    await renderScreen([reflectionDay(TODAY, { entry: SAVED })]);
    expect(await screen.findByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });

  it('criterion 4: yesterday shows the reflection form, not the message', async () => {
    await openReflectionDay(YESTERDAY, { entry: null });
    expect(screen.getByText('Write about November 27')).toBeOnTheScreen();
    expect(screen.getByText('Save entry')).toBeOnTheScreen();
    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(screen.queryByText('Future')).toBeNull();
  });

  it("criterion 4: yesterday's saved reflection shows in the read view, not the message", async () => {
    await openReflectionDay(YESTERDAY, { entry: SAVED });
    expect(screen.getByText('WRITTEN REFLECTION')).toBeOnTheScreen();
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });
});

describe('JournalScreen medication day note (issue #9)', () => {
  const NOTE = 'Took evening dose an hour late';
  const NONE: Taken = [false, false];
  const NONE3: Taken = [false, false, false];

  async function openToday(notes?: {
    riluzole?: string | null;
    baclofen?: string | null;
  }) {
    const data = await renderScreen([
      dayMock(TODAY, NONE, NONE3, undefined, notes),
    ]);
    await screen.findByText('0/5 taken');
    return data;
  }

  function riluzoleButton(name: 'Add note' | 'Edit note') {
    return screen.getByLabelText(`${name.split(' ')[0]} note for Riluzole`);
  }

  it('criterion 1: every medication on today has an "Add note" button with a pencil icon', async () => {
    await openToday();
    expect(screen.getAllByText('Add note')).toHaveLength(2);
    expect(screen.getByLabelText('Add note for Riluzole')).toBeOnTheScreen();
    expect(screen.getByLabelText('Add note for Baclofen')).toBeOnTheScreen();
    expect(
      within(screen.getByLabelText('Add note for Riluzole')).getByText(
        'Add note',
      ),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByLabelText('Add note for Riluzole')).getByTestId(
        'note-button-icon',
      ).props.name,
    ).toBe('pencil-outline');
  });

  it('criterion 2: "Add note" opens the editor with its label, placeholder, Cancel and Save note', async () => {
    await openToday();
    await press(riluzoleButton('Add note'));

    expect(screen.getByText('DOSE OR TOLERANCE NOTE')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText(
        'Note late dose, held dose, swallowing difficulty, or side effects...',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save note')).toBeOnTheScreen();
    expect(screen.queryByText('Clear note')).toBeNull();
  });

  it('the note input is limited to the shared cap', async () => {
    await openToday();
    await press(riluzoleButton('Add note'));
    expect(
      screen.getByLabelText('Dose or tolerance note').props.maxLength,
    ).toBe(MEDICATION_NOTE_MAX_LENGTH);
  });

  it('criterion 3: saving sends the note with the day and today, closes the editor, shows the note and "Edit note"', async () => {
    const data = await openToday();
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), NOTE);
    await press(screen.getByText('Save note'));

    expect(await screen.findByText(NOTE)).toBeOnTheScreen();
    expect(data.setMedicationNote).toHaveBeenCalledWith(
      expect.anything(),
      'm-ril',
      TODAY,
      NOTE,
    );
    expect(screen.queryByText('DOSE OR TOLERANCE NOTE')).toBeNull();
    expect(screen.getByLabelText('Edit note for Riluzole')).toBeOnTheScreen();
  });

  it('criterion 3: the Journal scroll view lets a tap on "Save note" through while the keyboard is open', async () => {
    await openToday();
    await press(riluzoleButton('Add note'));

    // A real keyboard cannot be opened in a unit test. With the default ('never') the first tap only
    // dismisses the keyboard, so this prop is what the device behaviour depends on.
    expect(
      screen.getByTestId('journal-scroll').props.keyboardShouldPersistTaps,
    ).toBe('handled');
  });

  it('criterion 6: the Journal scroll view keeps a field 24 points above the keyboard (one mechanism, no iOS-only inset prop) and dismisses it on drag', async () => {
    await openToday();

    // The keyboard library's scroll view does the lifting on both platforms (shared/ui/keyboardScroll.ts);
    // the iOS-only inset prop would be a second mechanism on top of it.
    const props = screen.getByTestId('journal-scroll').props;
    expect(props.bottomOffset).toBe(24);
    expect(props.automaticallyAdjustKeyboardInsets).toBeUndefined();
    expect(props.keyboardDismissMode).toBe('on-drag');
  });

  it('criterion 5: "Edit note" opens the editor filled in with "Clear note"; saving new text shows it', async () => {
    const data = await openToday({ riluzole: NOTE });
    expect(screen.getByText(NOTE)).toBeOnTheScreen();
    await press(riluzoleButton('Edit note'));

    expect(screen.getByDisplayValue(NOTE)).toBeOnTheScreen();
    expect(screen.getByText('Clear note')).toBeOnTheScreen();
    expect(
      StyleSheet.flatten(screen.getByText('Clear note').props.style),
    ).toEqual(expect.objectContaining({ color: '#C0392B' }));

    await type(
      screen.getByLabelText('Dose or tolerance note'),
      'Held the evening dose',
    );
    await press(screen.getByText('Save note'));

    expect(await screen.findByText('Held the evening dose')).toBeOnTheScreen();
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(data.setMedicationNote).toHaveBeenCalledWith(
      expect.anything(),
      'm-ril',
      TODAY,
      'Held the evening dose',
    );
  });

  it('criterion 6: "Clear note" removes the note and the button reads "Add note" again', async () => {
    const data = await openToday({ riluzole: NOTE });
    await press(riluzoleButton('Edit note'));
    await press(screen.getByText('Clear note'));

    await waitFor(() =>
      expect(screen.queryByText('DOSE OR TOLERANCE NOTE')).toBeNull(),
    );
    expect(data.setMedicationNote).toHaveBeenCalledWith(
      expect.anything(),
      'm-ril',
      TODAY,
      '',
    );
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(screen.queryByDisplayValue(NOTE)).toBeNull();
    expect(screen.getByLabelText('Add note for Riluzole')).toBeOnTheScreen();
  });

  it('criterion 7: "Cancel" closes the editor and the card shows what it showed before', async () => {
    await openToday({ riluzole: NOTE });
    await press(riluzoleButton('Edit note'));
    await type(
      screen.getByLabelText('Dose or tolerance note'),
      'Something else',
    );
    await press(screen.getByText('Cancel'));

    expect(screen.queryByText('DOSE OR TOLERANCE NOTE')).toBeNull();
    expect(screen.getByText(NOTE)).toBeOnTheScreen();
    expect(screen.queryByText('Something else')).toBeNull();
    expect(screen.getByLabelText('Edit note for Riluzole')).toBeOnTheScreen();
  });

  it('criterion 7: "Cancel" on an empty note leaves "Add note" and no note text', async () => {
    await openToday();
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), 'Typed');
    await press(screen.getByText('Cancel'));

    expect(screen.queryByText('Typed')).toBeNull();
    expect(screen.getAllByText('Add note')).toHaveLength(2);
  });

  it('criterion 9: saving a note does not change the "<taken>/<total> taken" count', async () => {
    await openToday();
    expect(screen.getByText('0/5 taken')).toBeOnTheScreen();
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), NOTE);
    await press(screen.getByText('Save note'));

    expect(await screen.findByText(NOTE)).toBeOnTheScreen();
    expect(screen.getByText('0/5 taken')).toBeOnTheScreen();
    expect(screen.queryAllByTestId('dose-chip-taken')).toHaveLength(0);
  });

  it('criterion 8 (screen side): a note on yesterday is sent for yesterday and not shown on today', async () => {
    const data = await renderScreen([
      dayMock(TODAY, NONE, NONE3),
      dayMock(YESTERDAY, NONE, NONE3),
    ]);
    await screen.findByText('0/5 taken');
    await press(screen.getByText('27'));
    await screen.findByText('0/5 taken');
    await press(screen.getByLabelText('Add note for Baclofen'));
    await type(screen.getByLabelText('Dose or tolerance note'), NOTE);
    await press(screen.getByText('Save note'));
    expect(await screen.findByText(NOTE)).toBeOnTheScreen();
    expect(data.setMedicationNote).toHaveBeenCalledWith(
      expect.anything(),
      'm-bac',
      YESTERDAY,
      NOTE,
    );

    await press(screen.getByText('28'));
    await screen.findByText('0/5 taken');
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('criterion 10: tomorrow has no "Add note" button on any medication', async () => {
    await renderScreen([
      dayMock(TODAY, NONE, NONE3),
      dayMock(TOMORROW, NONE, NONE3),
    ]);
    await screen.findByText('0/5 taken');
    expect(screen.getAllByText('Add note')).toHaveLength(2);
    fireEvent.press(screen.getByLabelText('Next week'));
    await settle();
    await press(screen.getByText('29'));

    expect(await screen.findByText('Future')).toBeOnTheScreen();
    expect(screen.queryByText('Add note')).toBeNull();
    expect(screen.queryByText('Edit note')).toBeNull();
  });

  it('criterion 12: when the save fails the editor stays open with the text and a message says so', async () => {
    const data = await openToday();
    data.setMedicationNote.mockRejectedValue(new Error('Unavailable'));
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), NOTE);
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('Could not save this note. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue(NOTE)).toBeOnTheScreen();
    expect(screen.getByText('Save note')).toBeOnTheScreen();
  });

  it('criterion 12: a refusal keeps the editor but does not say to try again', async () => {
    const data = await openToday();
    data.setMedicationNote.mockRejectedValue(
      new LocalDataError('BAD_USER_INPUT', 'The date is after today.'),
    );
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), NOTE);
    await press(screen.getByText('Save note'));

    expect(
      await screen.findByText('This note could not be saved.'),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText('Could not save this note. Try again.'),
    ).toBeNull();
    expect(screen.getByDisplayValue(NOTE)).toBeOnTheScreen();
  });

  it('switching to another day closes the note editor and drops the draft', async () => {
    await renderScreen([
      dayMock(TODAY, NONE, NONE3),
      dayMock(YESTERDAY, NONE, NONE3),
      dayMock(YESTERDAY, NONE, NONE3),
    ]);
    await screen.findByText('0/5 taken');
    await press(riluzoleButton('Add note'));
    await type(screen.getByLabelText('Dose or tolerance note'), 'Draft');

    await press(screen.getByText('27'));
    await screen.findByText('0/5 taken');
    await press(screen.getByText('28'));
    await screen.findByText('0/5 taken');

    expect(screen.queryByText('DOSE OR TOLERANCE NOTE')).toBeNull();
    expect(screen.queryByDisplayValue('Draft')).toBeNull();
  });
});

describe('JournalScreen after midnight (story #28)', () => {
  // Captures the screen's AppState listener so a test can bring the app "back to the front".
  let appStateHandler: (state: string) => void;
  beforeEach(() => {
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateHandler = handler as (state: string) => void;
        return { remove: jest.fn() };
      });
  });
  afterEach(() => {
    jest.setSystemTime(new Date(2026, 10, 28, 12, 0, 0));
    jest.restoreAllMocks();
  });

  // The Journal is open on Saturday 28 Nov, the clock passes midnight, the app returns.
  async function openThenPassMidnight(fixtures: readonly Fixture[]) {
    const data = await renderScreen(fixtures);
    await screen.findByText('2/5 taken');
    jest.setSystemTime(new Date(2026, 10, 29, 0, 5, 0));
    await act(async () => appStateHandler('active'));
    return data;
  }

  const NEW_DAY = [
    dayMock(TODAY, [true, false], [true, false, false]),
    dayMock(TOMORROW, [false, false], [false, false, false]),
  ];

  it('criterion 1: the date line and week strip treat the new day as today, and the Today button selects it', async () => {
    await openThenPassMidnight(NEW_DAY);

    expect(
      await screen.findByText('Today — Sunday, November 29, 2026'),
    ).toBeOnTheScreen();
    // Sunday 29 starts a new week, so the strip now shows Nov 29 .. Dec 5.
    expect(screen.getByLabelText(/^Sunday, November 29/)).toBeOnTheScreen();
    // Go back a week and pick the old day, then "Today" returns to the new one.
    fireEvent.press(screen.getByLabelText('Previous week'));
    fireEvent.press(await screen.findByLabelText(/^Saturday, November 28/));
    expect(
      await screen.findByText('Saturday, November 28, 2026'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Today'));
    expect(
      await screen.findByText('Today — Sunday, November 29, 2026'),
    ).toBeOnTheScreen();
  });

  it('criterion 2: the new day has tappable pending chips and no Future tag or clock icon', async () => {
    await openThenPassMidnight(NEW_DAY);

    expect(await screen.findByText('0/5 taken')).toBeOnTheScreen();
    expect(screen.getAllByTestId('dose-chip-pending')).toHaveLength(5);
    expect(iconName(doseChip('Riluzole', '8:00 AM', false))).toBe(
      'ellipse-outline',
    );
    expect(screen.queryByText('Future')).toBeNull();
    expect(screen.queryByTestId('dose-chip-future')).toBeNull();
  });

  it('criterion 3: the day that just ended shows its unticked doses, neutral', async () => {
    await openThenPassMidnight(NEW_DAY);
    await screen.findByText('0/5 taken');

    fireEvent.press(screen.getByLabelText('Previous week'));
    fireEvent.press(await screen.findByLabelText(/^Saturday, November 28/));

    await waitFor(() =>
      expect(screen.getAllByTestId('dose-chip-pending')).toHaveLength(3),
    );
    expect(screen.queryByTestId('dose-chip-missed')).toBeNull();
  });

  it("criterion 4: tapping a dose on the new day ticks it, sends that day's dose and raises the count", async () => {
    const data = await openThenPassMidnight(NEW_DAY);
    await screen.findByText('0/5 taken');

    fireEvent.press(doseChip('Riluzole', '8:00 AM', false));

    expect(await screen.findByText('1/5 taken')).toBeOnTheScreen();
    await waitFor(() =>
      expect(data.setDoseTaken).toHaveBeenLastCalledWith(
        expect.anything(),
        doseId('ril-am', TOMORROW),
        true,
      ),
    );
  });
});
