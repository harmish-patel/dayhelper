import { Dimensions, Keyboard, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import NumberInput from './NumberInput';

describe('NumberInput (issue #49)', () => {
  it('criterion 6: the number pad has a "Done" button that closes it and keeps what was typed', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await render(<NumberInput value="1950" accessibilityLabel="Year" />);
    expect(screen.getByLabelText('Year').props.keyboardType).toBe('number-pad');
    expect(
      screen.getByLabelText('Year').props.inputAccessoryViewID,
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Year').props.value).toBe('1950');
  });

  // Jest cannot scroll over a keyboard. The field stayed behind the pad after a digit because the bar
  // made the keyboard's height a fraction, so this holds the height to whole points.
  describe('the bar keeps the field in view while typing: its height is a whole number', () => {
    const window = Dimensions.get('window');
    afterEach(() => act(async () => Dimensions.set({ window })));

    it.each([1, 1.353, 1.786, 2.143, 2.643, 3.143, 3.571])(
      'criterion 6: at text scale %s',
      async (fontScale) => {
        Dimensions.set({ window: { ...window, fontScale } });
        await render(<NumberInput accessibilityLabel="Year" />);
        const { height, minHeight } = StyleSheet.flatten(
          screen.getByTestId('number-done-bar').props.style,
        );
        expect(Number.isInteger(height)).toBe(true);
        expect(height).toBeGreaterThanOrEqual(44);
        expect(minHeight).toBeUndefined();
      },
    );
  });
});
