import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors, fonts, radii } from '../ui';

// Care routines. Routines themselves come with the care routines stories; for now the tab shows
// its title and the empty state.
export default function TasksScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Care routines</Text>
      <Text style={styles.subtitle}>
        Manage exercises and recurring schedules prescribed by your care team
      </Text>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons
            name="clipboard-outline"
            size={24}
            color={colors.mutedForeground}
          />
        </View>
        <Text style={styles.emptyTitle}>No care routines scheduled yet</Text>
        <Text style={styles.emptyBody}>
          Create recurring breathing, mobility, speech, or comfort routines to
          check off from your daily Journal.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.foreground },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: colors.mutedForeground,
    marginTop: 6,
    marginBottom: 20,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.foreground,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedForeground,
    textAlign: 'center',
    marginTop: 6,
  },
});
