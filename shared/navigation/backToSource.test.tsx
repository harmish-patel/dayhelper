import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useBackStore } from '../store/backStore';
import type { TabName } from '../store/prefStore';
import { AppHeader } from '../ui';
import { backListeners, useResetJumpWithNavigator } from './backListeners';
import { useBackToSource } from './useBackToSource';
import { useJumpTo } from './useJumpTo';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const navRef = createNavigationContainerRef<Record<TabName, undefined>>();
const Tab = createBottomTabNavigator<Record<TabName, undefined>>();

function Header({ tab }: { tab: TabName }) {
  const back = useBackToSource(tab);
  return (
    <AppHeader initials="MC" backLabel={back?.source} onBack={back?.goBack} />
  );
}

function LinkScreen({ name, links }: { name: TabName; links: TabName[] }) {
  const jumpTo = useJumpTo(name);
  return (
    <>
      <Text>{`${name} screen`}</Text>
      {links.map((to) => (
        <Pressable
          key={to}
          onPress={() => jumpTo(to)}
          accessibilityLabel={`link to ${to}`}
        >
          <Text>{`${name} to ${to}`}</Text>
        </Pressable>
      ))}
    </>
  );
}

async function renderApp(initial: TabName = 'Journal') {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <NavigationContainer ref={navRef}>
        <Tab.Navigator
          initialRouteName={initial}
          backBehavior="history"
          screenListeners={backListeners}
          screenOptions={({ route }) => ({
            header: () => <Header tab={route.name} />,
          })}
        >
          {(['Profile', 'Journal', 'Medications', 'Tasks'] as TabName[]).map(
            (name) => (
              <Tab.Screen key={name} name={name}>
                {() => (
                  <LinkScreen
                    name={name}
                    links={
                      ['Journal', 'Medications', 'Tasks', 'Profile'].filter(
                        (t) => t !== name,
                      ) as TabName[]
                    }
                  />
                )}
              </Tab.Screen>
            ),
          )}
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>,
  );
}

describe('back to the tab a link came from', () => {
  beforeEach(() => useBackStore.getState().clear());

  it('criterion 1: a link to another tab shows "‹ <source>" on the destination, and tapping it returns', async () => {
    await renderApp();
    expect(screen.queryByTestId('header-back-button')).toBeNull();

    await fireEvent.press(screen.getByLabelText('link to Medications'));
    expect(await screen.findByText('Medications screen')).toBeOnTheScreen();
    expect(screen.getByText('‹ Journal')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('header-back-button'));
    expect(await screen.findByText('Journal screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-back-button')).toBeNull();
  });

  it('criterion 1: the label names the screen the link was on, for each source', async () => {
    await renderApp('Tasks');
    await fireEvent.press(screen.getByLabelText('link to Journal'));
    expect(screen.getByText('‹ Tasks')).toBeOnTheScreen();
  });

  it('criterion 2: with history back behaviour, the navigator goBack (what Android back runs) returns to the source after a jump', async () => {
    await renderApp();
    await fireEvent.press(screen.getByLabelText('link to Tasks'));
    expect(await screen.findByText('Tasks screen')).toBeOnTheScreen();

    await act(async () => {
      navRef.goBack();
    });
    expect(await screen.findByText('Journal screen')).toBeOnTheScreen();
    // The jump is over: no button is left behind on the source.
    expect(screen.queryByTestId('header-back-button')).toBeNull();
  });

  it('criterion 3: a tab opened from the tab bar shows no back button, and moving on by the tab bar removes it', async () => {
    await renderApp();
    await fireEvent.press(screen.getByLabelText('link to Medications'));
    expect(screen.getByTestId('header-back-button')).toBeOnTheScreen();

    // The tab bar's press (the navigator emits tabPress), then the tab opens.
    await act(async () => {
      backListeners({ route: { name: 'Medications' } }).tabPress();
    });
    expect(screen.queryByTestId('header-back-button')).toBeNull();
  });

  it('criterion 3: landing on a tab that is not the jump destination clears the button', async () => {
    await renderApp();
    await fireEvent.press(screen.getByLabelText('link to Medications'));
    await fireEvent.press(screen.getByLabelText('link to Tasks'));
    // Medications -> Tasks is a new jump: Tasks shows "‹ Medications".
    expect(screen.getByText('‹ Medications')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('header-back-button'));
    // Back on Medications: its own button is gone (the jump ended).
    expect(await screen.findByText('Medications screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-back-button')).toBeNull();
  });

  it('criterion 3: a link to the tab you are already on records no jump', async () => {
    function Probe() {
      const jumpTo = useJumpTo('Profile');
      return (
        <Pressable
          onPress={() => jumpTo('Profile')}
          accessibilityLabel="probe"
        />
      );
    }
    await render(
      <NavigationContainer>
        <Tab.Navigator>
          <Tab.Screen name="Profile" component={Probe} />
        </Tab.Navigator>
      </NavigationContainer>,
    );
    await fireEvent.press(screen.getByLabelText('probe'));
    expect(useBackStore.getState().to).toBeNull();
  });
});

describe('the jump does not outlive the tab navigator', () => {
  function Host() {
    useResetJumpWithNavigator();
    return null;
  }

  it('criterion 3: a jump left in memory is cleared when the navigator mounts and when it unmounts (sign out, then in)', async () => {
    useBackStore.getState().setJump('Journal', 'Medications');
    const view = await render(<Host />);
    expect(useBackStore.getState().to).toBeNull();

    await act(async () => {
      useBackStore.getState().setJump('Journal', 'Medications');
    });
    await view.unmount();
    expect(useBackStore.getState().to).toBeNull();
  });
});

describe('the back button (AppHeader)', () => {
  async function renderHeader(label?: string) {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppHeader initials="MC" backLabel={label} onBack={jest.fn()} />
      </SafeAreaProvider>,
    );
  }

  it('criterion 1: the back button sits in the header row, left of the brand', async () => {
    await renderHeader('Journal');
    const row = screen.getByTestId('header-back-button').parent?.parent;
    expect(row?.props.style).toEqual(
      expect.objectContaining({ flexDirection: 'row' }),
    );
  });

  it('criterion 4: role button, label "Back to Journal", 44 pt target, wraps with large text', async () => {
    await renderHeader('Journal');
    const button = screen.getByLabelText('Back to Journal');
    expect(button.props.accessibilityRole).toBe('button');
    const flat = StyleSheet.flatten(button.props.style);
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    expect(flat.minWidth).toBeGreaterThanOrEqual(44);
    expect(flat.height).toBeUndefined();
  });

  it('criterion 3: with no source there is no back button', async () => {
    await renderHeader(undefined);
    expect(screen.queryByLabelText(/^Back to/)).toBeNull();
  });
});
