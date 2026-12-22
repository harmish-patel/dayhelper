import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';

import { MEDICAL_NOTICE } from '../appInfo';
import { colors, fonts } from '../ui';

// What the app is and is not, in plain words.
export default function MedicalNotice(): ReactElement | null {
  return (
    <Text style={styles.notice} testID="medical-notice">
      {MEDICAL_NOTICE}
    </Text>
  );
}

const styles = StyleSheet.create({
  notice: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 12,
    marginBottom: 4,
  },
});
