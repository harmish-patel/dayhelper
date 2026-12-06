import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { KeyboardProvider } from './shared/ui/keyboardScroll';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from './shared/components/ErrorBoundary';
import ErrorView from './shared/components/ErrorView';
import { LocalDbProvider } from './localdb/LocalDbProvider';
import DataProblemScreen from './features/session/DataProblemScreen';
import { useDataStatus } from './features/session/hooks/useDataStatus';
import DevSeedNotice from './features/profile/DevSeedNotice.local';
import { useDevSeedLink } from './features/profile/hooks/useDevSeedLink.local';
import LocalSetupScreen from './features/profile/LocalSetupScreen';
import { usePatientGate } from './features/profile/hooks/usePatientGate';
import { useSweepOrphanPhotos } from './features/profile/hooks/useSweepOrphanPhotos';
import JournalScreen from './features/journal/JournalScreen';
import AppointmentsScreen from './features/appointments/AppointmentsScreen';
import TasksScreen from './features/careRoutines/TasksScreen';
import MedicationsScreen from './features/medications/MedicationsScreen';
import ProfileScreen from './features/profile/ProfileScreen';
import {
  backListeners,
  useResetJumpWithNavigator,
} from './shared/navigation/backListeners';
import TabHeader from './shared/components/TabHeader';
import { usePrefs, type TabName } from './shared/store/prefStore';
import { colors, tabScreenOptions, useAppFonts } from './shared/ui';

// The local flavor's app: everything stays on the phone, no accounts, no backend (decision
// 2026-12-04). The database opens (and migrates) before anything reads it; then the gate is "a
// patient exists": none shows first launch's setup, one shows the start screen. The tabs join one
// domain at a time, each with its `.local` hooks (until then a tab shows "Coming to this app soon"). The connected app is App.connected.tsx.
function Loading() {
  return (
    <View style={styles.screen}>
      <ActivityIndicator />
    </View>
  );
}

const Tab = createBottomTabNavigator<Record<TabName, undefined>>();

// The same five tabs as the connected app, with no sign-out in the header (no account here).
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

// The dev seed link (dev and preview builds): mounted once the data is ready, so never on the
// problem screens.
function DevSeedLink() {
  const { notice, dismiss } = useDevSeedLink();
  return <DevSeedNotice notice={notice} onDismiss={dismiss} />;
}

function PatientGate() {
  const { data, loading, error, refetch } = usePatientGate();
  useSweepOrphanPhotos(data, error);
  if (error) return <ErrorView onRetry={() => void refetch()} />;
  if (loading || data === undefined) return <Loading />;
  if (data === null) return <LocalSetupScreen />;
  return <TabNavigator />;
}

function Gate() {
  const prefsHydrated = usePrefs((s) => s.hydrated);
  const fontsReady = useAppFonts();
  const data = useDataStatus();

  if (!prefsHydrated || !fontsReady) return <Loading />;
  if (data.status === 'failed' || data.status === 'newer') {
    return <DataProblemScreen />;
  }
  if (data.status === 'loading') return <Loading />;
  return (
    <>
      <PatientGate />
      <DevSeedLink />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KeyboardProvider>
        <SafeAreaProvider>
          <LocalDbProvider>
            <Gate />
          </LocalDbProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
