import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import BottomSheet, { SheetButton } from './BottomSheet';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderSheet(visible: boolean, onClose = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <BottomSheet
        visible={visible}
        onClose={onClose}
        eyebrow="CARE CALENDAR"
        title="New appointment"
        footer={<SheetButton label="Cancel" onPress={onClose} />}
      >
        <Text>Body</Text>
      </BottomSheet>
    </SafeAreaProvider>,
  );
  return onClose;
}

describe('BottomSheet', () => {
  it('criterion 4 (#100): the footer wraps its buttons, so a third one is never pushed off a narrow screen', async () => {
    await renderSheet(true);
    const footer = screen.getByTestId('sheet-footer');
    expect(StyleSheet.flatten(footer.props.style).flexWrap).toBe('wrap');
  });

  it('shows the label, title, body and footer when visible', async () => {
    await renderSheet(true);
    expect(screen.getByText('CARE CALENDAR')).toBeOnTheScreen();
    expect(screen.getByText('New appointment')).toBeOnTheScreen();
    expect(screen.getByText('Body')).toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
  });

  it('renders nothing when not visible', async () => {
    await renderSheet(false);
    expect(screen.queryByText('New appointment')).not.toBeOnTheScreen();
  });

  it.each([
    ['the X button', () => screen.getByLabelText('Close')],
    ['the dimmed backdrop', () => screen.getByTestId('sheet-backdrop')],
    ['the footer Cancel', () => screen.getByText('Cancel')],
  ])('calls onClose from %s', async (_name, target) => {
    const onClose = await renderSheet(true);
    await fireEvent.press(target());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onDismissed only after the closing slide has finished', async () => {
    const onDismissed = jest.fn();
    const sheet = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <BottomSheet
          visible={visible}
          onClose={jest.fn()}
          onDismissed={onDismissed}
          eyebrow="CARE CALENDAR"
          title="New appointment"
        >
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>
    );
    const { rerender } = await render(sheet(true));
    expect(onDismissed).not.toHaveBeenCalled();

    await act(async () => rerender(sheet(false)));

    await waitFor(() => expect(onDismissed).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Body')).not.toBeOnTheScreen();
  });

  it('criterion 2: the focused field stops above the footer, not only above the keyboard', async () => {
    await renderSheet(true);
    const body = () => screen.getByTestId('sheet-body');
    const before = body().props.bottomOffset;
    // The footer sits between the body and the keyboard: its measured height joins the offset.
    const footer = screen.getByTestId('sheet-footer');
    await act(async () =>
      fireEvent(footer, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 70 } },
      }),
    );
    expect(body().props.bottomOffset).toBe(before + 70);
  });
});
