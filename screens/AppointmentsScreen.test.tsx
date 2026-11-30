import { fireEvent, render, screen } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { snapshotTree } from '../test-utils/snapshotTree';
import { UPDATE_APPOINTMENT_MUTATION } from '../hooks/appointments/appointmentOperations';
import { UPCOMING_APPOINTMENTS_QUERY } from '../hooks/appointments/appointmentQueries';
import { toISODateString } from '../utils/date';
import AppointmentsScreen from './AppointmentsScreen';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

const TODAY = toISODateString(new Date());

// A one-off visit and a weekly series, as the server returns them: a day and a time of day
// apart, so the card reads the same in every zone.
const NEUROLOGY = {
  id: 'v1',
  date: '2026-12-03',
  timeOfDay: '14:30',
  providerName: 'Dr. Rivera',
  location: 'City Clinic, Room 4',
  modality: 'IN_PERSON',
  prepNotes: null,
  appointment: {
    id: 'a1',
    title: 'Neurology follow-up',
    notes: 'Bring the symptom log',
    repeat: null,
  },
};

const PHYSICAL_THERAPY = {
  id: 'v2',
  date: '2026-12-11',
  timeOfDay: '14:00',
  providerName: 'Sarah Kim, PT, DPT',
  location: 'Telehealth',
  modality: 'TELEHEALTH',
  prepNotes: null,
  appointment: {
    id: 'a2',
    title: 'Physical Therapy',
    notes: 'Home exercise program review.',
    repeat: { frequency: 'WEEKLY' },
  },
};

function upcoming(visits: unknown[]) {
  return {
    request: {
      query: UPCOMING_APPOINTMENTS_QUERY,
      variables: { today: TODAY },
    },
    result: { data: { upcomingAppointments: visits } },
  };
}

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
    await renderScreen([upcoming([])]);

    // Nothing has resolved yet, so this is the loading state.
    expect(screen.getByText('Loading appointments…')).toBeOnTheScreen();
  });

  it('criterion 1: lists one card per visit in the server order, each with its day and local time, and no Action Required badge', async () => {
    await renderScreen([upcoming([PHYSICAL_THERAPY, NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    const titles = screen
      .getAllByText(/Neurology follow-up|Physical Therapy/)
      .map((node) => node.props.children);
    expect(titles).toEqual(['Physical Therapy', 'Neurology follow-up']);
    expect(
      screen.getByText(/Friday, December 11, 2026\s2:00\sPM/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/Thursday, December 3, 2026\s2:30\sPM/),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Action Required')).not.toBeOnTheScreen();
  });

  it('lists the appointments once loaded', async () => {
    await renderScreen([upcoming([NEUROLOGY, PHYSICAL_THERAPY])]);

    expect(await screen.findByText('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Dr. Rivera')).toBeOnTheScreen();
    expect(screen.getByText('City Clinic, Room 4')).toBeOnTheScreen();
    expect(screen.getByText('Bring the symptom log')).toBeOnTheScreen();
  });

  it('matches the snapshot with one appointment', async () => {
    const view = await renderScreen([upcoming([NEUROLOGY])]);
    await screen.findByText('Neurology follow-up');

    expect(snapshotTree(view.toJSON())).toMatchSnapshot();
  });

  it('shows an error with a retry button when the query fails', async () => {
    await renderScreen([
      {
        request: {
          query: UPCOMING_APPOINTMENTS_QUERY,
          variables: { today: TODAY },
        },
        error: new Error('Network request failed'),
      },
    ]);

    expect(
      await screen.findByText("Couldn't load appointments."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });

  it('opens the edit sheet, filled in, from an appointment card', async () => {
    await renderScreen([upcoming([NEUROLOGY])]);

    await fireEvent.press(await screen.findByText('Neurology follow-up'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Neurology follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('opens the add sheet from the Add button', async () => {
    await renderScreen([upcoming([])]);

    await fireEvent.press(await screen.findByText('Add'));

    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
  });

  it('criterion J3: opening Physical Therapy shows it read-only, with no Save button, and sends no update', async () => {
    const updated = jest.fn(() => ({ data: {} }));
    await renderScreen([
      upcoming([PHYSICAL_THERAPY]),
      {
        request: { query: UPDATE_APPOINTMENT_MUTATION },
        variableMatcher: () => true,
        result: updated,
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
    ]);

    await fireEvent.press(await screen.findByText('Physical Therapy'));

    expect(screen.getByText('Edit appointment')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(screen.queryByText('Save changes')).not.toBeOnTheScreen();
    expect(screen.queryByText('Save appointment')).not.toBeOnTheScreen();
    expect(updated).not.toHaveBeenCalled();
  });
});
