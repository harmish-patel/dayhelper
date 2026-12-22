import { useState, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Touchable from '../../shared/ui/Touchable';
import { colors, fonts } from '../../shared/ui';
import YourDataSheet from './YourDataSheet.local';

// The row at the end of the Profile tab that opens the "Your data" sheet.
export default function YourDataRow(): ReactElement | null {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Touchable
        style={styles.card}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Your data"
      >
        <View style={styles.icon}>
          <Ionicons name="folder-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>Your data</Text>
          <Text style={styles.sub}>
            Export, import or delete what&apos;s on this phone
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.mutedForeground}
        />
      </Touchable>
      <YourDataSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    minHeight: 44,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
    color: colors.foreground,
  },
  sub: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
  },
});
