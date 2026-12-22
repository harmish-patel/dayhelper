import { isBox } from '../../shared/test-utils/isBox';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { addDays } from '../../shared/rules/date/calendar';

import TasksScreen from './TasksScreen';
import { toISODateString } from '../../shared/utils/date';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as routineData from '../../localdb/careRoutines';

// The add-routine flow through the Tasks tab: the screen and the sheet are real, the
// navigation, the native date picker and what the data layer holds are fake.
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

// The native picker cannot run in Jest: this stand-in "picks" `mockPicked` when pressed.
let mockPicked = new Date();
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
      display,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
      display?: string;
    }) => (
      <Pressable
        testID={`picker-${display}`}
        onPress={() => onValueChange({}, mockPicked)}
      >
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const TODAY = toISODateString(new Date());
const localDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

type Input = {
  title: string;
  category: string;
  scheduleFrom: string;
  timeOfDay: string;
  durationMinutes: number | null;
  instructions: string | null;
  repeat: { frequency: string; interval: number; weekdays: string[] | null };
};

// The fake data: the stored routines, the saves it received and the dry runs it was asked for.
let routines: unknown[];
let saved: Input[];
let previews: Input[];
let failWrites: boolean;

function fakeData() {
  // While this is set the dry run and the save fail.
  const check = () => {
    if (failWrites) throw new Error('Unavailable');
  };
  fake(routineData, 'getCareRoutines', async () => routines);
  fake(routineData, 'getCareRoutinesForDate', async () => []);
  fake(
    routineData,
    'previewCareRoutineChange',
    async (_db, _id, input: Input) => {
      check();
      previews.push(input);
      return {
        firstChangedDate: input.scheduleFrom,
        nextOccurrence: null,
        backfillFrom: input.scheduleFrom < TODAY ? input.scheduleFrom : null,
        today:
          input.scheduleFrom === TODAY
            ? {
                date: TODAY,
                timeOfDay: input.timeOfDay,
                logged: false,
                change: 'ADDED',
              }
            : null,
      };
    },
  );
  fake(routineData, 'createCareRoutine', async (_db, input: Input) => {
    check();
    saved.push(input);
    routines = [
      ...routines,
      {
        ...input,
        id: `new${saved.length}`,
        repeat: {
          ...input.repeat,
          weekdays: input.repeat.weekdays ?? [],
        },
      },
    ];
  });
}

async function renderScreen() {
  await render(
    <LocalDbHarness>
      <TasksScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Add routine');
}

async function openSheet() {
  await fireEvent.press(screen.getByText('Add routine'));
  await screen.findByText('Save routine');
}

const titleField = () => screen.getByPlaceholderText('e.g. Water the plants');
const saveButton = () => screen.getByRole('button', { name: 'Save routine' });
const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;

// Save stays disabled while the live line is awaited, so wait for it before pressing.
async function pressSave() {
  await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
  await fireEvent.press(saveButton());
}

async function pickStart(date: Date) {
  mockPicked = date;
  await fireEvent.press(screen.getByLabelText('Start date'));
  await fireEvent.press(screen.getByText('Pick date'));
}

beforeEach(() => {
  routines = [];
  saved = [];
  previews = [];
  failWrites = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  fakeData();
});
afterEach(() => jest.restoreAllMocks());

describe('add care routine (issue #14)', () => {
  it('criterion 1: the sheet opens with its labels, defaults and footer', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('RECURRING CARE')).toBeOnTheScreen();
    expect(screen.getByText('Add a care routine')).toBeOnTheScreen();
    expect(titleField().props.value).toBe('');
    expect(screen.getByText('CATEGORY')).toBeOnTheScreen();
    for (const label of ['Health', 'Home', 'Errands', 'Personal']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(
      screen.getByRole('button', { name: 'Personal', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText('STARTS')).toBeOnTheScreen();
    expect(screen.getByLabelText('Start date')).toBeOnTheScreen();
    expect(screen.getByText('10:00 AM')).toBeOnTheScreen();
    const duration = screen.getByLabelText('Duration in minutes');
    expect(duration.props.value).toBe('15');
    expect(duration.props.keyboardType).toBe('number-pad');
    expect(screen.getByText('min')).toBeOnTheScreen();
    expect(screen.getByText('Repeat schedule')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Daily', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Repeat every').props.value).toBe('1');
    expect(screen.getByText('day(s)')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Instructions or safety notes...'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save routine')).toBeOnTheScreen();
  });

  it('criterion 2: Save routine is disabled until a title is typed', async () => {
    await renderScreen();
    await openSheet();

    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);

    await fireEvent.changeText(titleField(), 'QA Daily');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    await fireEvent.changeText(titleField(), '   ');
    expect(isDisabled(saveButton())).toBe(true);
  });

  it('criterion 2 (#100): the time picker is wheels that stay open until Close picker, a date closes when picked', async () => {
    await renderScreen();
    await openSheet();

    // A date closes on the pick.
    mockPicked = localDate(TODAY);
    await fireEvent.press(screen.getByLabelText('Start date'));
    expect(screen.getByTestId('picker-inline')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Pick date'));
    expect(screen.queryByTestId('picker-inline')).not.toBeOnTheScreen();

    // The time stays: iOS reports each wheel turn, so closing on the first would cut the pick short.
    mockPicked = new Date(2026, 0, 1, 14, 30);
    await fireEvent.press(screen.getByText('10:00 AM'));
    expect(screen.getByTestId('picker-spinner')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Pick date'));
    expect(screen.getByTestId('picker-spinner')).toBeOnTheScreen();
    expect(screen.getByText('2:30 PM')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Close picker'));
    expect(screen.queryByTestId('picker-spinner')).not.toBeOnTheScreen();
  });

  it('criterion 3: the live line names the first session, and saving lists the card', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Daily');

    expect(
      await screen.findByText(
        'Starts today: the first session is today at 10:00 AM.',
      ),
    ).toBeOnTheScreen();

    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      title: 'QA Daily',
      category: 'PERSONAL',
      scheduleFrom: TODAY,
      timeOfDay: '10:00',
      durationMinutes: 15,
      repeat: { frequency: 'DAILY', interval: 1, weekdays: null },
    });
    expect(await screen.findByText('QA Daily')).toBeOnTheScreen();
    expect(screen.getByText('10:00 AM · 15 min')).toBeOnTheScreen();
    expect(screen.getByText('Every day')).toBeOnTheScreen();
  });

  it('criterion 5: the last selected weekday cannot be unselected', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Weekly');
    await fireEvent.press(screen.getByRole('button', { name: 'Weekly' }));

    expect(screen.getByText('week(s)')).toBeOnTheScreen();
    const todayName = localDate(TODAY).toLocaleDateString('en-US', {
      weekday: 'long',
    });
    expect(
      screen.getByRole('button', { name: todayName, selected: true }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: todayName }));
    expect(
      screen.getByRole('button', { name: todayName, selected: true }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Tuesday' }));
    await fireEvent.press(screen.getByRole('button', { name: todayName }));
    await pressSave();
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].repeat.frequency).toBe('WEEKLY');
    expect(saved[0].repeat.weekdays).toEqual(['TUESDAY']);
  });

  it('criterion 7: Monthly reads "month(s)" and the saved card says "Every month"', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Monthly');
    await fireEvent.press(screen.getByRole('button', { name: 'Monthly' }));
    expect(screen.getByText('month(s)')).toBeOnTheScreen();

    const nextMonth = addDays(TODAY, 40).slice(0, 8) + '10';
    await pickStart(localDate(nextMonth));
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      scheduleFrom: nextMonth,
      repeat: { frequency: 'MONTHLY', interval: 1 },
    });
    expect(await screen.findByText('QA Monthly')).toBeOnTheScreen();
    expect(screen.getByText('Every month')).toBeOnTheScreen();
  });

  it('criterion 12: a cleared duration is saved as none, and letters are refused', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA No Duration');

    const duration = screen.getByLabelText('Duration in minutes');
    await fireEvent.changeText(duration, 'abc');
    expect(screen.getByLabelText('Duration in minutes').props.value).toBe('');
    await fireEvent.changeText(duration, '4x5');
    expect(screen.getByLabelText('Duration in minutes').props.value).toBe('45');

    await fireEvent.changeText(duration, '');
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].durationMinutes).toBeNull();
    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );
    expect(await screen.findByText('QA No Duration')).toBeOnTheScreen();
    expect(screen.getByText('10:00 AM')).toBeOnTheScreen();
    expect(screen.queryByText(/ min$/)).not.toBeOnTheScreen();
  });

  it('criterion 13: Cancel closes the sheet and adds nothing', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Cancelled');

    await fireEvent.press(screen.getByText('Cancel'));

    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );
    expect(saved).toHaveLength(0);
    expect(screen.queryByText('QA Cancelled')).not.toBeOnTheScreen();
  });

  it('criterion 12: a duration or interval beyond the cap (or absurdly long) cannot be saved', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Huge');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '99999999999',
    );
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '9'.repeat(400),
    );
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '1440',
    );
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    await fireEvent.changeText(screen.getByLabelText('Repeat every'), '366');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
  });

  it('criterion 13: the X and the dimmed area close the sheet and add nothing', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA X');
    await fireEvent.press(screen.getByLabelText('Close'));
    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );

    await openSheet();
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    await waitFor(() =>
      expect(screen.queryByText('Save routine')).not.toBeOnTheScreen(),
    );
    expect(saved).toHaveLength(0);
  });

  it('criterion 14: with the network down the line and the save say so, and the sheet stays', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Offline');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    failWrites = true;
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '20',
    );
    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();

    await fireEvent.press(saveButton());
    expect(
      await screen.findByText('Could not save this routine. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Save routine')).toBeOnTheScreen();
    expect(saved).toHaveLength(0);
  });

  it("criterion 4 (#51): a failed save shows its message in the title's place, keeps the form and what was typed, and typing clears it", async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(titleField(), 'QA Offline');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    failWrites = true;
    await fireEvent.press(saveButton());
    const header = () => within(screen.getByTestId('sheet-header'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save this routine. Try again.',
    );
    expect(header().getByRole('alert')).toBeOnTheScreen();
    expect(header().queryByText('Add a care routine')).not.toBeOnTheScreen();
    expect(titleField().props.value).toBe('QA Offline');

    await fireEvent.changeText(titleField(), 'QA Online');
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(header().getByText('Add a care routine')).toBeOnTheScreen();
  });
});

describe('visible form labels (issue #65)', () => {
  it('criterion 3: the title field has a ROUTINE TITLE label, like CATEGORY, and is a box', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('ROUTINE TITLE')).toBeOnTheScreen();
    expect(screen.getByText('CATEGORY')).toBeOnTheScreen();
    expect(isBox(titleField())).toBe(true);
    await fireEvent.changeText(titleField(), 'Stretch');
    expect(screen.getByText('ROUTINE TITLE')).toBeOnTheScreen();
  });
});
