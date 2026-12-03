/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';

import { fireEvent, render } from '@testing-library/react-native';

import { expectPrimaryAddButton } from '../test-utils/primaryAddButton';
import PrimaryAddButton from './PrimaryAddButton';

describe('PrimaryAddButton', () => {
  it('renders a filled primary button and calls onPress', async () => {
    const onPress = jest.fn();
    await render(<PrimaryAddButton label="Add thing" onPress={onPress} />);
    await fireEvent.press(expectPrimaryAddButton('Add thing'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('criterion 5: the three tabs use the shared button, not their own copies', () => {
    for (const file of [
      'appointments/AppointmentsScreen.tsx',
      'medications/MedicationsScreen.tsx',
      'careRoutines/TasksScreen.tsx',
    ]) {
      const src = readFileSync(
        join(__dirname, '..', '..', 'features', file),
        'utf8',
      );
      expect(src).toContain('<PrimaryAddButton');
      expect(src).not.toContain('styles.addButton');
    }
  });
});
