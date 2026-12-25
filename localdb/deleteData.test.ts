import {
  DELETING_FILE,
  PENDING_FILE,
  deleteAllData,
  finishInterruptedDelete,
  type DeleteDeps,
  type DeleteOutcome,
  type PendingRecord,
} from './deleteData';
import * as databases from './testing/nodeSqlite';
import { openDatabase, setTestModified } from './testing/nodeSqlite';
import { dumpDatabase } from './dump';
import { exportFiles } from './expoFiles';
import * as appDatabases from './expoSqlite';
import { buildExport, serializeExport } from './exportData';
import {
  PRE_IMPORT_FILE,
  prepareImport,
  repairInterruptedSwap,
  swapImport,
} from './importData';
import { devSeedDummy } from './importTestHelpers';
import { CACHE_EXPORT as CACHE_EXPORT_NAME } from './deleteData';
import { migrate } from './migrate';
import { createPatientProfile, getPatient } from './profile';
import { DATABASE_FILE, type LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import {
  deleteCache,
  pendingRecord,
  photoFiles,
  allFilePaths,
  cacheExportNames,
  hasTempPending,
  putCacheExport,
  putCachedFile,
  cachedFileUris,
  importFiles,
  PICKER_CACHE,
  putFile,
  putPendingRecordText,
  putProfileFile,
  putTempPendingText,
  pendingRecordText,
} from './testing/nodeFiles';

// Delete all my data's data layer, on Node databases and an in-memory folder. A failure
// is injected at a named step ("deleteDatabase:dayhelper.db", "removeProfile", ...); the "next
// launch" is finishInterruptedDelete, repairInterruptedSwap, then opening the file.

const SNAPSHOT = 'dayhelper.pre-v1.db';
const FAILED_DB = 'dayhelper.failed-v1-100.db';
const IMPORT_TEMP = 'import-100-abcd.db';
const FAILED_PHOTOS = 'profile-failed-v1-100/photo-old.jpg';
const CACHE_EXPORT = 'dayhelper-2026-12-04.json';

afterAll(restoreLocalClock);

type Fail = (step: string) => boolean;

// The real (Node) files behind the deps, each call checked against `fail` first.
function makeDeps(
  fail: Fail = () => false,
  extra: Partial<DeleteDeps> = {},
): DeleteDeps {
  const guard =
    <A extends unknown[], R>(step: string, fn: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const name = typeof args[0] === 'string' ? `:${args[0]}` : '';
      if (fail(`${step}${name}`)) throw new Error(`${step}${name} failed`);
      return fn(...args);
    };
  return {
    databases: {
      renameDatabase: guard('rename', databases.renameDatabase),
      deleteDatabase: guard('deleteDatabase', databases.deleteDatabase),
      databaseExists: databases.databaseExists,
      listDatabases: guard('listDatabases', databases.listDatabases),
      modifiedMs: databases.modifiedMs,
    },
    photos: {
      removeProfile: guard('removeProfile', photoFiles.removeProfile),
      listFailedDirs: guard('listFailedDirs', photoFiles.listFailedDirs),
      removeFailedDir: guard('removeFailedDir', photoFiles.removeFailedDir),
    },
    cache: {
      list: guard('cache.list', deleteCache.list),
      remove: guard('cache.remove', deleteCache.remove),
      modifiedMs: deleteCache.modifiedMs,
      removePickerCache: guard('pickerCache', deleteCache.removePickerCache),
    },
    pendingRecord: {
      read: pendingRecord.read,
      write: guard('writeRecord', pendingRecord.write),
      remove: guard('removeRecord', pendingRecord.remove),
      discardTemp: pendingRecord.discardTemp,
    },
    now: () => Date.now(),
    closeLive: async () => {},
    ...extra,
  };
}

// A phone with the demo data and a copy of every kind of old file the delete must remove.
async function oldPhone(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await devSeedDummy(db);
  putProfileFile('photo-aaaa.jpg');
  await db.run("UPDATE profile SET photo_file = 'photo-aaaa.jpg'");
  await db.snapshot(SNAPSHOT);
  for (const name of [FAILED_DB, IMPORT_TEMP, PRE_IMPORT_FILE]) {
    await (await openDatabase(name)).exec('CREATE TABLE old (x)');
  }
  putFile(FAILED_PHOTOS);
  putCacheExport(CACHE_EXPORT);
  return db;
}

// What the next launch finds: the launch repairs run, the file opens.
async function launch(fail: Fail = () => false) {
  await finishInterruptedDelete(makeDeps(fail));
  await repairInterruptedSwap(databases);
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

const countRows = async (db: LocalDb, table: string) =>
  (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;

async function fingerprint(db: LocalDb) {
  return {
    patient: (await getPatient(db))?.name ?? null,
    medications: await countRows(db, 'medications'),
    doses: await countRows(db, 'medication_doses'),
    reflections: await countRows(db, 'journal_entries'),
  };
}

const EMPTY = { patient: null, medications: 0, doses: 0, reflections: 0 };

async function noOldFilesLeft() {
  expect((await databases.listDatabases()).sort()).toEqual([DATABASE_FILE]);
  expect(allFilePaths()).toEqual([]);
  expect(cacheExportNames()).toEqual([]);
  expect(pendingRecordText()).toBeUndefined();
}

describe('export, delete everything, import (issues #12 and #36)', () => {
  it('criterion 3: after exporting the demo data and deleting everything, importing the file brings back every record, the profile and its photo (also criterion 4 of #12)', async () => {
    resetLocalDataForTests();
    let live = await openDatabase(DATABASE_FILE);
    await migrate(live);
    await devSeedDummy(live);
    putProfileFile('photo-aaaa.jpg');
    await live.run("UPDATE profile SET photo_file = 'photo-aaaa.jpg'");
    const photo = await exportFiles.readBase64('profile/photo-aaaa.jpg');
    const before = (await dumpDatabase(live)).tables;
    const profile = await getPatient(live);
    for (const rows of Object.values(before)) {
      expect(rows.length).toBeGreaterThan(0);
    }
    const text = serializeExport(
      await buildExport(live, exportFiles, {
        appVersion: '1.0.0',
        now: '2026-12-05T12:00:00.000Z',
      }),
    );

    expect(await deleteAllData(makeDeps())).toBe('deleted');
    live = await launch();
    expect(await getPatient(live)).toBeNull();
    for (const rows of Object.values((await dumpDatabase(live)).tables)) {
      expect(rows).toEqual([]);
    }
    expect(allFilePaths()).toEqual([]);

    const prepared = await prepareImport(text, '2026-12-05', {
      databases: appDatabases,
    });
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.refusal));
    await swapImport(prepared, {
      databases: appDatabases,
      files: importFiles,
      oldPhotoFile: null,
      closeLive: () => live.close(),
      openLive: async () => {
        live = await launch();
      },
    });

    // The photo comes back under a new name; everything else is as it was.
    const restored = await getPatient(live);
    const photoFile = restored!.photoFile!;
    expect(restored).toEqual({ ...profile, photoFile });
    expect(await exportFiles.readBase64(`profile/${photoFile}`)).toBe(photo);
    const after = (await dumpDatabase(live)).tables;
    expect(after).toEqual({
      ...before,
      profile: [{ ...before.profile![0], photo_file: photoFile }],
    });
  });
});

describe('Delete all my data: files (issue #87)', () => {
  it('criterion 4: after a delete no old file is left: the database, its journals, snapshots, set-aside and import files, the photos and the export copy', async () => {
    const live = await oldPhone();
    const before = await fingerprint(live);
    expect(before.doses).toBeGreaterThan(0);

    const outcome = await deleteAllData(makeDeps());

    expect(outcome).toBe('deleted');
    // No database exists yet: the app opens a new empty one.
    expect(await databases.listDatabases()).toEqual([]);
    expect(allFilePaths()).toEqual([]);
    expect(cacheExportNames()).toEqual([]);
    expect(pendingRecordText()).toBeUndefined();
    expect(await databases.databaseExists(DELETING_FILE)).toBe(false);
    const fresh = await launch();
    expect(await fingerprint(fresh)).toEqual(EMPTY);
    await noOldFilesLeft();
  });

  it('criterion 6: a failure at any step leaves the whole old data or an empty app after the next launch, never part of each', async () => {
    const steps: [string, DeleteOutcome][] = [
      ['rename:' + DATABASE_FILE, 'failed'],
      ['deleteDatabase:' + DATABASE_FILE, 'incomplete'],
      ['deleteDatabase:' + PRE_IMPORT_FILE, 'incomplete'],
      ['removeProfile', 'incomplete'],
      ['listDatabases', 'incomplete'],
      ['listFailedDirs', 'incomplete'],
      ['cache.list', 'incomplete'],
      ['writeRecord', 'incomplete'],
      ['deleteDatabase:' + DELETING_FILE, 'incomplete'],
      ['deleteDatabase:' + SNAPSHOT, 'deleted'],
      ['deleteDatabase:' + FAILED_DB, 'deleted'],
      ['deleteDatabase:' + IMPORT_TEMP, 'deleted'],
      ['removeFailedDir:profile-failed-v1-100', 'deleted'],
      ['cache.remove:' + CACHE_EXPORT, 'deleted'],
      ['removeRecord', 'deleted'],
    ];
    for (const [step, expected] of steps) {
      const live = await oldPhone();
      const whole = await fingerprint(live);

      const outcome = await deleteAllData(makeDeps((s) => s === step));
      expect(`${step}: ${outcome}`).toBe(`${step}: ${expected}`);
      if (outcome === 'incomplete') {
        // Past the point of no return and nothing opened: the old records are not reachable.
        expect(await databases.databaseExists(DATABASE_FILE)).toBe(false);
      }

      const next = await launch();
      const found = await fingerprint(next);
      expect(`${step}: ${JSON.stringify(found)}`).toBe(
        `${step}: ${JSON.stringify(outcome === 'failed' ? whole : EMPTY)}`,
      );
      // And a second launch finishes whatever was left.
      await next.close();
      await launch();
      if (outcome !== 'failed') await noOldFilesLeft();
    }
  });

  it('criterion 6: a rename that moves the main file and then throws is not "failed": the delete carries on', async () => {
    await oldPhone();
    const renameThenThrow: DeleteDeps['databases']['renameDatabase'] = async (
      from,
      to,
    ) => {
      await databases.renameDatabase(from, to);
      throw new Error('journal file could not move');
    };

    const outcome = await deleteAllData(
      makeDeps(() => false, {
        databases: {
          ...makeDeps().databases,
          renameDatabase: renameThenThrow,
        },
      }),
    );

    expect(outcome).toBe('deleted');
    expect(await fingerprint(await launch())).toEqual(EMPTY);
  });

  it('criterion 6: a rename that throws before anything moved is "failed" and the old data is whole', async () => {
    const live = await oldPhone();
    const whole = await fingerprint(live);

    const outcome = await deleteAllData(
      makeDeps((s) => s.startsWith('rename')),
    );

    expect(outcome).toBe('failed');
    expect(await fingerprint(await launch())).toEqual(whole);
    expect(allFilePaths()).toContain(FAILED_PHOTOS);
  });

  it('criterion 6: a pre-import copy that cannot be deleted stops the delete before any database opens, and the old records never show', async () => {
    await oldPhone();

    const outcome = await deleteAllData(
      makeDeps((s) => s === 'deleteDatabase:' + PRE_IMPORT_FILE),
    );

    expect(outcome).toBe('incomplete');
    expect(await databases.databaseExists(DATABASE_FILE)).toBe(false);
    // "Try again" while the failure lasts: still not opened, still no old data.
    await expect(
      finishInterruptedDelete(
        makeDeps((s) => s === 'deleteDatabase:' + PRE_IMPORT_FILE),
      ),
    ).rejects.toThrow();
    expect(await databases.databaseExists(DATABASE_FILE)).toBe(false);
    // The failure clears: the empty app, not the old data restored from the pre-import copy.
    expect(await fingerprint(await launch())).toEqual(EMPTY);
    await noOldFilesLeft();
  });

  it('criterion 6: a marker that cannot be deleted stops the delete before any database opens; the retry finishes it', async () => {
    await oldPhone();

    const outcome = await deleteAllData(
      makeDeps((s) => s === 'deleteDatabase:' + DELETING_FILE),
    );

    expect(outcome).toBe('incomplete');
    expect(await databases.databaseExists(DATABASE_FILE)).toBe(false);
    expect(await databases.databaseExists(DELETING_FILE)).toBe(true);
    expect(await fingerprint(await launch())).toEqual(EMPTY);
    await noOldFilesLeft();
  });

  it('criterion 6: a leftover marker at launch is finished, with the live file present or absent, then the app is at first launch', async () => {
    for (const livePresent of [false, true]) {
      await oldPhone();
      await databases.renameDatabase(DATABASE_FILE, DELETING_FILE);
      if (livePresent)
        await (await openDatabase(DATABASE_FILE)).exec('CREATE TABLE half (x)');

      expect(await fingerprint(await launch())).toEqual(EMPTY);
      await noOldFilesLeft();
    }
  });

  it('criterion 6: after a delete whose cleanup failed, a new import killed half-way is restored at the next launch and only the listed names are deleted', async () => {
    await oldPhone();
    expect(
      await deleteAllData(makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT)),
    ).toBe('deleted');
    // The record is on the phone. The person sets up again, then an import is killed after the
    // swap moved the new data aside and before the new file went in.
    const fresh = await openDatabase(DATABASE_FILE);
    await migrate(fresh);
    await createPatientProfile(fresh, photoFiles, { name: 'New Person' });
    await databases.renameDatabase(DATABASE_FILE, PRE_IMPORT_FILE);

    const next = await launch();

    expect((await getPatient(next))?.name).toBe('New Person');
    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);
    expect(pendingRecordText()).toBeUndefined();
  });

  it('criterion 6: the next launch removes only the names on the record, and leaves the new data and anything made after the delete', async () => {
    await oldPhone();
    await deleteAllData(
      makeDeps(
        (s) =>
          s === 'deleteDatabase:' + SNAPSHOT ||
          s === 'cache.remove:' + CACHE_EXPORT ||
          s.startsWith('removeFailedDir'),
      ),
    );
    const record = JSON.parse(pendingRecordText()!) as PendingRecord;
    expect(record.databases).toEqual([SNAPSHOT]);
    expect(record.photoDirs).toEqual(['profile-failed-v1-100']);
    expect(record.cacheFiles).toEqual([CACHE_EXPORT]);
    // New data after the delete: a profile with a photo, and files other flows made.
    const fresh = await openDatabase(DATABASE_FILE);
    await migrate(fresh);
    await createPatientProfile(fresh, photoFiles, { name: 'New Person' });
    putProfileFile('photo-new.jpg');
    await fresh.run("UPDATE profile SET photo_file = 'photo-new.jpg'");
    await (
      await openDatabase('dayhelper.failed-v1-200.db')
    ).exec('CREATE TABLE a (x)');
    await (
      await openDatabase('dayhelper.pre-v2.db')
    ).exec('CREATE TABLE a (x)');
    putFile('profile-failed-v1-200/photo-b.jpg');
    // A recorded name that was made again after the delete (a later snapshot of the same name).
    await fresh.snapshot(SNAPSHOT);
    setTestModified(SNAPSHOT, record.writtenAt + 60_000);

    const next = await launch();

    expect((await getPatient(next))?.name).toBe('New Person');
    expect((await databases.listDatabases()).sort()).toEqual(
      [
        DATABASE_FILE,
        'dayhelper.failed-v1-200.db',
        'dayhelper.pre-v2.db',
        SNAPSHOT,
      ].sort(),
    );
    expect(allFilePaths()).toEqual([
      'profile-failed-v1-200/photo-b.jpg',
      'profile/photo-new.jpg',
    ]);
    expect(cacheExportNames()).toEqual([]);
    expect(pendingRecordText()).toBeUndefined();
  });

  it('criterion 6: a recorded file the system gives no modification time for is deleted', async () => {
    await oldPhone();
    await deleteAllData(makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT));
    setTestModified(SNAPSHOT, null);

    await launch();

    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);
    expect(pendingRecordText()).toBeUndefined();
  });

  it("criterion 4: the image picker's cached photos are removed with the rest", async () => {
    await oldPhone();
    putCachedFile(`${PICKER_CACHE}abc.jpg`);
    putCachedFile('file:///cache/other/keep.txt');

    await deleteAllData(makeDeps());

    expect(cachedFileUris()).toEqual(['file:///cache/other/keep.txt']);
  });

  it('criterion 6: a rename that throws when the marker check also cannot be read is "incomplete", not "failed"', async () => {
    await oldPhone();
    const base = makeDeps((s) => s.startsWith('rename'));

    const outcome = await deleteAllData({
      ...base,
      databases: {
        ...base.databases,
        databaseExists: async () => {
          throw new Error('cannot tell');
        },
      },
    });

    expect(outcome).toBe('incomplete');
  });

  it('criterion 6: a recorded copy is deleted when the phone clock moved back before the record was made', async () => {
    await oldPhone();
    // Every old file is "newer" than the record's time, as after a clock set back.
    await deleteAllData(
      makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT, { now: () => 1 }),
    );
    expect(await databases.databaseExists(SNAPSHOT)).toBe(true);

    await launch();

    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);
    expect(pendingRecordText()).toBeUndefined();
  });

  it('criterion 6: a recorded name made again after the delete is left alone even when its time is not after the record', async () => {
    await oldPhone();
    await deleteAllData(
      makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT, { now: () => 1 }),
    );
    setTestModified(SNAPSHOT, 12345);

    await launch();

    expect(await databases.databaseExists(SNAPSHOT)).toBe(true);
  });

  it('criterion 6: a write killed between deleting the old record and moving the new one in leaves the temporary file as the record, and its copies are removed', async () => {
    await oldPhone();
    await deleteAllData(makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT));
    const text = pendingRecordText()!;
    // The kill: the record file is gone, the whole temporary file is there.
    await pendingRecord.remove();
    putTempPendingText(text);

    await launch();

    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);
    expect(hasTempPending()).toBe(false);
    expect(pendingRecordText()).toBeUndefined();
  });

  it('criterion 6: a passing read error leaves the record for the next launch; only a record that is not a record is dropped', async () => {
    await oldPhone();
    await deleteAllData(makeDeps((s) => s === 'deleteDatabase:' + SNAPSHOT));
    const text = pendingRecordText()!;

    await finishInterruptedDelete(
      makeDeps(() => false, {
        pendingRecord: {
          ...pendingRecord,
          read: async () => {
            throw new Error('disk busy');
          },
        },
      }),
    );
    expect(pendingRecordText()).toBe(text);
    expect(await databases.databaseExists(SNAPSHOT)).toBe(true);

    await launch();
    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);
  });

  it('criterion 4: the record never names the live database or the marker', async () => {
    await oldPhone();
    await deleteAllData(
      makeDeps(
        (s) =>
          s.startsWith('deleteDatabase:dayhelper.') &&
          s.endsWith('.db') &&
          s !== 'deleteDatabase:' + DATABASE_FILE &&
          s !== 'deleteDatabase:' + PRE_IMPORT_FILE &&
          s !== 'deleteDatabase:' + DELETING_FILE,
      ),
    );

    const record = JSON.parse(pendingRecordText()!) as PendingRecord;
    expect(record.databases.length).toBeGreaterThan(0);
    expect(record.databases).not.toContain(DATABASE_FILE);
    expect(record.databases).not.toContain(DELETING_FILE);
  });

  it('criterion 6: a temporary record file left by a killed write is deleted and never read as the record', async () => {
    await oldPhone();
    // Case B: a record with no marker, plus a temporary file naming the live database.
    putPendingRecordText(
      JSON.stringify({
        writtenAt: Date.now() + 60_000,
        databases: [SNAPSHOT],
        photoDirs: [],
        cacheFiles: [],
      }),
    );
    putTempPendingText(
      JSON.stringify({
        writtenAt: Date.now() + 60_000,
        databases: [DATABASE_FILE],
        photoDirs: [],
        cacheFiles: [],
      }),
    );

    const next = await launch();

    expect(hasTempPending()).toBe(false);
    expect((await getPatient(next))?.name).toBeTruthy();
    expect(await databases.databaseExists(SNAPSHOT)).toBe(false);

    // Case A: a marker and a temporary file.
    await oldPhone();
    await databases.renameDatabase(DATABASE_FILE, DELETING_FILE);
    putTempPendingText('{"writtenAt":');
    expect(await fingerprint(await launch())).toEqual(EMPTY);
    expect(hasTempPending()).toBe(false);
  });

  it('criterion 6: a record that cannot be read is dropped and the app still opens with its data', async () => {
    const live = await oldPhone();
    const whole = await fingerprint(live);
    putPendingRecordText('not json');

    expect(await fingerprint(await launch())).toEqual(whole);
    expect(pendingRecordText()).toBeUndefined();
  });

  it('with nothing to finish, a launch changes nothing', async () => {
    const live = await oldPhone();
    const whole = await fingerprint(live);
    const files = allFilePaths();

    await finishInterruptedDelete(makeDeps());

    expect(await fingerprint(await openDatabase(DATABASE_FILE))).toEqual(whole);
    expect(allFilePaths()).toEqual(files);
    expect(PENDING_FILE).toBe('dayhelper.delete-pending.json');
  });
});

