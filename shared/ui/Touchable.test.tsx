import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import Touchable, { MIN_TOUCH_SIZE } from './Touchable';

function styleOf(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style);
}

describe('Touchable', () => {
  it('criterion 2: a small control still gets a tap area of at least 44 by 44', async () => {
    await render(
      <Touchable testID="small" style={{ padding: 2 }}>
        <Text>x</Text>
      </Touchable>,
    );
    expect(MIN_TOUCH_SIZE).toBe(44);
    expect(styleOf('small')).toMatchObject({ minWidth: 44, minHeight: 44 });
  });

  it('criterion 2: a taller caller style keeps its own larger height', async () => {
    await render(
      <Touchable testID="tall" style={{ minHeight: 60 }}>
        <Text>x</Text>
      </Touchable>,
    );
    expect(styleOf('tall').minHeight).toBe(60);
  });

  it('criterion 2: row content is centred on the cross axis, column content on the main axis', async () => {
    await render(
      <>
        <Touchable testID="row" style={{ flexDirection: 'row' }}>
          <Text>x</Text>
        </Touchable>
        <Touchable testID="col">
          <Text>x</Text>
        </Touchable>
      </>,
    );
    expect(styleOf('row').alignItems).toBe('center');
    expect(styleOf('col').justifyContent).toBe('center');
  });

  it('still calls onPress', async () => {
    const onPress = jest.fn();
    await render(
      <Touchable testID="t" onPress={onPress}>
        <Text>x</Text>
      </Touchable>,
    );
    await fireEvent.press(screen.getByTestId('t'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
