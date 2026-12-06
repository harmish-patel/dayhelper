import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { KeyboardProvider } from './shared/ui/keyboardScroll';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from './features/session/SessionContext';
import { usePrefs, type TabName } from './shared/store/prefStore';
import ErrorView from './shared/components/ErrorView';
import LoginScreen from './features/session/LoginScreen';

import AppointmentsScreen from './features/appointments/AppointmentsScreen';
import JournalScreen from './features/journal/JournalScreen';
import MedicationsScreen from './features/medications/MedicationsScreen';
import ProfileScreen from './features/profile/ProfileScreen';
import TasksScreen from './features/careRoutines/TasksScreen';
import {
  backListeners,
  useResetJumpWithNavigator,
} from './shared/navigation/backListeners';
import TabHeader from './shared/components/TabHeader';
import { colors, tabScreenOptions, useAppFonts } from './shared/ui';
import { ApolloProvider } from '@apollo/client/react';
import { apolloClient } from './apolloClient';
import Toast from 'react-native-toast-message';
import ErrorBoundary from './shared/components/ErrorBoundary';

const Tab = createBottomTabNavigator<Record<TabName, undefined>>();

function TabNavigator() {
  const setLastTab = usePrefs((s) => s.setLastTab);
  useResetJumpWithNavigator();

  return (
    <>
      <NavigationContainer>
        <Tab.Navigator
          initialRouteName={usePrefs.getState().lastTab}
          backBehavior="history"
          screenListeners={(props) => ({
            ...backListeners(props),
            focus: () => {
              backListeners(props).focus();
              setLastTab(props.route.name);
            },
          })}
          screenOptions={({ route }) => ({
            ...tabScreenOptions(route.name),
            header: () => <TabHeader tab={route.name} />,
          })}
        >
          <Tab.Screen name="Profile" component={ProfileScreen} />
          <Tab.Screen name="Journal" component={JournalScreen} />
          <Tab.Screen name="Medications" component={MedicationsScreen} />
          <Tab.Screen name="Tasks" component={TasksScreen} />
          <Tab.Screen name="Appointments" component={AppointmentsScreen} />
        </Tab.Navigator>
      </NavigationContainer>
      <Toast />
    </>
  );
}

function RootNavigator() {
  const { status, retry } = useSession();
  const prefsHydrated = usePrefs((s) => s.hydrated);
  const fontsReady = useAppFonts();

  // Wait for the fonts too, so the first screen is never drawn in the old look.
  if (status === 'checking' || !prefsHydrated || !fontsReady) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <ErrorView
        message="Couldn't reach the server. Check your connection and try again."
        onRetry={retry}
        fullScreen
      />
    );
  }

  return status === 'authenticated' ? <TabNavigator /> : <LoginScreen />;
}

export default function App() {
  return (
    // Outermost, so a crash inside a provider is caught too.
    <ErrorBoundary>
      <KeyboardProvider>
        <SafeAreaProvider>
          <ApolloProvider client={apolloClient}>
            <SessionProvider>
              <RootNavigator />
            </SessionProvider>
          </ApolloProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </ErrorBoundary>
  );
}
