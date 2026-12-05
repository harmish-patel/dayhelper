import { render, screen } from '@testing-library/react-native';
import App from './App';
import { usePrefs } from './shared/store/prefStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The real provider renders nothing until the phone reports its insets, which Jest never does.
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('./shared/ui/fonts', () => ({ useAppFonts: () => true }));

// Proves the local flavor's resolution end to end: `./App` here is App.local.tsx, and nothing
// it renders needs Apollo or a signed-in session.
describe('local App', () => {
  beforeEach(() => usePrefs.setState({ hydrated: true }));

  it('starts without a login screen', async () => {
    await render(<App />);
    expect(screen.getByText('ALSLI-Lite')).toBeTruthy();
    expect(screen.queryByText(/welcome back/i)).toBeNull();
  });
});
