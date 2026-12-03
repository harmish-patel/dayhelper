import { StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';

import { colors, fonts } from '../../shared/ui';

type Props = {
  onUpdateMedications: () => void;
  onUpdateRoutines: () => void;
  onUpdateAlsfrs: () => void;
};

// "Care plan follow-up: Update medications · Update routines · Update ALSFRS-R", shown under a
// visit's saved summary (whatever its outcome) in the Journal and on the Appointments Past list.
export default function CarePlanFollowUp({
  onUpdateMedications,
  onUpdateRoutines,
  onUpdateAlsfrs,
}: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>Care plan follow-up:</Text>
      <Link label="Update medications" onPress={onUpdateMedications} />
      <Text style={styles.label}>·</Text>
      <Link label="Update routines" onPress={onUpdateRoutines} />
      <Text style={styles.label}>·</Text>
      <Link label="Update ALSFRS-R" onPress={onUpdateAlsfrs} />
    </View>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Touchable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.link}>{label}</Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  link: { fontFamily: fonts.mono, fontSize: 14, color: colors.primary },
});
