import { useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

type Props = {
  initials: string;
  // The photo's file:// URI. When set (and it loads) the picture shows in place of the initials.
  uri?: string | null;
  // The round container: size, radius and background (the badge's own look).
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
};

// The round profile badge every screen shares: the photo when there is one, the initials
// otherwise (also when the picture file cannot be read).
export default function AvatarBadge({
  initials,
  uri,
  style,
  textStyle,
  testID,
}: Props) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  // Keyed by uri: a new picture is tried again even after another one failed.
  const showImage = !!uri && failedUri !== uri;

  return (
    <View style={[style, styles.clip]} testID={testID}>
      {showImage ? (
        <Image
          source={{ uri }}
          style={styles.image}
          accessibilityLabel="Profile photo"
          onError={() => setFailedUri(uri ?? null)}
        />
      ) : (
        // Initials sit in a fixed-size circle, so they stop growing at 1.3x instead of being clipped.
        <Text maxFontSizeMultiplier={1.3} style={textStyle}>
          {initials}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
});
