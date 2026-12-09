import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Touchable from '../../shared/ui/Touchable';
import {
  AvatarBadge,
  colors,
  fonts,
  largeTextStyles,
  radii,
  useLargeText,
} from '../../shared/ui';
import { usePhotoSupported } from './hooks/usePhotoSupported';
import { usePickPhoto } from './hooks/usePickPhoto';

type Props = {
  initials: string;
  // The photo shown now: the saved one, or the one just picked (a cached file:// URI).
  uri: string | null;
  // A picture picked in this session and not yet saved, so a newer pick or "Remove photo"
  // can delete its cached file.
  pickedUri: string | null;
  onPicked: (uri: string) => void;
  onRemove: () => void;
};

// "Profile photo": the round badge and Choose / Take / Remove photo. Drawn only where the app can
// keep a photo (the local app); the connected app shows nothing here. A denied permission or a
// failed pick shows a plain message and keeps what was there.
export default function PhotoSection({
  initials,
  uri,
  pickedUri,
  onPicked,
  onRemove,
}: Props) {
  const supported = usePhotoSupported();
  // At large text the three buttons go one under the other, each at the full width (issue #138).
  const largeText = useLargeText();
  const { pick, discard, picking } = usePickPhoto();
  const [message, setMessage] = useState<string | null>(null);
  // False once the sheet is gone: a pick that finishes then has nobody to take it.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!supported) return null;

  async function choose(source: 'library' | 'camera') {
    setMessage(null);
    const result = await pick(source);
    if (result.status === 'picked') {
      if (!mounted.current) {
        await discard(result.uri);
        return;
      }
      await discard(pickedUri);
      onPicked(result.uri);
    } else if (result.status === 'denied' || result.status === 'failed') {
      setMessage(result.message);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <AvatarBadge
          initials={initials}
          uri={uri}
          style={styles.badge}
          textStyle={styles.badgeText}
          testID="photo-badge"
        />
        <View style={styles.text}>
          <Text style={styles.title}>Profile photo</Text>
          <Text style={styles.hint}>
            Shown in the header and on your profile. Nothing you enter is sent
            anywhere.
          </Text>
        </View>
      </View>
      <View style={[styles.buttons, largeText && largeTextStyles.column]}>
        <Touchable
          style={[styles.button, largeText && largeTextStyles.item]}
          onPress={() => void choose('library')}
          disabled={picking}
          accessibilityRole="button"
          accessibilityLabel="Choose photo"
        >
          <Ionicons name="image-outline" size={16} color={colors.primary} />
          <Text style={[styles.buttonText, largeText && largeTextStyles.label]}>
            Choose photo
          </Text>
        </Touchable>
        <Touchable
          style={[styles.button, largeText && largeTextStyles.item]}
          onPress={() => void choose('camera')}
          disabled={picking}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
        >
          <Ionicons name="camera-outline" size={16} color={colors.primary} />
          <Text style={[styles.buttonText, largeText && largeTextStyles.label]}>
            Take photo
          </Text>
        </Touchable>
        {uri !== null && (
          <Touchable
            style={[styles.button, largeText && largeTextStyles.item]}
            onPress={async () => {
              setMessage(null);
              await discard(pickedUri);
              onRemove();
            }}
            disabled={picking}
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
          >
            <Ionicons name="trash-outline" size={16} color={colors.primary} />
            <Text
              style={[styles.buttonText, largeText && largeTextStyles.label]}
            >
              Remove photo
            </Text>
          </Touchable>
        )}
      </View>
      {message && (
        <Text
          style={styles.message}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
  },
  badgeText: {
    color: colors.primaryForeground,
    fontFamily: fonts.sansSemiBold,
    fontSize: 18,
  },
  text: { flex: 1 },
  title: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  hint: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  buttonText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.primary,
  },
  message: {
    marginTop: 10,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
});
