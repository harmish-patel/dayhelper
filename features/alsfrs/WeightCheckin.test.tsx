import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Keyboard } from 'react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';

import {
  ALSFRS_VISITS_QUERY,
  CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
  UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION,
} from './hooks/alsfrsOperations';
import { LOAD_PROFILE_QUERY } from '../profile/hooks/profileQueries';
import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from '../profile/ProfileScreen';

// Issue #66, the Profile tab: weight with an ALSFRS-R check-in. The screen is
// real, the session and the GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const TODAY = toISODateString(new Date());
const FOREVER = Number.POSITIVE_INFINITY;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const PATIENT = {
  __typename: 'Patient',
  id: 'p1',
  name: 'Maya Ellison',
  avatarUrl: null,
  dateOfBirth: '1958-04-02',
  condition: 'ALS',
  diagnosisYearMonth: '2025-03',
  underEvaluation: false,
  physicianName: 'Dr. Osei-Bonsu',
  careCenterName: 'Stanford Health Care',
  physicianPhone: '555-0100',
  carePartnerName: null,
  carePartnerRelation: null,
};

const PREV_DATE = addDays(TODAY, -60);
const LATEST_DATE = addDays(TODAY, -26);
const PREVIOUS = {
  __typename: 'FunctionalAssessment',
  id: 'fa1',
  assessmentDate: PREV_DATE,
  bulbar: 7,
  fineMotor: 6,
  grossMotor: 6,
  respiratory: 5,
  total: 24,
  visitLabel: 'Older Clinic · Dr. Rivera',
  appointmentId: null,
  appointmentDate: null,
  notes: null,
};
const LATEST = {
  __typename: 'FunctionalAssessment',
  id: 'fa2',
  assessmentDate: LATEST_DATE,
  bulbar: 6,
  fineMotor: 5,
  grossMotor: 6,
  respiratory: 5,
  total: 22,
  visitLabel: 'Neurology · Dr. Osei-Bonsu',
  appointmentId: null,
  appointmentDate: null,
  notes: 'Pureed dinner',
};

const DATES = [-206, -146, -26].map((n) => addDays(TODAY, n));
function entry(
  id: string,
  assessmentDate: string,
  weightLbs: number | null,
  notes: string | null = null,
) {
  return {
    __typename: 'FunctionalAssessment',
    id,
    assessmentDate,
    bulbar: 6,
    fineMotor: 5,
    grossMotor: 6,
    respiratory: 5,
    total: 22,
    visitLabel: 'Neurology',
    appointmentId: null,
    appointmentDate: null,
    notes,
    weightLbs,
  };
}
// Baseline 141.5, a weightless middle entry, latest 129.5 (the seed's shape).
const HISTORY = [
  entry('fa1', DATES[0] as string, 141.5),
  entry('fa2', DATES[1] as string, null),
  entry('fa3', DATES[2] as string, 129.5, 'Pureed dinner'),
];

type Sent = { id?: string; input: Record<string, unknown> };

