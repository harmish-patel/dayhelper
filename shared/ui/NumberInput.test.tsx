import { Keyboard } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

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
});
