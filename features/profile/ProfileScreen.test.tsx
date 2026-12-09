import { act, render, screen } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScrollView } from 'react-native';

import { requestProfileScrollTop } from '../../shared/utils/profileScroll';
import { LOAD_PROFILE_QUERY } from './hooks/profileQueries';
import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from './ProfileScreen';

jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The chart library ships untranspiled ES modules, which Jest cannot load; no test here draws a chart.
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));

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

function renderScreen(upcomingAppointments: { id: string; date: string }[]) {
  const mocks = [
    {
      request: {
        query: LOAD_PROFILE_QUERY,
        variables: { today: toISODateString(new Date()) },
      },
      result: {
        data: {
          patient: PATIENT,
          functionalAssessments: [],
          upcomingAppointments,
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

describe('ProfileScreen (connected app) has no About row or notice', () => {
  it('criterion 8: the connected Profile shows neither an About row nor the medical notice', async () => {
    await renderScreen([]);
    await screen.findByText('Maya Ellison');

    expect(screen.queryByText('About')).toBeNull();
    expect(screen.queryByTestId('medical-notice')).toBeNull();
  });
});

describe('ProfileScreen next visit', () => {
  it('criterion 10: NEXT VISIT is the date of the first upcoming visit, as the server orders them', async () => {
    await renderScreen([
      { id: 'v1', date: '2026-12-04' },
      { id: 'v2', date: '2026-12-11' },
    ]);

    expect(await screen.findByText('NEXT VISIT')).toBeOnTheScreen();
    expect(screen.getByText('December 4, 2026')).toBeOnTheScreen();
    expect(screen.queryByText('December 11, 2026')).not.toBeOnTheScreen();
  });

  it('says none is scheduled when there are no upcoming visits', async () => {
    await renderScreen([]);

    expect(await screen.findByText('None scheduled')).toBeOnTheScreen();
  });
});

describe('ProfileScreen header avatar', () => {
  it('criterion 1: a header avatar tap scrolls the screen back to the top', async () => {
    const scrollTo = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => {});
    await renderScreen([]);
    await screen.findByText('None scheduled');

    await act(() => {
      requestProfileScrollTop();
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
    scrollTo.mockRestore();
  });
});
