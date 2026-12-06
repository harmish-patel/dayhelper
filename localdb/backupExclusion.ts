// What iOS leaves out of the iPhone's backup (ARCHITECTURE.md section 8.5, story #102).
//
// iOS backs up everything in Documents/ (the database in `SQLite/`, `profile/`) unless a file or
// folder carries the "exclude from backup" flag, so the live database and the photo are in the
// backup by default and the files that must not be get the flag. Android has include rules instead
// (plugins/withAndroidBackup.js, #86); off iOS every function here does nothing.
//
// Excluded: the migration snapshots (`alsli-lite.pre-v<v>.db`), the pre-import copy, the temporary
// import databases, the databases start over and delete set aside, the `profile-failed-*` photo
// folders, the pending-delete record, and the preferences folder (AsyncStorage, LQ11: preferences
// are not backed up). Never flagged: `alsli-lite.db`, its journal, and `profile/`.
//
// The flag is an extended attribute, so a rename carries it: the import swap renames a temporary
// (excluded) database to the live name, and a rollback renames `pre-import` (excluded) back. Every
// rename therefore ends with `applyBackupPolicy` on the new name, and `repairBackupFlags` runs at
// each launch as the guarantee (after `finishInterruptedDelete` and `repairInterruptedSwap`, the
// launch repairs that rename files, so it sees their result).
import { reportError } from '../shared/utils/reportError';
import { backupNative, type BackupNative } from './backupNative';
import { DATABASE_FILE } from './sqlite';

// The folders under Documents/.
export const SQLITE_DIR = 'SQLite';
const PROFILE_DIR = 'profile';
const FAILED_PHOTO_PREFIX = 'profile-failed-';
const PENDING_FILES = [
  'alsli-lite.delete-pending.json',
  'alsli-lite.delete-pending.json.tmp',
];
// AsyncStorage's folder (`RCTAsyncLocalStorage_V1`) in Library/Application Support.
const PREFERENCES_PREFIX = 'RCTAsyncLocalStorage';

// The name start over gives the database it sets aside. LocalDbProvider uses this function, so the
// pattern below is tested against the real name.
export function failedDatabaseName(stamp: string): string {
  return `alsli-lite.failed-${stamp}.db`;
}

const EXCLUDED_DATABASES: RegExp[] = [
  /^alsli-lite\.pre-v\d+\.db$/,
  /^alsli-lite\.pre-import\.db$/,
  /^alsli-lite\.deleting\.db$/,
  /^alsli-lite\.failed-.+\.db$/,
  /^import-.+\.db$/,
];

type Want = 'exclude' | 'include';

// A database file's name, without a `-journal`, `-wal` or `-shm` ending.
function databaseBase(name: string): string {
  return name.replace(/-(journal|wal|shm)$/, '');
}

// What a file in `SQLite/` must be, or null for a name this module does not know.
function databaseWant(name: string): Want | null {
  const base = databaseBase(name);
  if (base === DATABASE_FILE) return 'include';
  return EXCLUDED_DATABASES.some((pattern) => pattern.test(base))
    ? 'exclude'
    : null;
}

// The path to flag (relative to Documents/) and what it must be, for a path relative to
// Documents/ (`SQLite/alsli-lite.db`, `profile/photo-x.jpg`, `profile-failed-v1-2/photo-x.jpg`).
export function wantFor(path: string): { target: string; want: Want } | null {
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  const [first] = parts;
  if (first === SQLITE_DIR && parts.length === 2) {
    const want = databaseWant(parts[1]);
    return want ? { target: path, want } : null;
  }
  if (first === PROFILE_DIR) return { target: path, want: 'include' };
  if (first.startsWith(FAILED_PHOTO_PREFIX)) {
    // The folder carries it for everything inside.
    return { target: first, want: 'exclude' };
  }
  if (parts.length === 1 && PENDING_FILES.includes(first)) {
    return { target: first, want: 'exclude' };
  }
  return null;
}

function setIfDifferent(
  native: BackupNative,
  absolute: string,
  want: Want,
): void {
  const excluded = want === 'exclude';
  if (native.isExcludedFromBackup(absolute) === excluded) return;
  native.setExcludedFromBackup(absolute, excluded);
}

// Sets or clears the flag on a file or folder under Documents/ as the policy says. Best effort: a
// failure is reported and never fails a save, an import or a launch (the launch sweep tries again).
export async function applyBackupPolicy(path: string): Promise<void> {
  const native = backupNative();
  if (!native) return;
  try {
    const decision = wantFor(path);
    if (!decision) return;
    const { documents } = native.directories();
    setIfDifferent(native, `${documents}/${decision.target}`, decision.want);
  } catch (error) {
    reportError(error, 'backup flag');
  }
}

// Convenience for one file in `SQLite/`. A companion (`-journal`, `-wal`, `-shm`) is flagged by its
// own call (moveFiles does one per file) or by the next launch's sweep; with journal_mode DELETE a
// journal exists only during a write.
export async function applyDatabasePolicy(fileName: string): Promise<void> {
  await applyBackupPolicy(`${SQLITE_DIR}/${fileName}`);
}

// Once per launch, after the launch repairs and before the database opens: puts every flag where
// the policy says, whatever happened before (a file created and killed before its flag was set, a
// flag carried by a rename, a copy restored from another phone).
export async function repairBackupFlags(): Promise<void> {
  const native = backupNative();
  if (!native) return;
  const step = (context: string, run: () => void) => {
    try {
      run();
    } catch (error) {
      reportError(error, `backup flags: ${context}`);
    }
  };
  let documents = '';
  let applicationSupport = '';
  step('folders', () => {
    ({ documents, applicationSupport } = native.directories());
  });
  if (!documents) return;

  step('databases', () => {
    for (const name of native.listDirectory(`${documents}/${SQLITE_DIR}`)) {
      const want = databaseWant(name);
      if (want) {
        setIfDifferent(native, `${documents}/${SQLITE_DIR}/${name}`, want);
      }
    }
  });

  step('photos', () => {
    const profile = `${documents}/${PROFILE_DIR}`;
    setIfDifferent(native, profile, 'include');
    for (const name of native.listDirectory(profile)) {
      setIfDifferent(native, `${profile}/${name}`, 'include');
    }
  });

  step('documents', () => {
    for (const name of native.listDirectory(documents)) {
      const decision = wantFor(name);
      if (decision && name !== PROFILE_DIR) {
        setIfDifferent(
          native,
          `${documents}/${decision.target}`,
          decision.want,
        );
      }
    }
  });

  step('preferences', () => {
    // AsyncStorage already excludes its own folder when it first sets up (RNCAsyncStorage.mm, default
    // RCTAsyncStorageExcludeFromBackup = YES), so first-session preferences are not backed up; this
    // is the belt for a build that sets the key to NO, and it needs the folder to exist.
    // AsyncStorage keeps its folder in Library/Application Support/<bundle id>/ (or directly in
    // it, depending on the React Native version): found by name, never by a guessed path.
    const flag = (path: string) => setIfDifferent(native, path, 'exclude');
    for (const name of native.listDirectory(applicationSupport)) {
      const path = `${applicationSupport}/${name}`;
      if (name.startsWith(PREFERENCES_PREFIX)) {
        flag(path);
        continue;
      }
      for (const inner of native.listDirectory(path)) {
        if (inner.startsWith(PREFERENCES_PREFIX)) flag(`${path}/${inner}`);
      }
    }
  });
}
