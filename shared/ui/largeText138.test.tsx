import { StyleSheet, TextInput, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import JournalReflection from '../../features/journal/JournalReflection';
import PrimaryAddButton from './PrimaryAddButton';
import BottomSheet, { SheetButton } from './BottomSheet';
import { oneLine, useWrapInput } from './useLargeText';

// Issue #138: at the largest iOS text size buttons and chips broke mid-word, fields were cut off with
// "..." and the energy row overlapped the label below. Layout cannot be measured here, so these tests pin
// the styles that fix each case; QA checks the rendered screens on the iOS Simulator.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockDims = useWindowDimensions as unknown as jest.Mock;
const METRICS = {
  frame: { x: 0, y: 0, width: 375, height: 667 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function setScale(fontScale: number) {
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
}

function WrapProbe() {
  const wrap = useWrapInput();
  return <TextInput {...wrap} value="Dr. Amara Osei-Bonsu" />;
}

async function renderReflection() {
  await render(
    <JournalReflection
      date="2026-12-01"
      isToday
      entry={null}
      onSave={jest.fn()}
    />,
  );
}

describe('iOS large text: buttons, chips and fields (issue #138)', () => {
  it('criterion 1: at the largest text the Add button puts its icon above the label and gives the label the width', async () => {
    setScale(3);
    await render(
      <PrimaryAddButton label="Add medication" onPress={jest.fn()} />,
    );
    const button = screen.getByRole('button', { name: 'Add medication' });
    const style = StyleSheet.flatten(button.props.style);
    expect(style.flexDirection).toBe('column');
    expect(style.paddingHorizontal).toBeLessThan(16);
  });

  it('criterion 1: at the normal text size the Add button keeps the icon beside the label', async () => {
    setScale(1);
    await render(
      <PrimaryAddButton label="Add medication" onPress={jest.fn()} />,
    );
    const button = screen.getByRole('button', { name: 'Add medication' });
    expect(StyleSheet.flatten(button.props.style).flexDirection).toBe('row');
  });

  it('criterion 2: at the largest text a sheet button label wraps inside the button with little side padding', async () => {
    setScale(3);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <BottomSheet
          visible
          onClose={jest.fn()}
          eyebrow="CARE CALENDAR"
          title="New appointment"
          footer={
            <SheetButton
              label="Save appointment"
              variant="primary"
              onPress={jest.fn()}
            />
          }
        >
          <TextInput />
        </BottomSheet>
      </SafeAreaProvider>,
    );
    const button = screen.getByRole('button', { name: 'Save appointment' });
    expect(StyleSheet.flatten(button.props.style).paddingHorizontal).toBe(8);
    const label = screen.getByText('Save appointment');
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({
      flexShrink: 1,
      textAlign: 'center',
    });
  });

  it('criterion 2: at the largest text a one-line field wraps its value instead of ending in an ellipsis', async () => {
    setScale(3);
    await render(<WrapProbe />);
    const input = screen.getByDisplayValue('Dr. Amara Osei-Bonsu');
    expect(input.props.multiline).toBe(true);
    expect(input.props.submitBehavior).toBe('submit');
  });

  it('criterion 2: at the normal text size a field stays one line', async () => {
    setScale(1);
    await render(<WrapProbe />);
    expect(
      screen.getByDisplayValue('Dr. Amara Osei-Bonsu').props.multiline,
    ).toBeFalsy();
  });

  it('criterion 2: at the largest text the reflection field drops its fixed line height, so its text is not clipped', async () => {
    setScale(3);
    await renderReflection();
    const note = screen.getByPlaceholderText('Start writing…');
    expect(StyleSheet.flatten(note.props.style).lineHeight).toBeUndefined();
  });

  it('criterion 3: at the largest text the energy buttons are fixed-size, so the second row counts in the row height', async () => {
    setScale(3);
    await renderReflection();
    const five = StyleSheet.flatten(
      screen.getByLabelText('Energy level 5').props.style,
    );
    expect(five.flex).toBe(0);
    expect(five.flexGrow).toBe(0);
    expect(five.minWidth).toBeGreaterThanOrEqual(56);
  });

  it('criterion 1: at the largest text each symptom chip gets its own row and keeps the + with the word', async () => {
    setScale(3);
    await renderReflection();
    const chip = screen.getByRole('button', {
      name: '+ Breathlessness',
    });
    expect(StyleSheet.flatten(chip.props.style).maxWidth).toBe('100%');
    expect(StyleSheet.flatten(chip.parent!.props.style).flexDirection).toBe(
      'column',
    );
  });

  it('criterion 1: at the normal text size the symptom chips share wrapping rows', async () => {
    setScale(1);
    await renderReflection();
    const chip = screen.getByRole('button', { name: '+ Breathlessness' });
    expect(StyleSheet.flatten(chip.parent!.props.style).flexDirection).toBe(
      'row',
    );
  });

  it('review 1: a pasted line break becomes a space, so a wrapping field never saves a value with a newline', () => {
    expect(oneLine('8:00 AM\n8:00 PM')).toBe('8:00 AM 8:00 PM');
    expect(oneLine('8:00 AM \r\n 8:00 PM')).toBe('8:00 AM 8:00 PM');
    expect(oneLine('Dr. Osei')).toBe('Dr. Osei');
  });

  it('review 3: a field keeps its multiline setting when the text size changes while the sheet is open', async () => {
    setScale(3);
    const view = await render(<WrapProbe />);
    setScale(1);
    await view.rerender(<WrapProbe />);
    expect(
      screen.getByDisplayValue('Dr. Amara Osei-Bonsu').props.multiline,
    ).toBe(true);
  });

  it('review 5: a symptom chip keeps the plain label "+ Breathlessness" at large text', async () => {
    setScale(3);
    await renderReflection();
    const chip = screen.getByRole('button', { name: '+ Breathlessness' });
    expect(chip.props.accessibilityLabel).toBe('+ Breathlessness');
  });

  it('review 6: at the largest text the reflection field may grow past 160 so more than two lines show', async () => {
    setScale(3);
    await renderReflection();
    const note = screen.getByPlaceholderText('Start writing…');
    expect(StyleSheet.flatten(note.props.style).maxHeight).toBeGreaterThan(160);
  });
});
