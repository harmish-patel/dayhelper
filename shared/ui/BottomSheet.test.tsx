import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { Dimensions, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import BottomSheet, { SheetButton } from './BottomSheet';
import { keyboardScrollProps } from './keyboardScroll';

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

  describe('#137: one keyboard mover (the body scroller), so typing does not bounce', () => {
    const keyboardOpen = { isVisible: true, height: 300 };
    let useKeyboardState: jest.Mock;
    beforeEach(() => {
      useKeyboardState = jest.requireMock(
        'react-native-keyboard-controller',
      ).useKeyboardState;
      useKeyboardState.mockImplementation(
        (selector?: (s: unknown) => unknown) =>
          selector ? selector(keyboardOpen) : keyboardOpen,
      );
    });
    afterEach(() => {
      useKeyboardState.mockImplementation(
        (selector?: (s: unknown) => unknown) => {
          const closed = { isVisible: false, height: 0 };
          return selector ? selector(closed) : closed;
        },
      );
    });

    it('the sheet keeps its size and bottom inset while the keyboard is open (no lift, no shrink)', async () => {
      await render(
        <SafeAreaProvider
          initialMetrics={{
            ...METRICS,
            insets: { ...METRICS.insets, top: 24, bottom: 16 },
          }}
        >
          <BottomSheet
            visible
            onClose={jest.fn()}
            eyebrow="CARE CALENDAR"
            title="New appointment"
          >
            <Text>Body</Text>
          </BottomSheet>
        </SafeAreaProvider>,
      );
      const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
      // 92% of the window; it was once cut to height - 300 (keyboard) - 24 (top inset).
      const { height } = Dimensions.get('window');
      expect(style.maxHeight).toBeCloseTo(Math.min(height * 0.92, height - 24));
      expect(style.maxHeight).toBeGreaterThan(height - 300 - 24);
      expect(style.paddingBottom).toBe(16);
    });

    it("the body keeps the focused field just above the keyboard, whatever the footer's height", async () => {
      await renderSheet(true);
      const body = () => screen.getByTestId('sheet-body');
      // The footer scrolls after the form, so its height must not push the field higher.
      await act(async () =>
        fireEvent(screen.getByTestId('sheet-footer'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 70 } },
        }),
      );
      expect(body().props.bottomOffset).toBe(keyboardScrollProps.bottomOffset);
    });

    it('criterion 5: while the keyboard is open the footer is at the end of the scrolling body, where Save can be reached', async () => {
      await renderSheet(true);
      const body = within(screen.getByTestId('sheet-body'));
      expect(body.getByTestId('sheet-footer')).toBeOnTheScreen();
      expect(screen.getAllByTestId('sheet-footer')).toHaveLength(1);
      // Scrolling must not close the keyboard.
      expect(screen.getByTestId('sheet-body').props.keyboardDismissMode).toBe(
        'interactive',
      );
    });

    it('a note that grows by a line makes the body measure the field again, so the caret line is not left under the keyboard', async () => {
      // The jest stand-in for the library's scroller is a plain ScrollView: give it the method the
      // real one has.
      const assure = jest.fn();
      const proto = ScrollView.prototype as unknown as Record<string, unknown>;
      proto.assureFocusedInputVisible = assure;
      try {
        await renderSheet(true);
        const body = screen.getByTestId('sheet-body');
        const resize = (h: number) =>
          act(async () => fireEvent(body, 'contentSizeChange', 360, h));
        await resize(400);
        expect(assure).toHaveBeenCalledTimes(1); // first measure: content "grew" from 0
        await resize(400);
        expect(assure).toHaveBeenCalledTimes(1); // unchanged: nothing to do
        await resize(430); // one more line
        expect(assure).toHaveBeenCalledTimes(2);
        await resize(400); // shrinks: no scroll needed
        expect(assure).toHaveBeenCalledTimes(2);
      } finally {
        delete proto.assureFocusedInputVisible;
      }
    });
  });
});
