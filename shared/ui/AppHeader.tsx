import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BRAND_NAME } from '../utils/brand';
import AvatarBadge from './AvatarBadge';
import { colors, fonts } from './theme';
import useLargeText from './useLargeText';

type Props = {
  // Initials shown in the badge.
  initials: string;
  // The profile photo's URI (the local app); the badge shows it in place of the initials.
  avatarUrl?: string | null;
  // Absent in the local app (no account): then no sign-out icon is drawn.
  onSignOut?: () => void;
  // Makes the badge a button (a shortcut to the Profile tab). Absent: the badge is display only.
  onOpenProfile?: () => void;
  // The person's name, added to the button's label once known.
  personName?: string | null;
  // After a link jumped here from another tab: that tab's name (the full screen name, as the screen
  // titles it); draws "‹ <name>" in the header row, left of the brand.
  backLabel?: string | null;
  onBack?: () => void;
};

// The header every tab shares: heart and the brand name on the left, sign-out icon and initials badge
// on the right.
export default function AppHeader({
  initials,
  avatarUrl,
  onSignOut,
  onOpenProfile,
  personName,
  backLabel,
  onBack,
}: Props) {
  const insets = useSafeAreaInsets();
  const largeText = useLargeText();
  const badge = (
    <AvatarBadge
      initials={initials}
      uri={avatarUrl}
      style={styles.badge}
      textStyle={styles.badgeText}
      testID="header-initials-badge"
    />
  );
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={[styles.left, largeText && styles.leftStacked]}>
          {backLabel && onBack && (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={`Back to ${backLabel}`}
              style={styles.back}
              testID="header-back-button"
            >
              <Text style={styles.backText}>{`‹ ${backLabel}`}</Text>
            </Pressable>
          )}
          <View style={styles.brand}>
            <Ionicons name="heart-outline" size={24} color={colors.primary} />
            <Text maxFontSizeMultiplier={1.5} style={styles.brandText}>
              {BRAND_NAME}
            </Text>
          </View>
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
          {onOpenProfile ? (
            <Pressable
              onPress={onOpenProfile}
              accessibilityRole="button"
              accessibilityLabel={
                personName ? `Open profile, ${personName}` : 'Open profile'
              }
              style={styles.avatarButton}
              testID="header-avatar-button"
            >
              {badge}
            </Pressable>
          ) : (
            badge
          )}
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
  left: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  // At large text the back link sits on its own line above the brand, so neither squeezes the other.
  leftStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 0,
  },
  back: {
    minHeight: 44,
    minWidth: 44,
    flexShrink: 1,
    justifyContent: 'center',
  },
  backText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 16,
    color: colors.primary,
  },
  avatarButton: {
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
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The longer connected name may wrap at large text rather than push the avatar off the bar.
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  brandText: {
    flexShrink: 1,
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
