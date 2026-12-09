import { Platform } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';

import {
  ALSFRS_VISITS_QUERY,
  CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
} from './hooks/alsfrsOperations';
import { LOAD_PROFILE_QUERY } from '../profile/hooks/profileQueries';
import { EARLIEST_PICKER_DATE, toISODateString } from '../../shared/utils/date';
import ProfileScreen from '../profile/ProfileScreen';

// Issue #22, the Profile tab: recording ALSFRS-R scores after a clinic visit. The screen is real,
// the session and the GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));

// The native picker cannot run in Jest: this stand-in "picks" the day two days before today.
// Pressing it also records the maximumDate it was given.
const pickerProps: { maximumDate?: Date } = {};
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
      maximumDate,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
      maximumDate?: Date;
    }) => {
      pickerProps.maximumDate = maximumDate;
      const d = new Date();
      d.setDate(d.getDate() - 2);
      return (
        <Pressable onPress={() => onValueChange({}, d)}>
          <Text>Pick date</Text>
        </Pressable>
      );
    },
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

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

const LATEST_DATE = addDays(TODAY, -26);
function entry(date: string, bulbar: number) {
  return {
    __typename: 'FunctionalAssessment',
    id: `fa-${date}`,
    visitLabel: 'Clinic',
    appointmentId: null,
    appointmentDate: null,
    notes: null,
    assessmentDate: date,
    bulbar,
    fineMotor: 5,
    grossMotor: 6,
    respiratory: 5,
    total: bulbar + 16,
  };
}

function visit(
  id: string,
  title: string,
  date: string,
  outcome: 'ATTENDED' | 'CANCELLED' | 'MISSED' | null,
) {
  return {
    __typename: 'AppointmentOccurrence',
    id,
    date,
    timeOfDay: '09:00',
    providerName: 'Dr. Rivera',
    outcome,
    appointment: { __typename: 'Appointment', id: `a-${id}`, title },
  };
}

const TODAY_VISITS = [visit('v1', 'QA ALSFRS visit', TODAY, null)];
const PAST_VISITS = [
  visit(
    'v2',
    'Lab Work — Liver Function Panel',
    addDays(TODAY, -3),
    'ATTENDED',
  ),
  visit('v3', 'Cancelled Check', addDays(TODAY, -5), 'CANCELLED'),
  visit('v4', 'Missed Check', addDays(TODAY, -6), 'MISSED'),
  visit('v5', 'Older Clinic', addDays(TODAY, -20), 'ATTENDED'),
];

type Sent = { input: Record<string, unknown> };

async function renderScreen(
  options: {
    assessments?: ReturnType<typeof entry>[];
    sent?: Sent[];
    mutationResult?: 'ok' | 'duplicate' | 'network';
    todayVisits?: typeof TODAY_VISITS;
    pastVisits?: typeof PAST_VISITS;
  } = {},
) {
  const {
    assessments = [entry(LATEST_DATE, 6)],
    sent = [],
    mutationResult = 'ok',
    todayVisits = TODAY_VISITS,
    pastVisits = PAST_VISITS,
  } = options;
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
      result: () => ({
        data: { todayVisits, pastVisits },
      }),
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
        variables: () => true,
      },
      ...(mutationResult === 'network'
        ? { error: new Error('Network request failed') }
        : {
            result: (variables: Sent) => {
              sent.push(variables);
              if (mutationResult === 'duplicate') {
                return {
                  errors: [
                    {
                      message:
                        'An assessment for this patient and date already exists',
                      extensions: { code: 'DUPLICATE_ASSESSMENT' },
                    },
                  ],
                };
              }
              return {
                data: {
                  createFunctionalAssessment: {
                    __typename: 'FunctionalAssessment',
                    id: 'new',
                    total: 22,
                    ...(variables.input as object),
                  },
                },
              };
            },
          }),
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

async function openSheet() {
  await fireEvent.press(await screen.findByText('Update after visit'));
  await screen.findByText('Update scores after a visit');
}

