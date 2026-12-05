import { ScrollView, StyleSheet, Text, View } from 'react-native';

import ErrorView from '../../shared/components/ErrorView';
import LoadingView from '../../shared/components/LoadingView';
import { colors, fonts } from '../../shared/ui';
import { usePatientGate } from './hooks/usePatientGate.local';
import { getInitials } from './initials';

// Temporary Profile tab for the local app: the profile card with the name. "Local: Profile"
// replaces it with the shared ProfileScreen over a paired useProfile, and deletes this file.
export default function LocalProfileTab() {
  const { data, loading, error, refetch } = usePatientGate();
  if (error) return <ErrorView onRetry={() => void refetch()} />;
  if (loading || !data) return <LoadingView />;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.identityRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitials}>{getInitials(data.name)}</Text>
          </View>
          <Text style={styles.name} numberOfLines={2} ellipsizeMode="tail">
            {data.name}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2f5865',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#fff',
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
  },
  name: { flex: 1, fontFamily: fonts.serif, fontSize: 20 },
});
