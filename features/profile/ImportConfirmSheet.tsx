import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  radii,
} from '../../shared/ui';
import type { ImportCounts } from '../../localdb/importData';
import { hasMedications } from '../../shared/platformFeatures';

const thousands = (n: number) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Shown when the file holds records this platform leaves out.
const LEFT_OUT =
  'This file also holds records the Android app does not use. They will not be imported, so keep the file if you need them.';

// "Replace your data?": what the file holds (and so what will replace what is on the phone), then
// the three ways out. While it swaps the sheet shows a short wait and ignores taps.
export default function ImportConfirmSheet({
  counts,
  summary,
  replacing,
  exporting,
  onExportFirst,
  onReplace,
  onCancel,
  onDismissed,
}: {
  counts: ImportCounts | null;
  summary: string;
  replacing: boolean;
  exporting: boolean;
  onExportFirst: () => void;
  onReplace: () => void;
  onCancel: () => void;
  // Once the sheet has slid out and is gone from the screen.
  onDismissed?: () => void;
}) {
  const rows: [string, number][] = counts
    ? [
        ['Profile', counts.profiles],
        ...(hasMedications()
          ? ([
              ['Medications', counts.medications],
              ['Times ticked off', counts.doses],
            ] as [string, number][])
          : []),
        ['Appointments', counts.appointments],
        ['Tasks', counts.careRoutines],
        ['Tasks ticked off', counts.sessions],
        ['Journal entries', counts.reflections],
      ]
    : [];

  return (
    <BottomSheet
      visible={counts !== null}
      onDismissed={onDismissed}
      onClose={replacing ? () => undefined : onCancel}
      eyebrow="IMPORT"
      title={replacing ? 'Replacing your data' : 'Replace your data?'}
    >
      {replacing ? (
        <View style={styles.waiting}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.body}>
            Checking each record, then swapping it in. Keep the app open. If
            anything goes wrong, your current data stays as it is.
          </Text>
        </View>
      ) : (
        <>
          <Text style={styles.label}>THIS FILE HOLDS</Text>
          <View style={styles.table} accessibilityLabel={summary}>
            {rows.map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={styles.rowValue}>{thousands(value)}</Text>
              </View>
            ))}
          </View>
          {counts?.medicationsLeftOut ? (
            <Text style={styles.body}>{LEFT_OUT}</Text>
          ) : null}
          {counts && !counts.hasPhoto ? (
            <Text style={styles.body}>This file has no profile photo.</Text>
          ) : null}
          <Text style={styles.body}>
            Everything now on this phone will be replaced by this file. Nothing
            is merged.
          </Text>
          <SheetButton
            label="Export my current data first"
            disabled={exporting}
            onPress={onExportFirst}
          >
            <View style={styles.buttonRow}>
              <Ionicons
                name="download-outline"
                size={16}
                color={colors.primary}
              />
              <Text style={styles.secondaryText}>
                {exporting
                  ? 'Making your file...'
                  : 'Export my current data first'}
              </Text>
            </View>
          </SheetButton>
          <Pressable
            accessibilityRole="button"
            onPress={onReplace}
            style={styles.replace}
          >
            <Text style={styles.replaceText}>
              Replace everything on this phone
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={styles.cancel}
          >
            <Text style={styles.secondaryText}>Cancel</Text>
          </Pressable>
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: fonts.mono,
    fontSize: 14,
    letterSpacing: 1,
    color: colors.mutedForeground,
    marginBottom: 8,
  },
  table: {
    backgroundColor: colors.muted,
    borderRadius: radii.lg,
    padding: 12,
    gap: 8,
  },
  // Wraps, so at large text a count drops under its label instead of running off the table.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  rowLabel: {
    flexShrink: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  rowValue: { fontFamily: fonts.mono, fontSize: 14, color: colors.foreground },
  body: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginVertical: 12,
  },
  waiting: { gap: 12 },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primary,
  },
  replace: {
    marginTop: 8,
    minHeight: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.destructive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replaceText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primaryForeground,
  },
  cancel: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
