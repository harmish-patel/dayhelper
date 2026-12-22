import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import JournalScreen from './JournalScreen';
import { useJournalRequests } from './journalStore';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import { fakeJournal } from '../../localdb/testing/fakeJournal';

// The Journal: prep notes of one visit. The screen is real, the session and the
// data layer's reads and writes are fake.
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
const FUTURE = '2026-12-02';

afterEach(() => jest.restoreAllMocks());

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

type Stored = { prepNotes: string | null };
type Saved = { occurrenceId: string; prepNotes: string | null };

// The day as the phone holds it: one visit.
function visitDay(stored: Stored, seriesNotes: string | null) {
  return {
    journalEntry: null,
    medications: [],
    careRoutines: [],
    appointments: [
      {
        providerName: 'Dr. Test',
        id: 'v1',
        timeOfDay: '10:00',
        outcome: null,
        visitSummary: null,
        logged: false,
        prepNotes: stored.prepNotes,
        appointment: { id: 'a1', title: 'QA prep', notes: seriesNotes },
      },
    ],
  };
}

function renderDay(
  date: string,
  stored: Stored,
  { seriesNotes = null, fail = false } = {} as {
    seriesNotes?: string | null;
    fail?: boolean;
  },
  calls: Saved[] = [],
) {
  useJournalRequests.setState({ request: 0, date });
  const data = fakeJournal({
    get [date]() {
      return visitDay(stored, seriesNotes);
    },
  });
  data.setPrepNotes.mockImplementation(async (_db, occurrenceId, prepNotes) => {
    if (fail) throw new Error('Unavailable');
    calls.push({ occurrenceId, prepNotes });
    stored.prepNotes = prepNotes;
  });
  return render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
  );
}

const PLACEHOLDER = 'Questions to ask, things to bring, or what to prepare...';

describe('Journal, prep notes of a visit (issue #19)', () => {
  it('criterion 1: a future visit with no notes has "Add prep" and no "PREP:" line', async () => {
    await renderDay(FUTURE, { prepNotes: null });

    expect(await screen.findByText('Add prep')).toBeOnTheScreen();
    expect(screen.queryByText(/PREP:/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Edit prep')).not.toBeOnTheScreen();
  });

  it('criterion 2: "Add prep" opens the editor with the design label, placeholder, Cancel and Save prep notes', async () => {
    await renderDay(FUTURE, { prepNotes: null });

    await fireEvent.press(await screen.findByText('Add prep'));

    expect(
      screen.getByText('PRE-VISIT PREP NOTES & QUESTIONS'),
    ).toBeOnTheScreen();
    expect(screen.getByPlaceholderText(PLACEHOLDER)).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save prep notes')).toBeOnTheScreen();
  });

  it('criterion 3: saving shows "PREP: <text>", the button reads "Edit prep", and the visit id and text were sent', async () => {
    const calls: Saved[] = [];
    await renderDay(FUTURE, { prepNotes: null }, {}, calls);

    await fireEvent.press(await screen.findByText('Add prep'));
    await fireEvent.changeText(
      screen.getByLabelText('Prep notes'),
      'Ask about feeding tube timing',
    );
    await fireEvent.press(screen.getByText('Save prep notes'));

    expect(await screen.findByText('Edit prep')).toBeOnTheScreen();
    expect(screen.getByText(/Ask about feeding tube timing/)).toBeOnTheScreen();
    expect(calls).toEqual([
      { occurrenceId: 'v1', prepNotes: 'Ask about feeding tube timing' },
    ]);
  });

  it('criterion 4: "Edit prep" starts from the saved text and saving replaces it; "Cancel" keeps the old text', async () => {
    const stored = { prepNotes: 'Old note' };
    const calls: Saved[] = [];
    await renderDay(FUTURE, stored, {}, calls);

    await fireEvent.press(await screen.findByText('Edit prep'));
    expect(screen.getByDisplayValue('Old note')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Prep notes'), 'New note');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(screen.getByText(/Old note/)).toBeOnTheScreen();
    expect(calls).toEqual([]);

    await fireEvent.press(screen.getByText('Edit prep'));
    await fireEvent.changeText(screen.getByLabelText('Prep notes'), 'New note');
    await fireEvent.press(screen.getByText('Save prep notes'));

    await waitFor(() => expect(screen.getByText(/New note/)).toBeOnTheScreen());
    expect(screen.queryByText(/Old note/)).not.toBeOnTheScreen();
  });

  it('criterion 5: a visit with no note of its own shows the series notes with "Edit prep"', async () => {
    await renderDay(
      FUTURE,
      { prepNotes: null },
      { seriesNotes: 'Home exercise program review.' },
    );

    expect(
      await screen.findByText(/Home exercise program review\./),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit prep')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Edit prep'));
    expect(screen.getByLabelText('Prep notes').props.value).toBe(
      'Home exercise program review.',
    );
  });

  it('criterion 7: today shows the prep note and has no "Add prep" or "Edit prep"', async () => {
    await renderDay(TODAY, { prepNotes: 'Bring resistance band' });

    expect(await screen.findByText(/Bring resistance band/)).toBeOnTheScreen();
    expect(screen.queryByText('Add prep')).not.toBeOnTheScreen();
    expect(screen.queryByText('Edit prep')).not.toBeOnTheScreen();
  });

  it('criterion 7: a past day shows the series notes and has no "Add prep" or "Edit prep"', async () => {
    await renderDay(
      YESTERDAY,
      { prepNotes: null },
      { seriesNotes: 'Series default' },
    );

    expect(await screen.findByText(/Series default/)).toBeOnTheScreen();
    expect(screen.queryByText('Add prep')).not.toBeOnTheScreen();
    expect(screen.queryByText('Edit prep')).not.toBeOnTheScreen();
  });

  it('criterion 8: when saving fails the editor stays open with the text and says "Could not save these prep notes. Try again."', async () => {
    await renderDay(FUTURE, { prepNotes: null }, { fail: true });

    await fireEvent.press(await screen.findByText('Add prep'));
    await fireEvent.changeText(screen.getByLabelText('Prep notes'), 'Draft');
    await fireEvent.press(screen.getByText('Save prep notes'));

    expect(
      await screen.findByText('Could not save these prep notes. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Draft')).toBeOnTheScreen();
  });
});
