import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors } from '../ui';

// Asserts the shared primary "add" call to action: filled primary, at least
// 48 pt tall, stretched to the content width, with a white 16 pt label.
export function expectPrimaryAddButton(name: string) {
  const button = screen.getByRole('button', { name });
  const style = StyleSheet.flatten(button.props.style);
  expect(style.backgroundColor).toBe(colors.primary);
  expect(style.minHeight).toBeGreaterThanOrEqual(48);
  expect(style.alignSelf).toBe('stretch');
  const label = StyleSheet.flatten(screen.getByText(name).props.style);
  expect(label.color).toBe(colors.primaryForeground);
  expect(label.fontSize).toBe(16);
  return button;
}
