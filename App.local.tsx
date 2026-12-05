import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from './shared/components/ErrorBoundary';
import ErrorView from './shared/components/ErrorView';
import { LocalDbProvider } from './localdb/LocalDbProvider';
import DataProblemScreen from './features/session/DataProblemScreen';
import { useDataStatus } from './features/session/hooks/useDataStatus';
import LocalSetupScreen from './features/profile/LocalSetupScreen';
import { usePatientGate } from './features/profile/hooks/usePatientGate';
import { usePrefs } from './shared/store/prefStore';
import { colors, fonts, useAppFonts } from './shared/ui';

// The local flavor's app: everything stays on the phone, no accounts, no backend (decision
// 2026-12-04). The database opens (and migrates) before anything reads it; then the gate is "a
// patient exists": none shows first launch's setup, one shows the start screen. The tabs join one
// domain at a time, each with its `.local` hooks. The connected app is App.connected.tsx.
function Loading() {
  return (
    <View style={styles.screen}>
      <ActivityIndicator />
    </View>
  );
}

function StartScreen({ name }: { name: string }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        {name}
      </Text>
      <Text style={styles.body}>
        Everything you record stays on this phone. The screens arrive here one
        at a time.
      </Text>
    </View>
  );
}

function PatientGate() {
  const { data, loading, error, refetch } = usePatientGate();
  if (error) return <ErrorView onRetry={() => void refetch()} />;
  if (loading || data === undefined) return <Loading />;
  if (data === null) return <LocalSetupScreen />;
  return <StartScreen name={data.name} />;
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
  return <PatientGate />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <LocalDbProvider>
          <Gate />
        </LocalDbProvider>
      </SafeAreaProvider>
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
  title: {
    fontFamily: fonts.serif,
    fontSize: 28,
    color: colors.foreground,
    marginBottom: 12,
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
});
