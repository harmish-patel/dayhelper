import { useFonts } from 'expo-font';
import {
  LibreBaskerville_400Regular,
  LibreBaskerville_700Bold,
} from '@expo-google-fonts/libre-baskerville';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import {
  DMMono_400Regular,
  DMMono_500Medium,
} from '@expo-google-fonts/dm-mono';

// Loads the three font families. `true` once all are ready (or failed: the app then falls back
// to system fonts rather than hanging on a blank screen).
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    LibreBaskerville_400Regular,
    LibreBaskerville_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    DMMono_400Regular,
    DMMono_500Medium,
  });
  return loaded || error != null;
}
