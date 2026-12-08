import { useWindowDimensions } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import JournalReflection from './JournalReflection';

// Issue #139: at large text the Topics field wraps (no "..." cut-off) and keeps no line breaks.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
const mockDims = useWindowDimensions as unknown as jest.Mock;
const setScale = (fontScale: number) =>
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });

const ENTRY = {
  overallFeeling: 'GOOD' as const,
  energyLevel: 4,
  notes: '',
  symptoms: [],
  topics: ['Family', 'Gardening', 'Physio'],
};

async function openForm(onSave = jest.fn().mockResolvedValue(true)) {
  await render(
    <JournalReflection
      date="2026-12-01"
      isToday
      entry={ENTRY}
      onSave={onSave}
    />,
  );
  await fireEvent.press(screen.getByText('Edit entry'));
  return onSave;
}

describe('Journal Topics field (#139)', () => {
  it('criterion 1: at Accessibility XXXL the Topics field is multiline, so its whole value wraps', async () => {
    setScale(3.571);
    await openForm();
    const input = screen.getByDisplayValue('Family, Gardening, Physio');
    expect(input.props.multiline).toBe(true);
    expect(input.props.scrollEnabled).toBe(false);
    expect(input.props.numberOfLines).toBeUndefined();
    // Return on the last field closes the keyboard rather than doing nothing.
    expect(input.props.submitBehavior).toBe('blurAndSubmit');
    expect(input.props.returnKeyType).toBe('done');
  });

  it('criterion 3: at normal text size the Topics field stays a single line', async () => {
    setScale(1);
    await openForm();
    const input = screen.getByDisplayValue('Family, Gardening, Physio');
    expect(input.props.multiline).toBeFalsy();
  });

  it('criterion 2: a pasted line break is held and saved as a space', async () => {
    setScale(3.571);
    const onSave = await openForm();
    const input = screen.getByDisplayValue('Family, Gardening, Physio');
    await fireEvent.changeText(input, 'Family,\nSleep,\r\nTravel plans');
    expect(
      screen.getByDisplayValue('Family, Sleep, Travel plans'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Update entry'));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ topicsLine: 'Family, Sleep, Travel plans' }),
    );
  });
});
