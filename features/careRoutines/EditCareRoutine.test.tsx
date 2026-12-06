import { isBox } from '../../shared/test-utils/isBox';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MockLink } from '@apollo/client/testing';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import TasksScreen from './TasksScreen';
import {
  DELETE_CARE_ROUTINE_MUTATION,
  END_CARE_ROUTINE_MUTATION,
  PREVIEW_CARE_ROUTINE_CHANGE_QUERY,
  UPDATE_CARE_ROUTINE_MUTATION,
} from './hooks/careRoutineOperations';
import { editLine } from './hooks/careRoutineLine';
import { CARE_ROUTINES_QUERY } from './hooks/careRoutineQueries';
import { toISODateString } from '../../shared/utils/date';

// The edit-routine sheet (issue #15) through the Tasks tab: the screen and the sheet are real,
// the session, navigation, native date picker and GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

// The native picker cannot run in Jest: this stand-in records its props and "picks" when pressed.
let mockPickerProps: { minimumDate?: Date } = {};
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (props: { onValueChange: (e: unknown, d: Date) => void }) => {
      mockPickerProps = props as never;
      return (
        <Pressable onPress={() => props.onValueChange({}, new Date())}>
          <Text>Pick date</Text>
        </Pressable>
      );
    },
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const TODAY = toISODateString(new Date());
const TOMORROW = addDays(TODAY, 1);

type Input = {
  title: string;
  category: string;
  scheduleFrom: string;
  timeOfDay: string;
  durationMinutes: number | null;
  instructions: string | null;
  repeat: { frequency: string; interval: number; weekdays: string[] | null };
};

const repeatOf = (frequency: string, weekdays: string[] = []) => ({
  __typename: 'RepeatRule',
  frequency,
  interval: 1,
  weekdays,
});

const CALF = {
  __typename: 'CareRoutine',
  id: 'r4',
  title: 'Evening calf stretch',
  category: 'MOBILITY',
  timeOfDay: '19:00',
  durationMinutes: 10,
  instructions: 'Hold each stretch for 20 seconds.',
  startDate: '2026-01-05',
  scheduleFrom: '2026-01-05',
  hasLoggedSession: false,
  repeat: repeatOf('DAILY'),
};
const SPEECH = {
  ...CALF,
  id: 'r3',
  title: 'Speech and voice exercises',
  category: 'SPEECH',
  timeOfDay: '14:00',
  repeat: repeatOf('WEEKLY', ['TUESDAY', 'THURSDAY']),
};
const FUTURE = {
  ...CALF,
  id: 'r9',
  title: 'QA Remove',
  startDate: TOMORROW,
  scheduleFrom: TOMORROW,
};

let routines: (Record<string, unknown> & { id: string })[];
let saved: { id: string; input: Input }[];
let previews: { id: string | null; input: Input }[];
let ended: string[];
let removed: string[];
let failNetwork: boolean;
let previewGone: boolean;
let listReads: number;
// What the fake server's dry run answers for the input it is sent.
let plan: (input: Input) => Record<string, unknown>;

const anyVariables = () => true;
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

const preview = (over: Record<string, unknown> = {}) => ({
  __typename: 'CareRoutineChangePreview',
  firstChangedDate: null,
  backfillFrom: null,
  nextOccurrence: null,
  today: null,
  ...over,
});
const planned = (over: Record<string, unknown>) => ({
  __typename: 'PlannedOccurrence',
  date: TODAY,
  timeOfDay: '19:00',
  logged: false,
  change: 'UNCHANGED',
  ...over,
});

