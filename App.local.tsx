import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from './shared/components/ErrorBoundary';
import { usePrefs } from './shared/store/prefStore';
import { colors, fonts, useAppFonts } from './shared/ui';

// The local flavor's app: everything stays on the phone, no accounts, no backend (decision
// 2026-12-04). A placeholder until the on-device data layer lands; the tabs join one domain at a
// time, each with its `.local` hooks. The connected app is App.connected.tsx.
function Placeholder() {
  const prefsHydrated = usePrefs((s) => s.hydrated);
  const fontsReady = useAppFonts();

  if (!prefsHydrated || !fontsReady) {
    return (
      <View style={styles.screen}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>ALSLI-Lite</Text>
      <Text style={styles.body}>
        Everything you record stays on this phone. The screens arrive here one
        at a time.
      </Text>
    </View>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <Placeholder />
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
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
});
