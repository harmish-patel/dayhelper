import { StyleSheet, Text, TextInput, View } from 'react-native';

export default function JournalScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.heading}>How was today?</Text>

        <Text style={styles.label}>OVERALL FEELING</Text>
        <View style={styles.feelingRow}>
          <View style={styles.feelingButton}>
            <Text style={styles.feelingText}>Good</Text>
          </View>
          <View style={styles.feelingButton}>
            <Text style={styles.feelingText}>Moderate</Text>
          </View>
          <View style={styles.feelingButton}>
            <Text style={styles.feelingText}>Difficult</Text>
          </View>
        </View>

        <TextInput
          style={styles.notesInput}
          multiline
          placeholder="How did your body feel? Any notable symptoms, wins, or observations..."
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f2ede4',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
  },
  heading: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  feelingRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  feelingButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  feelingText: {
    fontSize: 14,
    fontWeight: '500',
  },
  notesInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 14,
  },
});
