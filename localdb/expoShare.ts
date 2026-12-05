// The only file importing expo-sharing: the Android share sheet for a file.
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
  });
  return true;
}
