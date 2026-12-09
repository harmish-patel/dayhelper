import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LOAD_PROFILE_QUERY } from './hooks/profileQueries';
import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from './ProfileScreen';

// Issue #25, the Profile tab: the change since the prior visit and the chart point details.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
// The real chart ships untranspiled ES modules and draws SVG. This stand-in keeps what the screen
// hands it: one pressable per point (calling the point's own onPress, as the library does), its
// highlight colour, and the background press.
jest.mock('react-native-gifted-charts', () => {
  const { Pressable, Text, View } = require('react-native');
  return {
    LineChart: ({
      data,
      onBackgroundPress,
      showReferenceLine1,
    }: {
      data: {
        label: string;
        value: number;
        onPress: () => void;
        dataPointColor?: string;
      }[];
      onBackgroundPress: () => void;
      showReferenceLine1?: boolean;
    }) => (
      <View>
        {showReferenceLine1 && <View testID="chart-reference-line" />}
        <Pressable testID="chart-background" onPress={onBackgroundPress} />
        {data.map((point, i) => (
          <Pressable
            key={i}
            testID={`point-${i}`}
            onPress={point.onPress}
            accessibilityState={{ selected: !!point.dataPointColor }}
          >
            <Text>{point.value}</Text>
          </Pressable>
        ))}
      </View>
    ),
  };
});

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

function entry(
  id: string,
  assessmentDate: string,
  [bulbar, fineMotor, grossMotor, respiratory]: number[],
  visitLabel: string,
) {
  return {
    __typename: 'FunctionalAssessment',
    id,
    assessmentDate,
    bulbar,
    fineMotor,
    grossMotor,
    respiratory,
    total: bulbar + fineMotor + grossMotor + respiratory,
    visitLabel,
    appointmentId: null,
    appointmentDate: null,
    notes: null,
  };
}
const NEUROLOGY = 'Neurology — ALS Clinic · Dr. Amara Osei-Bonsu';
const OLDEST = entry('a1', '2026-01-10', [8, 7, 6, 6], 'Intake visit');
// Seed shape: 24 then 22, Fine Motor and Respiratory one lower.
const PRIOR = entry('a2', '2026-04-10', [7, 6, 6, 5], 'Follow-up');
const NEWEST = entry('a3', '2026-07-10', [7, 5, 6, 4], NEUROLOGY);

async function renderScreen(assessments: ReturnType<typeof entry>[]) {
  const mocks = [
    {
      request: {
        query: LOAD_PROFILE_QUERY,
        variables: { today: toISODateString(new Date()) },
      },
      result: {
        data: {
          patient: PATIENT,
          functionalAssessments: assessments,
          upcomingAppointments: [],
        },
      },
    },
  ];
  await render(
    <MockedProvider mocks={mocks as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ProfileScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
  await screen.findByText('Function by Domain');
}

function domainRow(label: string) {
  return screen.getByText(label).parent!.parent!;
}

describe('ProfileScreen change since the prior visit', () => {
  it('criterion 3: a drop shows a plain "−2 vs prior visit" in neutral colour, no red or green', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);

    const chip = screen.getByText('−2 vs prior visit');
    expect(chip).toBeOnTheScreen();
    expect(chip).toHaveStyle({ color: '#525866' });
    expect(chip).not.toHaveStyle({ color: '#C0392B' });
  });

  it('criterion 3: a rise is a plain "+n vs prior visit" in the same neutral colour', async () => {
    const higher = entry('a3', '2026-07-10', [8, 6, 6, 5], 'Follow-up');
    await renderScreen([OLDEST, PRIOR, higher]);
    const up = screen.getByText('+1 vs prior visit');
    expect(up).toHaveStyle({ color: '#525866' });
  });

  it('criterion 3: equal totals read "0 vs prior visit", never "Stable"', async () => {
    const same = entry('a3', '2026-07-10', [7, 6, 6, 5], 'Follow-up');
    await renderScreen([OLDEST, PRIOR, same]);
    expect(screen.getByText('0 vs prior visit')).toBeOnTheScreen();
    expect(screen.queryByText(/Stable/)).toBeNull();
  });

  it('criteria 1 and 2: the card shows "Your entries", no "/mo avg", no old wording', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);
    expect(screen.getByText('Your entries')).toBeOnTheScreen();
    expect(screen.queryByText(/\/mo avg/)).toBeNull();
    expect(screen.queryByText(/traject/i)).toBeNull();
  });

  it('shows no chip and no badges with a single entry', async () => {
    await renderScreen([NEWEST]);
    expect(screen.queryByText(/vs prior visit/)).toBeNull();
    expect(screen.queryByText('−1')).toBeNull();
  });

  it('criterion 3: dropped domains show a neutral "−1" badge (not red), equal ones none', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);

    for (const label of ['FINE MOTOR', 'RESPIRATORY']) {
      const badge = within(domainRow(label)).getByText('−1');
      expect(badge).toHaveStyle({ color: '#525866' });
      expect(badge).not.toHaveStyle({ color: '#C0392B' });
    }
    for (const label of ['BULBAR', 'GROSS MOTOR']) {
      expect(within(domainRow(label)).queryByText(/^[+−]\d+$/)).toBeNull();
    }
  });

  it('criterion 3: a domain that rose shows a neutral "+n" badge (not green)', async () => {
    const rose = entry('a3', '2026-07-10', [7, 6, 9, 5], 'Follow-up');
    await renderScreen([OLDEST, PRIOR, rose]);

    const badge = within(domainRow('GROSS MOTOR')).getByText('+3');
    expect(badge).toHaveStyle({ color: '#525866' });
    expect(badge).not.toHaveStyle({ color: '#2E7264' });
  });

  it('criterion 4: the domain card says which visit the scores come from', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);

    expect(
      screen.getByText(`As of Jul 10, 2026 · ${NEUROLOGY}`),
    ).toBeOnTheScreen();
  });
});