describe('Profile tab, ALSFRS-R after a visit (issue #22)', () => {
  it('criterion 1: the ALS Functional Rating Scale card has an "Update after visit" button', async () => {
    await renderScreen();
    expect(
      await screen.findByText('ALS Functional Rating Scale'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update after visit')).toBeOnTheScreen();
  });

  it('criterion 6: every field of the ALSFRS-R check-in sheet has a visible label', async () => {
    await renderScreen();
    await openSheet();
    await screen.findByText(/Today \(.*QA ALSFRS visit/);
    expect(screen.getByText('CLINIC VISIT')).toBeOnTheScreen();
    expect(screen.getByText('VISIT DATE')).toBeOnTheScreen();
    expect(screen.getByText('OPTIONAL VISIT NOTE')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Clinic visit'));
    await fireEvent.press(
      await screen.findByText('Other clinic visit / after-visit summary'),
    );
    expect(screen.getByText('CLINIC / PROVIDER LABEL')).toBeOnTheScreen();
  });

  it('criterion 3: the visit list holds today and past visits, newest first, without cancelled or missed ones, and "Other" last', async () => {
    await renderScreen();
    await openSheet();
    // Today's visit is the default choice once the visits have loaded.
    await screen.findByText(/Today \(.*QA ALSFRS visit/);
    await fireEvent.press(screen.getByLabelText('Clinic visit'));
    expect(
      screen.getByText(/Lab Work — Liver Function Panel/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Cancelled Check/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/Missed Check/)).not.toBeOnTheScreen();
    const order = [
      'QA ALSFRS visit',
      'Lab Work',
      'Older Clinic',
      'Other clinic visit',
    ];
    const shown = screen
      .getAllByText(new RegExp(order.join('|')))
      .map((n) => order.find((o) => String(n.props.children).includes(o)));
    // The closed dropdown shows the chosen visit too, then the list in order.
    expect(shown.slice(-4)).toEqual(order);
  });

  it("criterion 4: choosing a past visit sets VISIT DATE to that visit's date", async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.press(await screen.findByLabelText('Clinic visit'));
    await fireEvent.press(
      await screen.findByText(/Lab Work — Liver Function Panel/),
    );
    const when = new Date(addDays(TODAY, -3) + 'T00:00:00');
    const expected = when.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(screen.getByLabelText('Visit date')).toHaveTextContent(expected);
  });

  it('criterion 5: "Other clinic visit" shows the label field and lets me pick any date up to today', async () => {
    await renderScreen();
    await openSheet();
    await screen.findByText(/Today \(.*QA ALSFRS visit/);
    expect(screen.queryByText('CLINIC / PROVIDER LABEL')).not.toBeOnTheScreen();
    await fireEvent.press(await screen.findByLabelText('Clinic visit'));
    await fireEvent.press(
      await screen.findByText('Other clinic visit / after-visit summary'),
    );
    expect(screen.getByText('CLINIC / PROVIDER LABEL')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText(
        'e.g. Neurology — ALS Clinic · Dr. Amara Osei-Bonsu',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Visit date'));
    // The picker stops at the phone's today.
    expect(toISODateString(pickerProps.maximumDate as Date)).toBe(TODAY);
    await fireEvent.press(await screen.findByText('Pick date'));
    const picked = new Date(
      addDays(TODAY, -2) + 'T00:00:00',
    ).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(screen.getByLabelText('Visit date')).toHaveTextContent(picked);
  });

  it('criterion 7: minus lowers a domain with a tag and a delta, a score button sets it, and the limits hold', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.getByText('Unchanged from last check-in')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Decrease Bulbar score'));
    expect(screen.getByText('−1')).toBeOnTheScreen();
    expect(screen.getByText('−1 vs 22/48')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Fine Motor score 12'));
    expect(screen.getByText('+7')).toBeOnTheScreen();
    expect(screen.getByText('+6 vs 22/48')).toBeOnTheScreen();

    // Plus at 12 and minus at 0 do nothing.
    await fireEvent.press(screen.getByLabelText('Increase Fine Motor score'));
    expect(screen.getByText('+6 vs 22/48')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Respiratory score 0'));
    await fireEvent.press(screen.getByLabelText('Decrease Respiratory score'));
    expect(screen.getByText('+1 vs 22/48')).toBeOnTheScreen();
  });

  it('criterion 4: the total pill and domain tags stay neutral when scores rise or fall', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.press(screen.getByLabelText('Decrease Bulbar score'));
    for (const text of ['−1', '−1 vs 22/48']) {
      const el = screen.getByText(text);
      expect(el).toHaveStyle({ color: '#525866' });
    }
    await fireEvent.press(screen.getByLabelText('Fine Motor score 12'));
    expect(screen.getByText('+7')).toHaveStyle({ color: '#525866' });
    expect(screen.getByText('+6 vs 22/48')).toHaveStyle({ color: '#525866' });
    expect(screen.queryByText(/Stable|Worse|Better/)).toBeNull();
  });

  it('criterion 5: the sheet shows the Cedarbaum et al., 1999 citation and the clinic note beside Save', async () => {
    await renderScreen();
    await openSheet();
    expect(
      screen.getByText(/Copied from your clinic\. Not an assessment\./),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Cedarbaum et al\., 1999/)).toBeOnTheScreen();
  });

  it('criterion 6: the sheet starts from the newest entry with "Prev" values and the pre-fill note', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.getAllByText(/Prev \d+\/12/)).toHaveLength(4);
    expect(screen.getAllByText('Prev 6/12')).toHaveLength(2);
    const from = new Date(LATEST_DATE + 'T00:00:00').toLocaleDateString(
      'en-US',
      {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      },
    );
    expect(
      screen.getByText(
        `Pre-filled from ${from} — only adjust values that changed at this visit.`,
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 8: saving sends the entry linked to the visit with the lowered score and the note, then closes the sheet', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    await screen.findByText(/QA ALSFRS visit/);
    await fireEvent.press(screen.getByLabelText('Decrease Bulbar score'));
    await fireEvent.changeText(
      screen.getByLabelText('Optional visit note'),
      'FVC 68%',
    );
    await fireEvent.press(screen.getByText('Save post-visit scores'));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].input).toEqual({
      assessmentDate: TODAY,
      bulbar: 5,
      fineMotor: 5,
      grossMotor: 6,
      respiratory: 5,
      visitLabel: 'QA ALSFRS visit · Dr. Rivera',
      appointmentId: 'a-v1',
      appointmentDate: TODAY,
      notes: 'FVC 68%',
      weightLbs: null,
    });
    await waitFor(() =>
      expect(
        screen.queryByText('Update scores after a visit'),
      ).not.toBeOnTheScreen(),
    );
  });

  it('criterion 9: a duplicate day keeps the sheet open with the message built from the date sent', async () => {
    await renderScreen({ mutationResult: 'duplicate' });
    await openSheet();
    await screen.findByText(/QA ALSFRS visit/);
    await fireEvent.press(screen.getByText('Save post-visit scores'));
    const day = new Date(TODAY + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(
      await screen.findByText(
        `There is already an entry for ${day}. Edit that entry instead.`,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update scores after a visit')).toBeOnTheScreen();
  });

  it('criterion 10: only the four domain totals, no 12-question tab and no per-item scores', async () => {
    await renderScreen();
    await openSheet();
    for (const name of ['Bulbar', 'Fine Motor', 'Gross Motor', 'Respiratory']) {
      expect(screen.getByText(name)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/12 questions/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/Domain totals/)).not.toBeOnTheScreen();
    expect(
      screen.queryByText(/Speech:|Salivation|Score by 3 items/),
    ).not.toBeOnTheScreen();
  });

  it('criterion 11: Cancel, the X and the dimmed area close the sheet without saving', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    for (const closer of [
      async () => await fireEvent.press(screen.getByText('Cancel')),
      async () => await fireEvent.press(screen.getByLabelText('Close')),
      async () => await fireEvent.press(screen.getByTestId('sheet-backdrop')),
    ]) {
      await openSheet();
      await fireEvent.press(screen.getByLabelText('Decrease Bulbar score'));
      await closer();
      await waitFor(() =>
        expect(
          screen.queryByText('Update scores after a visit'),
        ).not.toBeOnTheScreen(),
      );
    }
    expect(sent).toHaveLength(0);
  });

  it('criterion 12: a failed save keeps the sheet open with "Could not save these scores. Try again."', async () => {
    await renderScreen({ mutationResult: 'network' });
    await openSheet();
    await screen.findByText(/QA ALSFRS visit/);
    await fireEvent.press(screen.getByLabelText('Decrease Bulbar score'));
    await fireEvent.press(screen.getByText('Save post-visit scores'));
    expect(
      await screen.findByText('Could not save these scores. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update scores after a visit')).toBeOnTheScreen();
  });

  it('criterion 3: a visit logged today with an outcome is listed once', async () => {
    const logged = visit('v9', 'Logged Today', TODAY, 'ATTENDED');
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    await renderScreen({ todayVisits: [logged], pastVisits: [logged] });
    await openSheet();
    await screen.findByText(/Logged Today/);
    await fireEvent.press(await screen.findByLabelText('Clinic visit'));
    expect(screen.getAllByText(/Logged Today/)).toHaveLength(2); // the field and one list row
    expect(
      errors.mock.calls.some((c) => String(c[0]).includes('same key')),
    ).toBe(false);
    errors.mockRestore();
  });

  it('criterion 8: saving with "Other clinic visit" sends the typed label and no visit link', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    await screen.findByText(/QA ALSFRS visit/);
    await fireEvent.press(await screen.findByLabelText('Clinic visit'));
    await fireEvent.press(
      await screen.findByText('Other clinic visit / after-visit summary'),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Clinic or provider label'),
      'Private Neurology',
    );
    await fireEvent.press(screen.getByText('Save post-visit scores'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].input).toMatchObject({
      assessmentDate: TODAY,
      visitLabel: 'Private Neurology',
      appointmentId: null,
      appointmentDate: null,
    });
  });

  it('criterion 2: the Android dialog gets a minimumDate as well as the maximumDate (issue #120)', async () => {
    const { DateTimePickerAndroid } = jest.requireMock(
      '@react-native-community/datetimepicker',
    );
    const realOS = Platform.OS;
    Platform.OS = 'android';
    try {
      await renderScreen();
      await openSheet();
      await screen.findByText(/Today \(.*QA ALSFRS visit/);
      await fireEvent.press(await screen.findByLabelText('Clinic visit'));
      await fireEvent.press(
        await screen.findByText('Other clinic visit / after-visit summary'),
      );
      await fireEvent.press(screen.getByLabelText('Visit date'));
      const args = DateTimePickerAndroid.open.mock.calls.at(-1)[0];
      expect(args.minimumDate).toBe(EARLIEST_PICKER_DATE);
      expect(args.maximumDate).toBeInstanceOf(Date);
    } finally {
      Platform.OS = realOS;
    }
  });

  it('criterion 5: the label field stops at 200 characters', async () => {
    await renderScreen();
    await openSheet();
    await screen.findByText(/QA ALSFRS visit/);
    await fireEvent.press(await screen.findByLabelText('Clinic visit'));
    await fireEvent.press(
      await screen.findByText('Other clinic visit / after-visit summary'),
    );
    expect(
      screen.getByLabelText('Clinic or provider label').props.maxLength,
    ).toBe(200);
  });

  it('criterion 8: a visit label over 200 characters is cut and still saves', async () => {
    const sent: Sent[] = [];
    const long = visit('v8', 'T'.repeat(250), TODAY, null);
    await renderScreen({ sent, todayVisits: [long], pastVisits: [] });
    await openSheet();
    await screen.findByText(/TTTT/);
    await fireEvent.press(screen.getByText('Save post-visit scores'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect((sent[0].input.visitLabel as string).length).toBe(200);
  });
});

describe('Profile tab, ALSFRS-R empty state (issue #77)', () => {
  it('criterion 5: the empty card shows for zero entries and not for one or several', async () => {
    const zero = await renderScreen({ assessments: [] });
    expect(await screen.findByText('No scores recorded yet')).toBeOnTheScreen();
    expect(screen.getByText('Add first check-in')).toBeOnTheScreen();
    expect(screen.queryByText('Update after visit')).not.toBeOnTheScreen();
    await zero.unmount();

    const one = await renderScreen();
    await screen.findByText('Update after visit');
    expect(screen.queryByText('No scores recorded yet')).not.toBeOnTheScreen();
    expect(screen.queryByText('Add first check-in')).not.toBeOnTheScreen();
    await one.unmount();

    await renderScreen({
      assessments: [entry(addDays(TODAY, -60), 4), entry(LATEST_DATE, 6)],
    });
    await screen.findByText('Update after visit');
    expect(screen.queryByText('No scores recorded yet')).not.toBeOnTheScreen();
  });

  it('criterion 4: with an entry the card keeps its chart header and "Update after visit"', async () => {
    await renderScreen();
    expect(await screen.findByText('Update after visit')).toBeOnTheScreen();
    expect(screen.getByText(/current score:/)).toBeOnTheScreen();
    expect(screen.queryByText('Add first check-in')).not.toBeOnTheScreen();
  });

  it('criterion 2: "Add first check-in" opens the score sheet with empty scores and no Prior hint', async () => {
    await renderScreen({ assessments: [] });
    await fireEvent.press(await screen.findByText('Add first check-in'));
    expect(
      await screen.findByText('Update scores after a visit'),
    ).toBeOnTheScreen();
    expect(screen.getByText('OPTIONAL VISIT NOTE')).toBeOnTheScreen();
    expect(screen.getByText('WEIGHT (LBS)')).toBeOnTheScreen();
    expect(screen.queryByText(/^Prev \d+\/12$/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/^Prior:/)).not.toBeOnTheScreen();
    expect(screen.getByText('0/48', { exact: false })).toBeOnTheScreen();
  });

  it('criterion 3: closing the sheet without saving leaves the empty card', async () => {
    await renderScreen({ assessments: [] });
    await fireEvent.press(await screen.findByText('Add first check-in'));
    await screen.findByText('Update scores after a visit');
    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() =>
      expect(
        screen.queryByText('Update scores after a visit'),
      ).not.toBeVisible(),
    );
    expect(screen.getByText('No scores recorded yet')).toBeOnTheScreen();
    expect(screen.getByText('Add first check-in')).toBeOnTheScreen();
  });
});
