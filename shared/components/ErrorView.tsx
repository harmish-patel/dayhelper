import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../ui';

// Shared error placeholder so a failed query shows a real message (with a way to retry) instead
// of silently rendering nothing or a raw error string. Same `fullScreen` convention as
// LoadingView — inline for a section that should stay visible while the rest of the screen works.
export default function ErrorView({
  message = 'Something went wrong. Please try again.',
  onRetry,
  fullScreen = true,
}: {
  message?: string;
  onRetry?: () => void;
  fullScreen?: boolean;
}) {
  return (
    <View style={[styles.container, fullScreen && styles.fullScreen]}>
      <Ionicons name="alert-circle-outline" size={32} color="#c0392b" />
      <Text style={styles.message}>{message}</Text>
      {onRetry && (
        <TouchableOpacity
          style={styles.retryButton}
          onPress={onRetry}
          hitSlop={12}
        >
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  fullScreen: {
    flex: 1,
    backgroundColor: '#f2ede4',
  },
  message: {
    marginTop: 12,
    fontSize: 14,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  retryText: {
    color: '#2f5865',
    fontWeight: '600',
    fontSize: 14,
  },
});
