import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';

import { snapshotTree } from '../test-utils/snapshotTree';
import MedicationsScreen from './MedicationsScreen';
import { MEDICATIONS_SCREEN_QUERY } from './MedicationsScreen.queries';
import { SET_DOSE_TAKEN_MUTATION } from '../hooks/medications/setDoseTaken';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The screen asks for "today", which changes every day, so the mocks match any date instead of
// pinning one (a function in `variables` is Apollo's matcher form).
const anyVariables = () => true;

const MEDICATION_ITEM = {
  id: 'm1:2026-11-28',
  medication: {
    id: 'm1',
    name: 'Riluzole',
    dosage: '50 mg',
    frequencyLabel: 'Twice daily',
    category: 'DISEASE_MODIFYING',
    instructions: 'Take with water',
    refillDate: '2026-12-20',
  },
  doses: [
    {
      id: 'dose-am',
      date: '2026-11-28',
      timeOfDay: '08:00',
      dosage: '50 mg',
      taken: true,
      takenAt: '2026-11-28T08:05:00.000Z',
    },
    {
      id: 'dose-pm',
      date: '2026-11-28',
      timeOfDay: '20:00',
      dosage: '50 mg',
      taken: false,
      takenAt: null,
    },
  ],
};

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider mocks={mocks as never}>
      <MedicationsScreen />
    </MockedProvider>,
  );
}

describe('MedicationsScreen', () => {
  it('shows a loading message while the query is in flight', async () => {
    await renderScreen([
      {
        request: {
          query: MEDICATIONS_SCREEN_QUERY,
          variables: anyVariables,
        },
        result: { data: { medicationsForDate: [] } },
      },
    ]);

    expect(screen.getByText('Loading medications…')).toBeOnTheScreen();
  });

  it('lists the medications and counts the doses taken', async () => {
    await renderScreen([
      {
        request: {
          query: MEDICATIONS_SCREEN_QUERY,
          variables: anyVariables,
        },
        result: { data: { medicationsForDate: [MEDICATION_ITEM] } },
      },
    ]);

    expect(await screen.findByText('Riluzole')).toBeOnTheScreen();
    expect(screen.getByText('Disease-modifying')).toBeOnTheScreen();
    // One of the two doses is already taken.
    expect(screen.getByText('1/2')).toBeOnTheScreen();
    expect(screen.getByText('Taken')).toBeOnTheScreen();
    expect(screen.getByText('Mark Taken')).toBeOnTheScreen();
  });

  it('matches the snapshot with one medication', async () => {
    const view = await renderScreen([
      {
        request: {
          query: MEDICATIONS_SCREEN_QUERY,
          variables: anyVariables,
        },
        result: { data: { medicationsForDate: [MEDICATION_ITEM] } },
      },
    ]);
    await screen.findByText('Riluzole');

    // `npm test` pins TZ=UTC, so the formatted refill date is the same on every machine.
    expect(snapshotTree(view.toJSON())).toMatchSnapshot();
  });

  it('shows an error with a retry button when the query fails', async () => {
    await renderScreen([
      {
        request: {
          query: MEDICATIONS_SCREEN_QUERY,
          variables: anyVariables,
        },
        error: new Error('Network request failed'),
      },
    ]);

    expect(
      await screen.findByText("Couldn't load medications."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('sends the setDoseTaken mutation for that dose row when "Mark Taken" is pressed', async () => {
    // A function as `result` lets the test see that the server was actually called.
    const mutationResult = jest.fn(() => ({
      data: {
        setDoseTaken: {
          id: 'dose-pm',
          date: '2026-11-28',
          timeOfDay: '20:00',
          dosage: '50 mg',
          taken: true,
          takenAt: '2026-11-28T20:01:00.000Z',
        },
      },
    }));

    await renderScreen([
      {
        request: {
          query: MEDICATIONS_SCREEN_QUERY,
          variables: anyVariables,
        },
        result: { data: { medicationsForDate: [MEDICATION_ITEM] } },
      },
      {
        request: {
          query: SET_DOSE_TAKEN_MUTATION,
          // Only the evening dose, being switched to taken, should match.
          variables: (v: { doseId: string; taken: boolean; today: string }) =>
            v.doseId === 'dose-pm' &&
            v.taken === true &&
            /^\d{4}-\d{2}-\d{2}$/.test(v.today),
        },
        result: mutationResult,
      },
    ]);

    await fireEvent.press(await screen.findByText('Mark Taken'));

    await waitFor(() => expect(mutationResult).toHaveBeenCalledTimes(1));
  });
});
