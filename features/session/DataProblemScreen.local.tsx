import { useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useDataRecovery } from './hooks/useDataRecovery';
import { useDataStatus } from './hooks/useDataStatus';
import Touchable from '../../shared/ui/Touchable';
import { colors, fonts, radii } from '../../shared/ui';

// Shown in place of the whole app when the phone's data cannot be opened (L-D11): nothing else is
// reachable. Built from the app's full-screen error look (ErrorView) and its dialogs. Two states:
// `failed` (a migration could not finish; the records are unchanged) and `newer` (the file was
// saved by a newer app; nothing is written). "Start over" never runs by itself: it offers a copy
// first, then asks twice, and the file is moved aside, never deleted.
export default function DataProblemScreen() {
  const data = useDataStatus();
  const { saveCopy, sendReport, startOver } = useDataRecovery();
  const [busy, setBusy] = useState(false);
  const newer = data.status === 'newer';

  async function handleSaveCopy() {
    const result = await saveCopy();
    if (result === 'failed') {
      Alert.alert(
        'Could not save a copy',
        'Your data is unchanged. Please try again.',
      );
    }
    return result;
  }

  // Offered to save a copy first; "Start over" goes on only after a copy is saved or declined.
  function handleStartOver() {
    Alert.alert(
      'Save a copy first?',
      'Starting over removes your records from DayHelper. A copy lets you keep them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: "Don't save a copy",
          onPress: confirmFirst,
        },
        {
          text: 'Save a copy',
          onPress: async () => {
            if ((await handleSaveCopy()) === 'saved') confirmFirst();
          },
        },
      ],
    );
  }

  function confirmFirst() {
    Alert.alert(
      'Start over?',
      'This removes everything on this phone from DayHelper.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: confirmSecond },
      ],
    );
  }

  function confirmSecond() {
    Alert.alert(
      'Are you sure?',
      'DayHelper will open empty. Your old data stays on this phone, set aside, until you delete all your data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, start over',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await startOver();
            } catch {
              Alert.alert(
                "Couldn't start over",
                'Your data was not changed. Try again, or save a copy of your data first.',
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      accessibilityRole="alert"
    >
      <Ionicons name="alert-circle-outline" size={32} color="#c0392b" />
      <Text style={styles.title} accessibilityRole="header">
        {newer
          ? 'This data was saved by a newer version of DayHelper.'
          : "DayHelper couldn't finish updating your data."}
      </Text>
      <Text style={styles.body}>
        {newer
          ? `Update the app from ${Platform.OS === 'ios' ? 'the App Store' : 'Google Play'} to open it.`
          : 'Your records are safe and unchanged on this phone. Try again, or save a copy of your data first.'}
      </Text>

      <View style={styles.buttons}>
        {!newer && (
          <Touchable
            style={[styles.button, styles.primary]}
            onPress={() => void data.retry()}
            disabled={busy}
            accessibilityRole="button"
          >
            <Text style={[styles.buttonText, styles.primaryText]}>
              Try again
            </Text>
          </Touchable>
        )}
        <Touchable
          style={styles.button}
          onPress={() => void handleSaveCopy()}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Save a copy of my data</Text>
        </Touchable>
        <Touchable
          style={styles.button}
          onPress={() => void sendReport()}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Send a problem report</Text>
        </Touchable>
        {!newer && (
          <Touchable
            style={[styles.button, styles.danger]}
            onPress={handleStartOver}
            disabled={busy}
            accessibilityRole="button"
          >
            <Text style={[styles.buttonText, styles.dangerText]}>
              Start over
            </Text>
          </Touchable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 28,
    color: colors.foreground,
    textAlign: 'center',
  },
  body: {
    marginTop: 8,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 21,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
  buttons: { marginTop: 24, alignSelf: 'stretch', gap: 10 },
  button: {
    borderWidth: 1,
    borderColor: '#2f5865',
    borderRadius: radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  buttonText: {
    color: '#2f5865',
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
    textAlign: 'center',
  },
  primary: { backgroundColor: '#2f5865' },
  primaryText: { color: colors.primaryForeground },
  danger: { borderColor: colors.destructive },
  dangerText: { color: colors.destructive },
});
