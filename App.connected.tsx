import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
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
import TabHeader from './shared/components/TabHeader';
import { colors, tabBarOptions, useAppFonts } from './shared/ui';
import { ApolloProvider } from '@apollo/client/react';
import { apolloClient } from './apolloClient';
import Toast from 'react-native-toast-message';
import ErrorBoundary from './shared/components/ErrorBoundary';

const Tab = createBottomTabNavigator<Record<TabName, undefined>>();

// The tab bar labels are 14 sp, which does not fit "Medications" or "Appointments" in a fifth of
// the screen width, so those two use a shorter word; the full name stays the accessibility label.
const TAB_LABELS: Record<string, string> = {
  Medications: 'Meds',
  Appointments: 'Appts',
};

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
            // Custom label so the text follows the phone's text size but cannot outgrow its tab.
            tabBarLabel: ({ color }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={[tabBarOptions.tabBarLabelStyle, { color }]}
              >
                {TAB_LABELS[route.name] ?? route.name}
              </Text>
            ),
            // Keeps the full name and the position ("Tab 3 of 5, Medications"); the e2e selectors
            // '.*, Medications' match it.
            tabBarAccessibilityLabel: `Tab ${Object.keys(TAB_ICONS).indexOf(route.name) + 1} of ${Object.keys(TAB_ICONS).length}, ${route.name}`,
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
