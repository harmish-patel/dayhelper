import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/ui';

// Shown in place of the journal entry form on a day after today.
export const FUTURE_DAY_MESSAGE =
  'Journal entries can only be made for today or past dates.';

export default function FutureDayCard() {
  return (
    <View style={styles.card} testID="journal-future-card">
      <Text style={styles.text}>{FUTURE_DAY_MESSAGE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.muted,
    borderRadius: 12,
    padding: 24,
    marginBottom: 12,
    alignItems: 'center',
  },
  text: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});
