import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';

import {
  MEDICAL_NOTICE,
  MEDICAL_NOTICE_SHORT,
} from '../../features/profile/appInfo';
import { colors, fonts } from '../ui';

// What the app is and is not, in plain words. `short` is the form for a card.
export default function MedicalNotice({
  short = false,
}: {
  short?: boolean;
}): ReactElement | null {
  return (
    <Text style={styles.notice} testID="medical-notice">
      {short ? MEDICAL_NOTICE_SHORT : MEDICAL_NOTICE}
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
