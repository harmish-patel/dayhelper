import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

/**
 * Phase 0 scaffold placeholder.
 *
 * Per ARCHITECTURE.md §3 Phase 6, the real login screen and bottom-tab
 * Profile/Journal/Medications/Appointments views are separate, later work —
 * they start once the gateway (Phase 3) actually stitches the backend
 * services together. Right now there is nothing real for a mobile client to
 * call, so this screen exists only to prove the React Native + TypeScript
 * scaffold builds and runs.
 */
export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>ALSLI-Lite — Phase 0 scaffold</Text>
      <Text style={styles.subtitle}>
        React Native + TypeScript mobile client shell. No real screens yet.
      </Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#555',
    textAlign: 'center',
  },
});
