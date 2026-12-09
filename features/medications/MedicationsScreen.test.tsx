import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';

import MedicationsScreen from './MedicationsScreen';
import {
  MEDICATION_DOSES_FOR_DAY_QUERY,
  MEDICATIONS_LIST_QUERY,
} from './hooks/medicationQueries';
import { useJournalRequests } from '../journal/journalStore';
import { colors } from '../../shared/ui';

// The release build hides the dose and the category (issue #142); this file covers the behaviour with them on.
jest.mock('../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

// Component-level test: the screen is real, the session, navigation and GraphQL server are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

// The screen asks for "today", which changes every day, so the mocks match any date.
const anyVariables = () => true;

const BACLOFEN = {
  __typename: 'Medication',
  id: 'm3',
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  dosage: '10 mg',
  frequencyLabel: 'Three times daily',
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
  instructions: 'For spasticity. Do not stop suddenly.',
  refillDate: '2026-12-22',
  prescriber: 'Dr. Osei-Bonsu',
};
const MELATONIN = {
  __typename: 'Medication',
  id: 'm4',
  name: 'Melatonin',
  category: 'SLEEP',
  dosage: '5 mg',
  frequencyLabel: 'At bedtime',
  scheduleTimes: ['21:30'],
  startDate: '2026-01-05',
  instructions: null,
  refillDate: '2026-12-20',
  prescriber: 'OTC',
};

function dose(id: string, taken: boolean) {
  return { __typename: 'MedicationDose', id, taken };
}
// 7 dose rows today (2 + 1 + 3 + 1), `taken` of them ticked.
function todayDoses(taken: number) {
  const ids = ['a1', 'a2', 'b1', 'c1', 'c2', 'c3', 'd1'];
  return [
    {
      __typename: 'MedicationForDate',
      id: 'x1',
      doses: ids.slice(0, 2).map((id, i) => dose(id, i < taken)),
    },
    {
      __typename: 'MedicationForDate',
      id: 'x2',
      doses: ids.slice(2).map((id, i) => dose(id, i + 2 < taken)),
    },
  ];
}

const listMock = (medications: unknown[]) => ({
  request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
  result: { data: { medications } },
});
const dosesMock = (medicationsForDate: unknown[]) => ({
  request: { query: MEDICATION_DOSES_FOR_DAY_QUERY, variables: anyVariables },
  result: { data: { medicationsForDate } },
});

function renderScreen(mocks: readonly unknown[], cache?: InMemoryCache) {
  return render(
    <MockedProvider mocks={mocks as never} cache={cache}>
      <MedicationsScreen />
    </MockedProvider>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  useJournalRequests.setState({ request: 0, date: null });
});

describe('MedicationsScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    await renderScreen([listMock([]), dosesMock([])]);

    expect(screen.getByText('Loading medications…')).toBeOnTheScreen();
  });

  it('shows an error with a retry button when the query fails', async () => {
    await renderScreen([
      {
        request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
        error: new Error('x'),
      },
      dosesMock([]),
    ]);

    expect(
      await screen.findByText("Couldn't load medications."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('criterion 1: shows the title and the subtitle', async () => {
    await renderScreen([listMock([BACLOFEN]), dosesMock([])]);

    expect(await screen.findByText('Medications')).toBeOnTheScreen();
    expect(screen.getByText('The medicines you take')).toBeOnTheScreen();
  });

  it('criterion 2: shows the banner with the logged count of the dose rows returned for today and an Open Journal button', async () => {
    await renderScreen([listMock([BACLOFEN]), dosesMock(todayDoses(2))]);

    expect(
      await screen.findByText('Ticking off your medicines lives in Journal'),
    ).toBeOnTheScreen();
    // The total is the 7 rows returned, whatever the medications' schedule times add up to.
    expect(await screen.findByText('2/7 logged today')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tick off the medicines you took, or add a note, for today or any past date from your daily timeline.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Open Journal →')).toBeOnTheScreen();
  });

  it('criterion 3: the banner count follows a dose ticked elsewhere (same cached dose row)', async () => {
    const cache = new InMemoryCache();
    await renderScreen([listMock([BACLOFEN]), dosesMock(todayDoses(2))], cache);
    expect(await screen.findByText('2/7 logged today')).toBeOnTheScreen();

    // What the Journal's tick does: writes the dose row by id.
    cache.modify({
      id: cache.identify({ __typename: 'MedicationDose', id: 'c1' }),
      fields: { taken: () => true },
    });

    expect(await screen.findByText('3/7 logged today')).toBeOnTheScreen();
  });

  it('criterion 4: "Open Journal →" asks the Journal for today and switches to its tab', async () => {
    await renderScreen([listMock([BACLOFEN]), dosesMock(todayDoses(0))]);

    fireEvent.press(await screen.findByText('Open Journal →'));

    expect(mockNavigate).toHaveBeenCalledWith('Journal');
    expect(useJournalRequests.getState().request).toBe(1);
  });

  it('criterion 5: the Baclofen card shows its name, dosage, times, instructions, refill and prescriber', async () => {
    await renderScreen([listMock([BACLOFEN, MELATONIN]), dosesMock([])]);

    expect(await screen.findByText('Baclofen')).toBeOnTheScreen();
    expect(screen.getByText('10 mg · Three times daily')).toBeOnTheScreen();
    expect(screen.getAllByText('Scheduled times').length).toBe(2);
    expect(screen.getByText('7:00 AM')).toBeOnTheScreen();
    expect(screen.getByText('1:00 PM')).toBeOnTheScreen();
    expect(screen.getByText('7:00 PM')).toBeOnTheScreen();
    expect(
      screen.getByText('For spasticity. Do not stop suddenly.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('instructions-box')).toBeOnTheScreen();
    expect(screen.getByText('Refill: December 22, 2026')).toBeOnTheScreen();
    expect(screen.getByText('Prescriber: Dr. Osei-Bonsu')).toBeOnTheScreen();
  });

  it('criterion 6: the Melatonin card has no instructions box and shows "Prescriber: OTC"', async () => {
    await renderScreen([listMock([MELATONIN]), dosesMock([])]);

    expect(await screen.findByText('Melatonin')).toBeOnTheScreen();
    expect(screen.getByText('9:30 PM')).toBeOnTheScreen();
    expect(screen.getByText('Prescriber: OTC')).toBeOnTheScreen();
    expect(
      screen.queryByText('For spasticity. Do not stop suddenly.'),
    ).toBeNull();
    expect(screen.queryByTestId('instructions-box')).toBeNull();
  });

  it('criterion 7: no card has a "Mark Taken" button or a "Taken today" section', async () => {
    await renderScreen([
      listMock([BACLOFEN, MELATONIN]),
      dosesMock(todayDoses(2)),
    ]);

    await screen.findByText('Baclofen');
    expect(screen.queryByText('Mark Taken')).toBeNull();
    expect(screen.queryByText('Taken today')).toBeNull();
    expect(screen.queryByText('Taken')).toBeNull();
  });

  it('criterion 8: lists the cards in the order the service returns them', async () => {
    await renderScreen([listMock([BACLOFEN, MELATONIN]), dosesMock([])]);

    await screen.findByText('Baclofen');
    const names = screen
      .getAllByText(/^(Baclofen|Melatonin)$/)
      .map((n) => n.props.children);
    expect(names).toEqual(['Baclofen', 'Melatonin']);
  });

  it('pull-to-refresh: when a refetch fails the spinner stops', async () => {
    await renderScreen([
      listMock([BACLOFEN]),
      dosesMock(todayDoses(1)),
      // On refresh the list loads again and the doses request fails.
      listMock([BACLOFEN]),
      {
        request: {
          query: MEDICATION_DOSES_FOR_DAY_QUERY,
          variables: anyVariables,
        },
        error: new Error('x'),
      },
    ]);
    await screen.findByText('Baclofen');
    const refresh = () =>
      screen.getByTestId('medications-list').props.refreshControl.props;

    await act(async () => {
      await refresh().onRefresh();
    });

    expect(refresh().refreshing).toBe(false);
  });

  it('shows no logged-today tag when today has no dose rows', async () => {
    await renderScreen([listMock([BACLOFEN]), dosesMock([])]);

    expect(
      await screen.findByText('Ticking off your medicines lives in Journal'),
    ).toBeOnTheScreen();
    await screen.findByText('Baclofen');
    expect(screen.queryByText(/logged today/)).toBeNull();
  });

  it('an unknown category falls back to the OTHER colour', async () => {
    await renderScreen([
      listMock([{ ...BACLOFEN, category: 'FUTURE_CATEGORY' }]),
      dosesMock([]),
    ]);

    await screen.findByText('Baclofen');
    expect(screen.getByTestId('medication-pill-icon').props.color).toBe(
      colors.mutedForeground,
    );
  });
});
