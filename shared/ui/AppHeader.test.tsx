import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppHeader from './AppHeader';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderHeader(onSignOut: (() => void) | null = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppHeader initials="MC" onSignOut={onSignOut ?? undefined} />
    </SafeAreaProvider>,
  );
  return onSignOut;
}

describe('AppHeader', () => {
  it('criterion 7: the bar grows with large text instead of clipping it', async () => {
    await renderHeader();
    const row = screen.getByText('ALSLI').parent?.parent;
    const flat = StyleSheet.flatten(row?.props.style);
    expect(flat.height).toBeUndefined();
    expect(flat.minHeight).toBe(56);
    expect(screen.getByText('ALSLI').props.maxFontSizeMultiplier).toBe(1.5);
  });

  it('shows the brand, the sign-out icon and the initials', async () => {
    await renderHeader();
    expect(screen.getByText('ALSLI')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sign out')).toBeOnTheScreen();
    expect(screen.getByText('MC')).toBeOnTheScreen();
  });

  it('draws no sign-out icon when there is no sign-out (the local app)', async () => {
    await renderHeader(null);
    expect(screen.queryByLabelText('Sign out')).toBeNull();
    expect(screen.getByText('MC')).toBeOnTheScreen();
  });

  it('signs out only through the icon, not the badge', async () => {
    const onSignOut = await renderHeader();
    await fireEvent.press(screen.getByText('MC'));
    expect(onSignOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Sign out'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
