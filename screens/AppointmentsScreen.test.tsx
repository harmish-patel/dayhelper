import { fireEvent, render, screen } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';

import { snapshotTree } from '../test-utils/snapshotTree';
import AppointmentsScreen from './AppointmentsScreen';
import { GET_APPOINTMENTS_QUERY } from './AppointmentsScreen.queries';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
const mockNavigate = jest.fn();

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

const APPOINTMENT = {
  id: 'a1',
  title: 'Neurology follow-up',
  providerName: 'Dr. Rivera',
  modality: 'IN_PERSON',
  scheduledAt: '2026-12-03T14:30:00.000Z',
  location: 'City Clinic, Room 4',
  notes: 'Bring the symptom log',
  actionRequired: true,
};

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider mocks={mocks as never}>
      <AppointmentsScreen
        navigation={{ navigate: mockNavigate } as never}
        route={{} as never}
      />
    </MockedProvider>,
  );
}

describe('AppointmentsScreen', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('shows a loading message while the query is in flight', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [] } },
      },
    ]);

    // Nothing has resolved yet, so this is the loading state.
    expect(screen.getByText('Loading appointments…')).toBeOnTheScreen();
  });

  it('lists the appointments once loaded', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [APPOINTMENT] } },
      },
    ]);

    expect(await screen.findByText('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('Action Required')).toBeOnTheScreen();
    expect(screen.getByText('City Clinic, Room 4')).toBeOnTheScreen();
  });

  it('matches the snapshot with one appointment', async () => {
    const view = await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [APPOINTMENT] } },
      },
    ]);
    await screen.findByText('Neurology follow-up');

    // `npm test` pins TZ=UTC, so the formatted date and time are the same on every machine.
    expect(snapshotTree(view.toJSON())).toMatchSnapshot();
  });

  it('shows an error with a retry button when the query fails', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        error: new Error('Network request failed'),
      },
    ]);

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('opens the edit form with the tapped appointment', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [APPOINTMENT] } },
      },
    ]);

    await fireEvent.press(await screen.findByText('Neurology follow-up'));

    expect(mockNavigate).toHaveBeenCalledWith(
      'EditAppointment',
      expect.objectContaining({
        appointment: expect.objectContaining({ id: 'a1' }),
      }),
    );
  });

  it('opens the add form from the Add button', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [] } },
      },
    ]);

    await fireEvent.press(await screen.findByText('Add'));

    expect(mockNavigate).toHaveBeenCalledWith('AddAppointment');
  });
});