function mocks() {
  return [
    {
      request: { query: CARE_ROUTINES_QUERY, variables: anyVariables },
      result: () => {
        listReads += 1;
        return {
          data: {
            careRoutines: routines,
            careRoutinesForDate: [],
            careRoutineDaySummary: {
              __typename: 'CareRoutineDaySummary',
              date: TODAY,
              scheduled: 0,
              logged: 0,
            },
          },
        };
      },
      ...forever,
    },
    {
      request: {
        query: PREVIEW_CARE_ROUTINE_CHANGE_QUERY,
        variables: anyVariables,
      },
      result: ({ id, input }: { id: string | null; input: Input }) => {
        previews.push({ id, input });
        return { data: { previewCareRoutineChange: plan(input) } };
      },
      ...forever,
    },
    {
      request: { query: UPDATE_CARE_ROUTINE_MUTATION, variables: anyVariables },
      result: ({ id, input }: { id: string; input: Input }) => {
        saved.push({ id, input });
        const updated = {
          ...routines.find((r) => r.id === id)!,
          ...input,
          repeat: repeatOf(input.repeat.frequency, input.repeat.weekdays ?? []),
        };
        routines = routines.map((r) => (r.id === id ? updated : r));
        return { data: { updateCareRoutine: updated } };
      },
      ...forever,
    },
    {
      request: { query: END_CARE_ROUTINE_MUTATION, variables: anyVariables },
      result: ({ id }: { id: string }) => {
        ended.push(id);
        routines = routines.filter((r) => r.id !== id);
        return {
          data: {
            endCareRoutine: { __typename: 'CareRoutine', id, endDate: TODAY },
          },
        };
      },
      ...forever,
    },
    {
      request: { query: DELETE_CARE_ROUTINE_MUTATION, variables: anyVariables },
      result: ({ id }: { id: string }) => {
        removed.push(id);
        routines = routines.filter((r) => r.id !== id);
        return { data: { deleteCareRoutine: true } };
      },
      ...forever,
    },
  ];
}

// The mock server behind a link that loses the connection for the dry run and the writes while
// `failNetwork` is set (airplane mode).
function client() {
  const mockLink = new MockLink(mocks() as never);
  const link = new ApolloLink((operation) => {
    const flaky = [
      'PreviewCareRoutineChange',
      'UpdateCareRoutine',
      'EndCareRoutine',
    ];
    if (previewGone && operation.operationName === 'PreviewCareRoutineChange') {
      return new Observable((observer) => {
        observer.next({
          errors: [{ message: 'Gone', extensions: { code: 'NOT_FOUND' } }],
        });
        observer.complete();
      });
    }
    if (failNetwork && flaky.includes(operation.operationName ?? '')) {
      return new Observable((observer) => {
        observer.error(new Error('Network request failed'));
      });
    }
    return mockLink.request(operation);
  });
  return new ApolloClient({ cache: new InMemoryCache(), link });
}

