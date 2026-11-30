import { fireEvent, render, screen } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { snapshotTree } from '../test-utils/snapshotTree';
import AppointmentsScreen from './AppointmentsScreen';
import { GET_APPOINTMENTS_QUERY } from './AppointmentsScreen.queries';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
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

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen(mocks: readonly unknown[]) {
  return render(
    <MockedProvider mocks={mocks as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentsScreen />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

describe('AppointmentsScreen', () => {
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

  it('opens the edit sheet, filled in, from an appointment card', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [APPOINTMENT] } },
      },
    ]);

    await fireEvent.press(await screen.findByText('Neurology follow-up'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('opens the add sheet from the Add button', async () => {
    await renderScreen([
      {
        request: { query: GET_APPOINTMENTS_QUERY },
        result: { data: { appointments: [] } },
      },
    ]);

    await fireEvent.press(await screen.findByText('Add'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
  });
});
