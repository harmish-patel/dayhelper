import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';

import {
  EMPTY_DOB,
  isComplete,
  partsFromDate,
  partsFromIso,
  readDob,
  type DobParts,
} from './dateOfBirth';
import {
  EARLIEST_PICKER_DATE,
  parseDate,
  toISODateString,
} from '../../shared/utils/date';
import Touchable from '../../shared/ui/Touchable';
import { colors, fonts, labelText, radii } from '../../shared/ui';

type Props = {
  // The saved date of birth the boxes start from.
  initial: string | null;
  // The phone's current date and time (calendar limit and the "not in the future" rule).
  now: Date;
  // Called on every change: the ISO date (null while empty or wrong) and why it is wrong.
  onChange: (value: string | null, error: string | null) => void;
  // The parent's Save was pressed: show the error even while the boxes are incomplete.
  showError?: boolean;
};

// Date of birth as three boxes (Month / Day / Year) that can be typed into, plus a calendar button
// that fills them. The boxes are the one source of truth: a calendar pick only writes into them.
export default function DateOfBirthField({
  initial,
  now,
  onChange,
  showError = false,
}: Props) {
  const [parts, setParts] = useState<DobParts>(partsFromIso(initial));
  const [showPicker, setShowPicker] = useState(false);
  const today = toISODateString(now);
  const { value, error } = readDob(parts, today);
  const shownError = error && (isComplete(parts) || showError) ? error : null;

  function update(next: DobParts) {
    setParts(next);
    const read = readDob(next, today);
    onChange(read.value, read.error);
  }

  function type(key: keyof DobParts, text: string) {
    update({ ...parts, [key]: text.replace(/\D/g, '') });
  }

  function pick(picked: Date) {
    setShowPicker(false);
    update(partsFromDate(picked));
  }

  function openCalendar() {
    const typed = value ? parseDate(value) : now;
    // The calendar never opens below its own lower limit.
    const start = typed < EARLIEST_PICKER_DATE ? EARLIEST_PICKER_DATE : typed;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: start,
        mode: 'date',
        // Both limits: with only maximumDate the dialog moves a pre-1970 pick to Dec 31, 1969.
        minimumDate: EARLIEST_PICKER_DATE,
        maximumDate: now,
        onValueChange: (_event, picked) => pick(picked),
      });
    } else {
      setShowPicker(true);
    }
  }

  const hasText = parts.month !== '' || parts.day !== '' || parts.year !== '';

  return (
    <View>
      <View style={styles.row}>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>MONTH</Text>
          <TextInput
            style={[styles.input, shownError && styles.invalid]}
            value={parts.month}
            onChangeText={(t) => type('month', t)}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="MM"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Date of birth month"
          />
        </View>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>DAY</Text>
          <TextInput
            style={[styles.input, shownError && styles.invalid]}
            value={parts.day}
            onChangeText={(t) => type('day', t)}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="DD"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Date of birth day"
          />
        </View>
        <View style={[styles.box, styles.yearBox]}>
          <Text style={styles.boxLabel}>YEAR</Text>
          <TextInput
            style={[styles.input, shownError && styles.invalid]}
            value={parts.year}
            onChangeText={(t) => type('year', t)}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="YYYY"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Date of birth year"
          />
        </View>
        <Touchable
          style={styles.iconButton}
          onPress={openCalendar}
          accessibilityRole="button"
          accessibilityLabel="Open date of birth calendar"
        >
          <Ionicons
            name="calendar-outline"
            size={22}
            color={colors.mutedForeground}
          />
        </Touchable>
        {hasText && (
          <Touchable
            style={styles.iconButton}
            onPress={() => update(EMPTY_DOB)}
            accessibilityRole="button"
            accessibilityLabel="Clear date of birth"
          >
            <Ionicons
              name="close-circle-outline"
              size={22}
              color={colors.mutedForeground}
            />
          </Touchable>
        )}
      </View>
      {shownError && (
        <Text
          style={styles.error}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {shownError}
        </Text>
      )}
      {showPicker && (
        <DateTimePicker
          value={value ? parseDate(value) : now}
          mode="date"
          display="inline"
          minimumDate={EARLIEST_PICKER_DATE}
          maximumDate={now}
          onValueChange={(_event, picked) => pick(picked)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 8,
  },
  box: { flexGrow: 1, flexBasis: 64, minWidth: 64 },
  yearBox: { flexGrow: 1.5, flexBasis: 84, minWidth: 84 },
  boxLabel: { ...labelText, marginBottom: 4 },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  invalid: { borderWidth: 2, borderColor: colors.destructive },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  error: {
    marginTop: 6,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
});
