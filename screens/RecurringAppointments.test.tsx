import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MockLink } from '@apollo/client/testing';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { earliestStartDate } from '@alsli-lite/shared/dist/date/limits';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppointmentsScreen from './AppointmentsScreen';
import {
  CREATE_APPOINTMENT_MUTATION,
  PREVIEW_APPOINTMENT_CHANGE_QUERY,
  UPDATE_APPOINTMENT_MUTATION,
} from '../hooks/appointments/appointmentOperations';
import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from '../hooks/appointments/appointmentQueries';
import { formatDate, parseDate, toISODateString } from '../utils/date';

// Recurring appointments (issue #20) through the Appointments tab: the screen and the sheet are
// real; the session, navigation, native date picker and GraphQL server are fake.
jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

// The native picker cannot run in Jest: this stand-in records its props and "picks"
// `mockPicked` when pressed.
let mockPicked = new Date();
let mockPickerProps: { minimumDate?: Date } = {};
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (props: { onValueChange: (e: unknown, d: Date) => void }) => {
      mockPickerProps = props as never;
      return (
        <Pressable onPress={() => props.onValueChange({}, mockPicked)}>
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
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const weekdayIndex = (date: string) => parseDate(date).getDay();
// The first day after today that falls on `weekday` (0 = Sunday).
function nextWeekday(weekday: number): string {
  let date = addDays(TODAY, 1);
  while (weekdayIndex(date) !== weekday) date = addDays(date, 1);
  return date;
}
const NEXT_FRIDAY = nextWeekday(5);
const NEXT_THURSDAY = nextWeekday(4);
const NEXT_TUESDAY = nextWeekday(2);

const day = (date: string) =>
  formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' });
const monthDay = (date: string) =>
  formatDate(date, { month: 'short', day: 'numeric' });
const localDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

type Input = {
  title: string;
  providerName: string;
  modality: string;
  scheduleFrom: string;
  timeOfDay: string;
  location: string;
  notes: string | null;
  repeat: {
    frequency: string;
    interval: number;
    weekdays: string[] | null;
    endsOn: string | null;
    occurrenceCount: number | null;
  } | null;
};

const repeatOf = (
  frequency: string,
  over: Record<string, unknown> = {},
  weekdays: string[] = [],
) => ({
  __typename: 'RepeatRule',
  frequency,
  interval: 1,
  weekdays,
  endsOn: null,
  occurrenceCount: null,
  ...over,
});

// A visit as the Appointments tab reads it, with the appointment behind it.
const visit = (
  id: string,
  date: string,
  appointment: Record<string, unknown>,
  over: Record<string, unknown> = {},
) => ({
  __typename: 'AppointmentOccurrence',
  id,
  date,
  timeOfDay: '14:00',
  providerName: 'Sarah Kim, PT, DPT',
  location: 'Clinic',
  modality: 'IN_PERSON',
  prepNotes: null,
  logged: false,
  appointment: {
    __typename: 'Appointment',
    notes: null,
    visitsRemaining: null,
    ...appointment,
  },
  ...over,
});

const PT = visit('v2', NEXT_FRIDAY, {
  id: 'a2',
  title: 'Physical Therapy',
  scheduleFrom: '2026-01-02',
  startDate: '2026-01-02',
  repeat: repeatOf('WEEKLY', {}, ['FRIDAY']),
});
const NEUROLOGY = visit(
  'v1',
  addDays(TODAY, 10),
  {
    id: 'a1',
    title: 'Neurology — ALS Clinic',
    scheduleFrom: addDays(TODAY, 10),
    startDate: addDays(TODAY, 10),
    repeat: null,
  },
  { providerName: 'Dr. Rivera' },
);
// A daily series of five visits that started two days ago: three are left.
const COUNTED = visit(
  'v3',
  TODAY,
  {
    id: 'a3',
    title: 'QA Count',
    scheduleFrom: addDays(TODAY, -2),
    startDate: addDays(TODAY, -2),
    visitsRemaining: 3,
    repeat: repeatOf('DAILY', { occurrenceCount: 5 }),
  },
  { timeOfDay: '23:00' },
);

let upcomingList: unknown[];
let pastList: unknown[];
let saved: { id: string | null; input: Input }[];
let previews: { id: string | null; input: Input }[];
let failNetwork: boolean;
// What the fake server's dry run answers for the input it is sent.
let plan: (input: Input, id: string | null) => Record<string, unknown>;

const anyVariables = () => true;
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

const preview = (over: Record<string, unknown> = {}) => ({
  __typename: 'AppointmentChangePreview',
  firstChangedDate: null,
  backfillFrom: null,
  nextOccurrence: null,
  today: null,
  prepNotesMoves: [],
  ...over,
});
const planned = (over: Record<string, unknown>) => ({
  __typename: 'PlannedOccurrence',
  date: TODAY,
  timeOfDay: '14:00',
  logged: false,
  change: 'UNCHANGED',
  ...over,
});

function savedAppointment(id: string, input: Input) {
  return {
    __typename: 'Appointment',
    id,
    title: input.title,
    notes: input.notes,
    scheduleFrom: input.scheduleFrom,
    timeOfDay: input.timeOfDay,
    providerName: input.providerName,
    location: input.location,
    modality: input.modality,
  };
}

function mocks() {
  return [
    {
      request: { query: UPCOMING_APPOINTMENTS_QUERY, variables: anyVariables },
      result: () => ({ data: { upcomingAppointments: upcomingList } }),
      ...forever,
    },
    {
      request: { query: PAST_APPOINTMENTS_QUERY, variables: anyVariables },
      result: () => ({ data: { pastAppointmentOccurrences: pastList } }),
      ...forever,
    },
    {
      request: {
        query: VISITS_NEEDING_OUTCOME_COUNT_QUERY,
        variables: anyVariables,
      },
      result: { data: { visitsNeedingOutcomeCount: 0 } },
      ...forever,
    },
    {
      request: {
        query: PREVIEW_APPOINTMENT_CHANGE_QUERY,
        variables: anyVariables,
      },
      result: ({ id, input }: { id: string | null; input: Input }) => {
        previews.push({ id, input });
        return { data: { previewAppointmentChange: plan(input, id) } };
      },
      ...forever,
    },
    {
      request: { query: CREATE_APPOINTMENT_MUTATION, variables: anyVariables },
      result: ({ input }: { input: Input }) => {
        saved.push({ id: null, input });
        const id = `new${saved.length}`;
        upcomingList = [
          ...upcomingList,
          visit(
            `nv${saved.length}`,
            input.scheduleFrom,
            {
              id,
              title: input.title,
              scheduleFrom: input.scheduleFrom,
              startDate: input.scheduleFrom,
              repeat: input.repeat
                ? repeatOf(
                    input.repeat.frequency,
                    {
                      interval: input.repeat.interval,
                      endsOn: input.repeat.endsOn,
                      occurrenceCount: input.repeat.occurrenceCount,
                    },
                    input.repeat.weekdays ?? [],
                  )
                : null,
            },
            { timeOfDay: input.timeOfDay },
          ),
        ];
        return { data: { createAppointment: savedAppointment(id, input) } };
      },
      ...forever,
    },
    {
      request: { query: UPDATE_APPOINTMENT_MUTATION, variables: anyVariables },
      result: ({ id, input }: { id: string; input: Input }) => {
        saved.push({ id, input });
        return { data: { updateAppointment: savedAppointment(id, input) } };
      },
      ...forever,
    },
  ];
}

// The mock server behind a link that loses the connection for the dry run and the saves while
// `failNetwork` is set (airplane mode), as no response at all, not a GraphQL error.
function client() {
  const mockLink = new MockLink(mocks() as never);
  const link = new ApolloLink((operation) => {
    const flaky = [
      'PreviewAppointmentChange',
      'CreateAppointment',
      'UpdateAppointment',
    ];
    if (failNetwork && flaky.includes(operation.operationName ?? '')) {
      return new Observable((observer) => {
        observer.error(new Error('Network request failed'));
      });
    }
    return mockLink.request(operation);
  });
  return new ApolloClient({ cache: new InMemoryCache(), link });
}

async function renderScreen() {
  await render(
    <ApolloProvider client={client()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentsScreen />
      </SafeAreaProvider>
    </ApolloProvider>,
  );
  await screen.findByText('Add appointment');
}

async function openAdd() {
  await fireEvent.press(screen.getByText('Add appointment'));
  await screen.findByText('Save appointment');
}

async function openEdit(index = 0) {
  await fireEvent.press((await screen.findAllByText('Edit'))[index]);
  await screen.findByText('Save changes');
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

async function pickEndDate(iso: string) {
  mockPicked = localDate(iso);
  await fireEvent.press(screen.getByLabelText('End date'));
  await fireEvent.press(screen.getByText('Pick date'));
}

async function pickTime(hours: number) {
  mockPicked = new Date(2026, 0, 1, hours, 0);
  await fireEvent.press(screen.getByLabelText('Time'));
  await fireEvent.press(screen.getByText('Pick date'));
}

const repeatChoice = (label: string) =>
  screen.getByRole('button', { name: `Repeat ${label}` });
const weekdayButton = (name: string) => screen.getByRole('button', { name });
const endsRadio = (label: string) =>
  screen.getByRole('radio', { name: `Ends ${label}` });

beforeEach(() => {
  upcomingList = [PT, NEUROLOGY];
  pastList = [];
  saved = [];
  previews = [];
  failNetwork = false;
  mockPicked = new Date();
  mockPickerProps = {};
  plan = (input, id) =>
    id === null ? preview({ firstChangedDate: input.scheduleFrom }) : preview();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('add a recurring appointment (issue #20)', () => {
  it('criterion 1: the add sheet shows its fields, Repeat set to Never, and Save is disabled until there is a title', async () => {
    await renderScreen();
    await openAdd();

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(titleField()).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Provider or care team'),
    ).toBeOnTheScreen();
    expect(screen.getByText('DATE')).toBeOnTheScreen();
    expect(screen.getByText('TIME')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'In-person', selected: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Telehealth' }),
    ).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Clinic or address')).toBeOnTheScreen();
    expect(screen.getByText('Repeat')).toBeOnTheScreen();
    expect(
      screen.getByText('Create a recurring care schedule'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Repeat Never', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Repeat every')).not.toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText(
        'Preparation notes, questions, or reminders...',
      ),
    ).toBeOnTheScreen();

    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);

    await fireEvent.changeText(titleField(), 'QA one-off');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    await fireEvent.changeText(titleField(), '   ');
    expect(isDisabled(saveButton())).toBe(true);
  });

  it('criterion 2: each repeat shows its unit and the ENDS choices; Weekly shows REPEAT ON with the date weekday, and the last day cannot be unselected', async () => {
    await renderScreen();
    await openAdd();

    for (const [label, unit] of [
      ['Daily', 'day(s)'],
      ['Weekly', 'week(s)'],
      ['Monthly', 'month(s)'],
      ['Yearly', 'year(s)'],
    ]) {
      await fireEvent.press(repeatChoice(label));
      expect(screen.getByText('Repeat every')).toBeOnTheScreen();
      expect(screen.getByLabelText('Repeat every').props.value).toBe('1');
      expect(screen.getByText(unit)).toBeOnTheScreen();
      expect(screen.getByText('ENDS')).toBeOnTheScreen();
      expect(endsRadio('Never').props.accessibilityState.selected).toBe(true);
      expect(endsRadio('On')).toBeOnTheScreen();
      expect(endsRadio('After')).toBeOnTheScreen();
      expect(screen.getByText('occurrences')).toBeOnTheScreen();
      expect(screen.queryByText('REPEAT ON') !== null).toBe(label === 'Weekly');
    }

    await fireEvent.press(repeatChoice('Weekly'));
    expect(screen.getByText('REPEAT ON')).toBeOnTheScreen();
    const todayName = WEEKDAY_NAMES[weekdayIndex(TODAY)];
    for (const name of WEEKDAY_NAMES) {
      expect(
        screen.getByRole('button', { name, selected: name === todayName }),
      ).toBeOnTheScreen();
    }

    // The only selected day stays selected.
    await fireEvent.press(weekdayButton(todayName));
    expect(
      screen.getByRole('button', { name: todayName, selected: true }),
    ).toBeOnTheScreen();
    // Another day can be added, and then either one can go.
    const other = WEEKDAY_NAMES[(weekdayIndex(TODAY) + 1) % 7];
    await fireEvent.press(weekdayButton(other));
    await fireEvent.press(weekdayButton(todayName));
    expect(
      screen.getByRole('button', { name: todayName, selected: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: other, selected: true }),
    ).toBeOnTheScreen();
  });

  it('criterion 3: Weekly on Tuesday until a date saves that rule, and the Upcoming card shows Recurring, NEXT OCCURRENCE and the repeat line', async () => {
    const until = addDays(NEXT_TUESDAY, 56);
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'QA Weekly PT');
    await pickDate(NEXT_TUESDAY);
    await pickTime(14);
    await fireEvent.press(repeatChoice('Weekly'));
    await pickEndDate(until);
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input).toMatchObject({
      title: 'QA Weekly PT',
      scheduleFrom: NEXT_TUESDAY,
      timeOfDay: '14:00',
      repeat: {
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: ['TUESDAY'],
        endsOn: until,
        occurrenceCount: null,
      },
    });
    expect(await screen.findByText('QA Weekly PT')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
    );
    expect(screen.getAllByText('Recurring').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('NEXT OCCURRENCE').length).toBeGreaterThan(1);
    expect(
      screen.getByText(`Weekly on Tue · until ${monthDay(until)}`),
    ).toBeOnTheScreen();
  });

  it('criterion 5: Daily, Every 2, After 3 occurrences saves the count and the card reads "Every 2 days · 3 occurrences"', async () => {
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'QA Count');
    await pickDate(TOMORROW);
    await fireEvent.press(repeatChoice('Daily'));
    await fireEvent.changeText(screen.getByLabelText('Repeat every'), '2');
    await fireEvent.press(endsRadio('After'));
    await fireEvent.changeText(
      screen.getByLabelText('Number of occurrences'),
      '3',
    );
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe(TOMORROW);
    expect(saved[0].input.repeat).toEqual({
      frequency: 'DAILY',
      interval: 2,
      weekdays: null,
      endsOn: null,
      occurrenceCount: 3,
    });
    expect(
      await screen.findByText('Every 2 days · 3 occurrences'),
    ).toBeOnTheScreen();
  });

  it('criteria 6 and 7: Monthly and Yearly are sent with the date picked as their start', async () => {
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'QA Monthly');
    await pickDate('2027-01-31');
    await fireEvent.press(repeatChoice('Monthly'));
    await pressSave();
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe('2027-01-31');
    expect(saved[0].input.repeat).toMatchObject({
      frequency: 'MONTHLY',
      interval: 1,
      weekdays: null,
      endsOn: null,
      occurrenceCount: null,
    });

    await openAdd();
    await fireEvent.changeText(titleField(), 'QA Yearly');
    await pickDate(addDays(TODAY, 30));
    await fireEvent.press(repeatChoice('Yearly'));
    await pressSave();
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1].input.repeat).toMatchObject({ frequency: 'YEARLY' });
    expect(await screen.findByText('Yearly')).toBeOnTheScreen();
  });

  it('criterion 9: the line above the title says when the series starts and what it repeats, or the one visit of a one-off', async () => {
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'QA Weekly PT');
    await pickDate(NEXT_TUESDAY);
    await pickTime(14);

    expect(await screen.findByTestId('start-line')).toHaveTextContent(
      `One visit on ${day(NEXT_TUESDAY)} at 2:00 PM.`,
    );

    const until = addDays(NEXT_TUESDAY, 56);
    await fireEvent.press(repeatChoice('Weekly'));
    await pickEndDate(until);
    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `Starts ${day(NEXT_TUESDAY)}: weekly on Tuesday until ${monthDay(until)}.`,
      ),
    );

    await fireEvent.press(repeatChoice('Daily'));
    await fireEvent.changeText(screen.getByLabelText('Repeat every'), '2');
    await fireEvent.press(endsRadio('After'));
    await fireEvent.changeText(
      screen.getByLabelText('Number of occurrences'),
      '3',
    );
    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `Starts ${day(NEXT_TUESDAY)}: every 2 days, 3 occurrences.`,
      ),
    );

    await fireEvent.press(repeatChoice('Never'));
    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `One visit on ${day(NEXT_TUESDAY)} at 2:00 PM.`,
      ),
    );
  });

  it('criterion 16: the date picker of a repeating add starts a year back at most, a one-off has no limit, and a series with past visits cannot go before today', async () => {
    await renderScreen();
    await openAdd();

    await fireEvent.press(screen.getByLabelText('Date'));
    expect(mockPickerProps.minimumDate).toBeUndefined();
    await fireEvent.press(screen.getByText('Close picker'));

    await fireEvent.press(repeatChoice('Weekly'));
    await fireEvent.press(screen.getByLabelText('Date'));
    expect(toISODateString(mockPickerProps.minimumDate!)).toBe(
      earliestStartDate(TODAY),
    );
  });

  it('criterion 17: Cancel, X and the dimmed area close the sheet without saving', async () => {
    await renderScreen();
    for (const close of [
      () => fireEvent.press(screen.getByText('Cancel')),
      () => fireEvent.press(screen.getByLabelText('Close')),
      () => fireEvent.press(screen.getByTestId('sheet-backdrop')),
    ]) {
      await openAdd();
      await fireEvent.changeText(titleField(), 'Not saved');
      await fireEvent.press(repeatChoice('Daily'));
      await close();
      await waitFor(() =>
        expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
      );
    }
    expect(saved).toHaveLength(0);
  });

  it('criterion 18: with no network the line says it could not check, and a save keeps the sheet open with its message', async () => {
    failNetwork = true;
    await renderScreen();
    await openAdd();
    await fireEvent.changeText(titleField(), 'QA offline');

    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();
    await pressSave();

    expect(
      await screen.findByText('Could not save this appointment. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('QA offline')).toBeOnTheScreen();
    expect(saved).toHaveLength(0);
  });

  it('shows the server message when it refuses the start date, and does not allow the save', async () => {
    plan = () => {
      throw new Error('unused');
    };
    const refusal = 'The start date can be at most one year before today.';
    const refusing = new ApolloLink((operation) => {
      if (operation.operationName === 'PreviewAppointmentChange') {
        return new Observable((observer) => {
          observer.next({
            errors: [
              { message: refusal, extensions: { code: 'BAD_USER_INPUT' } },
            ],
          });
          observer.complete();
        });
      }
      return new MockLink(mocks() as never).request(operation);
    });
    await render(
      <ApolloProvider
        client={
          new ApolloClient({ cache: new InMemoryCache(), link: refusing })
        }
      >
        <SafeAreaProvider initialMetrics={METRICS}>
          <AppointmentsScreen />
        </SafeAreaProvider>
      </ApolloProvider>,
    );
    await screen.findByText('Add appointment');
    await openAdd();
    await fireEvent.changeText(titleField(), 'Too old');

    expect(await screen.findByText(refusal)).toBeOnTheScreen();
    expect(isDisabled(saveButton())).toBe(true);
  });
});

