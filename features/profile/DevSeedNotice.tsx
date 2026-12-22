import { useEffect } from 'react';
import { Alert } from 'react-native';

import type { DevSeedNotice as Notice } from './hooks/useDevSeedLink.local';

const TEXT = {
  refused: 'Sample data can only be loaded into an empty app.',
  failed: "Couldn't load the sample data. Nothing was changed.",
};

// The dev seed link's answer when it did not load: a plain alert with an OK button. Renders
// nothing itself.
export default function DevSeedNotice({
  notice,
  onDismiss,
}: {
  notice: Notice;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    Alert.alert('Sample data', TEXT[notice], [
      { text: 'OK', onPress: onDismiss },
    ]);
  }, [notice, onDismiss]);
  return null;
}
