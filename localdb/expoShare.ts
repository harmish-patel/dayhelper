// The only file importing expo-sharing: the system share sheet for a file (Android's chooser, iOS's activity sheet).
import * as Sharing from 'expo-sharing';

export async function shareFile(
  uri: string,
  _name: string,
  title: string,
): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: title,
    // iOS only: tells the sheet and Files the file is JSON. The name shown comes from the URI.
    UTI: 'public.json',
  });
  // Resolves when the sheet closes, saved or dismissed, so a cancel is not an error.
  return true;
}