describe('edit a recurring appointment (issue #20)', () => {
  it('criterion 10: Edit opens the series on its next occurrence date with the repeat filled in', async () => {
    await renderScreen();
    await openEdit();

    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(screen.getByLabelText('Date')).toHaveTextContent(
      formatDate(NEXT_FRIDAY, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    );
    expect(screen.getByLabelText('Time')).toHaveTextContent('2:00 PM');
    expect(
      screen.getByRole('button', { name: 'Repeat Weekly', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Repeat every').props.value).toBe('1');
    expect(
      screen.getByRole('button', { name: 'Friday', selected: true }),
    ).toBeOnTheScreen();
    expect(endsRadio('Never').props.accessibilityState.selected).toBe(true);
    // Nothing has changed yet: the sheet says so and asks the server nothing.
    expect(line()).toHaveTextContent(
      'No change to dates or times yet. Past visits keep their details and outcomes.',
    );
    expect(previews).toHaveLength(0);
    expect(isDisabled(saveButton('Save changes'))).toBe(true);
  });

  it('criterion 10: with an "After n" end the count shows the visits that remain', async () => {
    upcomingList = [COUNTED];
    await renderScreen();
    await openEdit();

    expect(endsRadio('After').props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText('Number of occurrences').props.value).toBe(
      '3',
    );
  });

  it('criterion 11: a new time says when it starts, and saving keeps the series start', async () => {
    plan = () => preview({ firstChangedDate: NEXT_FRIDAY });
    await renderScreen();
    await openEdit();
    await pickTime(15);

    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `Changes start ${day(NEXT_FRIDAY)}: visits from then on are at 3:00 PM.`,
      ),
    );
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].id).toBe('a2');
    expect(saved[0].input).toMatchObject({
      timeOfDay: '15:00',
      scheduleFrom: '2026-01-02',
      repeat: { frequency: 'WEEKLY', weekdays: ['FRIDAY'] },
    });
    await waitFor(() =>
      expect(screen.queryByText('Edit appointment')).not.toBeOnTheScreen(),
    );
  });

  it('criterion 12: moving a weekly series from Friday to Thursday warns that the prep notes move, and the series restarts today', async () => {
    plan = () =>
      preview({
        firstChangedDate: NEXT_THURSDAY,
        prepNotesMoves: [
          {
            __typename: 'PrepNotesMove',
            fromDate: NEXT_FRIDAY,
            toDate: NEXT_THURSDAY,
          },
        ],
      });
    await renderScreen();
    await openEdit();
    await fireEvent.press(weekdayButton('Thursday'));
    await fireEvent.press(weekdayButton('Friday'));

    await waitFor(() =>
      expect(line()).toHaveTextContent(
        new RegExp(
          `Prep notes for ${day(NEXT_FRIDAY)} move to ${day(NEXT_THURSDAY)}\\.`,
        ),
      ),
    );
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe(TODAY);
    expect(saved[0].input.repeat).toMatchObject({
      frequency: 'WEEKLY',
      weekdays: ['THURSDAY'],
    });
  });

  it('criterion 13: an end date before the next visit says no visit is left and the prep notes will be deleted, and saves the end date', async () => {
    plan = () =>
      preview({
        firstChangedDate: NEXT_FRIDAY,
        prepNotesMoves: [
          { __typename: 'PrepNotesMove', fromDate: NEXT_FRIDAY, toDate: null },
        ],
      });
    await renderScreen();
    await openEdit();
    await fireEvent.press(endsRadio('On'));
    await pickEndDate(YESTERDAY);
    // Yesterday can be picked: only a repeating add limits the end date to the start.
    expect(mockPickerProps.minimumDate).toBeUndefined();

    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `No visit is left in this series, so the prep notes for ${day(NEXT_FRIDAY)} will be deleted when you save.`,
      ),
    );
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe('2026-01-02');
    expect(saved[0].input.repeat).toMatchObject({
      endsOn: YESTERDAY,
      occurrenceCount: null,
    });
  });

  it('criterion 14: with today logged the line says changes start with the next visit, and a changed repeat restarts tomorrow', async () => {
    const DAILY = visit(
      'v5',
      TOMORROW,
      {
        id: 'a5',
        title: 'QA Today Series',
        scheduleFrom: TODAY,
        startDate: TODAY,
        repeat: repeatOf('DAILY'),
      },
      { timeOfDay: '23:00' },
    );
    upcomingList = [DAILY];
    pastList = [
      visit(
        'p5',
        TODAY,
        { id: 'a5', title: 'QA Today Series', repeat: { frequency: 'DAILY' } },
        { timeOfDay: '23:00', logged: true, outcome: 'ATTENDED' },
      ),
    ];
    plan = () =>
      preview({
        firstChangedDate: TOMORROW,
        today: planned({ logged: true, change: 'KEPT_LOGGED' }),
      });
    await renderScreen();
    await openEdit();
    await pickTime(8);

    await waitFor(() =>
      expect(line()).toHaveTextContent(
        `Today's visit is already logged, so changes start with the next one: ${day(TOMORROW)}.`,
      ),
    );

    await fireEvent.changeText(screen.getByLabelText('Repeat every'), '2');
    await pressSave('Save changes');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe(TOMORROW);
    expect(saved[0].input.timeOfDay).toBe('08:00');
  });

  it('criterion 15: editing only the title says the dates do not change, and saves the stored date', async () => {
    await renderScreen();
    await openEdit(1);
    await fireEvent.changeText(
      screen.getByDisplayValue('Neurology — ALS Clinic'),
      'Neurology — Renamed',
    );

    await waitFor(() =>
      expect(line()).toHaveTextContent(
        'No change to dates or times. The new title shows on every visit, past ones included.',
      ),
    );
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].id).toBe('a1');
    expect(saved[0].input).toMatchObject({
      title: 'Neurology — Renamed',
      scheduleFrom: addDays(TODAY, 10),
      repeat: null,
    });
  });

  it('criterion 15: a title-only edit of an "After n" series sends the stored total, not the visits left', async () => {
    upcomingList = [COUNTED];
    await renderScreen();
    await openEdit();
    await fireEvent.changeText(
      screen.getByDisplayValue('QA Count'),
      'QA Count 2',
    );
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe(addDays(TODAY, -2));
    expect(saved[0].input.repeat).toMatchObject({
      frequency: 'DAILY',
      occurrenceCount: 5,
      endsOn: null,
    });
  });

  it('criterion 16: a series with past visits cannot have its date set before today', async () => {
    await renderScreen();
    await openEdit();
    await fireEvent.press(screen.getByLabelText('Date'));

    expect(toISODateString(mockPickerProps.minimumDate!)).toBe(TODAY);
  });

  it('criterion 16: picking a new date for a series sends it as the new start', async () => {
    await renderScreen();
    await openEdit();
    await pickDate(addDays(NEXT_FRIDAY, 7));
    await pressSave('Save changes');

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.scheduleFrom).toBe(addDays(NEXT_FRIDAY, 7));
  });

  it('criterion 18: with no network the edit line says it could not check, and a save keeps the sheet open', async () => {
    await renderScreen();
    await openEdit(1);
    failNetwork = true;
    await fireEvent.changeText(
      screen.getByDisplayValue('Neurology — ALS Clinic'),
      'Neurology — Offline',
    );

    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();
    await pressSave('Save changes');

    expect(
      await screen.findByText('Could not save this appointment. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(saved).toHaveLength(0);
  });
});
