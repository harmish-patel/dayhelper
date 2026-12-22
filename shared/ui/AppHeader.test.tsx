import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppHeader from './AppHeader';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderHeader(
  extra: Partial<React.ComponentProps<typeof AppHeader>> = {},
) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppHeader initials="MC" {...extra} />
    </SafeAreaProvider>,
  );
}

describe('AppHeader', () => {
  it('criterion 7: the bar grows with large text instead of clipping it', async () => {
    await renderHeader();
    const row = screen.getByText('DayHelper').parent?.parent?.parent;
    const flat = StyleSheet.flatten(row?.props.style);
    expect(flat.height).toBeUndefined();
    expect(flat.minHeight).toBe(56);
    expect(screen.getByText('DayHelper').props.maxFontSizeMultiplier).toBe(1.5);
  });

  it('criterion 3: shows the mark beside the name', async () => {
    await renderHeader();
    expect(screen.getByTestId('brand-mark')).toBeOnTheScreen();
  });

  it('shows the brand and the initials, with no sign-out icon', async () => {
    await renderHeader();
    expect(screen.getByText('DayHelper')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Sign out')).toBeNull();
    expect(screen.getByText('MC')).toBeOnTheScreen();
  });

  it('criterion 2: the avatar is a button labelled "Open profile" with a 44 pt target', async () => {
    const onOpenProfile = jest.fn();
    await renderHeader({ onOpenProfile });
    const button = screen.getByRole('button', { name: 'Open profile' });
    const flat = StyleSheet.flatten(button.props.style);
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(button);
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it('criterion 2: the label carries the name once it is known', async () => {
    await renderHeader({
      onOpenProfile: jest.fn(),
      personName: 'Margaret Chen',
    });
    expect(
      screen.getByRole('button', { name: 'Open profile, Margaret Chen' }),
    ).toBeOnTheScreen();
  });

  it('is display only when no onOpenProfile is given', async () => {
    await renderHeader();
    expect(screen.queryByLabelText(/Open profile/)).toBeNull();
  });
});