describe('Delete all my data: leftover export names (issue #134)', () => {
  it('criterion 3: the cache sweep matches the new export name and earlier exports', () => {
    expect('dayhelper-2026-12-06.json').toMatch(CACHE_EXPORT_NAME);
    expect('dayhelper-2026-12-06-2.json').toMatch(CACHE_EXPORT_NAME);
    expect('notes.json').not.toMatch(CACHE_EXPORT_NAME);
  });
});

describe('the fields the personal organizer drops (issue #62)', () => {
  const REMOVED =
    /physician|care_center|care_partner|prescriber|overall_feeling|energy_level|symptoms/i;

  it('criterion 22: the schema, the export file and the demo data hold none of the removed fields, and export, delete everything and import return the same records', async () => {
    resetLocalDataForTests();
    let live = await openDatabase(DATABASE_FILE);
    await migrate(live);
    await devSeedDummy(live);
    const before = (await dumpDatabase(live)).tables;
    const schema = await live.all<{ sql: string | null }>(
      'SELECT sql FROM sqlite_master',
    );
    expect(schema.map((row) => row.sql).join('\n')).not.toMatch(REMOVED);
    expect(JSON.stringify(before)).not.toMatch(REMOVED);
    const text = serializeExport(
      await buildExport(live, exportFiles, {
        appVersion: '1.0.0',
        now: '2026-12-05T12:00:00.000Z',
      }),
    );
    expect(text).not.toMatch(REMOVED);

    expect(await deleteAllData(makeDeps())).toBe('deleted');
    live = await launch();
    const prepared = await prepareImport(text, '2026-12-05', {
      databases: appDatabases,
    });
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.refusal));
    await swapImport(prepared, {
      databases: appDatabases,
      files: importFiles,
      oldPhotoFile: null,
      closeLive: () => live.close(),
      openLive: async () => {
        live = await launch();
      },
    });

    expect((await dumpDatabase(live)).tables).toEqual(before);
  });
});
