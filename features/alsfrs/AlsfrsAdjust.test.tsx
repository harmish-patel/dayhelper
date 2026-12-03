import { Alert } from 'react-native';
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
  DELETE_FUNCTIONAL_ASSESSMENT_MUTATION,
  UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION,
} from './hooks/alsfrsOperations';
import { LOAD_PROFILE_QUERY } from '../profile/hooks/profileQueries';
import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from '../profile/ProfileScreen';

// Issue #23, the Profile tab: adjusting or removing the latest ALSFRS-R entry. The screen is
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

const day = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

type Sent = { id: string; input: Record<string, unknown> };

async function renderScreen(
  options: {
    assessments?: (typeof LATEST)[];
    sent?: Sent[];
    deleted?: string[];
    result?: 'ok' | 'duplicate' | 'network';
  } = {},
) {
  const {
    assessments = [PREVIOUS, LATEST],
    sent = [],
    deleted = [],
    result = 'ok',
  } = options;
  const failure =
    result === 'network'
      ? { error: new Error('Network request failed') }
      : null;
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
        query: UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION,
        variables: () => true,
      },
      ...(failure ?? {
        result: (variables: Sent) => {
          sent.push(variables);
          if (result === 'duplicate') {
            return {
              errors: [
                {
                  message: 'exists',
                  extensions: { code: 'DUPLICATE_ASSESSMENT' },
                },
              ],
            };
          }
          return {
            data: {
              updateFunctionalAssessment: {
                __typename: 'FunctionalAssessment',
                id: variables.id,
                total: 23,
                ...(variables.input as object),
              },
            },
          };
        },
      }),
      maxUsageCount: FOREVER,
    },
    {
      request: {
        query: DELETE_FUNCTIONAL_ASSESSMENT_MUTATION,
        variables: () => true,
      },
      ...(failure ?? {
        result: (variables: { id: string }) => {
          deleted.push(variables.id);
          return { data: { deleteFunctionalAssessment: true } };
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
  await fireEvent.press(await screen.findByText('Adjust latest'));
  await screen.findByText('Edit visit ALSFRS-R scores');
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alertSpy.mockRestore());

describe('Profile tab, adjust or remove the latest ALSFRS-R entry (issue #23)', () => {
  it('criterion 1: "Function by Domain" has an "Adjust latest" button', async () => {
    await renderScreen();
    expect(await screen.findByText('Function by Domain')).toBeOnTheScreen();
    expect(screen.getByText('Adjust latest')).toBeOnTheScreen();
  });

  it('criterion 2: the sheet is filled from the latest entry and compares with the one before', async () => {
    await renderScreen();
    await openSheet();
    expect(screen.getByText('ALSFRS-R POST-VISIT CHECK-IN')).toBeOnTheScreen();
    expect(
      screen.getByText('Other clinic visit / after-visit summary'),
    ).toBeOnTheScreen();
    // The date shows in the log row and in the sheet.
    expect(screen.getAllByText(day(LATEST_DATE))).toHaveLength(2);
    expect(
      screen.getByDisplayValue('Neurology · Dr. Osei-Bonsu'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Pureed dinner')).toBeOnTheScreen();
    expect(screen.getByText('−2 vs 24/48')).toBeOnTheScreen();
    expect(
      screen.getByText(
        `Pre-filled from ${day(PREV_DATE)} — only adjust values that changed at this visit.`,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Reset to 24/48')).toBeOnTheScreen();
    for (const label of ['Remove entry', 'Cancel', 'Save changes']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });

  it('criterion 3: changing Respiratory by one and saving sends the entry with that one change', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    await fireEvent.press(screen.getByLabelText('Increase Respiratory score'));
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].id).toBe('fa2');
    expect(sent[0].input).toMatchObject({ respiratory: 6, bulbar: 6 });
    await waitFor(() =>
      expect(
        screen.queryByText('Edit visit ALSFRS-R scores'),
      ).not.toBeOnTheScreen(),
    );
  });

  it('criterion 4: "Reset to 24/48" takes the previous values, shows "Unchanged from last check-in" and saves nothing', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    await fireEvent.press(screen.getByText('Reset to 24/48'));
    expect(screen.getByText('Unchanged from last check-in')).toBeOnTheScreen();
    expect(sent).toHaveLength(0);
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].input).toMatchObject({
      bulbar: 7,
      fineMotor: 6,
      grossMotor: 6,
      respiratory: 5,
    });
  });

  it('criterion 5: a changed note and a typed "Other" label are what gets saved', async () => {
    const sent: Sent[] = [];
    await renderScreen({ sent });
    await openSheet();
    await fireEvent.changeText(
      screen.getByLabelText('Clinic or provider label'),
      'QA label',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Optional visit note'),
      'New note',
    );
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].input).toMatchObject({
      visitLabel: 'QA label',
      notes: 'New note',
      appointmentId: null,
      appointmentDate: null,
    });
  });

  it('criterion 6: a date that already has an entry keeps the sheet open with the message', async () => {
    await renderScreen({ result: 'duplicate' });
    await openSheet();
    await fireEvent.press(screen.getByText('Save changes'));
    expect(
      await screen.findByText(
        `There is already an entry for ${day(LATEST_DATE)}. Edit that entry instead.`,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit visit ALSFRS-R scores')).toBeOnTheScreen();
  });

  it('criterion 7: "Remove entry" asks first, Cancel leaves it, Remove deletes it and closes the sheet', async () => {
    const deleted: string[] = [];
    await renderScreen({ deleted });
    await openSheet();
    await fireEvent.press(screen.getByText('Remove entry'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alertSpy.mock.calls[0];
    expect(title).toBe('Remove this entry?');
    expect(message).toBe(
      `The ${day(LATEST_DATE)} scores will be deleted from your history.`,
    );
    expect(buttons.map((b: { text: string }) => b.text)).toEqual([
      'Cancel',
      'Remove',
    ]);
    expect(deleted).toHaveLength(0);
    await buttons[1].onPress();
    await waitFor(() => expect(deleted).toEqual(['fa2']));
    await waitFor(() =>
      expect(
        screen.queryByText('Edit visit ALSFRS-R scores'),
      ).not.toBeOnTheScreen(),
    );
  });

  it('criterion 8: with one entry left there is no "Remove entry" button', async () => {
    await renderScreen({ assessments: [LATEST] });
    await openSheet();
    expect(screen.queryByText('Remove entry')).not.toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.queryByText(/^Reset to/)).not.toBeOnTheScreen();
  });

  it('criterion 9: Cancel, the X and the dimmed area save nothing', async () => {
    const sent: Sent[] = [];
    const deleted: string[] = [];
    await renderScreen({ sent, deleted });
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
          screen.queryByText('Edit visit ALSFRS-R scores'),
        ).not.toBeOnTheScreen(),
      );
    }
    expect(sent).toHaveLength(0);
    expect(deleted).toHaveLength(0);
  });

  it('criterion 10: a failed save or remove keeps the sheet open with "Could not save these scores. Try again."', async () => {
    await renderScreen({ result: 'network' });
    await openSheet();
    await fireEvent.press(screen.getByText('Save changes'));
    expect(
      await screen.findByText('Could not save these scores. Try again.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Remove entry'));
    await alertSpy.mock.calls[0][2][1].onPress();
    expect(
      await screen.findByText('Could not save these scores. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Edit visit ALSFRS-R scores')).toBeOnTheScreen();
  });
});
