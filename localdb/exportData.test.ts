import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { exportFiles, photoFiles } from './expoFiles';
import { openDatabase } from './expoSqlite';
import { buildExport, serializeExport, EXPORT_FORMAT } from './exportData';
import { loadDevSeed } from './devSeed';
import { migrate, readUserVersion } from './migrate';
import { LATEST_VERSION, MIGRATIONS } from './migrations';
import { createPatientProfile } from './profile';
import { shareExport } from './shareExport';
import { createStore } from './store';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import {
  cacheFileUris,
  cacheText,
  putCachedFile,
  putProfileFile,
} from './testing/nodeFiles';
import { testDatabase } from './testing/nodeSqlite';

// The export's data layer, run on a Node database.

const TODAY = '2026-12-05';
const META = { appVersion: '1.0.0', now: '2026-12-05T12:00:00.000Z' };
const ALL_TABLES = [
  'appointment_occurrences',
  'appointments',
  'care_routine_occurrences',
  'care_routines',
  'journal_entries',
  'medication_day_notes',
  'medication_doses',
  'medication_schedule_times',
  'medications',
  'profile',
];

async function freshDb(name = 'export.db'): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase(name);
  await migrate(db);
  return db;
}

function deps(
  share: (uri: string, name: string, title: string) => Promise<boolean>,
) {
  return {
    files: exportFiles,
    share,
    title: 'Export my data',
    appVersion: '1.0.0',
    now: () => META.now,
    today: () => TODAY,
  };
}

afterAll(restoreLocalClock);

