import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';

import { BottomSheet, HEADING_MAX_SCALE, colors, fonts } from '../../shared/ui';
import BrandMark from '../../shared/ui/BrandMark';
import Touchable from '../../shared/ui/Touchable';
import MedicalNotice from '../../shared/components/MedicalNotice';
import {
  INTENDED_PURPOSE_SHORT,
  SUPPORT_EMAIL,
  SUPPORT_URL,
} from '../../shared/appInfo';
import { BRAND_NAME } from '../../shared/utils/brand';
import {
  HEALTH_DATA_FAILED,
  MAIL_FAILED,
  POLICY_FAILED,
  SUPPORT_PAGE_FAILED,
  TERMS_FAILED,
  openLink,
} from './openLink';
import {
  HEALTH_DATA_NOTICE_URL,
  PRIVACY_POLICY_URL,
  TERMS_OF_USE_URL,
} from '../../shared/privacyPolicy';

// "About": the app's name and version, who to write to, and the legal links.
export default function AboutSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  // Refs, not state: read after an await and between two taps in one frame.
  const opening = useRef(false);
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);
  const version = Constants.expoConfig?.version ?? 'unknown';

  async function open(url: string, failed: string) {
    if (opening.current) return;
    opening.current = true;
    setMessage(null);
    try {
      const opened = await openLink(url);
      // A failure that comes back after the sheet was closed must not greet the next opening.
      if (!opened && visibleRef.current) setMessage(failed);
    } finally {
      opening.current = false;
    }
  }

  // An old failure message must not greet the person when the sheet is opened again.
  function close() {
    setMessage(null);
    onClose();
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      eyebrow="PROFILE"
      title="About"
    >
      <BrandMark size={56} />
      {/* Capped like a heading: at the largest text size the name broke mid-word. */}
      <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.name}>
        {BRAND_NAME}
      </Text>
      <Text style={styles.body}>{INTENDED_PURPOSE_SHORT}</Text>
      <Text style={styles.body}>Version {version}</Text>
      <MedicalNotice />
      <View style={styles.divider} />
      <Text style={styles.heading}>Support</Text>
      <Link
        icon="mail-outline"
        label={SUPPORT_EMAIL}
        a11y={`Email ${SUPPORT_EMAIL}`}
        onPress={() =>
          void open(`mailto:${SUPPORT_EMAIL}`, MAIL_FAILED(SUPPORT_EMAIL))
        }
      />
      <Link
        icon="open-outline"
        label="Support page"
        a11y="Support page"
        onPress={() => void open(SUPPORT_URL, SUPPORT_PAGE_FAILED)}
      />
      <View style={styles.divider} />
      <Text style={styles.heading}>Legal</Text>
      <Link
        icon="open-outline"
        label="Privacy policy"
        a11y="Privacy policy"
        onPress={() => void open(PRIVACY_POLICY_URL, POLICY_FAILED)}
      />
      <Link
        icon="open-outline"
        label="Terms of use"
        a11y="Terms of use"
        onPress={() => void open(TERMS_OF_USE_URL, TERMS_FAILED)}
      />
      <Link
        icon="open-outline"
        label="Health data notice"
        a11y="Health data notice"
        onPress={() => void open(HEALTH_DATA_NOTICE_URL, HEALTH_DATA_FAILED)}
      />
      {message !== null && <Text style={styles.error}>{message}</Text>}
    </BottomSheet>
  );
}

function Link({
  icon,
  label,
  a11y,
  onPress,
}: {
  icon: 'mail-outline' | 'open-outline';
  label: string;
  a11y: string;
  onPress: () => void;
}) {
  return (
    <Touchable
      style={styles.link}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={a11y}
    >
      <Ionicons name={icon} size={16} color={colors.primary} />
      <Text style={styles.linkText}>{label}</Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  name: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.foreground,
    marginTop: 8,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 4,
  },
  heading: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  linkText: {
    flexShrink: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.primary,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: 16,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    marginTop: 8,
  },
});
