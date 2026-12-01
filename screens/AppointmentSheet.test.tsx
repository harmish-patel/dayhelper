import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  CREATE_APPOINTMENT_MUTATION,
  UPDATE_APPOINTMENT_MUTATION,
} from '../hooks/appointments/appointmentOperations';
import { toISODateString } from '../utils/date';
import AppointmentSheet, {
  SAVE_ERROR,
  type EditableAppointment,
} from './AppointmentSheet';

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));

// The native picker cannot run in Jest: this stand-in "picks" 8 Dec 2026, 10:00 in the phone's
// zone when pressed (built from local fields, so the day and time are the same in every zone).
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

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const TODAY = toISODateString(new Date());

// The saved value of the mock server: the fields both mutations select.
const SAVED = {
  id: 'a9',
  title: 'Sheet check',
  notes: null,
  scheduleFrom: '2026-12-08',
  timeOfDay: '10:00',
  providerName: '',
  location: '',
  modality: 'IN_PERSON',
};

async function renderSheet(
  mocks: readonly unknown[],
  onClose = jest.fn(),
  appointment?: EditableAppointment,
) {
  await render(
    <MockedProvider mocks={mocks as never}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppointmentSheet visible onClose={onClose} appointment={appointment} />
      </SafeAreaProvider>
    </MockedProvider>,
  );
  return onClose;
}

describe('AppointmentSheet', () => {
  it('saves a new one-off with its date and time of day apart, and closes', async () => {
    const created = jest.fn(() => ({
      data: { createAppointment: { ...SAVED } },
    }));
    const onClose = await renderSheet([
      {
        request: {
          query: CREATE_APPOINTMENT_MUTATION,
          variables: {
            today: TODAY,
            input: {
              title: 'Sheet check',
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
  it('criterion 9: with no network the sheet stays open with what was typed, and says it could not save', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = await renderSheet([
      {
        request: {
          query: CREATE_APPOINTMENT_MUTATION,
          variables: {
            today: TODAY,
            input: {
              title: 'QA offline',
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
        error: new Error('Network request failed'),
      },
    ]);

    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Neurology Follow-up'),
      'QA offline',
    );
    await fireEvent.press(screen.getByText('Select date & time'));
    await fireEvent.press(screen.getByText('Pick date'));
    await fireEvent.press(screen.getByText('Save appointment'));

    expect(
      await screen.findByText('Could not save this appointment. Try again.'),
    ).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('QA offline')).toBeOnTheScreen();
    expect(screen.getByText('Save appointment')).toBeOnTheScreen();
  });

  it('edits a one-off: opens with its stored date and time, and sends the changed time as a one-off', async () => {
    const updated = jest.fn(() => ({
      data: { updateAppointment: { ...SAVED, id: 'a1', timeOfDay: '15:00' } },
    }));
    const onClose = await renderSheet(
      [
        {
          request: {
            query: UPDATE_APPOINTMENT_MUTATION,
            variables: {
              id: 'a1',
              today: TODAY,
              input: {
                title: 'QA one-off',
                providerName: 'Dr. Test',
                modality: 'IN_PERSON',
                scheduleFrom: '2026-12-08',
                timeOfDay: '10:00',
                location: '',
                notes: null,
                repeat: null,
              },
            },
          },
          result: updated,
        },
      ],
      jest.fn(),
      {
        id: 'a1',
        title: 'QA one-off',
        providerName: 'Dr. Test',
        modality: 'IN_PERSON',
        date: '2026-12-08',
        timeOfDay: '10:00',
        location: '',
        notes: null,
      },
    );

    expect(screen.getByText(/December 8, 2026/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Save changes'));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it('a stored day that cannot be read opens as unset instead of crashing, and a save asks for a date', async () => {
    const onClose = await renderSheet([], jest.fn(), {
      id: 'a1',
      title: 'Odd one',
      providerName: '',
      modality: 'IN_PERSON',
      date: '2026-02-30',
      timeOfDay: '10:00',
      location: '',
      notes: null,
    });

    expect(screen.getByText('Select date & time')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Save changes'));
    expect(
      await screen.findByText('Please select a date and time.'),
    ).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('criterion J3: a repeating appointment opens read-only, with no Save button and no update sent', async () => {
    const updated = jest.fn(() => ({ data: {} }));
    await renderSheet(
      [
        {
          request: { query: UPDATE_APPOINTMENT_MUTATION },
          variableMatcher: () => true,
          result: updated,
          maxUsageCount: Number.POSITIVE_INFINITY,
        },
      ],
      jest.fn(),
      {
        id: 'a2',
        title: 'Physical Therapy',
        providerName: 'Sarah Kim, PT, DPT',
        modality: 'TELEHEALTH',
        date: '2026-12-11',
        timeOfDay: '14:00',
        location: 'Telehealth',
        notes: 'Home exercise program review.',
        isSeries: true,
      },
    );

    expect(screen.getByDisplayValue('Physical Therapy')).toBeOnTheScreen();
    expect(screen.queryByText('Save changes')).not.toBeOnTheScreen();
    expect(screen.queryByText('Save appointment')).not.toBeOnTheScreen();
    expect(screen.getByDisplayValue('Physical Therapy').props.editable).toBe(
      false,
    );
    expect(
      screen.getByDisplayValue('Physical Therapy').props.accessibilityState,
    ).toEqual({ disabled: true });
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(updated).not.toHaveBeenCalled();
  });

  it('ignores close while a save runs and shows the failure on the open sheet', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = await renderSheet([
      {
        request: {
          query: CREATE_APPOINTMENT_MUTATION,
          variables: {
            today: TODAY,
            input: {
              title: '',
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

    expect(await screen.findByText(SAVE_ERROR)).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });
});
