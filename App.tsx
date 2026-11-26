import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from './context/SessionContext';
import { usePrefs, type TabName } from './store/prefStore';
import ErrorView from './components/ErrorView';
import LoginScreen from './screens/LoginScreen';

import AppointmentsScreen from './screens/AppointmentsScreen';
import AddAppointmentScreen from './screens/AddAppointmentScreen';
import JournalScreen from './screens/JournalScreen';
import MedicationsScreen from './screens/MedicationsScreen';
import ProfileScreen from './screens/ProfileScreen';
import { ApolloProvider } from '@apollo/client/react';
import { apolloClient } from './apolloClient';
import Toast from 'react-native-toast-message';
import ErrorBoundary from './components/ErrorBoundary';

const Tab = createBottomTabNavigator<Record<TabName, undefined>>();
const AppointmentsStackNav = createNativeStackNavigator();

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Profile: 'person-outline',
  Journal: 'book-outline',
  Medications: 'medkit-outline',
  Appointments: 'calendar-outline',
};

function AppointmentsStack() {
  return (
    <AppointmentsStackNav.Navigator>
      <AppointmentsStackNav.Screen
        name="AppointmentsList"
        component={AppointmentsScreen}
        options={{ headerShown: false }}
      />
      <AppointmentsStackNav.Screen
        name="AddAppointment"
        component={AddAppointmentScreen}
        options={{ title: 'Add Appointment' }}
      />
      <AppointmentsStackNav.Screen
        name="EditAppointment"
        component={AddAppointmentScreen}
        options={{ title: 'Edit Appointment' }}
      />
    </AppointmentsStackNav.Navigator>
  );
}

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
          <Tab.Screen
            name="Appointments"
            component={AppointmentsStack}
            options={{ headerShown: false }}
          />
        </Tab.Navigator>
      </NavigationContainer>
      <Toast />
    </>
  );
}

function RootNavigator() {
  const { status, retry } = useSession();
  const prefsHydrated = usePrefs((s) => s.hydrated);

  if (status === 'checking' || !prefsHydrated) {
    return (
      <View
        style={{
          flex: 1,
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
