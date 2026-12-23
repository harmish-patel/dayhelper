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
  TextInput,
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
      // The second failure shows the field again, through the library's scroller.
      const proto = ScrollView.prototype as unknown as Record<string, unknown>;
      proto.assureFocusedInputVisible = jest.fn();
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
      expect(announce).toHaveBeenLastCalledWith(
        'New appointment. Could not save.',
      );
      delete proto.assureFocusedInputVisible;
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

  describe('a failed save keeps the focused field in view (issue #51)', () => {
    const window = Dimensions.get('window');
    const MESSAGE = 'Could not save. Try again.';
    // The jest stand-in for the library's scroller is a plain ScrollView: it gets the method the real
    // one has, and its scrollTo is watched.
    const proto = ScrollView.prototype as unknown as Record<string, unknown>;
    const scrollTo = proto.scrollTo;
    let scroll: jest.Mock;
    let assure: jest.Mock;

    beforeEach(() => {
      fakeKeyboard();
      scroll = jest.fn();
      assure = jest.fn();
      proto.scrollTo = scroll;
      proto.assureFocusedInputVisible = assure;
    });
    afterEach(async () => {
      proto.scrollTo = scrollTo;
      delete proto.assureFocusedInputVisible;
      jest.restoreAllMocks();
      await act(async () => Dimensions.set({ window }));
    });

    const sheet = (error: { message: string } | null) => (
      <SafeAreaProvider
        initialMetrics={{
          ...METRICS,
          insets: { ...METRICS.insets, top: 20 },
        }}
      >
        <BottomSheet
          visible
          onClose={jest.fn()}
          eyebrow="MEDICATION"
          title="Edit medication"
          error={error}
          footer={<SheetButton label="Save" onPress={jest.fn()} />}
        >
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>
    );
    // An iPhone SE at `fontScale`, with header and footer laid out and the keyboard up.
    async function onSmallPhone(fontScale: number) {
      Dimensions.set({ window: { ...window, height: 667, fontScale } });
      const view = await render(sheet(null));
      await layout(screen.getByTestId('sheet-header'), { height: 89 });
      await layout(screen.getByTestId('sheet-footer'), { height: 128 });
      await emit('keyboardWillShow', 260);
      return (error: { message: string } | null) =>
        act(async () => view.rerender(sheet(error)));
    }
    const layout = (
      target: Parameters<typeof fireEvent>[0],
      box: { y?: number; height: number },
    ) =>
      act(async () =>
        fireEvent(target, 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 375, ...box } },
        }),
      );
    const inside = (testID: string) =>
      within(screen.getByTestId(testID)).queryByText(MESSAGE);
    const headerStyle = () =>
      StyleSheet.flatten(screen.getByTestId('sheet-header').props.style);

    // What the phone would measure: the header at 53 to 142, and the focused field at `top`.
    function focusFieldAt(top: number, height: number) {
      type Measure = (
        done: (x: number, y: number, w: number, h: number) => void,
      ) => void;
      let fiber = (
        screen.getByTestId('sheet-header') as unknown as {
          unstable_fiber: { ref: unknown; return: unknown };
        }
      ).unstable_fiber;
      while (!fiber.ref) fiber = fiber.return as typeof fiber;
      const header = (
        fiber.ref as { current: { measureInWindow: jest.Mock<void, never> } }
      ).current;
      (header.measureInWindow as unknown as jest.Mock).mockImplementation(((
        done,
      ) => done(0, 53, 375, 89)) as Measure);
      jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({
        measureInWindow: ((done) => done(20, top, 335, height)) as Measure,
      } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
    }

    it("criterion 1: at 1.2 times text the message takes the title's place, above the form, which keeps its room", async () => {
      const show = await onSmallPhone(1.235);
      await show({ message: MESSAGE });

      expect(inside('sheet-header')).toBeOnTheScreen();
      expect(screen.queryByText('Edit medication')).not.toBeOnTheScreen();
      expect(inside('sheet-body')).not.toBeOnTheScreen();
      expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
      expect(headerStyle().minHeight).toBe(89);

      await show(null);
      expect(screen.getByText('Edit medication')).toBeOnTheScreen();
      expect(headerStyle().minHeight).toBeUndefined();
    });

    it('criterion 1: the whole focused field comes above the footer, not only its caret', async () => {
      const show = await onSmallPhone(1.235);
      // The footer's top is at 667 - 260 - 128 = 279; the field ends at 298.
      focusFieldAt(218, 80);
      await show({ message: MESSAGE });
      await layout(screen.getByRole('alert'), { height: 42 });

      expect(scroll).toHaveBeenCalledWith({ y: 23, animated: true });
      expect(assure).not.toHaveBeenCalled();
    });

    it('criterion 1: a field too tall to show whole is left to the library, which keeps its caret in view', async () => {
      const show = await onSmallPhone(1.235);
      focusFieldAt(218, 200);
      await show({ message: MESSAGE });
      await layout(screen.getByRole('alert'), { height: 42 });

      expect(scroll).not.toHaveBeenCalled();
      expect(assure).toHaveBeenCalledTimes(1);
    });

    it('criterion 1: the same message again, still on screen, brings the field into view again', async () => {
      const show = await onSmallPhone(1.235);
      focusFieldAt(218, 80);
      await show({ message: MESSAGE });
      expect(scroll).not.toHaveBeenCalled();

      await show({ message: MESSAGE });
      expect(scroll).toHaveBeenCalledTimes(1);
    });

    it('criterion 2: at the largest text the message is in the form, where all of it can be scrolled to, and the form scrolls to it', async () => {
      const show = await onSmallPhone(3.571);
      await show({ message: MESSAGE });
      expect(inside('sheet-body')).toBeOnTheScreen();
      expect(screen.getAllByText(MESSAGE)).toHaveLength(1);

      await layout(screen.getByRole('alert'), { y: 220, height: 260 });
      expect(scroll).toHaveBeenLastCalledWith({ y: 216, animated: true });

      // The message makes the form taller: that must not scroll back to the field.
      await act(async () =>
        fireEvent(
          screen.getByTestId('sheet-body'),
          'contentSizeChange',
          375,
          2000,
        ),
      );
      expect(assure).not.toHaveBeenCalled();
    });

    it("criterion 1: the message's spoken text names the sheet, also the second time", async () => {
      const announce = jest.spyOn(
        AccessibilityInfo,
        'announceForAccessibility',
      );
      announce.mockClear();
      const show = await onSmallPhone(1.235);
      const spoken = `Edit medication. ${MESSAGE}`;

      await show({ message: MESSAGE });
      expect(screen.getByRole('alert').props.accessibilityLabel).toBe(spoken);
      expect(announce).toHaveBeenLastCalledWith(spoken);

      await show({ message: MESSAGE });
      expect(screen.getByRole('alert').props.accessibilityLabel).toBe(spoken);
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce).toHaveBeenLastCalledWith(spoken);
    });

    // At the largest text size: a failed save, with the message laid out in the form.
    async function failedAtLargestText() {
      const show = await onSmallPhone(3.571);
      const resize = (height: number) =>
        act(async () =>
          fireEvent(
            screen.getByTestId('sheet-body'),
            'contentSizeChange',
            375,
            height,
          ),
        );
      const field = {} as ReturnType<
        typeof TextInput.State.currentlyFocusedInput
      >;
      jest
        .spyOn(TextInput.State, 'currentlyFocusedInput')
        .mockReturnValue(field);
      // A field's change event, as it arrives at the body it bubbles to.
      const change = (target: unknown) =>
        act(async () =>
          fireEvent(screen.getByTestId('sheet-body'), 'change', { target }),
        );
      await show({ message: MESSAGE });
      await layout(screen.getByRole('alert'), { y: 220, height: 260 });
      await resize(2000);
      return { show, resize, change, field };
    }

    it('criterion 2: typing after a failed save brings the focused field into view', async () => {
      const { show, resize, change, field } = await failedAtLargestText();
      await change(field);
      await show(null);
      await resize(1700);
      expect(assure).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a chip', false],
      ["a date picker's change", true],
    ])(
      'criterion 2: when %s clears the message, the form is not scrolled',
      async (_name, pickerChanged) => {
        const { show, resize, change } = await failedAtLargestText();
        scroll.mockClear();
        if (pickerChanged) await change({});
        await show(null);
        await resize(1700);
        expect(assure).not.toHaveBeenCalled();
        expect(scroll).not.toHaveBeenCalled();
      },
    );

    it('criterion 2: a tap that clears the message and makes the form taller leaves the form where it is', async () => {
      const { show, resize } = await failedAtLargestText();
      await show(null);
      await resize(2400);
      expect(assure).not.toHaveBeenCalled();
    });

    it('criterion 2: a second failed save ends at the new message', async () => {
      const { show, resize } = await failedAtLargestText();
      scroll.mockClear();
      await show(null);
      await resize(1700);
      await show({ message: MESSAGE });
      await layout(screen.getByRole('alert'), { y: 180, height: 260 });
      await resize(2000);

      expect(scroll.mock.calls).toEqual([[{ y: 176, animated: true }]]);
      expect(assure).not.toHaveBeenCalled();
    });

    it.each([1, 1.235, 1.353, 3.571])(
      'criterion 3: at text scale %s the message neither replaces a button nor moves the footer elsewhere',
      async (fontScale) => {
        const show = await onSmallPhone(fontScale);
        const button = screen.getByRole('button', { name: 'Save' });
        const footerInBody = () =>
          within(screen.getByTestId('sheet-body')).queryByTestId(
            'sheet-footer',
          ) !== null;
        const before = footerInBody();

        await show({ message: MESSAGE });
        // A long message makes the header taller.
        await layout(screen.getByTestId('sheet-header'), { height: 300 });

        expect(screen.getByRole('button', { name: 'Save' })).toBe(button);
        expect(footerInBody()).toBe(before);
      },
    );
  });
});
