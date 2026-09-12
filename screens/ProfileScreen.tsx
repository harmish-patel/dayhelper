import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useSession } from '../context/SessionContext';

export default function ProfileScreen() {
  const { user, logout } = useSession();

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Profile — coming in Stage 5</Text>
      <Text style={styles.username}>Logged in as {user?.username}</Text>
      <TouchableOpacity style={styles.button} onPress={() => logout()}>
        <Text style={styles.buttonText}>Log out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  text: { fontSize: 16, color: '#888' },
  username: { fontSize: 14, color: '#666' },
  button: {
    backgroundColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  buttonText: { color: '#fff', fontWeight: '600' },
});
