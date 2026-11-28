import { fireEvent, render, screen } from '@testing-library/react-native';

import LoginScreen from './LoginScreen';

const mockLogin = jest.fn();

jest.mock('../context/SessionContext', () => ({
  useSession: () => ({ login: mockLogin }),
}));

describe('LoginScreen', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('matches the snapshot', async () => {
    const view = await render(<LoginScreen />);
    expect(view.toJSON()).toMatchSnapshot();
  });

  it('shows an error when login is rejected', async () => {
    mockLogin.mockRejectedValue(new Error('bad credentials'));
    await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Username'), 'alice');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong');
    await fireEvent.press(screen.getByText('Sign in'));

    expect(
      await screen.findByText('Invalid username or password'),
    ).toBeOnTheScreen();
    expect(mockLogin).toHaveBeenCalledWith('alice', 'wrong');
  });
});
