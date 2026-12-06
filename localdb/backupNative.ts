// The iOS backup-exclusion flag: the local Expo module modules/backup-exclusion behind a small
// interface. The only file importing the module; Jest maps it to testing/fakeBackupNative.ts
// (jest.local.config.js). `native` is null off iOS (Android keeps what it backs up through the
// include rules of #86, plugins/withAndroidBackup.js).
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface BackupNative {
  // Sets or clears the flag on a file or folder (a flag on a folder covers its contents). False
  // when the path does not exist.
  setExcludedFromBackup(path: string, excluded: boolean): boolean;
  isExcludedFromBackup(path: string): boolean;
  // The names directly inside a folder (none when it does not exist).
  listDirectory(path: string): string[];
  // The two folders iOS backs up, as plain paths without a trailing slash.
  directories(): { documents: string; applicationSupport: string };
}

// Optional: a dev client built before the module existed has no BackupExclusion, and then the flag
// is skipped (null) instead of the whole database layer failing to load.
const native: BackupNative | null =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<BackupNative>('BackupExclusion')
    : null;

// A function, so the fake can switch the platform in a test.
export function backupNative(): BackupNative | null {
  return native;
}
