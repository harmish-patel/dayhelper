import { StyleSheet, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LocalSetupScreen from './LocalSetupScreen';

// At the largest text size "Create profile" sat beside "* Required field" and was pushed off the
// right edge. Layout cannot be measured in Jest, so this pins the styles the fix
// depends on; QA checks the Simulator.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('./hooks/useCreatePatient', () => ({
  useCreatePatient: () => ({ create: jest.fn(), saving: false }),
}));

const mockDims = useWindowDimensions as unknown as jest.Mock;

async function renderAt(fontScale: number) {
  mockDims.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 393, height: 852 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <LocalSetupScreen />
    </SafeAreaProvider>,
  );
  const button = screen.getByLabelText('Create profile');
  return {
    button: StyleSheet.flatten(button.props.style),
    row: StyleSheet.flatten(
      screen.getByText('* Required field').parent!.props.style,
    ),
    label: StyleSheet.flatten(screen.getByText('Create profile').props.style),
  };
}

describe('setup finish button at large text sizes (issue #9)', () => {
  it('criterion 3: at normal text the button shares a row that wraps when it runs out of room', async () => {
    const { row, button } = await renderAt(1);
    expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(button.alignSelf).toBeUndefined();
  });

  it('criterion 3: at the largest text size the button takes its own full-width line and its label wraps', async () => {
    const { row, button, label } = await renderAt(3.571);
    expect(row).toMatchObject({
      flexDirection: 'column',
      alignItems: 'stretch',
    });
    expect(button).toMatchObject({ alignSelf: 'stretch' });
    expect(label.flexShrink).toBe(1);
  });
});
