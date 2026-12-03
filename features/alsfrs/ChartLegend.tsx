import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../shared/ui';

export const LEGEND_FONT_SIZE = 14;

// Under the ALSFRS-R chart: a swatch and a name for each line. The weight entry is only there
// when the chart draws a weight line.
export function ChartLegend({ showWeight }: { showWeight: boolean }) {
  return (
    <View style={styles.row} testID="chart-legend">
      <View style={styles.item}>
        <View style={[styles.swatch, styles.scoreSwatch]} />
        <Text style={styles.text}>ALSFRS-R (/48)</Text>
      </View>
      {showWeight && (
        <View style={styles.item}>
          <View style={[styles.swatch, styles.weightSwatch]} />
          <Text style={styles.text}>Weight (lbs)</Text>
        </View>
      )}
    </View>
  );
}

export const SCORE_COLOR = '#2f5865';
export const WEIGHT_COLOR = '#b9770e';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 20, height: 0, borderTopWidth: 2 },
  scoreSwatch: { borderTopColor: SCORE_COLOR },
  weightSwatch: { borderTopColor: WEIGHT_COLOR, borderStyle: 'dashed' },
  text: { fontSize: LEGEND_FONT_SIZE, color: colors.mutedForeground },
});
