import { act, fireEvent, render, screen } from '@testing-library/react-native';

import MedicationsScreen from './MedicationsScreen';
import { useJournalRequests } from '../journal/journalStore';
import { colors } from '../../shared/ui';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import * as medicationData from '../../localdb/medications';
import { useSetDoseTaken } from './hooks/useSetDoseTaken';

// The release build hides the dose and the category; this file covers the behaviour with them on.
jest.mock('../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

// Component-level test: the screen is real; navigation and what the data layer holds are fake.
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const BACLOFEN = {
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
  return { id, taken };
}
// 7 dose rows today (2 + 1 + 3 + 1), `taken` of them ticked.
function todayDoses(taken: number) {
  const ids = ['a1', 'a2', 'b1', 'c1', 'c2', 'c3', 'd1'];
  return [
    {
      id: 'x1',
      doses: ids.slice(0, 2).map((id, i) => dose(id, i < taken)),
    },
    {
      id: 'x2',
      doses: ids.slice(2).map((id, i) => dose(id, i + 2 < taken)),
    },
  ];
}

// What the phone holds. A query that never answers, or fails, is set per test.
let medications: unknown[];
let doses: ReturnType<typeof todayDoses>;
let listRead: () => Promise<unknown>;
let dosesRead: () => Promise<unknown>;

function renderScreen(
  listed: unknown[] = [],
  today: ReturnType<typeof todayDoses> = [],
  extra?: React.ReactNode,
) {
  medications = listed;
  doses = today;
  return render(
    <LocalDbHarness>
      <MedicationsScreen />
      {extra}
    </LocalDbHarness>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  useJournalRequests.setState({ request: 0, date: null });
  listRead = async () => medications;
  dosesRead = async () => doses;
  fake(medicationData, 'getMedications', () => listRead());
  fake(medicationData, 'getMedicationsForDate', () => dosesRead());
});
afterEach(() => jest.restoreAllMocks());

describe('MedicationsScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    listRead = () => new Promise(() => {});
    await renderScreen();

    expect(await screen.findByText('Loading medications…')).toBeOnTheScreen();
  });

  it('shows an error with a retry button when the query fails', async () => {
    listRead = () => Promise.reject(new Error('x'));
    await renderScreen();

    expect(
      await screen.findByText("Couldn't load medications."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('criterion 1: shows the title and the subtitle', async () => {
    await renderScreen([BACLOFEN]);

    expect(await screen.findByText('Medications')).toBeOnTheScreen();
    expect(screen.getByText('The medicines you take')).toBeOnTheScreen();
  });

  it('criterion 2: shows the banner with the logged count of the dose rows returned for today and an Open Journal button', async () => {
    await renderScreen([BACLOFEN], todayDoses(2));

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
    let tick!: ReturnType<typeof useSetDoseTaken>['setDoseTaken'];
    function Journal() {
      tick = useSetDoseTaken().setDoseTaken;
      return null;
    }
    fake(medicationData, 'setDoseTaken', async () => {
      doses = todayDoses(3);
    });
    await renderScreen([BACLOFEN], todayDoses(2), <Journal />);
    expect(await screen.findByText('2/7 logged today')).toBeOnTheScreen();

    // What the Journal's tick does: writes the dose row by id.
    await act(async () => {
      await tick({
        dose: {
          id: 'c1',
          date: '2026-12-05',
          timeOfDay: '07:00',
          dosage: '10 mg',
        },
        taken: true,
      });
    });

    expect(await screen.findByText('3/7 logged today')).toBeOnTheScreen();
  });

  it('criterion 4: "Open Journal →" asks the Journal for today and switches to its tab', async () => {
    await renderScreen([BACLOFEN], todayDoses(0));

    fireEvent.press(await screen.findByText('Open Journal →'));

    expect(mockNavigate).toHaveBeenCalledWith('Journal');
    expect(useJournalRequests.getState().request).toBe(1);
  });

  it('criterion 5: the Baclofen card shows its name, dosage, times, instructions, refill and prescriber', async () => {
    await renderScreen([BACLOFEN, MELATONIN]);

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
    await renderScreen([MELATONIN]);

    expect(await screen.findByText('Melatonin')).toBeOnTheScreen();
    expect(screen.getByText('9:30 PM')).toBeOnTheScreen();
    expect(screen.getByText('Prescriber: OTC')).toBeOnTheScreen();
    expect(
      screen.queryByText('For spasticity. Do not stop suddenly.'),
    ).toBeNull();
    expect(screen.queryByTestId('instructions-box')).toBeNull();
  });

  it('criterion 7: no card has a "Mark Taken" button or a "Taken today" section', async () => {
    await renderScreen([BACLOFEN, MELATONIN], todayDoses(2));

    await screen.findByText('Baclofen');
    expect(screen.queryByText('Mark Taken')).toBeNull();
    expect(screen.queryByText('Taken today')).toBeNull();
    expect(screen.queryByText('Taken')).toBeNull();
  });

  it('criterion 8: lists the cards in the order the service returns them', async () => {
    await renderScreen([BACLOFEN, MELATONIN]);

    await screen.findByText('Baclofen');
    const names = screen
      .getAllByText(/^(Baclofen|Melatonin)$/)
      .map((n) => n.props.children);
    expect(names).toEqual(['Baclofen', 'Melatonin']);
  });

  it('pull-to-refresh: when a refetch fails the spinner stops', async () => {
    await renderScreen([BACLOFEN], todayDoses(1));
    // On refresh the list loads again and the doses request fails.
    await screen.findByText('1/7 logged today');
    dosesRead = () => Promise.reject(new Error('x'));
    await screen.findByText('Baclofen');
    const refresh = () =>
      screen.getByTestId('medications-list').props.refreshControl.props;

    await act(async () => {
      await refresh().onRefresh();
    });

    expect(refresh().refreshing).toBe(false);
  });

  it('shows no logged-today tag when today has no dose rows', async () => {
    await renderScreen([BACLOFEN]);

    expect(
      await screen.findByText('Ticking off your medicines lives in Journal'),
    ).toBeOnTheScreen();
    await screen.findByText('Baclofen');
    expect(screen.queryByText(/logged today/)).toBeNull();
  });

  it('an unknown category falls back to the OTHER colour', async () => {
    await renderScreen([{ ...BACLOFEN, category: 'FUTURE_CATEGORY' }]);

    await screen.findByText('Baclofen');
    expect(screen.getByTestId('medication-pill-icon').props.color).toBe(
      colors.mutedForeground,
    );
  });
});
