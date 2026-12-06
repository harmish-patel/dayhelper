import { fireEvent, render, screen } from '@testing-library/react-native';
import { CombinedGraphQLErrors } from '@apollo/client/errors';

import LoginScreen from './LoginScreen';
import { colors } from '../../shared/ui';

const mockLogin = jest.fn();

jest.mock('./SessionContext', () => ({
  useSession: () => ({ login: mockLogin }),
}));

async function submit(user: string, pass: string) {
  await fireEvent.changeText(screen.getByLabelText('Username'), user);
  await fireEvent.changeText(screen.getByLabelText('Password'), pass);
  await fireEvent.press(screen.getByText('Sign in →'));
}

describe('LoginScreen', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('criterion 2: the sign-in form scrolls in the keyboard library scroll view, so the focused field and Sign in stay above the keyboard', async () => {
    await render(<LoginScreen />);

    // Keyboard behaviour needs a device; this pins the mechanism (shared/ui/keyboardScroll.ts).
    const scroll = screen.getByTestId('login-scroll');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.bottomOffset).toBe(24);
  });

  it('criterion 1: shows the brand, title, subtitle, both labelled fields and the Sign in button', async () => {
    await render(<LoginScreen />);

    expect(screen.getByText('ALS Ally Cloud')).toBeOnTheScreen();
    expect(screen.getByText('Welcome back')).toBeOnTheScreen();
    expect(
      screen.getByText('Sign in to your care dashboard'),
    ).toBeOnTheScreen();
    expect(screen.getByText('USERNAME')).toBeOnTheScreen();
    expect(screen.getByText('PASSWORD')).toBeOnTheScreen();
    expect(screen.getByLabelText('Username')).toBeOnTheScreen();
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    expect(screen.getByRole('button', { name: 'Sign in →' })).toBeOnTheScreen();
    expect(screen.getByText('Welcome back')).toHaveStyle({
      color: colors.foreground,
    });
  });

  it('criterion 2: has no create-profile button and no HIPAA, encryption or consent text', async () => {
    await render(<LoginScreen />);

    expect(screen.queryByText(/first time on alsli/i)).toBeNull();
    expect(screen.queryByText(/create care profile/i)).toBeNull();
    expect(screen.queryByText(/hipaa/i)).toBeNull();
    expect(screen.queryByText(/encrypt/i)).toBeNull();
    expect(screen.queryByText(/consent/i)).toBeNull();
  });

  it('signs in with the typed credentials', async () => {
    mockLogin.mockResolvedValue(undefined);
    await render(<LoginScreen />);

    await submit('demo', 'demo1234');

    expect(mockLogin).toHaveBeenCalledWith('demo', 'demo1234');
    expect(screen.queryByText('Invalid username or password')).toBeNull();
  });

  it('criterion 4: shows an error when the server rejects the credentials', async () => {
    mockLogin.mockRejectedValue(
      new CombinedGraphQLErrors({ errors: [{ message: 'bad credentials' }] }),
    );
    await render(<LoginScreen />);

    await submit('demo', 'wrong');

    expect(
      await screen.findByText('Invalid username or password'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Sign in →')).toBeOnTheScreen();
  });

  it('criterion 5: says the server could not be reached when there is no response', async () => {
    mockLogin.mockRejectedValue(new TypeError('Network request failed'));
    await render(<LoginScreen />);

    await submit('demo', 'demo1234');

    expect(
      await screen.findByText(/could not reach the server/i),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Invalid username or password')).toBeNull();
  });
});
