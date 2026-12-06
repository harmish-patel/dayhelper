// Issue #102: what iOS leaves out of the iPhone's backup. The native flag is the in-memory fake of
// testing/fakeBackupNative.ts, which, like an extended attribute, keeps the flag on a renamed file.
import {
  applyBackupPolicy,
  applyDatabasePolicy,
  failedDatabaseName,
  repairBackupFlags,
} from './backupExclusion';
import { backupNative } from './backupNative';
import { DATABASE_FILE } from './sqlite';
import {
  APP_SUPPORT,
  DOCUMENTS,
  allFlagged,
  flagCalls,
  isFlagged,
  putPath,
  renamePath,
  resetFakeBackup,
  setFakePlatformIos,
} from './testing/fakeBackupNative';

jest.mock('../shared/utils/reportError', () => ({ reportError: jest.fn() }));

const SQLITE = `${DOCUMENTS}/SQLite`;
const live = `${SQLITE}/${DATABASE_FILE}`;

beforeEach(resetFakeBackup);

describe('files iOS leaves out of the backup', () => {
  it('criterion 2: a migration snapshot, the pre-import copy, an import temporary, a start-over file and a delete marker are flagged', async () => {
    const names = [
      'alsli-lite.pre-v1.db',
      'alsli-lite.pre-v12.db',
      'alsli-lite.pre-import.db',
      'import-1764900000000-3fa9c1d2.db',
      failedDatabaseName('v1-1764900000000'),
      'alsli-lite.deleting.db',
    ];
    for (const name of names) putPath(`${SQLITE}/${name}`);

    for (const name of names) await applyDatabasePolicy(name);

    expect(allFlagged()).toEqual(names.map((n) => `${SQLITE}/${n}`).sort());
  });

  it('criterion 2: start over flags the set-aside photo folder and the pending-delete record', async () => {
    putPath(`${DOCUMENTS}/profile-failed-v1-5/photo-a.jpg`);
    putPath(`${DOCUMENTS}/alsli-lite.delete-pending.json`);
    putPath(`${DOCUMENTS}/alsli-lite.delete-pending.json.tmp`);

    await applyBackupPolicy('profile-failed-v1-5/photo-a.jpg');
    await applyBackupPolicy('alsli-lite.delete-pending.json');
    await applyBackupPolicy('alsli-lite.delete-pending.json.tmp');

    expect(allFlagged()).toEqual([
      `${DOCUMENTS}/alsli-lite.delete-pending.json`,
      `${DOCUMENTS}/alsli-lite.delete-pending.json.tmp`,
      `${DOCUMENTS}/profile-failed-v1-5`,
    ]);
  });

  it('criterion 1: the live database, its journal and the photos are never flagged', async () => {
    putPath(live);
    putPath(`${live}-journal`);
    putPath(`${DOCUMENTS}/profile/photo-a.jpg`);

    await applyDatabasePolicy(DATABASE_FILE);
    await applyDatabasePolicy(`${DATABASE_FILE}-journal`);
    await applyBackupPolicy('profile/photo-a.jpg');

    expect(allFlagged()).toEqual([]);
    expect(flagCalls().every((call) => !call.startsWith('exclude'))).toBe(true);
  });

  it('criterion 1: after an import swap the live database is not flagged (the temporary database was)', async () => {
    const temp = 'import-1764900000000-3fa9c1d2.db';
    putPath(live);
    putPath(`${SQLITE}/${temp}`);
    await applyDatabasePolicy(temp);
    expect(isFlagged(`${SQLITE}/${temp}`)).toBe(true);

    // The swap (importData.ts swapImport): live -> pre-import, temporary -> live.
    renamePath(live, `${SQLITE}/alsli-lite.pre-import.db`);
    await applyDatabasePolicy('alsli-lite.pre-import.db');
    renamePath(`${SQLITE}/${temp}`, live);
    expect(isFlagged(live)).toBe(true); // the flag travelled with the rename
    await applyDatabasePolicy(DATABASE_FILE);

    expect(isFlagged(live)).toBe(false);
    expect(isFlagged(`${SQLITE}/alsli-lite.pre-import.db`)).toBe(true);
  });

  it('criterion 1: after a failed import rolls back, the old database is not flagged', async () => {
    putPath(`${SQLITE}/alsli-lite.pre-import.db`);
    await applyDatabasePolicy('alsli-lite.pre-import.db');

    // The rollback renames the copy back to the live name.
    renamePath(`${SQLITE}/alsli-lite.pre-import.db`, live);
    expect(isFlagged(live)).toBe(true);
    await applyDatabasePolicy(DATABASE_FILE);

    expect(isFlagged(live)).toBe(false);
  });

  it('off iOS nothing is flagged and nothing is called', async () => {
    setFakePlatformIos(false);
    putPath(`${SQLITE}/alsli-lite.pre-v1.db`);

    await applyDatabasePolicy('alsli-lite.pre-v1.db');
    await repairBackupFlags();

    expect(flagCalls()).toEqual([]);
  });
});

