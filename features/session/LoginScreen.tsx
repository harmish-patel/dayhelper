import {
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  View,
} from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CombinedGraphQLErrors } from '@apollo/client/errors';

import { useSession } from './SessionContext';
import { colors, fonts, labelText, radii } from '../../shared/ui';
import { BRAND_NAME } from '../../shared/utils/brand';
import {
  KeyboardAwareScrollView,
  keyboardScrollProps,
} from '../../shared/ui/keyboardScroll';

// The gateway answered and refused the sign-in, as opposed to no answer at all (offline,
// timeout), which gets its own message.
function loginErrorMessage(err: unknown): string {
  return CombinedGraphQLErrors.is(err)
    ? 'Invalid username or password'
    : 'Could not reach the server. Check your connection and try again.';
}

export default function LoginScreen() {
  const { login } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAwareScrollView
        testID="login-scroll"
        contentContainerStyle={styles.screen}
        {...keyboardScrollProps}
      >
        <View style={styles.brand}>
          <Ionicons name="heart-outline" size={24} color={colors.primary} />
          <Text style={styles.brandText}>{BRAND_NAME}</Text>
        </View>
        <Text style={styles.heading}>Welcome back</Text>
        <Text style={styles.subheading}>Sign in to your care dashboard</Text>
        <Text style={styles.label}>USERNAME</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Username"
        />
        <Text style={styles.label}>PASSWORD</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          accessibilityLabel="Password"
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          style={styles.button}
          onPress={handleSubmit}
          disabled={submitting}
          accessibilityRole="button"
        >
          {submitting ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text style={styles.buttonText}>Sign in →</Text>
          )}
        </Pressable>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  screen: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.foreground,
  },
  heading: {
    fontFamily: fonts.serif,
    fontSize: 30,
    color: colors.foreground,
    marginTop: 32,
  },
  subheading: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 8,
    marginBottom: 16,
  },
  label: { ...labelText, marginBottom: 8, marginTop: 16 },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    marginTop: 16,
  },
  button: {
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 32,
  },
  buttonText: {
    color: colors.primaryForeground,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
});
