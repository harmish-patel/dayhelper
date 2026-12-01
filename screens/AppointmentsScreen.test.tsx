import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { snapshotTree } from '../test-utils/snapshotTree';
import { GET_DAY_VIEW } from '../hooks/journal/journalQueries';
import {
  CREATE_APPOINTMENT_MUTATION,
  UPDATE_APPOINTMENT_MUTATION,
} from '../hooks/appointments/appointmentOperations';
import { UPCOMING_APPOINTMENTS_QUERY } from '../hooks/appointments/appointmentQueries';
import { toISODateString } from '../utils/date';
import AppointmentsScreen from './AppointmentsScreen';

// Component-level test: the screen is real, the session and the GraphQL server are fake.
jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The native picker cannot run in Jest: this stand-in "picks" 8 Dec 2026, 10:00 when pressed.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      onValueChange,
    }: {
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable
        onPress={() => onValueChange({}, new Date(2026, 11, 8, 10, 0))}
      >
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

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

  it('a card is a button named by its title, day and time', async () => {
    await renderScreen([upcoming([PHYSICAL_THERAPY])]);

    expect(
      await screen.findByRole('button', {
        name: /^Physical Therapy, Friday, December 11, 2026, 2:00\sPM$/,
      }),
    ).toBeOnTheScreen();
  });

  it('after a save the list is read again before the sheet closes, and the cached Journal days are dropped (criteria 5-7)', async () => {
    const cache = new InMemoryCache();
    cache.writeQuery({
      query: GET_DAY_VIEW,
      variables: { date: '2026-12-08' },
      data: {
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          appointments: [],
        },
      } as never,
    });
    expect(JSON.stringify(cache.extract())).toContain('journalDayView');

    const QA = {
      ...NEUROLOGY,
      id: 'v9',
      date: '2026-12-08',
      timeOfDay: '10:00',
      appointment: { ...NEUROLOGY.appointment, id: 'a9', title: 'QA one-off' },
    };
    const created = jest.fn(() => ({
      data: {
        createAppointment: {
          __typename: 'Appointment',
          id: 'a9',
          title: 'QA one-off',
          notes: null,
          scheduleFrom: '2026-12-08',
          timeOfDay: '10:00',
          providerName: '',
          location: '',
          modality: 'IN_PERSON',
        },
      },
    }));
    await render(
      <MockedProvider
        cache={cache}
        mocks={
          [
            upcoming([]),
            {
              request: {
                query: CREATE_APPOINTMENT_MUTATION,
                variables: {
                  today: TODAY,
                  input: {
                    title: 'QA one-off',
                    providerName: '',
                    modality: 'IN_PERSON',
                    scheduleFrom: '2026-12-08',
                    timeOfDay: '10:00',
                    location: '',
                    notes: null,
                    repeat: null,
                  },
                },
              },
              result: created,
            },
            upcoming([QA]),
          ] as never
        }
      >
        <SafeAreaProvider initialMetrics={METRICS}>
          <AppointmentsScreen />
        </SafeAreaProvider>
      </MockedProvider>,
    );

    await fireEvent.press(await screen.findByText('Add'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Neurology Follow-up'),
      'QA one-off',
    );
    await fireEvent.press(screen.getByText('Select date & time'));
    await fireEvent.press(screen.getByText('Pick date'));
    await fireEvent.press(screen.getByText('Save appointment'));

    // The moment the sheet is gone, the list already shows the new visit.
    await waitFor(() =>
      expect(screen.queryByText('New appointment')).not.toBeOnTheScreen(),
    );
    expect(created).toHaveBeenCalledTimes(1);
    expect(screen.getByText('QA one-off')).toBeOnTheScreen();
    expect(JSON.stringify(cache.extract())).not.toContain('journalDayView');
  });
});
