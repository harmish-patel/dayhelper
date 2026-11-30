import { render, screen } from '@testing-library/react-native';

import TasksScreen from './TasksScreen';

describe('TasksScreen', () => {
  it('shows the title, the line under it and the empty state', async () => {
    await render(<TasksScreen />);
    expect(screen.getByText('Care routines')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Manage exercises and recurring schedules prescribed by your care team',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('No care routines scheduled yet'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Create recurring breathing, mobility, speech, or comfort routines to check off from your daily Journal.',
      ),
    ).toBeOnTheScreen();
  });

  it('has no Add routine button and no Journal banner yet', async () => {
    await render(<TasksScreen />);
    expect(screen.queryByText('Add routine')).not.toBeOnTheScreen();
    expect(screen.queryByText(/live in Journal/)).not.toBeOnTheScreen();
  });
});