async function renderScreen(
  options: {
    assessments?: ReturnType<typeof entry>[];
    sent?: Sent[];
    network?: boolean;
  } = {},
) {
  const { assessments = HISTORY, sent = [], network = false } = options;
  const save = (name: string) =>
    network
      ? { error: new Error('Network request failed') }
      : {
          result: (variables: Sent) => {
            sent.push(variables);
            return {
              data: {
                [name]: {
                  ...HISTORY[2],
                  id: variables.id ?? 'new',
                  ...(variables.input as object),
                },
              },
            };
          },
        };
  const mocks = [
    {
      request: { query: LOAD_PROFILE_QUERY, variables: { today: TODAY } },
      result: () => ({
        data: {
          patient: PATIENT,
          functionalAssessments: assessments,
          upcomingAppointments: [],
        },
      }),
      maxUsageCount: FOREVER,
    },
    {
      request: { query: ALSFRS_VISITS_QUERY, variables: { today: TODAY } },
      result: { data: { todayVisits: [], pastVisits: [] } },
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
        variables: () => true,
      },
      ...save('createFunctionalAssessment'),
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION,
        variables: () => true,
      },
      ...save('updateFunctionalAssessment'),
      maxUsageCount: FOREVER,
    },
  ];
  return await render(
    <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ProfileScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

async function openNew() {
  await fireEvent.press(await screen.findByText('Update after visit'));
  await screen.findByText('Update scores after a visit');
}
async function openAdjust() {
  await fireEvent.press(await screen.findByText('Adjust latest'));
  await screen.findByText('Edit visit ALSFRS-R scores');
}
const box = () => screen.getByLabelText('Weight in pounds');
const save = async (label: string) => {
  await fireEvent.changeText(
    screen.getByLabelText('Clinic or provider label'),
    'Clinic',
  );
  await fireEvent.press(screen.getByText(label));
};

describe('Profile tab, weight with an ALSFRS-R check-in (issue #66)', () => {
  it('criterion 1: the card shows the current weight and its change from the baseline', async () => {
    await renderScreen();
    expect(
      await screen.findByText('weight: 129.5 lbs (-12 lbs since first entry)'),
    ).toBeOnTheScreen();
  });

  it('criterion 2: the sheet has an empty WEIGHT (LBS) box, both buttons and the prior hint', async () => {
    await renderScreen();
    await openNew();
    expect(screen.getByText('WEIGHT (LBS)')).toBeOnTheScreen();
    expect(screen.getByText('- 1 lb')).toBeOnTheScreen();
    expect(screen.getByText('+ 1 lb')).toBeOnTheScreen();
    expect(screen.getByText('Prior: 129.5 lbs')).toBeOnTheScreen();
    expect(box().props.value).toBe('');
  });

  it('criterion 3: + 1 lb from empty gives 130.5, then - 1 lb twice gives 128.5', async () => {
    await renderScreen();
    await openNew();
    await fireEvent.press(screen.getByText('+ 1 lb'));
    expect(box().props.value).toBe('130.5');
    await fireEvent.press(screen.getByText('- 1 lb'));
    await fireEvent.press(screen.getByText('- 1 lb'));
    expect(box().props.value).toBe('128.5');
  });

  it('criterion 4: saving without touching the weight sends no weight', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openNew();
    await save('Save post-visit scores');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.input.weightLbs).toBeNull();
  });

  it('criterion 5: a typed 128 is sent as 128', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openNew();
    await fireEvent.changeText(box(), '128');
    await save('Save post-visit scores');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.input.weightLbs).toBe(128);
  });

  it('criterion 6: changing only the note still sends the entry weight', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openAdjust();
    expect(box().props.value).toBe('129.5');
    await fireEvent.changeText(
      screen.getByLabelText('Optional visit note'),
      'New note',
    );
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.id).toBe('fa3');
    expect(sent[0]?.input).toMatchObject({
      weightLbs: 129.5,
      notes: 'New note',
    });
  });

  it('criterion 7: clearing the box sends a null weight', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openAdjust();
    await fireEvent.changeText(box(), '');
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.input.weightLbs).toBeNull();
  });

  it.each(['39', '501'])(
    'criterion 8: typing %s keeps the sheet open with the range message and saves nothing',
    async (typed) => {
      const sent: Sent[] = [];
      await renderScreen({ sent });
      await openNew();
      await fireEvent.changeText(box(), typed);
      await save('Save post-visit scores');
      expect(
        await screen.findByText('The weight must be from 40 to 500 lbs.'),
      ).toBeOnTheScreen();
      expect(screen.getByText('Update scores after a visit')).toBeOnTheScreen();
      expect(sent).toHaveLength(0);
    },
  );

  it('criterion 3 (#100): a refused weight shows its message under the weight box and closes the keyboard', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderScreen();
    await openNew();
    await fireEvent.changeText(box(), '600');
    await save('Save post-visit scores');

    const message = await screen.findByText(
      'The weight must be from 40 to 500 lbs.',
    );
    expect(message.props.accessibilityRole).toBe('alert');
    expect(dismiss).toHaveBeenCalled();

    // Typing again clears it.
    await fireEvent.changeText(box(), '150');
    expect(
      screen.queryByText('The weight must be from 40 to 500 lbs.'),
    ).not.toBeOnTheScreen();
  });

  it('criterion 9: the buttons stop at 40 and at 500', async () => {
    await renderScreen();
    await openNew();
    await fireEvent.changeText(box(), '40');
    await fireEvent.press(screen.getByText('- 1 lb'));
    expect(box().props.value).toBe('40');
    await fireEvent.changeText(box(), '500');
    await fireEvent.press(screen.getByText('+ 1 lb'));
    expect(box().props.value).toBe('500');
  });

  it('criterion 10: a typed 129.46 is sent rounded to 129.5', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openNew();
    await fireEvent.changeText(box(), '129.46');
    await save('Save post-visit scores');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.input.weightLbs).toBe(129.5);
  });

  it('criterion 11: an older entry shows the newest earlier weight as Prior, skipping a weightless entry', async () => {
    await renderScreen({
      assessments: [
        entry('a', addDays(TODAY, -300), 141.5),
        entry('b', addDays(TODAY, -200), 135),
        entry('c', addDays(TODAY, -146), 132.5),
        entry('d', addDays(TODAY, -60), null),
        entry('e', addDays(TODAY, -26), 129.5),
      ],
    });
    // The log lists newest first (e, d, c): the third pencil is the entry from 146 days before.
    await screen.findByText('Adjust latest');
    const pencils = screen.getAllByLabelText(/^Edit ALSFRS-R entry/);
    await fireEvent.press(pencils[2] as never);
    expect(await screen.findByText('Prior: 135 lbs')).toBeOnTheScreen();
    expect(box().props.value).toBe('132.5');
  });

  it('criterion 12: no weight leaves the line out; one weight shows no change', async () => {
    await renderScreen({
      assessments: [entry('a', DATES[1] as string, null)],
    });
    await screen.findByText('Adjust latest');
    expect(screen.queryByText(/^weight:/)).not.toBeOnTheScreen();
  });

  it('criterion 12: a single weight is shown without a change', async () => {
    await renderScreen({
      assessments: [entry('a', DATES[1] as string, 130)],
    });
    expect(await screen.findByText('weight: 130 lbs')).toBeOnTheScreen();
  });

  it('criterion 13: a failed save keeps the sheet open with the save message', async () => {
    await renderScreen({ network: true });
    await openNew();
    await fireEvent.changeText(box(), '128');
    await save('Save post-visit scores');
    expect(
      await screen.findByText('Could not save these scores. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update scores after a visit')).toBeOnTheScreen();
  });
});
