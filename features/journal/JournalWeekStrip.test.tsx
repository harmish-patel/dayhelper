import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { colors } from '../../shared/ui/theme';
import { SELECTED } from './dayDots';
import JournalScreen from './JournalScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import {
  emptyDay,
  fakeJournal,
  type FakeStrip,
} from '../../localdb/testing/fakeJournal';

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

// The strip's dots, or the error that reading them gives.
function renderScreen(strip: FakeStrip | Error) {
  const data = fakeJournal(
    { [TODAY]: emptyDay(), [YESTERDAY]: emptyDay() },
    strip instanceof Error ? {} : strip,
  );
  if (strip instanceof Error) data.getEntries.mockRejectedValue(strip);
  return render(
    <LocalDbHarness>
      <JournalScreen />
    </LocalDbHarness>,
  );
}

const dotIds = (date: string) =>
  screen
    .queryAllByTestId(new RegExp(`^day-dot-${date}-`))
    .map((node) => String(node.props.testID).split('-').pop());

describe('JournalScreen week strip dots (issue #16)', () => {
  it('criterion 1: yesterday shows the feeling, appointment and routine dots in order', async () => {
    await renderScreen({
      entries: [
        {
          entryDate: YESTERDAY,
          overallFeeling: 'GOOD',
        },
      ],
      visits: [{ id: 'v1', date: YESTERDAY }],
      routines: [{ id: 'r1', date: YESTERDAY }],
    });
    await screen.findByTestId(`day-dot-${YESTERDAY}-routine`);
    expect(dotIds(YESTERDAY)).toEqual(['feeling', 'appointment', 'routine']);
    expect(
      screen.getByLabelText('Friday, November 27, reflection, visit, routine'),
    ).toBeOnTheScreen();
  });

  it('criterion 4: a past day with no rows shows one grey dot, a future day none', async () => {
    await renderScreen({});
    await screen.findByTestId(`day-dot-${YESTERDAY}-none`);
    expect(dotIds(YESTERDAY)).toEqual(['none']);
    expect(dotIds(TODAY)).toEqual(['none']);
  });

  it('criterion 5: the selected day shows its dots in light colours', async () => {
    await renderScreen({
      entries: [],
      visits: [{ id: 'v1', date: YESTERDAY }],
      routines: [],
    });
    const dot = await screen.findByTestId(`day-dot-${YESTERDAY}-appointment`);
    expect(dot.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: colors.accent }),
      ]),
    );
    fireEvent.press(screen.getByText('27'));
    await waitFor(() =>
      expect(
        screen.getByTestId(`day-dot-${YESTERDAY}-appointment`).props.style,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ backgroundColor: SELECTED.appointment }),
        ]),
      ),
    );
  });

  it('criterion 7: when the dots fail to load, no dots and the error line show', async () => {
    await renderScreen(new Error('Unavailable'));
    expect(
      await screen.findByText('Could not load the calendar dots.'),
    ).toBeOnTheScreen();
    expect(dotIds(YESTERDAY)).toEqual([]);
    expect(dotIds(TODAY)).toEqual([]);
  });

  it('bug #55: Try again on a failed day also reloads the failed week strip dots', async () => {
    const data = fakeJournal(
      { [TODAY]: emptyDay() },
      { visits: [{ id: 'v1', date: YESTERDAY }] },
    );
    data.getDay.mockRejectedValueOnce(new Error('Unavailable'));
    data.getEntries.mockRejectedValueOnce(new Error('Unavailable'));
    await render(
      <LocalDbHarness>
        <JournalScreen />
      </LocalDbHarness>,
    );
    await screen.findByText("Couldn't load this day.");
    expect(
      await screen.findByText('Could not load the calendar dots.'),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Try again'));

    await screen.findByTestId(`day-dot-${YESTERDAY}-appointment`);
    expect(
      screen.queryByText('Could not load the calendar dots.'),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText("Couldn't load this day.")).not.toBeOnTheScreen();
  });
});