describe('the export (issue #84)', () => {
  it('criterion 3: after the dev seed, the file names the format, versions and date and holds every kind of record', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const file = await buildExport(db, exportFiles, META);

    expect(file).toMatchObject({
      format: EXPORT_FORMAT,
      formatVersion: 1,
      schemaVersion: LATEST_VERSION,
      appVersion: '1.0.0',
      exportedAt: META.now,
    });
    expect(Object.keys(file.tables).sort()).toEqual(ALL_TABLES);
    for (const table of ALL_TABLES) {
      expect(file.tables[table]!.length).toBeGreaterThan(0);
    }
    expect(file.tables.profile![0]).toMatchObject({ name: 'Juniper Fernsby' });
    expect(JSON.parse(serializeExport(file))).toEqual(file);
  });

  it('criterion 3: a profile photo is in the file as base64, named as the profile row names it', async () => {
    const db = await freshDb();
    putCachedFile('cache://picked.jpg');
    await createPatientProfile(
      db,
      photoFiles,
      { name: 'Juniper Fernsby' },
      'cache://picked.jpg',
    );
    const row = (await db.get<{ photo_file: string }>(
      'SELECT photo_file FROM profile',
    ))!;

    const file = await buildExport(db, exportFiles, META);

    expect(file.photo).toEqual({
      fileName: row.photo_file,
      mimeType: 'image/jpeg',
      base64: Buffer.from('cache://picked.jpg').toString('base64'),
    });
  });

  it('criterion 2: the file calls the profile `profile`, and no key or table name in it, at any depth, contains `patient`', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);
    putProfileFile('photo-aaaa.jpg');
    await db.run("UPDATE profile SET photo_file = 'photo-aaaa.jpg'");
    const row = await db.get('SELECT * FROM profile');

    const file = JSON.parse(
      serializeExport(await buildExport(db, exportFiles, META)),
    );

    expect(file.tables.profile).toEqual([row]);
    expect(file.photo).toMatchObject({ fileName: 'photo-aaaa.jpg' });
    const names: string[] = [];
    const collect = (value: unknown) => {
      if (typeof value !== 'object' || value === null) return;
      for (const [key, inner] of Object.entries(value)) {
        names.push(key);
        collect(inner);
      }
    };
    collect(file);
    expect(names).toContain('photo_file');
    expect(names.filter((name) => /patient/i.test(name))).toEqual([]);
  });

  it('criterion 4: a profile only exports every table, the others empty, and no photo', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });

    const file = await buildExport(db, exportFiles, META);

    expect(Object.keys(file.tables).sort()).toEqual(ALL_TABLES);
    for (const table of ALL_TABLES.filter((t) => t !== 'profile')) {
      expect(file.tables[table]).toEqual([]);
    }
    expect(file.tables.profile).toHaveLength(1);
    expect(file.photo).toBeNull();
  });

  it('criterion 5: the cache file exists while the share sheet is open and is gone after it was sent, closed or failed', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const read = <T>(fn: (d: LocalDb) => Promise<T>) => fn(db);
    let seen: string[] = [];
    const name = `file:///cache/dayhelper-${TODAY}.json`;

    // Sent.
    expect(
      await shareExport(
        read,
        deps(async () => {
          seen = cacheFileUris();
          return true;
        }),
      ),
    ).toBe('shared');
    expect(seen).toEqual([name]);
    expect(cacheFileUris()).toEqual([]);

    // The sheet closed without sending is the same call returning.
    await shareExport(
      read,
      deps(async () => true),
    );
    expect(cacheFileUris()).toEqual([]);

    // Sharing unavailable.
    expect(
      await shareExport(
        read,
        deps(async () => false),
      ),
    ).toBe('unavailable');
    expect(cacheFileUris()).toEqual([]);

    // The sheet throws.
    await expect(
      shareExport(
        read,
        deps(async () => {
          throw new Error('no app');
        }),
      ),
    ).rejects.toThrow('no app');
    expect(cacheFileUris()).toEqual([]);
  });

  it('criterion 3: the file handed to the share sheet is named dayhelper-<today>.json and holds the export text', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    let shared: { name: string; text?: string } | null = null;

    await shareExport(
      (fn) => fn(db),
      deps(async (uri, name) => {
        shared = { name, text: cacheText(uri) };
        return true;
      }),
    );

    expect(shared!.name).toBe('dayhelper-2026-12-05.json');
    expect(JSON.parse(shared!.text!).format).toBe(EXPORT_FORMAT);
  });

  it('MR point 1: the share sheet does not hold the store queue, so reads and writes go on while it is open', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const store = createStore(db);
    let close: () => void = () => {};
    let open: () => void = () => {};
    const opened = new Promise<void>((r) => (open = r));

    const running = shareExport(
      (fn) => store.read(fn),
      deps(
        () =>
          new Promise<boolean>((resolve) => {
            close = () => resolve(true);
            open();
          }),
      ),
    );
    await opened;

    const row = await store.read((d) => d.get('SELECT name FROM profile'));
    expect(row).toEqual({ name: 'Juniper Fernsby' });
    close();
    expect(await running).toBe('shared');
  });

  it('criterion 7: the same data exported twice gives the same text except the export time', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const first = serializeExport(
      await buildExport(db, exportFiles, {
        ...META,
        now: '2026-12-05T12:00:00.000Z',
      }),
    );
    const second = serializeExport(
      await buildExport(db, exportFiles, {
        ...META,
        now: '2026-12-05T12:00:09.000Z',
      }),
    );

    expect(first).not.toBe(second);
    expect(first.replace(/"exportedAt": "[^"]*"/, '')).toBe(
      second.replace(/"exportedAt": "[^"]*"/, ''),
    );
  });

  it('criterion 8: a file still at version 1, in an app whose latest is 2, exports through the same code and names version 1', async () => {
    resetLocalDataForTests();
    const db = await openDatabase('old.db');
    await migrate(db, MIGRATIONS);
    await db.exec(
      readFileSync(join(__dirname, 'migrations', 'fixtures', 'v1.sql'), 'utf8'),
    );

    const file = await buildExport(db, exportFiles, META);

    expect(file.schemaVersion).toBe(1);
    expect(Object.keys(file.tables).sort()).toEqual(ALL_TABLES);
    expect(file.tables.profile![0]).toMatchObject({ name: 'Sam Rivera' });
    expect(file.tables.medication_schedule_times).toHaveLength(2);
    // The fixture names a photo that is not on this phone: no photo, no error.
    expect(file.photo).toBeNull();
    // Exporting did not migrate it.
    expect(await readUserVersion(db)).toBe(1);
  });

  it('criterion 8: a file saved by a newer version exports, names its own version and its bytes do not change', async () => {
    const db = await freshDb('newer.db');
    await db.exec(
      `PRAGMA user_version = ${LATEST_VERSION + 1}; CREATE TABLE later (x TEXT); INSERT INTO later VALUES ('from the future');`,
    );
    const before = testDatabase('newer.db')!.serialize();

    const file = await buildExport(db, exportFiles, META);

    expect(file.schemaVersion).toBe(LATEST_VERSION + 1);
    expect(file.tables.later).toEqual([{ x: 'from the future' }]);
    expect(testDatabase('newer.db')!.serialize().equals(before)).toBe(true);
  });

  it('the export reads in a deferred transaction: it works where BEGIN IMMEDIATE (a write lock) would fail', async () => {
    const db = await freshDb('readonly.db');
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const readOnly: LocalDb = {
      ...db,
      transaction: async () => {
        throw new Error('SQLITE_READONLY');
      },
      readTransaction: (fn) => db.readTransaction(() => fn(readOnly)),
    };

    const file = await buildExport(readOnly, exportFiles, META);

    expect(file.tables.profile![0]).toMatchObject({ name: 'Juniper Fernsby' });
  });

  it('one table that cannot be read is listed as unreadable and the others still export', async () => {
    const db = await freshDb('damaged.db');
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const damaged: LocalDb = {
      ...db,
      readTransaction: (fn) => db.readTransaction(() => fn(damaged)),
      all: async (sql, params) => {
        if (/"journal_entries"|journal_entries\)/.test(sql)) {
          throw new Error('database disk image is malformed');
        }
        return db.all(sql, params);
      },
    };

    const file = await buildExport(damaged, exportFiles, META);

    expect(file.unreadableTables).toEqual(['journal_entries']);
    expect(file.tables.journal_entries).toBeUndefined();
    expect(file.tables.profile![0]).toMatchObject({ name: 'Juniper Fernsby' });
    expect(JSON.parse(serializeExport(file)).unreadableTables).toEqual([
      'journal_entries',
    ]);
  });

  it('a clean export carries no unreadableTables key', async () => {
    const db = await freshDb('clean.db');

    const file = await buildExport(db, exportFiles, META);

    expect(serializeExport(file)).not.toContain('unreadableTables');
  });

  it('the share chooser gets the heading the caller passed, apart from the file name', async () => {
    const db = await freshDb('title.db');
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    let seen: { name: string; title: string } | null = null;

    await shareExport((fn) => fn(db), {
      ...deps(async (_uri, name, title) => {
        seen = { name, title };
        return true;
      }),
      title: 'Save a copy of my data',
    });

    expect(seen).toEqual({
      name: 'dayhelper-2026-12-05.json',
      title: 'Save a copy of my data',
    });
  });

  it('a cache write that throws leaves no file and the error reaches the caller', async () => {
    const db = await freshDb('diskfull.db');
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const writeCache = jest
      .spyOn(exportFiles, 'writeCache')
      .mockRejectedValueOnce(new Error('disk full'));
    const share = jest.fn(async () => true);

    await expect(shareExport((fn) => fn(db), deps(share))).rejects.toThrow(
      'disk full',
    );

    expect(share).not.toHaveBeenCalled();
    expect(cacheFileUris()).toEqual([]);
    writeCache.mockRestore();
  });

  it('a table without a rowid is read in primary key order instead of failing', async () => {
    const db = await freshDb('norowid.db');
    await db.exec(
      "CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID; INSERT INTO kv VALUES ('b', '2'), ('a', '1');",
    );

    const file = await buildExport(db, exportFiles, META);

    expect(file.tables.kv).toEqual([
      { k: 'a', v: '1' },
      { k: 'b', v: '2' },
    ]);
  });
});