function box() {
  return within(screen.getByTestId('chart-point-box'));
}
describe('ProfileScreen chart point details', () => {
  it('criterion 1: the chart draws no reference line and shows no threshold caption', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);

    expect(screen.getByTestId('point-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('chart-reference-line')).toBeNull();
    expect(screen.queryByText(/threshold/i)).toBeNull();
    expect(screen.queryByText(/dashed line/i)).toBeNull();
  });

  it('criterion 2: no text on the Profile calls a score mild, moderate or severe', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);
    await fireEvent.press(screen.getByTestId('point-1'));

    expect(screen.queryByText(/\b(mild|moderate|severe)/i)).toBeNull();
  });

  it('criterion 5: tapping a point opens a box with its details and highlights it; tapping the chart closes it', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);
    expect(screen.queryByTestId('chart-point-box')).toBeNull();

    await fireEvent.press(screen.getByTestId('point-1'));

    expect(box().getByText('Apr 10, 2026')).toBeOnTheScreen();
    expect(box().getByText('24/48')).toBeOnTheScreen();
    expect(box().getByText('B 7 · FM 6 · GM 6 · R 5')).toBeOnTheScreen();
    expect(screen.getByTestId('point-1')).toBeSelected();
    expect(screen.getByTestId('point-0')).not.toBeSelected();

    await fireEvent.press(screen.getByTestId('chart-background'));

    expect(screen.queryByTestId('chart-point-box')).toBeNull();
    expect(screen.getByTestId('point-1')).not.toBeSelected();
  });

  it('criterion 6: the newest and then the oldest point each show their own details', async () => {
    await renderScreen([OLDEST, PRIOR, NEWEST]);

    await fireEvent.press(screen.getByTestId('point-2'));
    expect(box().getByText('Jul 10, 2026')).toBeOnTheScreen();
    expect(box().getByText('22/48')).toBeOnTheScreen();
    expect(box().getByText('B 7 · FM 5 · GM 6 · R 4')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('point-0'));
    expect(box().getByText('Jan 10, 2026')).toBeOnTheScreen();
    expect(box().getByText('27/48')).toBeOnTheScreen();
    expect(box().getByText('Intake visit')).toBeOnTheScreen();
    expect(box().getByText('B 8 · FM 7 · GM 6 · R 6')).toBeOnTheScreen();
    expect(box().queryByText('B 7 · FM 5 · GM 6 · R 4')).toBeNull();
  });
});
