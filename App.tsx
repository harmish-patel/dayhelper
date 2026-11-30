import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from './context/SessionContext';
import { usePrefs, type TabName } from './store/prefStore';
import ErrorView from './components/ErrorView';
import LoginScreen from './screens/LoginScreen';

import AppointmentsScreen from './screens/AppointmentsScreen';
import JournalScreen from './screens/JournalScreen';
import MedicationsScreen from './screens/MedicationsScreen';
import ProfileScreen from './screens/ProfileScreen';
import TasksScreen from './screens/TasksScreen';
import TabHeader from './components/TabHeader';
import { colors, tabBarOptions, useAppFonts } from './ui';
import { ApolloProvider } from '@apollo/client/react';
import { apolloClient } from './apolloClient';
import Toast from 'react-native-toast-message';
import ErrorBoundary from './components/ErrorBoundary';

const Tab = createBottomTabNavigator<Record<TabName, undefined>>();

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Profile: 'person-outline',
  Journal: 'book-outline',
  Medications: 'medkit-outline',
  Tasks: 'clipboard-outline',
  Appointments: 'calendar-outline',
};

function TabNavigator() {
  const setLastTab = usePrefs((s) => s.setLastTab);

  return (
    <>
      <NavigationContainer>
        <Tab.Navigator
          initialRouteName={usePrefs.getState().lastTab}
          screenListeners={({ route }) => ({
            focus: () => setLastTab(route.name),
          })}
          screenOptions={({ route }) => ({
            ...tabBarOptions,
            header: () => <TabHeader />,
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name={TAB_ICONS[route.name]}
                size={size}
                color={color}
              />
            ),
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
      <SafeAreaProvider>
        <ApolloProvider client={apolloClient}>
          <SessionProvider>
            <RootNavigator />
          </SessionProvider>
        </ApolloProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
