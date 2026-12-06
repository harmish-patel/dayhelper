import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppHeader from './AppHeader';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderHeader(
  onSignOut: (() => void) | null = jest.fn(),
  extra: Partial<React.ComponentProps<typeof AppHeader>> = {},
) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppHeader initials="MC" onSignOut={onSignOut ?? undefined} {...extra} />
    </SafeAreaProvider>,
  );
  return onSignOut;
}

describe('AppHeader', () => {
  it('criterion 7: the bar grows with large text instead of clipping it', async () => {
    await renderHeader();
    const row = screen.getByText('ALS Ally Cloud').parent?.parent?.parent;
    const flat = StyleSheet.flatten(row?.props.style);
    expect(flat.height).toBeUndefined();
    expect(flat.minHeight).toBe(56);
    expect(screen.getByText('ALS Ally Cloud').props.maxFontSizeMultiplier).toBe(
      1.5,
    );
  });

  it('shows the brand, the sign-out icon and the initials', async () => {
    await renderHeader();
    expect(screen.getByText('ALS Ally Cloud')).toBeOnTheScreen();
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

  it('criterion 2: the avatar is a button labelled "Open profile" with a 44 pt target', async () => {
    const onOpenProfile = jest.fn();
    await renderHeader(null, { onOpenProfile });
    const button = screen.getByRole('button', { name: 'Open profile' });
    const flat = StyleSheet.flatten(button.props.style);
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(button);
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it('criterion 2: the label carries the name once it is known', async () => {
    await renderHeader(null, {
      onOpenProfile: jest.fn(),
      personName: 'Margaret Chen',
    });
    expect(
      screen.getByRole('button', { name: 'Open profile, Margaret Chen' }),
    ).toBeOnTheScreen();
  });

  it('is display only when no onOpenProfile is given', async () => {
    await renderHeader(null);
    expect(screen.queryByLabelText(/Open profile/)).toBeNull();
  });
});
