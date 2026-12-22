import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  AccessibilityInfo,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import BottomSheet, { SheetButton } from './BottomSheet';
import { keyboardScrollProps } from './keyboardScroll';
import useFormError from './useFormError';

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

// The library's keyboard events, sent by hand.
const listeners = new Map<
  string,
  Set<(e: { height: number; type: string }) => void>
>();
function fakeKeyboard() {
  listeners.clear();
  jest
    .requireMock('react-native-keyboard-controller')
    .KeyboardEvents.addListener.mockImplementation(
      (
        name: string,
        listener: (e: { height: number; type: string }) => void,
      ) => {
        const set = listeners.get(name) ?? new Set();
        listeners.set(name, set.add(listener));
        return { remove: () => set.delete(listener) };
      },
    );
}
const emit = (name: string, height: number, type = 'default') =>
  act(async () => listeners.get(name)?.forEach((l) => l({ height, type })));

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

  describe('the footer and the keyboard (issue #49)', () => {
    beforeEach(() => fakeKeyboard());

    const layoutFooter = (height: number) =>
      act(async () =>
        fireEvent(screen.getByTestId('sheet-footer'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
        }),
      );
    const touch = (type: 'touchStart' | 'touchEnd' | 'touchCancel') =>
      act(async () => fireEvent(screen.getByTestId('sheet-footer'), type));
    const lift = () => {
      const { transform } = StyleSheet.flatten(
        screen.getByTestId('sheet-footer').props.style,
      );
      return -(transform as { translateY: number }[])[0]!.translateY || 0;
    };

    it('criterion 5: the footer slides up onto the keyboard, where Save can be reached, and back', async () => {
      await renderSheet(true);
      expect(lift()).toBe(0);
      await emit('keyboardWillShow', 300);
      expect(lift()).toBe(300);
      // Scrolling must not close the keyboard.
      expect(screen.getByTestId('sheet-body').props.keyboardDismissMode).toBe(
        'interactive',
      );
      await emit('keyboardWillHide', 0);
      expect(lift()).toBe(0);
    });

    it("criterion 5: the body keeps the footer's height free under the focused field, which the footer covers", async () => {
      await renderSheet(true);
      await layoutFooter(70);
      expect(screen.getByTestId('sheet-body').props.bottomOffset).toBe(
        keyboardScrollProps.bottomOffset + 70,
      );
    });

    it.each([
      ['opening', 'keyboardWillShow', 0, 300],
      ['closing', 'keyboardWillHide', 300, 0],
    ] as const)(
      'criterion 5: a press that starts before the keyboard state flips (%s) still calls its handler',
      async (_name, event, before, after) => {
        const onClose = jest.fn();
        await renderSheet(true, onClose);
        if (before) await emit('keyboardWillShow', before);
        const button = screen.getByRole('button', { name: 'Cancel' });

        await touch('touchStart');
        await emit(event, after);
        // The same button, not a new one, and still under the finger.
        expect(screen.getByRole('button', { name: 'Cancel' })).toBe(button);
        expect(lift()).toBe(before);
        await fireEvent.press(button);
        expect(onClose).toHaveBeenCalledTimes(1);

        await touch('touchEnd');
        expect(lift()).toBe(after);
      },
    );

    it('a cancelled touch lets the footer move again', async () => {
      await renderSheet(true);
      await touch('touchStart');
      await emit('keyboardWillShow', 300);
      await touch('touchCancel');
      expect(lift()).toBe(300);
    });

    it('criterion 5: the keyboard opening asks for no extra scroll', async () => {
      // The jest stand-in for the library's scroller is a plain ScrollView: give it the method the
      // real one has.
      const assure = jest.fn();
      const proto = ScrollView.prototype as unknown as Record<string, unknown>;
      proto.assureFocusedInputVisible = assure;
      try {
        await renderSheet(true);
        await layoutFooter(70);
        const body = () => screen.getByTestId('sheet-body');
        const offset = body().props.bottomOffset;
        await emit('keyboardWillShow', 300);
        // Nothing is added to the content (which would read as the form growing), and the offset,
        // whose change makes the library scroll again, stays.
        expect(
          within(body()).queryByTestId('sheet-footer'),
        ).not.toBeOnTheScreen();
        expect(body().props.bottomOffset).toBe(offset);
        expect(assure).not.toHaveBeenCalled();
      } finally {
        delete proto.assureFocusedInputVisible;
      }
    });

    it.each([
      ['number-pad', 1],
      ['phone-pad', 1],
      ['default', 0],
    ])(
      'criterion 6: once the %s is up the field is measured again %i time(s), to clear the "Done" bar',
      async (type, times) => {
        const assure = jest.fn();
        const proto = ScrollView.prototype as unknown as Record<
          string,
          unknown
        >;
        proto.assureFocusedInputVisible = assure;
        try {
          await renderSheet(true);
          await emit('keyboardDidShow', 346, type);
          expect(assure).toHaveBeenCalledTimes(times);
        } finally {
          delete proto.assureFocusedInputVisible;
        }
      },
    );

    it('criterion 5: a failed save with the keyboard open shows its message above the form, and says it, each time', async () => {
      const announce = jest.spyOn(
        AccessibilityInfo,
        'announceForAccessibility',
      );
      announce.mockClear();
      function Form() {
        const [error, setError] = useFormError();
        return (
          <BottomSheet
            visible
            onClose={jest.fn()}
            eyebrow="CARE CALENDAR"
            title="New appointment"
            error={error}
            footer={
              <SheetButton
                label="Save"
                onPress={() => {
                  setError(null);
                  setError('Could not save.');
                }}
              />
            }
          >
            <Text>Body</Text>
          </BottomSheet>
        );
      }
      await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <Form />
        </SafeAreaProvider>,
      );
      await emit('keyboardWillShow', 300);
      const pressSave = () =>
        fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      await pressSave();
      expect(screen.getByRole('alert')).toHaveTextContent('Could not save.');
      // Not in the body or the footer, which the keyboard can cover.
      for (const covered of ['sheet-body', 'sheet-footer']) {
        expect(
          within(screen.getByTestId(covered)).queryByText('Could not save.'),
        ).not.toBeOnTheScreen();
      }
      expect(announce).toHaveBeenCalledTimes(1);

      await pressSave();
      expect(screen.getByText('Could not save.')).toBeOnTheScreen();
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce).toHaveBeenLastCalledWith('Could not save.');
    });

    it('criterion 5: the message takes room from the form, so the focused field is measured again once it is laid out', async () => {
      const assure = jest.fn();
      const proto = ScrollView.prototype as unknown as Record<string, unknown>;
      proto.assureFocusedInputVisible = assure;
      try {
        await render(
          <SafeAreaProvider initialMetrics={METRICS}>
            <BottomSheet
              visible
              onClose={jest.fn()}
              eyebrow="CARE CALENDAR"
              title="New appointment"
              error={{ message: 'Could not save.' }}
            >
              <Text>Body</Text>
            </BottomSheet>
          </SafeAreaProvider>,
        );
        await act(async () =>
          fireEvent(screen.getByRole('alert'), 'layout', {
            nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 40 } },
          }),
        );
        expect(assure).toHaveBeenCalledTimes(1);
      } finally {
        delete proto.assureFocusedInputVisible;
      }
    });

    describe('a sheet too short for a lifted footer', () => {
      const window = Dimensions.get('window');
      afterEach(() => act(async () => Dimensions.set({ window })));

      const layout = (id: string, height: number) =>
        act(async () =>
          fireEvent(screen.getByTestId(id), 'layout', {
            nativeEvent: { layout: { x: 0, y: 0, width: 375, height } },
          }),
        );

      // Header and footer as tall as three buttons on two rows make them at each text size.
      it.each([
        ['a 667 pt phone at the normal size', 667, 0, 1, 90, 128, false],
        [
          'a 667 pt phone just below the large-text switch',
          667,
          0,
          1.35,
          110,
          150,
          true,
        ],
        [
          'an 874 pt phone just below the large-text switch',
          874,
          34,
          1.35,
          110,
          150,
          false,
        ],
        ['a 568 pt phone at the normal size', 568, 0, 1, 90, 128, true],
      ])(
        'criterion 5: on %s the footer is placed for the room there is',
        async (_name, height, bottom, fontScale, header, footer, inBody) => {
          Dimensions.set({ window: { ...window, height, fontScale } });
          await render(
            <SafeAreaProvider
              initialMetrics={{
                ...METRICS,
                insets: { ...METRICS.insets, top: 20, bottom },
              }}
            >
              <BottomSheet
                visible
                onClose={jest.fn()}
                eyebrow="MEDICATION"
                title="Edit medication"
                footer={<SheetButton label="Cancel" onPress={jest.fn()} />}
              >
                <Text>Body</Text>
              </BottomSheet>
            </SafeAreaProvider>,
          );
          await layout('sheet-header', header);
          await layout('sheet-footer', footer);
          const inForm = () =>
            within(screen.getByTestId('sheet-body')).queryByTestId(
              'sheet-footer',
            ) !== null;
          expect(inForm()).toBe(inBody);

          // The keyboard moves nothing that the layout did not: the button stays the same one.
          const button = screen.getByRole('button', { name: 'Cancel' });
          await emit('keyboardWillShow', 260);
          expect(screen.getByRole('button', { name: 'Cancel' })).toBe(button);
          expect(inForm()).toBe(inBody);
          expect(lift()).toBe(inBody ? 0 : 260 - bottom);
          expect(screen.getByTestId('sheet-body').props.bottomOffset).toBe(
            keyboardScrollProps.bottomOffset + (inBody ? 0 : footer),
          );
        },
      );
    });

    it('a new sheet opens with its footer pinned after one was closed with the keyboard up', async () => {
      const sheet = (visible: boolean) => (
        <SafeAreaProvider initialMetrics={METRICS}>
          <BottomSheet
            visible={visible}
            onClose={jest.fn()}
            eyebrow="CARE CALENDAR"
            title="New appointment"
            footer={<SheetButton label="Cancel" onPress={jest.fn()} />}
          >
            <Text>Body</Text>
          </BottomSheet>
        </SafeAreaProvider>
      );
      const { rerender } = await render(sheet(true));
      await emit('keyboardWillShow', 300);

      // No hide event comes.
      await act(async () => rerender(sheet(false)));
      await waitFor(() =>
        expect(screen.queryByText('Body')).not.toBeOnTheScreen(),
      );
      await act(async () => rerender(sheet(true)));

      expect(lift()).toBe(0);
    });
  });

  describe('#137: one keyboard mover (the body scroller), so typing does not bounce', () => {
    beforeEach(() => fakeKeyboard());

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
      await emit('keyboardWillShow', 300);
      const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
      // 92% of the window; it was once cut to height - 300 (keyboard) - 24 (top inset).
      const { height } = Dimensions.get('window');
      expect(style.maxHeight).toBeCloseTo(Math.min(height * 0.92, height - 24));
      expect(style.maxHeight).toBeGreaterThan(height - 300 - 24);
      expect(style.paddingBottom).toBe(16);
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
