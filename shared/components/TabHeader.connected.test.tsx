import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HEADER_PATIENT_QUERY } from '../../features/profile/hooks/patientQueries';
import TabHeader from './TabHeader';

const mockLogout = jest.fn();
jest.mock('../../features/session/SessionContext', () => ({
  useSession: () => ({ logout: mockLogout }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderHeader() {
  return await render(
    <MockedProvider
      mocks={
        [
          {
            request: { query: HEADER_PATIENT_QUERY },
            result: {
              data: { myPatient: { id: 'p1', name: 'Margaret Chen' } },
            },
          },
        ] as never
      }
    >
      <SafeAreaProvider initialMetrics={METRICS}>
        <TabHeader />
      </SafeAreaProvider>
    </MockedProvider>,
  );
}

describe('TabHeader', () => {
  beforeEach(() => {
    mockLogout.mockReset();
    jest
      .spyOn(Alert, 'alert')
      .mockClear()
      .mockImplementation(() => {});
  });

  it("shows the patient's initials once loaded", async () => {
    await renderHeader();
    expect(await screen.findByText('MC')).toBeOnTheScreen();
  });

  it('asks before signing out, and Cancel does not sign out', async () => {
    await renderHeader();
    await screen.findByText('MC');
    await fireEvent.press(screen.getByLabelText('Sign out'));

    expect(Alert.alert).toHaveBeenCalledWith(
      'Log out?',
      'You will need to sign in again to continue.',
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel' }),
        expect.objectContaining({ text: 'Log out' }),
      ]),
    );
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('signs out when Log out is chosen', async () => {
    await renderHeader();
    await screen.findByText('MC');
    await fireEvent.press(screen.getByLabelText('Sign out'));

    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
    buttons.find((b: { text: string }) => b.text === 'Log out').onPress();
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the badge is tapped', async () => {
    await renderHeader();
    await fireEvent.press(await screen.findByText('MC'));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
  });
});
