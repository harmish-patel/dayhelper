import { isBox } from '../../shared/test-utils/isBox';
import {
  act,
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
import { expectPrimaryAddButton } from '../../shared/test-utils/primaryAddButton';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MedicationsScreen from './MedicationsScreen';
import {
  CREATE_MEDICATION_MUTATION,
  PHYSICIAN_QUERY,
  PREVIEW_MEDICATION_CHANGE_QUERY,
} from './hooks/addMedication';
import {
  MEDICATION_DOSES_FOR_DAY_QUERY,
  MEDICATIONS_LIST_QUERY,
} from './hooks/medicationQueries';
import { toISODateString } from '../../shared/utils/date';

// The release build hides the dose and the category (issue #142); this file covers the behaviour with them on.
jest.mock('../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

// The add-medication flow (issue #6) through the Medications tab: the screen and the sheet are
// real, the session, navigation, native date picker and GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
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
    }: {
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable onPress={() => onValueChange({}, mockPicked)}>
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const TODAY = toISODateString(new Date());
const dateFromToday = (n: number) => addDays(TODAY, n);
const localDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

type Input = {
  name: string;
  category: string;
  prescriber: string | null;
  refillDate: string | null;
  frequencyLabel: string;
  dosage: string;
  instructions: string | null;
  scheduleTimes: string[];
  startDate: string;
};

const BACLOFEN = {
  __typename: 'Medication',
  id: 'm3',
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  dosage: '10 mg',
  frequencyLabel: 'Three times daily',
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
  instructions: null,
  refillDate: '2026-12-22',
  prescriber: 'Dr. Osei-Bonsu',
};

// The fake server: the stored list, the saves it received and the dry runs it was asked for.
let medications: unknown[];
let saved: Input[];
let previews: Input[];
let failNetwork: boolean;

const anyVariables = () => true;
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

function mocks() {
  return [
    {
      request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
      result: () => ({ data: { medications } }),
      ...forever,
    },
    {
      request: {
        query: MEDICATION_DOSES_FOR_DAY_QUERY,
        variables: anyVariables,
      },
      result: { data: { medicationsForDate: [] } },
      ...forever,
    },
    {
      request: { query: PHYSICIAN_QUERY },
      result: {
        data: {
          myPatient: {
            __typename: 'Patient',
            id: 'p1',
            physicianName: 'Dr. Amara Osei-Bonsu',
          },
        },
      },
      ...forever,
    },
    {
      request: {
        query: PREVIEW_MEDICATION_CHANGE_QUERY,
        variables: anyVariables,
      },
      result: ({ input }: { input: Input }) => {
        previews.push(input);
        const planned = input.startDate === TODAY;
        return {
          data: {
            previewMedicationChange: {
              __typename: 'MedicationChangePreview',
              firstChangedDate: input.startDate,
              today: planned
                ? [
                    {
                      __typename: 'PlannedDose',
                      timeOfDay: input.scheduleTimes[0],
                      dosage: input.dosage,
                      taken: false,
                      change: 'ADDED',
                    },
                  ]
                : [],
              backfillFrom: input.startDate < TODAY ? input.startDate : null,
            },
          },
        };
      },
      ...forever,
    },
    {
      request: { query: CREATE_MEDICATION_MUTATION, variables: anyVariables },
      result: ({ input }: { input: Input }) => {
        saved.push(input);
        const created = {
          __typename: 'Medication',
          id: `new${saved.length}`,
          name: input.name,
          category: input.category,
          dosage: input.dosage,
          frequencyLabel: input.frequencyLabel,
          scheduleTimes: [...input.scheduleTimes].sort(),
          startDate: input.startDate,
          instructions: input.instructions,
          refillDate: input.refillDate,
          prescriber: input.prescriber,
        };
        medications = [...medications, created];
        return { data: { createMedication: created } };
      },
      ...forever,
    },
  ];
}

// The mock server behind a link that loses the connection for the dry run and the save while
// `failNetwork` is set (airplane mode), as no response at all, not a GraphQL error.
function client() {
  const mockLink = new MockLink(mocks() as never);
  const link = new ApolloLink((operation) => {
    const flaky = ['PreviewMedicationChange', 'CreateMedication'];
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
        <MedicationsScreen />
      </SafeAreaProvider>
    </ApolloProvider>,
  );
  await screen.findByText('Baclofen');
}

async function openSheet() {
  await fireEvent.press(screen.getByText('Add medication'));
  await screen.findByText('Save medication');
}

const nameField = () =>
  screen.getByPlaceholderText('e.g. the name on the label');
const saveButton = () =>
  screen.getByRole('button', { name: 'Save medication' });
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
  medications = [BACLOFEN];
  saved = [];
  previews = [];
  failNetwork = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('visible form labels (issue #65)', () => {
  it('criterion 1: the name field has a MEDICATION NAME label above it and is a box', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('MEDICATION NAME')).toBeOnTheScreen();
    expect(isBox(nameField())).toBe(true);
  });

  it('criterion 2: the label is still there once a name is typed', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Today');

    expect(nameField().props.value).toBe('QA Today');
    expect(screen.getByText('MEDICATION NAME')).toBeOnTheScreen();
  });

  it('criterion 7: with the name empty, Save is disabled and does nothing, no error shows, the label and box stay; typing a name enables it', async () => {
    await renderScreen();
    await openSheet();

    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);
    expect(screen.getByText('Save medication')).toBeOnTheScreen();
    expect(
      screen.queryByText(/required|enter a name|cannot be empty/i),
    ).toBeNull();
    expect(screen.queryByText(/Could not save/)).toBeNull();
    expect(screen.getByText('MEDICATION NAME')).toBeOnTheScreen();
    expect(isBox(nameField())).toBe(true);

    await fireEvent.changeText(nameField(), 'QA Name');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.changeText(nameField(), '');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
  });
});

