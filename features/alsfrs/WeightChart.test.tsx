import { fireEvent, render, screen } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { StyleSheet, type TextStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LOAD_PROFILE_QUERY } from '../profile/hooks/profileQueries';
import ProfileScreen from '../profile/ProfileScreen';
import { toISODateString } from '../../shared/utils/date';
import { buildWeightChart, weightBoxText } from './weightChart';

jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The real chart ships untranspiled ES modules. This stand-in keeps the props the screen gives it
// and draws one pressable per score point, so a test can tap a point as the chart would.
const mockChartProps: { current: Record<string, any> | null } = {
  current: null,
};
jest.mock('react-native-gifted-charts', () => {
  const { Pressable: P, Text: T, View: V } = require('react-native');
  return {
    LineChart: (props: Record<string, any>) => {
      mockChartProps.current = props;
      return (
        <V>
          {props.data.map((d: any, i: number) => (
            <P key={i} testID={`point-${i}`} onPress={d.onPress}>
              <T>{`point ${i}`}</T>
            </P>
          ))}
        </V>
      );
    },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const PATIENT = {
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

function entry(i: number, date: string, weightLbs: number | null) {
  return {
    id: `a${i}`,
    assessmentDate: date,
    bulbar: 3,
    fineMotor: 3,
    grossMotor: 3,
    respiratory: 3,
    total: 30 - i,
    visitLabel: `Visit ${i}`,
    appointmentId: null,
    appointmentDate: null,
    notes: null,
    weightLbs,
  };
}

// Oldest first; the middle entry has no weight, like the seed's entry 206 days before the latest.
const WITH_WEIGHTS = [
  entry(0, '2025-01-10', 141.5),
  entry(1, '2025-06-10', null),
  entry(2, '2025-12-10', 129.5),
];
const WITHOUT_WEIGHTS = WITH_WEIGHTS.map((e) => ({ ...e, weightLbs: null }));

function renderScreen(assessments: ReturnType<typeof entry>[]) {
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
  return render(
    <MockedProvider mocks={mocks as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ProfileScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

describe('weight line on the ALSFRS-R chart', () => {
  it('criterion 1: the chart gets a second, dashed line with its own right axis covering the weights', async () => {
    await renderScreen(WITH_WEIGHTS);
    await screen.findByTestId('chart-legend');

    const props = mockChartProps.current!;
    expect(props.secondaryData).toHaveLength(3);
    expect(props.secondaryLineConfig.strokeDashArray).toEqual([6, 4]);
    expect(props.secondaryYAxis.yAxisSide).toBe(1); // right
    const { yAxisOffset: low, maxValue: span } = props.secondaryYAxis;
    expect(low).toBeLessThanOrEqual(129.5);
    expect(low + span).toBeGreaterThanOrEqual(141.5);
  });

  it('criterion 2: the legend names both lines', async () => {
    await renderScreen(WITH_WEIGHTS);

    expect(await screen.findByText('ALSFRS-R (/48)')).toBeOnTheScreen();
    expect(screen.getByText('Weight (lbs)')).toBeOnTheScreen();
  });

  it('criterion 3: tapping a point with a weight shows "Weight <n> lbs" in its box', async () => {
    await renderScreen(WITH_WEIGHTS);
    fireEvent.press(await screen.findByTestId('point-2'));

    expect(await screen.findByText('Weight 129.5 lbs')).toBeOnTheScreen();
  });

  it('criterion 4: an entry with no weight has no weight point and its box shows no weight text', async () => {
    await renderScreen(WITH_WEIGHTS);
    fireEvent.press(await screen.findByTestId('point-1'));

    expect(await screen.findByText('Visit 1')).toBeOnTheScreen();
    expect(screen.queryByText(/^Weight \d/)).not.toBeOnTheScreen();
    expect(mockChartProps.current!.secondaryData[1].value).toBeUndefined();
  });

  it('criterion 6: with no weights there is no weight line, right axis or legend entry', async () => {
    await renderScreen(WITHOUT_WEIGHTS);

    expect(await screen.findByText('ALSFRS-R (/48)')).toBeOnTheScreen();
    expect(screen.queryByText('Weight (lbs)')).not.toBeOnTheScreen();
    const props = mockChartProps.current!;
    expect(props.secondaryData).toBeUndefined();
    expect(props.secondaryYAxis).toBeUndefined();
    expect(props.secondaryLineConfig).toBeUndefined();
  });

  it('criterion 8: the legend, the axes and the tap box text are at least 14 sp', async () => {
    await renderScreen(WITH_WEIGHTS);
    fireEvent.press(await screen.findByTestId('point-2'));
    const weightBox = await screen.findByText('Weight 129.5 lbs');

    const size = (node: unknown) =>
      StyleSheet.flatten(node as TextStyle).fontSize ?? 0;
    expect(
      size(screen.getByText('ALSFRS-R (/48)').props.style),
    ).toBeGreaterThanOrEqual(14);
    expect(
      size(screen.getByText('Weight (lbs)').props.style),
    ).toBeGreaterThanOrEqual(14);
    expect(size(weightBox.props.style)).toBeGreaterThanOrEqual(14);
    const props = mockChartProps.current!;
    expect(size(props.yAxisTextStyle)).toBeGreaterThanOrEqual(14);
    expect(size(props.secondaryYAxis.yAxisTextStyle)).toBeGreaterThanOrEqual(
      14,
    );
    expect(size(props.xAxisLabelTextStyle)).toBeGreaterThanOrEqual(14);
  });
});

describe('buildWeightChart', () => {
  it('covers the seed range on whole-pound steps', () => {
    const chart = buildWeightChart([
      { weightLbs: 141.5 },
      { weightLbs: null },
      { weightLbs: 129.5 },
    ])!;
    expect(chart.low).toBe(128);
    expect(chart.high).toBe(144);
    expect(chart.step).toBe(4);
    expect(chart.data.map((d) => d.value)).toEqual([141.5, undefined, 129.5]);
  });

  it('is null without a weight', () => {
    expect(buildWeightChart([{ weightLbs: null }, {}])).toBeNull();
    expect(weightBoxText(null)).toBeNull();
    expect(weightBoxText(129.5)).toBe('Weight 129.5 lbs');
  });
});
