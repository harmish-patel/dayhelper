import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  radii,
} from '../../shared/ui';
import { useExportMyData } from './hooks/useExportMyData.local';

const FAILED = 'Could not export your data. Try again.';
const UNAVAILABLE = 'Sharing is not available on this phone.';

// "Your data": what the person can do with what is on the phone. Export now; Import and Delete
// all my data come with their own stories.
export default function YourDataSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { exportData, exporting } = useExportMyData();
  const [message, setMessage] = useState<string | null>(null);

  // An old failure message must not greet the person when the sheet is opened again.
  function close() {
    setMessage(null);
    onClose();
  }

  async function onExport() {
    if (exporting) return;
    setMessage(null);
    const result = await exportData();
    if (result === 'failed') setMessage(FAILED);
    if (result === 'unavailable') setMessage(UNAVAILABLE);
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      eyebrow="PROFILE"
      title="Your data"
    >
      <Text style={styles.heading}>Export my data</Text>
      <Text style={styles.body}>
        Save everything to one file, then share it to your email, Drive or
        another app.
      </Text>
      <SheetButton
        label="Export my data"
        variant="primary"
        disabled={exporting}
        onPress={onExport}
      >
        <View style={styles.buttonRow}>
          {exporting ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <Ionicons
              name="download-outline"
              size={16}
              color={colors.primaryForeground}
            />
          )}
          <Text style={styles.buttonText}>
            {exporting ? 'Making your file...' : 'Export my data'}
          </Text>
        </View>
      </SheetButton>
      {message !== null && <Text style={styles.error}>{message}</Text>}
      <View style={styles.warning}>
        <Ionicons name="warning-outline" size={16} color={colors.warning} />
        <Text style={styles.warningText}>
          The file is not encrypted. Anyone who has it can read it, so keep it
          somewhere private.
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 4,
    marginBottom: 12,
  },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primaryForeground,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    marginTop: 8,
  },
  warning: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.warningTint,
  },
  warningText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.warning,
  },
});