describe('DayHelper fixtures (issue #12)', () => {
  const FIXTURES = join(__dirname, 'migrations', 'fixtures');
  const read = (name: string) => readFileSync(join(FIXTURES, name), 'utf8');

  it('criterion 3: the committed export fixture is what the app writes for the version 1 database fixture, and no fixture has old-project wording', async () => {
    resetLocalDataForTests();
    const db = await openDatabase('fixtures.db');
    await migrate(
      db,
      MIGRATIONS.filter((m) => m.version === 1),
    );
    await db.exec(read('v1.sql'));

    const file = await buildExport(
      db,
      { readBase64: async () => 'cGhvdG8=' },
      META,
    );

    expect(JSON.parse(read('export-v1.dayhelper.json'))).toEqual(file);
    const names = readdirSync(FIXTURES);
    expect(names.sort()).toEqual(['export-v1.dayhelper.json', 'v1.sql']);
    for (const name of names) {
      expect(read(name)).not.toMatch(
        /\bALS\b|alsli|ARCHITECTURE|Stanford|Margaret|Riluzole|neurolog|breathing/i,
      );
    }
  });
});

describe("the export carries DayHelper's name (issue #3)", () => {
  async function exported(seed: (db: LocalDb) => Promise<unknown>) {
    const db = await freshDb();
    await seed(db);
    let name = '';
    let text = '';
    await shareExport((fn) => fn(db), {
      ...deps(async (uri, fileName) => {
        name = fileName;
        text = cacheText(uri) ?? '';
        return true;
      }),
    });
    return { name, text };
  }

  it('criterion 5: the demo data exports as dayhelper-YYYY-MM-DD.json with no ALS or ALSLI name', async () => {
    const { name, text } = await exported((db) => loadDevSeed(db, TODAY));

    expect(name).toBe('dayhelper-2026-12-05.json');
    expect(JSON.parse(text).format).toBe('dayhelper-export');
    expect(text).not.toMatch(/\bALS\b|alsli|als[ _-]?ally/i);
  });

  it('criterion 5: a new profile exports with no "ALS" anywhere in the file', async () => {
    const { text } = await exported((db) =>
      createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' }),
    );

    expect(text).not.toMatch(/\bALS\b|alsli|als[ _-]?ally/i);
  });
});
