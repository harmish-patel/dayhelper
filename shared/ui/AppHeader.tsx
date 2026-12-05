import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from './theme';

type Props = {
  // Initials shown in the badge; the badge is display only.
  initials: string;
  // Absent in the local app (no account): then no sign-out icon is drawn.
  onSignOut?: () => void;
};

// The header every tab shares: heart and "ALSLI" on the left, sign-out icon and initials badge
// on the right.
export default function AppHeader({ initials, onSignOut }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={styles.brand}>
          <Ionicons name="heart-outline" size={24} color={colors.primary} />
          <Text style={styles.brandText}>ALSLI</Text>
        </View>
        <View style={styles.actions}>
          {onSignOut && (
            <Pressable
              onPress={onSignOut}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              style={styles.signOut}
            >
              <Ionicons
                name="log-out-outline"
                size={24}
                color={colors.mutedForeground}
              />
            </Pressable>
          )}
          <View style={styles.badge} testID="header-initials-badge">
            <Text style={styles.badgeText}>{initials}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  signOut: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: {
    height: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.foreground,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.primaryForeground,
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
  },
});
