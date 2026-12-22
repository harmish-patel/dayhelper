import { StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';

import { useAlsfrsLog } from './hooks/useAlsfrsLog';
import { colors, fonts, useLargeText } from '../../shared/ui';
import { formatDate } from '../../shared/utils/date';

export type LogEntry = {
  id: string;
  assessmentDate: string;
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  total: number;
  visitLabel: string;
  notes?: string | null;
};

type Props<T extends LogEntry> = {
  // Oldest first, as the data layer returns them.
  assessments: T[];
  onEdit: (entry: T) => void;
};

// "Post-visit ALSFRS-R log" under the domain bars: three entries newest first, the whole list on
// request, and a pencil on each entry to open it for correction.
export default function AlsfrsLog<T extends LogEntry>({
  assessments,
  onEdit,
}: Props<T>) {
  const { entries, count, canExpand, expanded, toggle } =
    useAlsfrsLog(assessments);
  // At large text each entry's score and pencil go under its text, and the visit label wraps
  // instead of ending in "…".
  const largeText = useLargeText();

  return (
    <View style={styles.wrap}>
      <View style={[styles.headerRow, styles.wrapRow]}>
        <Text style={styles.title}>{`POST-VISIT ALSFRS-R LOG (${count})`}</Text>
        {canExpand && (
          <Touchable
            onPress={toggle}
            accessibilityRole="button"
            style={styles.toggle}
          >
            <Text style={styles.toggleText}>
              {expanded ? 'Show recent' : `View all ${count}`}
            </Text>
          </Touchable>
        )}
      </View>

      {entries.map((entry, index) => {
        const isCurrent = index === 0;
        const date = formatDate(entry.assessmentDate, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        return (
          <View
            key={entry.id}
            style={[
              styles.entry,
              isCurrent && styles.entryCurrent,
              largeText && styles.entryStacked,
            ]}
          >
            <View
              style={largeText ? styles.entryTextStacked : styles.entryText}
            >
              <View style={[styles.dateRow, styles.wrapRow]}>
                <Text style={styles.date}>{date}</Text>
                {isCurrent && (
                  <View style={styles.currentTag}>
                    <Text style={styles.currentTagText}>CURRENT</Text>
                  </View>
                )}
              </View>
              <Text
                style={styles.visit}
                numberOfLines={largeText ? undefined : 1}
                ellipsizeMode="tail"
              >
                {entry.visitLabel}
              </Text>
              <Text style={styles.domains}>
                {`Bulbar ${entry.bulbar} · Fine ${entry.fineMotor} · Gross ${entry.grossMotor} · Resp ${entry.respiratory}`}
              </Text>
              {!!entry.notes && <Text style={styles.note}>{entry.notes}</Text>}
            </View>
            <View style={styles.entryRight}>
              <Text style={styles.total}>
                {entry.total}
                <Text style={styles.totalMax}>/48</Text>
              </Text>
              <Touchable
                onPress={() => onEdit(entry)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ALSFRS-R entry from ${date}`}
                style={styles.pencil}
              >
                <Ionicons
                  name="pencil-outline"
                  size={16}
                  color={colors.mutedForeground}
                />
              </Touchable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flexShrink: 1,
    fontFamily: fonts.mono,
    fontSize: 14,
    letterSpacing: 0.5,
    color: colors.mutedForeground,
  },
  toggle: { minHeight: 44, justifyContent: 'center' },
  toggleText: { fontFamily: fonts.mono, fontSize: 14, color: colors.primary },
  entry: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  entryCurrent: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  entryText: { flex: 1, gap: 4 },
  entryStacked: { flexDirection: 'column', gap: 4 },
  entryTextStacked: { gap: 4 },
  wrapRow: { flexWrap: 'wrap' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { fontFamily: fonts.mono, fontSize: 14, fontWeight: '600' },
  currentTag: {
    backgroundColor: colors.primaryTint,
    borderRadius: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  currentTagText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    letterSpacing: 0.5,
    color: colors.primary,
  },
  visit: { fontSize: 14, color: colors.mutedForeground },
  domains: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  note: { fontSize: 14, lineHeight: 18 },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  total: { fontFamily: fonts.mono, fontSize: 14, fontWeight: '600' },
  totalMax: { fontSize: 14, color: colors.mutedForeground },
  pencil: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
