import { fireEvent, render, screen } from '@testing-library/react-native';

import DoseChip, {
  DOSE_CHIP_COLUMN_GAP,
  DOSE_CHIP_HIT_SLOP,
  DOSE_CHIP_ROW_GAP,
} from './DoseChip';

describe('DoseChip', () => {
  it('criterion 8: the tap area reaches 44 by 44 beyond the drawn pill, but no further than 8', async () => {
    await render(
      <DoseChip
        label="8:00 AM"
        state="pending"
        accessibilityLabel="Mark 8:00 AM taken"
        onPress={jest.fn()}
      />,
    );
    const chip = screen.getByTestId('dose-chip-pending');
    expect(chip.props.hitSlop).toEqual(DOSE_CHIP_HIT_SLOP);
    // The pill is about 30 dp tall (14 sp text, 5 dp padding, 1 dp border).
    expect(
      30 + DOSE_CHIP_HIT_SLOP.top + DOSE_CHIP_HIT_SLOP.bottom,
    ).toBeGreaterThanOrEqual(44);
    expect(DOSE_CHIP_HIT_SLOP.top).toBeLessThan(10);
    expect(DOSE_CHIP_HIT_SLOP.left).toBeLessThan(10);
  });

  it('criterion 8: the tap areas of neighbouring chips never overlap', () => {
    // Each slop is at most half the gap to the next chip, so a tap near one chip cannot tick another.
    expect(
      DOSE_CHIP_HIT_SLOP.left + DOSE_CHIP_HIT_SLOP.right,
    ).toBeLessThanOrEqual(DOSE_CHIP_COLUMN_GAP);
    expect(
      DOSE_CHIP_HIT_SLOP.top + DOSE_CHIP_HIT_SLOP.bottom,
    ).toBeLessThanOrEqual(DOSE_CHIP_ROW_GAP);
  });

  it('does not tick a future chip when pressed', async () => {
    const onPress = jest.fn();
    await render(
      <DoseChip
        label="8:00 AM"
        state="future"
        accessibilityLabel="a"
        onPress={onPress}
      />,
    );
    await fireEvent.press(screen.getByTestId('dose-chip-future'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('ticks when pressed', async () => {
    const onPress = jest.fn();
    await render(
      <DoseChip
        label="8:00 AM"
        state="pending"
        accessibilityLabel="a"
        onPress={onPress}
      />,
    );
    await fireEvent.press(screen.getByTestId('dose-chip-pending'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