describe('add medication (issue #6)', () => {
  it('criterion 2: Add medication is the primary button and opens the Add medication sheet', async () => {
    await renderScreen();
    await fireEvent.press(expectPrimaryAddButton('Add medication'));
    expect(await screen.findByText('Save medication')).toBeOnTheScreen();
  });

  it('criterion 1: the sheet opens with its labels, defaults and footer', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('MEDICATION')).toBeOnTheScreen();
    // The tab's button and the sheet's title.
    expect(screen.getAllByText('Add medication')).toHaveLength(2);
    expect(nameField().props.value).toBe('');
    expect(screen.getByPlaceholderText('e.g. 20 mg')).toBeOnTheScreen();
    for (const label of ['Disease-modifying', 'Symptom management', 'Sleep']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(
      screen.getByRole('button', {
        name: 'Symptom management',
        selected: true,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Sleep', selected: false }),
    ).toBeOnTheScreen();
    // The schedule starts empty: "Once daily" is not text the person typed (issue #142).
    expect(screen.queryByDisplayValue('Once daily')).toBeNull();
    expect(screen.getByText('STARTS')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('8:00 AM')).toBeOnTheScreen();
    expect(screen.queryByText('To be scheduled')).toBeNull();
    expect(
      await screen.findByDisplayValue('Dr. Amara Osei-Bonsu'),
    ).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Anything you want to remember...'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save medication')).toBeOnTheScreen();
  });

  it('criterion 2: Save medication is disabled until a name is typed', async () => {
    await renderScreen();
    await openSheet();

    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);

    await fireEvent.changeText(nameField(), 'QA Today');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    await fireEvent.changeText(nameField(), '   ');
    expect(isDisabled(saveButton())).toBe(true);
  });

  it('issue #51: a fresh form asks the server nothing and shows no error until a name is typed', async () => {
    await renderScreen();
    await openSheet();
    // Longer than the debounce before the dry run is sent.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });

    expect(previews).toHaveLength(0);
    expect(screen.queryByText('The name must not be blank.')).toBeNull();
    await fireEvent.changeText(nameField(), 'QA Today');
    await waitFor(() => expect(previews).toHaveLength(1));
    expect(previews[0].name).toBe('QA Today');
  });

  it('criterion 3: the live line names the first dose, and saving lists the card', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Today');
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. 20 mg'),
      '20 mg',
    );

    expect(
      await screen.findByText(
        'Starts today: the 8:00 AM dose is the first one.',
      ),
    ).toBeOnTheScreen();

    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      name: 'QA Today',
      dosage: '20 mg',
      frequencyLabel: 'Once daily',
      scheduleTimes: ['08:00'],
      startDate: TODAY,
      category: 'SYMPTOM_MANAGEMENT',
    });
    expect(await screen.findByText('QA Today')).toBeOnTheScreen();
    expect(screen.getByText('20 mg')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText('Save medication')).toBeNull(),
    );
  });

  it('criterion 4: a later start says nothing changes before it, and the card shows a Starts tag', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Later');
    const start = dateFromToday(2);
    await pickStart(localDate(start));

    const weekday = localDate(start).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    expect(
      await screen.findByText(
        `Starts ${weekday}. Nothing changes before then.`,
      ),
    ).toBeOnTheScreen();

    await pressSave();

    const tag = localDate(start).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    expect(await screen.findByText(`Starts ${tag}`)).toBeOnTheScreen();
  });

  it('criterion 5: a past start says its doses show as not taken', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Past');
    const start = dateFromToday(-5);
    await pickStart(localDate(start));

    const weekday = localDate(start).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const short = localDate(start).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    expect(
      await screen.findByText(
        `Starts ${weekday}. Doses from ${short} to yesterday will show as not taken until you tick them.`,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 6: three dose times are sent apart, and the card shows three chips', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Three');
    await fireEvent.changeText(
      screen.getByDisplayValue('8:00 AM'),
      '8:00 AM, 2:00 PM, 8:00 PM',
    );
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].scheduleTimes).toEqual(['08:00', '14:00', '20:00']);
    expect(await screen.findByText('QA Three')).toBeOnTheScreen();
    expect(screen.getAllByText('8:00 AM').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2:00 PM')).toHaveLength(1);
    expect(screen.getAllByText('8:00 PM')).toHaveLength(1);
  });

  it('criterion 7: missing or unreadable dose times show a message and block Save', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Times');

    await fireEvent.changeText(screen.getByDisplayValue('8:00 AM'), '');
    expect(screen.getByText('Add at least one dose time')).toBeOnTheScreen();
    expect(isDisabled(saveButton())).toBe(true);

    await fireEvent.changeText(
      screen.getByPlaceholderText('8:00 AM, 8:00 PM'),
      '8:00 AM, lunchtime',
    );
    expect(screen.getByText('"lunchtime" is not a time')).toBeOnTheScreen();
    expect(isDisabled(saveButton())).toBe(true);

    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);
  });

  it('criterion 8: the refill date opens a picker; left empty the card has no refill line', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Refill');

    await fireEvent.press(screen.getByLabelText('Refill date'));
    expect(screen.getByText('Pick date')).toBeOnTheScreen();
    // Pick a date, then clear it again: the field is empty.
    mockPicked = localDate(dateFromToday(30));
    await fireEvent.press(screen.getByText('Pick date'));
    await fireEvent.press(screen.getByText('Clear refill date'));
    expect(screen.getByText('Optional')).toBeOnTheScreen();

    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].refillDate).toBeNull();
    expect(await screen.findByText('QA Refill')).toBeOnTheScreen();
    expect(screen.queryByText(/To be scheduled/)).toBeNull();
  });

  it('criterion 9: an empty dose and prescriber are stored as placeholders and never shown', async () => {
    await renderScreen();
    await openSheet();
    await screen.findByDisplayValue('Dr. Amara Osei-Bonsu');
    await fireEvent.changeText(
      screen.getByDisplayValue('Dr. Amara Osei-Bonsu'),
      '',
    );
    await fireEvent.changeText(nameField(), 'QA Defaults');
    await pressSave();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      dosage: 'As directed',
      prescriber: null,
    });
    expect(await screen.findByText('QA Defaults')).toBeOnTheScreen();
    expect(screen.queryByText(/Once daily|Care team/)).toBeNull();
  });

  it('criterion 10: Cancel, X and the dimmed area close the sheet without adding, and it reopens empty', async () => {
    await renderScreen();

    const closers: [string, () => unknown][] = [
      ['Cancel', () => fireEvent.press(screen.getByText('Cancel'))],
      ['X', () => fireEvent.press(screen.getByLabelText('Close'))],
      [
        'dimmed area',
        () => fireEvent.press(screen.getByTestId('sheet-backdrop')),
      ],
    ];
    for (const [, close] of closers) {
      await openSheet();
      await fireEvent.changeText(nameField(), 'Never saved');
      await fireEvent.changeText(
        screen.getByPlaceholderText('e.g. 20 mg'),
        '5 mg',
      );
      await close();
      await waitFor(() =>
        expect(screen.queryByText('Save medication')).toBeNull(),
      );
    }

    expect(saved).toHaveLength(0);
    expect(screen.queryByText('Never saved')).toBeNull();
    await openSheet();
    expect(nameField().props.value).toBe('');
    expect(screen.getByPlaceholderText('e.g. 20 mg').props.value).toBe('');
  });

  it('criterion 11: offline, the line says the check failed and a failed save keeps the sheet open', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Offline');
    await screen.findByText(/^Starts today/);

    failNetwork = true;
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. 20 mg'),
      '1 mg',
    );
    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();

    await pressSave();

    expect(
      await screen.findByText('Could not save this medication. Try again.'),
    ).toBeOnTheScreen();
    expect(nameField().props.value).toBe('QA Offline');
    expect(saved).toHaveLength(0);
  });

  it('criterion 3: two quick taps on Save store the medication once', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(nameField(), 'QA Twice');
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));

    const button = saveButton();
    await Promise.all([fireEvent.press(button), fireEvent.press(button)]);

    await waitFor(() =>
      expect(screen.queryByText('Save medication')).toBeNull(),
    );
    expect(saved).toHaveLength(1);
  });
});