async function renderScreen(title = 'Evening calf stretch') {
  await render(
    <ApolloProvider client={client()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <TasksScreen />
      </SafeAreaProvider>
    </ApolloProvider>,
  );
  await screen.findByText(title);
}

async function openSheet(title = 'Evening calf stretch') {
  await fireEvent.press(screen.getByRole('button', { name: `Edit ${title}` }));
  await screen.findByText('Edit care routine');
}

const saveButton = () => screen.getByRole('button', { name: 'Save changes' });
const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;
const line = () => screen.getByTestId('start-line');

const NO_CHANGE_YET =
  'No change to times or days yet. Past sessions keep what was prescribed then.';

// Presses the named button of the open confirmation dialog.
function pressDialog(alert: jest.SpyInstance, label: string) {
  const buttons = alert.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  buttons.find((b) => b.text === label)!.onPress?.();
}

beforeEach(() => {
  routines = [CALF, SPEECH];
  saved = [];
  previews = [];
  ended = [];
  removed = [];
  failNetwork = false;
  previewGone = false;
  listReads = 0;
  plan = () => preview();
  mockPickerProps = {};
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('edit care routine (issue #15)', () => {
  it('criterion 1: the sheet opens filled in, with the live line and the footer', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('RECURRING CARE')).toBeOnTheScreen();
    expect(screen.getByText('Edit care routine')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Evening calf stretch')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Mobility', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText('EFFECTIVE FROM')).toBeOnTheScreen();
    expect(screen.getByLabelText('Start date')).toHaveTextContent(
      new RegExp(String(new Date().getFullYear())),
    );
    expect(screen.getByText('7:00 PM')).toBeOnTheScreen();
    expect(screen.getByLabelText('Duration in minutes').props.value).toBe('10');
    expect(
      screen.getByRole('button', { name: 'Daily', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Repeat every').props.value).toBe('1');
    expect(screen.getByText('day(s)')).toBeOnTheScreen();
    expect(
      screen.getByDisplayValue('Hold each stretch for 20 seconds.'),
    ).toBeOnTheScreen();
    expect(line()).toBeOnTheScreen();
    expect(screen.getByText('End routine')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('criterion 2: a sheet just opened says nothing changes yet, and asks nothing', async () => {
    await renderScreen();
    await openSheet();

    expect(line()).toHaveTextContent(NO_CHANGE_YET);
    expect(isDisabled(saveButton())).toBe(true);
    expect(previews).toHaveLength(0);
  });

  it('criterion 3: a change that replaces the session today says so, and saves the stored anchor', async () => {
    plan = (input) =>
      preview({
        firstChangedDate: TODAY,
        today: planned({ change: 'REPLACED', timeOfDay: input.timeOfDay }),
      });
    await renderScreen();
    await openSheet();
    // The time field is a native picker; the typed duration is changed instead (the fake server
    // answers "replaced today" for any change).
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );

    // Only the duration changed, so the session is not said to move.
    expect(await screen.findByText('Takes effect today.')).toBeOnTheScreen();
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.press(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].id).toBe('r4');
    expect(saved[0].input.durationMinutes).toBe(12);
    // Nothing about the repeat changed: the routine keeps its own anchor (shared's choice).
    expect(saved[0].input.scheduleFrom).toBe('2026-01-05');
    expect(previews[0].id).toBe('r4');
  });

  it('criterion 4: a logged session today says the change starts with the next one', async () => {
    plan = () =>
      preview({
        firstChangedDate: TOMORROW,
        today: planned({ change: 'KEPT_LOGGED', logged: true }),
      });
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );

    expect(
      await screen.findByText(
        /^Today's session is already logged, so changes start with the next one: \w{3}, \w{3} \d+\.$/,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 6: changing the days names the first day that changes and restarts at today', async () => {
    plan = () => preview({ firstChangedDate: TOMORROW });
    routines = [SPEECH];
    await renderScreen('Speech and voice exercises');
    await openSheet('Speech and voice exercises');
    await fireEvent.press(screen.getByRole('button', { name: 'Monday' }));

    expect(
      await screen.findByText(/^Changes start \w{3}, \w{3} \d+\.$/),
    ).toBeOnTheScreen();
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.press(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.repeat.weekdays?.sort()).toEqual([
      'MONDAY',
      'THURSDAY',
      'TUESDAY',
    ]);
    expect(saved[0].input.scheduleFrom).toBe(TODAY);
  });

  it('criterion 7: changing only the title says the new title shows on every day', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(
      screen.getByDisplayValue('Evening calf stretch'),
      'Calf stretch',
    );

    expect(
      await screen.findByText(
        'No change to times or days. The new title shows on every day, past days included.',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 8: the date picker offers today or later when the routine has past sessions', async () => {
    await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByLabelText('Start date'));

    expect(toISODateString(mockPickerProps.minimumDate!)).toBe(TODAY);
  });

  it('criterion 9: "End routine" asks first, with the dialog wording, and Cancel changes nothing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await openSheet();

    await fireEvent.press(screen.getByRole('button', { name: 'End routine' }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('End Evening calf stretch?');
    expect(alert.mock.calls[0][1]).toBe(
      'It stops from today. Past sessions stay in your Journal.',
    );
    const labels = (alert.mock.calls[0][2] as { text: string }[]).map(
      (b) => b.text,
    );
    expect(labels).toEqual(['Cancel', 'End routine']);
    expect(ended).toHaveLength(0);
    expect(screen.getByText('Edit care routine')).toBeOnTheScreen();

    pressDialog(alert, 'End routine');
    await waitFor(() => expect(ended).toEqual(['r4']));
    await waitFor(() =>
      expect(screen.queryByText('Edit care routine')).not.toBeOnTheScreen(),
    );
    await waitFor(() =>
      expect(screen.queryByText('Evening calf stretch')).not.toBeOnTheScreen(),
    );
  });

  it('criterion 11: a routine with no past sessions shows "Remove" and deletes it', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    routines = [FUTURE];
    await renderScreen('QA Remove');
    await openSheet('QA Remove');

    expect(screen.queryByText('End routine')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));

    expect(alert.mock.calls[0][0]).toBe('Remove QA Remove?');
    expect(alert.mock.calls[0][1]).toBe(
      'It has no past sessions and will be deleted.',
    );
    pressDialog(alert, 'Remove');
    await waitFor(() => expect(removed).toEqual(['r9']));
    expect(ended).toHaveLength(0);
  });

  it('criterion 11: a routine that starts today with a logged session shows "End routine", not "Remove", and ends it', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    routines = [{ ...FUTURE, startDate: TODAY, hasLoggedSession: true }];
    await renderScreen('QA Remove');
    await openSheet('QA Remove');

    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'End routine' }));
    pressDialog(alert, 'End routine');
    await waitFor(() => expect(ended).toEqual(['r9']));
    expect(removed).toHaveLength(0);
  });

  it('criterion 12: Cancel, the X and the dimmed area save nothing', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );
    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );

    await openSheet();
    // Reopened from the stored routine, not the abandoned edit.
    expect(screen.getByLabelText('Duration in minutes').props.value).toBe('10');
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );
    await fireEvent.press(screen.getByLabelText('Close'));
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );

    await openSheet();
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );
    expect(saved).toHaveLength(0);
    expect(ended).toHaveLength(0);
  });

  it('criterion 13: with the network down the line and the save say so, and the sheet stays', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await openSheet();
    failNetwork = true;
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );

    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();

    // The dry run failed but Save is still tappable: it fails the same way, and the sheet stays.
    await fireEvent.press(saveButton());
    expect(
      await screen.findByText('Could not save this routine. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit care routine')).toBeOnTheScreen();
    expect(saved).toHaveLength(0);

    // "End routine" still tries and fails the same way.
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '13',
    );
    expect(
      screen.queryByText('Could not save this routine. Try again.'),
    ).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'End routine' }));
    pressDialog(alert, 'End routine');
    expect(
      await screen.findByText('Could not save this routine. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit care routine')).toBeOnTheScreen();
    expect(ended).toHaveLength(0);
  });

  it('a double tap on "End routine" opens one confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await openSheet();
    const end = screen.getByRole('button', { name: 'End routine' });
    await fireEvent.press(end);
    await fireEvent.press(end);
    expect(alert).toHaveBeenCalledTimes(1);

    pressDialog(alert, 'Cancel');
    await fireEvent.press(end);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it('a yearly routine keeps its frequency when saved', async () => {
    routines = [{ ...CALF, repeat: repeatOf('YEARLY') }];
    await renderScreen();
    await openSheet();
    expect(screen.getByText('year(s)')).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.press(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.repeat.frequency).toBe('YEARLY');
  });

  it('a routine gone from the service closes the sheet and reads the list again', async () => {
    await renderScreen();
    await openSheet();
    const before = listReads;
    previewGone = true;
    await fireEvent.changeText(
      screen.getByLabelText('Duration in minutes'),
      '12',
    );
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );
    await waitFor(() => expect(listReads).toBeGreaterThan(before));
  });
});

describe('editLine', () => {
  const base = {
    title: 'T',
    category: 'MOBILITY',
    scheduleFrom: '2026-01-05',
    timeOfDay: '19:00',
    durationMinutes: 10,
    instructions: null,
    repeat: { frequency: 'DAILY', interval: 1, weekdays: null },
  } as never;
  const replaced = preview({
    firstChangedDate: TODAY,
    today: planned({ change: 'REPLACED', timeOfDay: '07:00' }),
  }) as never;
  const opts = { hasHistory: true, pickedDate: null };

  it('says the session moves only when the time changed', () => {
    const moved = { ...(base as object), timeOfDay: '07:00' } as never;
    expect(editLine(moved, base, TODAY, replaced, opts)).toBe(
      "Takes effect today: today's session moves to 7:00 AM.",
    );
    expect(editLine(base, base, TODAY, replaced, opts)).toBe(
      'Takes effect today.',
    );
  });
});

describe('visible form labels (issue #65)', () => {
  it('criterion 5: the edit sheet shows the ROUTINE TITLE label over the title', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('ROUTINE TITLE')).toBeOnTheScreen();
    expect(isBox(screen.getByDisplayValue('Evening calf stretch'))).toBe(true);
  });
});