describe('the launch sweep', () => {
  it('criterion 2: flags every snapshot, import and failed file it finds and leaves the live database and photos alone', async () => {
    putPath(live);
    putPath(`${SQLITE}/alsli-lite.pre-v1.db`);
    putPath(`${SQLITE}/alsli-lite.pre-import.db`);
    putPath(`${SQLITE}/import-1-abcd1234.db`);
    putPath(`${SQLITE}/${failedDatabaseName('v1-99')}`);
    putPath(`${DOCUMENTS}/profile/photo-a.jpg`);
    putPath(`${DOCUMENTS}/profile-failed-v1-99/photo-b.jpg`);
    putPath(`${DOCUMENTS}/alsli-lite.delete-pending.json`);

    await repairBackupFlags();

    expect(allFlagged()).toEqual(
      [
        `${SQLITE}/alsli-lite.pre-v1.db`,
        `${SQLITE}/alsli-lite.pre-import.db`,
        `${SQLITE}/import-1-abcd1234.db`,
        `${SQLITE}/${failedDatabaseName('v1-99')}`,
        `${DOCUMENTS}/profile-failed-v1-99`,
        `${DOCUMENTS}/alsli-lite.delete-pending.json`,
      ].sort(),
    );
  });

  it('criterion 1: clears a flag wrongly set on the database, its journal, profile/ and a photo', async () => {
    putPath(live);
    putPath(`${live}-journal`);
    putPath(`${DOCUMENTS}/profile/photo-a.jpg`);
    // A restored or moved file that arrived flagged.
    for (const path of [
      live,
      `${live}-journal`,
      `${DOCUMENTS}/profile`,
      `${DOCUMENTS}/profile/photo-a.jpg`,
    ]) {
      backupNative()?.setExcludedFromBackup(path, true);
    }
    expect(allFlagged()).toHaveLength(4);

    await repairBackupFlags();

    expect(allFlagged()).toEqual([]);
  });

  it('criterion 1: after a launch repair renamed the pre-import copy to the live name, the sweep clears its flag', async () => {
    // repairInterruptedSwap (importData.ts) renames pre-import -> live; the sweep runs after it.
    putPath(`${SQLITE}/alsli-lite.pre-import.db`);
    await applyDatabasePolicy('alsli-lite.pre-import.db');
    renamePath(`${SQLITE}/alsli-lite.pre-import.db`, live);
    expect(isFlagged(live)).toBe(true);

    await repairBackupFlags();

    expect(isFlagged(live)).toBe(false);
  });

  it('does not fail when the folders do not exist (first launch)', async () => {
    await expect(repairBackupFlags()).resolves.toBeUndefined();
    expect(allFlagged()).toEqual([]);
  });

  it('the sweep flags the preferences folder, inside the bundle folder or directly in Application Support', async () => {
    putPath(
      `${APP_SUPPORT}/com.harmishpatel.alsally.dev/RCTAsyncLocalStorage_V1/manifest.json`,
    );
    putPath(`${APP_SUPPORT}/com.harmishpatel.alsally.dev/other.txt`);
    putPath(`${APP_SUPPORT}/RCTAsyncLocalStorage_V1/manifest.json`);

    await repairBackupFlags();

    expect(allFlagged()).toEqual([
      `${APP_SUPPORT}/RCTAsyncLocalStorage_V1`,
      `${APP_SUPPORT}/com.harmishpatel.alsally.dev/RCTAsyncLocalStorage_V1`,
    ]);
  });
});
