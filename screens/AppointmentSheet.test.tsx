import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CREATE_APPOINTMENT_MUTATION } from '../hooks/appointments/appointmentOperations';
import AppointmentSheet from './AppointmentSheet';

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The native picker cannot run in Jest: this stand-in "picks" 8 Dec 2026, 10:00 UTC when pressed.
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
        onPress={() => onValueChange({}, new Date('2026-12-08T10:00:00.000Z'))}
      >
        <Text>Pick date</Text>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderSheet(mocks: readonly unknown[], onClose = jest.fn()) {
  await render(
    <MockedProvider mocks={mocks as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentSheet visible onClose={onClose} />
      </SafeAreaProvider>
    </MockedProvider>,
  );
  return onClose;
}

describe('AppointmentSheet', () => {
  it('saves a new appointment and closes', async () => {
    const created = jest.fn(() => ({
      data: {
        createAppointment: {
          id: 'a9',
          patientId: 'p1',
          title: 'Sheet check',
          providerName: '',
          modality: 'IN_PERSON',
          scheduledAt: '2026-12-08T10:00:00.000Z',
          location: '',
          notes: null,
          actionRequired: false,
          createdAt: '2026-11-30T00:00:00.000Z',
          updatedAt: '2026-11-30T00:00:00.000Z',
        },
      },
    }));
    const onClose = await renderSheet([
      {
        request: {
          query: CREATE_APPOINTMENT_MUTATION,
          variables: {
            input: {
              title: 'Sheet check',
              providerName: '',
              modality: 'IN_PERSON',
              scheduledAt: '2026-12-08T10:00:00.000Z',
              scheduledDate: '2026-12-08',
              location: '',
            },
          },
        },
        result: created,
      },
    ]);

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Neurology Follow-up'),
      'Sheet check',
    );
    await fireEvent.press(screen.getByText('Select date & time'));
    await fireEvent.press(screen.getByText('Pick date'));
    await fireEvent.press(screen.getByText('Save appointment'));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(created).toHaveBeenCalledTimes(1);
  });

  it('asks for a date and does not save without one', async () => {
    const onClose = await renderSheet([]);
    await fireEvent.press(screen.getByText('Save appointment'));
    expect(
      await screen.findByText('Please select a date and time.'),
    ).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes without saving from X and from Cancel', async () => {
    const onClose = await renderSheet([]);
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Neurology Follow-up'),
      'Not saved',
    );
    await fireEvent.press(screen.getByLabelText('Close'));
    await fireEvent.press(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it('ignores close while a save runs and shows the failure on the open sheet', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = await renderSheet([
      {
        request: {
          query: CREATE_APPOINTMENT_MUTATION,
          variables: {
            input: {
              title: '',
              providerName: '',
              modality: 'IN_PERSON',
              scheduledAt: '2026-12-08T10:00:00.000Z',
              scheduledDate: '2026-12-08',
              location: '',
            },
          },
        },
        result: { errors: [{ message: 'boom' }] },
        delay: 300,
      },
    ]);

    await fireEvent.press(screen.getByText('Select date & time'));
    await fireEvent.press(screen.getByText('Pick date'));
    void fireEvent.press(screen.getByText('Save appointment'));
    await waitFor(() =>
      expect(screen.queryByText('Save appointment')).not.toBeOnTheScreen(),
    );
    // Pressing is not awaited: an awaited press would wait for the save to settle first.
    void fireEvent.press(screen.getByLabelText('Close'));
    void fireEvent.press(screen.getByTestId('sheet-backdrop'));
    void fireEvent.press(screen.getByText('Cancel'));
    expect(onClose).not.toHaveBeenCalled();

    expect(
      await screen.findByText(
        'Could not save this appointment. Please try again.',
      ),
    ).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });
});
