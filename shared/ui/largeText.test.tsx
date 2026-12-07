import { StyleSheet, Text, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppHeader from './AppHeader';
import JournalReflection from '../../features/journal/JournalReflection';
import BottomSheet, { SheetButton } from './BottomSheet';

// Issue #117: at the largest text size the sheet header and footer filled the whole screen and the
// header back link broke mid-word.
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

async function renderSheet() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <BottomSheet
        visible
        onClose={jest.fn()}
        eyebrow="CARE CALENDAR"
        title="New appointment"
        footer={<SheetButton label="Save appointment" onPress={jest.fn()} />}
      >
        <Text>Body</Text>
      </BottomSheet>
    </SafeAreaProvider>,
  );
}

describe('large text layouts (issue #117)', () => {
  it('criterion 1: at the largest text the sheet header and footer scroll with the body', async () => {
    setScale(3);
    await renderSheet();
    const body = screen.getByTestId('sheet-body');
    expect(body).toHaveTextContent(/New appointment/);
    expect(body).toHaveTextContent(/Save appointment/);
    const footer = screen.getByTestId('sheet-footer');
    expect(StyleSheet.flatten(footer.props.style).flexDirection).toBe('column');
  });

  it('criterion 1: at the normal text size the header and footer stay pinned outside the scroll', async () => {
    setScale(1);
    await renderSheet();
    const body = screen.getByTestId('sheet-body');
    expect(body).not.toHaveTextContent(/New appointment/);
    expect(body).not.toHaveTextContent(/Save appointment/);
  });

  it('criterion 1: the header back link gets its own line at the largest text', async () => {
    setScale(3);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppHeader initials="MC" backLabel="Journal" onBack={jest.fn()} />
      </SafeAreaProvider>,
    );
    const back = screen.getByTestId('header-back-button');
    const left = back.parent!;
    expect(StyleSheet.flatten(left.props.style).flexDirection).toBe('column');
  });

  it('criterion 1: at the largest text the Close button stays pinned outside the scrolling body', async () => {
    setScale(3);
    await renderSheet();
    const close = screen.getByLabelText('Close');
    let node = close.parent;
    while (node && node !== screen.getByTestId('sheet-body'))
      node = node.parent;
    expect(node).toBeNull();
  });

  it('criterion 2: at the largest text the feeling buttons stack and do not stretch, the energy buttons wrap', async () => {
    setScale(3);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const feeling = screen.getByRole('button', { name: 'Good Day' });
    expect(StyleSheet.flatten(feeling.parent!.props.style).flexDirection).toBe(
      'column',
    );
    expect(StyleSheet.flatten(feeling.props.style).flex).toBe(0);
    const energy = screen.getByLabelText('Energy level 1');
    expect(StyleSheet.flatten(energy.parent!.props.style).flexWrap).toBe(
      'wrap',
    );
  });

  it('criterion 2: at the normal text size the energy buttons share one row without wrapping', async () => {
    setScale(1);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const energy = screen.getByLabelText('Energy level 5');
    expect(
      StyleSheet.flatten(energy.parent!.props.style).flexWrap,
    ).toBeUndefined();
    expect(StyleSheet.flatten(energy.props.style).minWidth).not.toBe(56);
  });
});
