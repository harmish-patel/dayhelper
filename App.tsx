import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SessionProvider, useSession } from './context/SessionContext';
import LoginScreen from './screens/LoginScreen';

import AppointmentsScreen from './screens/AppointmentsScreen';
import JournalScreen from './screens/JournalScreen';
import MedicationsScreen from './screens/MedicationsScreen';
import ProfileScreen from './screens/ProfileScreen';
import { ApolloProvider } from '@apollo/client/react';
import { apolloClient } from './apolloClient';

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Profile: 'person-outline',
  Journal: 'book-outline',
  Medications: 'medkit-outline',
  Appointments: 'calendar-outline',
};

function TabNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
          ),
        })}
      >
        <Tab.Screen name="Profile" component={ProfileScreen} />
        <Tab.Screen name="Journal" component={JournalScreen} />
        <Tab.Screen name="Medications" component={MedicationsScreen} />
        <Tab.Screen name="Appointments" component={AppointmentsScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

function RootNavigator() {
  const { status } = useSession();

  if (status === 'checking') {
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

  return status === 'authenticated' ? <TabNavigator /> : <LoginScreen />;
}

export default function App() {
  return (
    <ApolloProvider client={apolloClient}>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </ApolloProvider>
  );
}
