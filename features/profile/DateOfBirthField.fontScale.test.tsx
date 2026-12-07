import { StyleSheet, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import DateOfBirthField from './DateOfBirthField';

// Issue #123: at the largest font the MONTH label wrapped ("MON/TH") and the YYYY hint was clipped.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const NOW = new Date(2026, 11, 6, 12);
const mockDims = useWindowDimensions as unknown as jest.Mock;

function minWidthOfMonthBox() {
  const label = screen.getByText('MONTH');
  const box = label.parent!;
  return {
    label,
    minWidth: StyleSheet.flatten(box.props.style).minWidth as number,
  };
}

describe('Date of birth boxes at large text sizes (issue #123)', () => {
  it('criterion 4: a box grows with the font scale (up to 2x) and its label stays on one line', async () => {
    mockDims.mockReturnValue({
      width: 393,
      height: 852,
      scale: 3,
      fontScale: 1,
    });
    await render(
      <DateOfBirthField initial={null} now={NOW} onChange={jest.fn()} />,
    );
    const normal = minWidthOfMonthBox();
    expect(normal.minWidth).toBe(64);
    expect(normal.label.props.numberOfLines).toBe(1);
  });

  it.each([
    [2, 128, 168],
    [3.1, 198.4, 260.4],
    [5, 256, 336],
  ])(
    'criterion 4: at font scale %s the month and year boxes grow (capped at 4x) and labels stay on one line',
    async (fontScale, month, year) => {
      mockDims.mockReturnValue({
        width: 393,
        height: 852,
        scale: 3,
        fontScale,
      });
      await render(
        <DateOfBirthField initial={null} now={NOW} onChange={jest.fn()} />,
      );
      expect(minWidthOfMonthBox().minWidth).toBeCloseTo(month);
      expect(minWidthOfMonthBox().label.props.numberOfLines).toBe(1);
      const yearBox = screen.getByText('YEAR').parent!;
      expect(
        StyleSheet.flatten(yearBox.props.style).minWidth as number,
      ).toBeCloseTo(year);
      expect(screen.getByText('YEAR').props.numberOfLines).toBe(1);
    },
  );
});
