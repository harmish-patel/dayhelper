import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '../../shared/ui';

// The local app's tabs that have no screen yet. Each domain story removes its tab from here when
// the tab joins App.local.tsx.
export default function ComingSoonScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Coming to this app soon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  text: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
});
