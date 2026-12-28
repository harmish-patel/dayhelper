// What differs between the iPhone and Android apps, decided here and nowhere else
// (docs/DECISIONS.md). Functions, read when something draws or runs, not when a file is imported.
import { Platform } from 'react-native';

// The one setting for whether the Android app has medications: the Meds tab, every text about
// medications, and keeping them from an imported file. The iPhone app always has them.
const ANDROID_HAS_MEDICATIONS = false;

export function hasMedications(): boolean {
  return Platform.OS !== 'android' || ANDROID_HAS_MEDICATIONS;
}

// The name shown for the task category stored (and exported) as HEALTH.
export function healthCategoryLabel(): string {
  return Platform.OS === 'android' ? 'Self-care' : 'Health';
}
