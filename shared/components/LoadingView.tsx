import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../ui';

// Shared loading placeholder so every screen shows a real spinner instead of a blank flash
// while its query is in flight. `fullScreen` (default) fills the whole screen — pass
// `fullScreen={false}` to size it to whatever container it's placed in instead (e.g. just the
// content area below a header that should stay visible while its data reloads).
export default function LoadingView({
  label = 'Loading…',
  fullScreen = true,
}: {
  label?: string;
  fullScreen?: boolean;
}) {
  return (
    <View style={[styles.container, fullScreen && styles.fullScreen]}>
      <ActivityIndicator color="#2f5865" size="large" />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
  fullScreen: {
    flex: 1,
    backgroundColor: '#f2ede4',
  },
  label: {
    marginTop: 12,
    fontSize: 14,
    color: colors.mutedForeground,
  },
});
