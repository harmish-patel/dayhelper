import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import useReducedMotion from './useReducedMotion';

function Probe() {
  return <Text>{useReducedMotion() ? 'reduced' : 'normal'}</Text>;
}

describe('useReducedMotion', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is false when the phone setting is off', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    await render(<Probe />);
    expect(screen.getByText('normal')).toBeOnTheScreen();
  });

  it('is true when the phone setting is on, and follows it turning off', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);
    let listener: (value: boolean) => void = () => {};
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _name: string,
      handler: (value: boolean) => void,
    ) => {
      listener = handler;
      return { remove: jest.fn() };
    }) as never);
    await render(<Probe />);
    expect(await screen.findByText('reduced')).toBeOnTheScreen();

    await act(async () => listener(false));
    expect(screen.getByText('normal')).toBeOnTheScreen();
  });
});
