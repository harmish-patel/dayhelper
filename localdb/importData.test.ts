import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { photoFiles } from './expoFiles';
import * as databases from './expoSqlite';
import { openDatabase } from './expoSqlite';
import { buildExport, serializeExport } from './exportData';
import { dumpDatabase } from './dump';
import { devSeedDummy } from './importTestHelpers';
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_DEPTH,
  MAX_IMPORT_PHOTO_BASE64,
  PRE_IMPORT_FILE,
  checkImportSize,
  cleanupAfterImport,
  discardImport,
  prepareImport,
  repairInterruptedSwap,
  swapImport,
  type PreparedImport,
  type SwapDeps,
} from './importData';
import { migrate, readUserVersion } from './migrate';
import { LATEST_VERSION, MIGRATIONS, type Migration } from './migrations';
import { createPatientProfile, getPatient } from './profile';
import { saveJournalEntry } from './journal';
import {
  endMedication,
  getMedications,
  getMedicationsForDate,
  setDoseTaken,
} from './medications';
import { DATABASE_FILE, type LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import {
  importFiles,
  profileFileNames,
  putProfileFile,
} from './testing/nodeFiles';

// Import's data layer on Node databases: parse, temporary database, validate, swap.

const TODAY = '2026-12-05';
const FIXTURES = join(__dirname, 'migrations', 'fixtures');

type Ok = Extract<PreparedImport, { ok: true }>;

async function livePhone(): Promise<LocalDb> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

// A phone with the demo data and a photo; its export text and database dump.
async function seededExport() {
  resetLocalDataForTests();
  const db = await livePhone();
  await devSeedDummy(db);
  putProfileFile('photo-aaaa.jpg');
  await db.run("UPDATE patient SET photo_file = 'photo-aaaa.jpg'");
  const file = await buildExport(
    db,
    { readBase64: async () => 'cGhvdG8=' },
    {
      appVersion: '1.0.0',
      now: '2026-12-05T12:00:00.000Z',
    },
  );
  return { text: serializeExport(file), file, dump: await dumpDatabase(db) };
}

type Exported = Awaited<ReturnType<typeof seededExport>>;

// What the person's phone holds when the import is chosen: another profile and a reflection.
async function otherPhone() {
  resetLocalDataForTests();
  const db = await livePhone();
  await createPatientProfile(db, photoFiles, { name: 'Someone Else' });
  await saveJournalEntry(db, {
    entryDate: '2026-12-01',
    overallFeeling: 'GOOD',
    notes: 'old note',
  });
  putProfileFile('photo-old.jpg');
  await db.run("UPDATE patient SET photo_file = 'photo-old.jpg'");
  return db;
}

async function prepare(text: string, migrations?: readonly Migration[]) {
  return prepareImport(text, TODAY, { databases, migrations });
}

async function prepared(text: string): Promise<Ok> {
  const result = await prepare(text);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`);
  return result;
}

function swapDeps(over: Partial<SwapDeps> = {}): SwapDeps {
  return {
    databases,
    files: importFiles,
    oldPhotoFile: 'photo-old.jpg',
    closeLive: async () => {},
    openLive: async () => {
      await livePhone();
    },
    ...over,
  };
}

// The database file names and the profile folder as the next launch would find them.
const dbNames = () => databases.listDatabases();

// The live data without the photo's name (which changes on import) and timestamps kept.
function withoutPhoto(dump: Exported['dump']) {
  const copy = JSON.parse(JSON.stringify(dump));
  copy.tables.patient[0].photo_file = '<photo>';
  return copy;
}

// Rewrites a table's row in an export text.
function edit(
  file: Exported['file'],
  fn: (tables: Exported['file']['tables']) => void,
): string {
  const copy = JSON.parse(JSON.stringify(file));
  fn(copy.tables);
  return JSON.stringify(copy);
}

afterAll(restoreLocalClock);

describe('no condition or diagnosis in an export (issue #9)', () => {
  const REMOVED = /condition|diagnos|evaluation/i;

  it('criterion 4: the demo export names no condition or diagnosis, and importing it into an empty app restores the profile', async () => {
    const source = await seededExport();
    expect(source.text).not.toMatch(REMOVED);

    resetLocalDataForTests();
    expect(await getPatient(await livePhone())).toBeNull();
    const result = await prepared(source.text);
    await swapImport(result, swapDeps({ oldPhotoFile: null }));

    expect(await getPatient(await livePhone())).toMatchObject({
      name: 'Juniper Fernsby',
      dateOfBirth: '1958-03-14',
      physicianName: 'Dr. Marlow Ashby',
      careCenterName: 'Quillmoor Health Center',
      physicianPhone: '+1 (555) 555-0142',
      carePartnerName: 'Rowan Fernsby',
      carePartnerRelation: 'SPOUSE_PARTNER',
    });
  });
});

describe('no dose amount or medicine category in an export (issue #11)', () => {
  const MEDICATION_TABLE_NAMES = [
    'medications',
    'medication_schedule_times',
    'medication_doses',
    'medication_day_notes',
  ] as const;

  async function medicationState(db: LocalDb) {
    const dump = await dumpDatabase(db);
    return {
      tables: MEDICATION_TABLE_NAMES.map((name) => dump.tables[name]),
      // Every medication, stopped ones included.
      listed: await getMedications(db),
      today: await getMedicationsForDate(db, TODAY),
    };
  }

  it('criterion 3: the export holds neither, and importing it restores the medications, times, ticks, notes and stopped state', async () => {
    resetLocalDataForTests();
    const db = await livePhone();
    await devSeedDummy(db);
    // One of Calcium's three times ticked today, and Fish Oil stopped with one time ticked.
    const day = await getMedicationsForDate(db, TODAY);
    const of = (name: string) => day.find((d) => d.medication.name === name)!;
    await setDoseTaken(db, of('Calcium').doses[0]!.id, true);
    await setDoseTaken(db, of('Fish Oil').doses[0]!.id, true);
    await endMedication(db, of('Fish Oil').medication.id);
    const source = await medicationState(db);
    expect(source.today.flatMap((d) => d.doses).map((d) => d.taken)).toEqual(
      expect.arrayContaining([true, false]),
    );
    const file = await buildExport(
      db,
      { readBase64: async () => '' },
      { appVersion: '1.0.0', now: '2026-12-05T12:00:00.000Z' },
    );

    const { tables } = file;
    const keys = MEDICATION_TABLE_NAMES.flatMap((name) =>
      (tables[name] as Record<string, unknown>[]).flatMap(Object.keys),
    );
    expect(keys).toContain('name');
    expect(
      keys.filter((k) => /dosage|strength|amount|categor/i.test(k)),
    ).toEqual([]);
    expect(serializeExport(file)).not.toMatch(
      /\d\s?mg\b|as directed|disease_modifying|symptom_management/i,
    );

    await otherPhone();
    await swapImport(await prepared(serializeExport(file)), swapDeps());

    const restored = await medicationState(await livePhone());
    expect(restored).toEqual(source);
    expect(
      restored.listed.find((m) => m.name === 'Fish Oil')!.endDate,
    ).not.toBeNull();
    expect(
      restored.listed.find((m) => m.name === 'Calcium')!.scheduleTimes,
    ).toEqual(['07:00', '13:00', '19:00']);
  });
});

describe('no score or body measure in an export (issue #6)', () => {
  const REMOVED =
    /als.?frs|weight|score|functional|bulbar|fine_motor|gross_motor/i;

  // Every table name, column name and text value of an export.
  function words(file: { tables: Record<string, Record<string, unknown>[]> }) {
    return Object.entries(file.tables).flatMap(([table, rows]) => [
      table,
      ...rows.flatMap((row) =>
        Object.entries(row).flatMap(([key, value]) => [
          key,
          typeof value === 'string' ? value : '',
        ]),
      ),
    ]);
  }

  it('criterion 4: the export of the demo data holds no score or weight key or value', async () => {
    const source = await seededExport();
    const file = JSON.parse(source.text);

    expect(words(file).filter((word) => REMOVED.test(word))).toEqual([]);
    expect(Object.keys(file.tables).sort()).toEqual([
      'appointment_occurrences',
      'appointments',
      'care_routine_occurrences',
      'care_routines',
      'journal_entries',
      'medication_day_notes',
      'medication_doses',
      'medication_schedule_times',
      'medications',
      'patient',
    ]);
  });

  it('criterion 4: importing that export counts no score entries and restores the same data', async () => {
    const source = await seededExport();
    await otherPhone();

    const result = await prepared(source.text);
    expect(Object.keys(result.counts).sort()).toEqual([
      'appointments',
      'careRoutines',
      'doses',
      'hasPhoto',
      'medications',
      'profiles',
      'reflections',
      'sessions',
      'visits',
    ]);
    await swapImport(result, swapDeps());

    const live = await dumpDatabase(await livePhone());
    expect(withoutPhoto(live)).toEqual(withoutPhoto(source.dump));
    for (const [table, rows] of Object.entries(source.dump.tables)) {
      expect(live.tables[table]).toHaveLength(rows.length);
    }
    expect(live.tables.medication_doses!.length).toBeGreaterThan(0);
    expect(live.tables.journal_entries!.length).toBeGreaterThan(0);
  });
});

describe('import (issue #85)', () => {
  it('criterion 1: a good file is checked into counts of what it holds and nothing on the phone changes', async () => {
    const source = await seededExport();
    const db = await otherPhone();
    const before = await dumpDatabase(db);

    const result = await prepared(source.text);

    const count = (table: string) => source.dump.tables[table].length;
    expect(result.counts).toEqual({
      profiles: 1,
      medications: count('medications'),
      doses: count('medication_doses'),
      appointments: count('appointments'),
      visits: count('appointment_occurrences'),
      careRoutines: count('care_routines'),
      sessions: count('care_routine_occurrences'),
      reflections: count('journal_entries'),
      hasPhoto: true,
    });
    expect(await dumpDatabase(await livePhone())).toEqual(before);
    await discardImport(result, { databases });
  });

  it('criterion 2: after the swap every table equals the exported phone, the photo is the exported one, and nothing of the old data is left', async () => {
    const source = await seededExport();
    await otherPhone();
    const result = await prepared(source.text);

    await swapImport(result, swapDeps());

    const live = await livePhone();
    const after = await dumpDatabase(live);
    expect(withoutPhoto(after)).toEqual(withoutPhoto(source.dump));
    expect(JSON.stringify(after)).not.toContain('Someone Else');
    expect(JSON.stringify(after)).not.toContain('old note');
    const photo = after.tables.patient[0].photo_file as string;
    expect(photo).toMatch(/^photo-.*\.jpg$/);
    expect(photo).not.toBe('photo-aaaa.jpg');
    // The old photo is gone when the import ends, not at the next launch.
    expect(profileFileNames()).toEqual([photo]);
    expect(await dbNames()).toEqual([DATABASE_FILE]);
  });

  it('criterion 2: an export of the phone itself, imported back, gives the same data (round trip)', async () => {
    const source = await seededExport();
    const live = await livePhone();
    const result = await prepared(source.text);
    await swapImport(result, swapDeps({ oldPhotoFile: 'photo-aaaa.jpg' }));

    const again = await buildExport(
      await livePhone(),
      { readBase64: async () => 'cGhvdG8=' },
      {
        appVersion: '1.0.0',
        now: '2026-12-05T12:00:00.000Z',
      },
    );
    const a = JSON.parse(source.text);
    const b = JSON.parse(JSON.stringify(again));
    a.tables.patient[0].photo_file = b.tables.patient[0].photo_file = '<photo>';
    a.photo.fileName = b.photo.fileName = '<photo>';
    expect(b).toEqual(a);
    // The old name never collides: the old photo is gone and only the new one is left.
    expect(profileFileNames()).toHaveLength(1);
    expect(profileFileNames()[0]).not.toBe('photo-aaaa.jpg');
    expect(live).toBeDefined();
  });

  it('criterion 3: cancelling at the confirm step leaves the phone exactly as it was, and no temporary database', async () => {
    const source = await seededExport();
    const db = await otherPhone();
    const before = await dumpDatabase(db);
    const photosBefore = profileFileNames();

    const result = await prepared(source.text);
    await discardImport(result, { databases });

    expect(await dumpDatabase(await livePhone())).toEqual(before);
    expect(profileFileNames()).toEqual(photosBefore);
    expect(await dbNames()).toEqual([DATABASE_FILE]);
  });

  describe('criterion 4: a file that cannot be imported replaces nothing', () => {
    async function refuses(text: string, refusal: object) {
      const db = await otherPhone();
      const before = await dumpDatabase(db);
      const result = await prepare(text);
      expect(result).toEqual({ ok: false, refusal });
      expect(await dumpDatabase(await livePhone())).toEqual(before);
      expect(await dbNames()).toEqual([DATABASE_FILE]);
    }

    it('a file that is not JSON, JSON of another kind, or an unknown format', async () => {
      await seededExport();
      await refuses('hello, not an export', { kind: 'not-an-export' });
      await refuses('{"a":1}', { kind: 'not-an-export' });
      await refuses('[1,2]', { kind: 'not-an-export' });
      await refuses('{"format":"other","formatVersion":1}', {
        kind: 'not-an-export',
      });
    });

    it('a file cut in half', async () => {
      const { text } = await seededExport();
      await refuses(text.slice(0, Math.floor(text.length / 2)), {
        kind: 'not-an-export',
      });
    });

    it('a taken dose dated after today names the table and its row', async () => {
      const { file } = await seededExport();
      const doses = file.tables.medication_doses;
      const index = doses.findIndex((d, i) => i > 5 && d.taken_at !== null);
      const text = edit(file, (tables) => {
        tables.medication_doses[index].date = '2030-01-01';
      });
      const db = await otherPhone();
      const result = await prepare(text);
      expect(result).toMatchObject({
        ok: false,
        refusal: { kind: 'bad-row', table: 'medication_doses', row: index + 1 },
      });
      expect(await dumpDatabase(db)).toBeDefined();
    });

    it('a reflection or a visit logged after today, and a row a shared rule would change', async () => {
      const { file } = await seededExport();
      const reflection = edit(file, (t) => {
        t.journal_entries[2].entry_date = '2026-12-06';
      });
      expect(await prepare(reflection)).toMatchObject({
        ok: false,
        refusal: { table: 'journal_entries', row: 3 },
      });
      const padded = edit(file, (t) => {
        t.care_routines[0].title = '  padded  ';
      });
      expect(await prepare(padded)).toMatchObject({
        ok: false,
        refusal: { table: 'care_routines', row: 1 },
      });
      const longNote = edit(file, (t) => {
        t.journal_entries[0].notes = 'x'.repeat(10001);
      });
      expect(await prepare(longNote)).toMatchObject({
        ok: false,
        refusal: { table: 'journal_entries', row: 1 },
      });
    });

    it('a broken link between rows names the row, a missing or extra table, an unknown column, a damaged dump and a photo that does not match', async () => {
      const { file } = await seededExport();
      const orphan = edit(file, (t) => {
        t.medication_doses[7].medication_id = 'nope';
      });
      expect(await prepare(orphan)).toMatchObject({
        ok: false,
        refusal: { table: 'medication_doses', row: 8 },
      });
      const missing = edit(file, (t) => {
        delete (t as Record<string, unknown>).journal_entries;
      });
      await refuses(missing, { kind: 'not-an-export' });
      const extra = edit(file, (t) => {
        (t as Record<string, unknown>).sqlite_master = [{ a: 1 }];
      });
      await refuses(extra, { kind: 'not-an-export' });
      const column = edit(file, (t) => {
        t.medications[0].surprise = 1;
      });
      await refuses(column, { kind: 'not-an-export' });
      const damaged = JSON.stringify({
        ...file,
        unreadableTables: ['medications'],
      });
      await refuses(damaged, { kind: 'not-an-export' });
      const photo = JSON.stringify({
        ...file,
        photo: { ...file.photo, fileName: 'other.jpg' },
      });
      await refuses(photo, { kind: 'not-an-export' });
      const notBase64 = JSON.stringify({
        ...file,
        photo: { ...file.photo, base64: 'not base64 at all!' },
      });
      await refuses(notBase64, { kind: 'not-an-export' });
      const none = edit(file, (t) => {
        t.patient = [];
      });
      await refuses(none, { kind: 'not-an-export' });
    });

    it('row numbers are the 1-based place in the file, as a database fill assigns them', async () => {
      const { file } = await seededExport();
      const rows = file.tables.medication_doses;
      const text = edit(file, (t) => {
        t.medication_doses[rows.length - 1].time_of_day = '25:99';
      });
      expect(await prepare(text)).toMatchObject({
        ok: false,
        refusal: { table: 'medication_doses', row: rows.length },
      });
    });
  });

  it('criterion 5: a file from a newer app (format or schema version) says so and replaces nothing', async () => {
    const { file } = await seededExport();
    const db = await otherPhone();
    const before = await dumpDatabase(db);

    for (const [patch, what] of [
      [{ formatVersion: 2 }, 'format'],
      [{ schemaVersion: LATEST_VERSION + 1 }, 'schema'],
    ] as const) {
      const result = await prepare(JSON.stringify({ ...file, ...patch }));
      expect(result).toEqual({ ok: false, refusal: { kind: 'newer', what } });
    }
    expect(await dumpDatabase(await livePhone())).toEqual(before);
    expect(await dbNames()).toEqual([DATABASE_FILE]);
  });

  describe('criterion 6: an older export comes up to date through the migrations', () => {
    it('every committed export-v<n> fixture imports into the latest schema, same as a fresh database', async () => {
      const fixtures = readdirSync(FIXTURES).filter((f) =>
        /^export-v\d+\.dayhelper\.json$/.test(f),
      );
      expect(fixtures.length).toBeGreaterThan(0);
      for (const name of fixtures) {
        const text = readFileSync(join(FIXTURES, name), 'utf8');
        resetLocalDataForTests();
        await livePhone();
        const result = await prepared(text);
        await swapImport(result, swapDeps({ oldPhotoFile: null }));

        const live = await livePhone();
        expect(await readUserVersion(live)).toBe(LATEST_VERSION);
        expect(await live.all('PRAGMA foreign_key_check')).toEqual([]);
        expect(await live.get('PRAGMA integrity_check')).toEqual({
          integrity_check: 'ok',
        });
        const fresh = await openDatabase('fresh.db');
        await migrate(fresh);
        const schema = (db: LocalDb) =>
          db.all(
            'SELECT sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name',
          );
        expect(await schema(live)).toEqual(await schema(fresh));
        const patient = await live.get<{ name: string }>(
          'SELECT name FROM patient',
        );
        expect(patient?.name).toBe('Sam Rivera');
        expect((await dumpDatabase(live)).tables.medication_doses.length).toBe(
          JSON.parse(text).tables.medication_doses.length,
        );
      }
    });

    // A version-2 migration that does not exist yet, to prove the path: an old file is built at
    // its own version, then moved up by the runner.
    const v2: Migration = {
      version: 2,
      name: 'test column',
      up: async (tx) => {
        await tx.exec(
          "ALTER TABLE medications ADD COLUMN colour TEXT NOT NULL DEFAULT 'white'",
        );
      },
    };

    it('a version-1 file imports through a later migration with its data intact, and the new column is filled', async () => {
      const { text } = await seededExport();
      const result = await prepare(text, [...MIGRATIONS, v2]);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const temp = await openDatabase(result.tempDbName);
      expect(await readUserVersion(temp)).toBe(2);
      expect(
        await temp.get(
          "SELECT count(*) AS n FROM medications WHERE colour = 'white'",
        ),
      ).not.toEqual({ n: 0 });
      // No snapshot of the temporary file.
      expect(await dbNames()).not.toContain('dayhelper.pre-v1.db');
    });

    it('a column the file has but its own version did not is refused, and one it has at its own version is kept', async () => {
      const { file } = await seededExport();
      const withColumn = (version: number) =>
        JSON.stringify({
          ...file,
          schemaVersion: version,
          tables: {
            ...file.tables,
            medications: file.tables.medications.map((m) => ({
              ...m,
              colour: 'red',
            })),
          },
        });
      expect(await prepare(withColumn(1), [...MIGRATIONS, v2])).toEqual({
        ok: false,
        refusal: { kind: 'not-an-export' },
      });
      const ok = await prepare(withColumn(2), [...MIGRATIONS, v2]);
      expect(ok.ok).toBe(true);
    });
  });

  describe('criterion 7: a failure half-way leaves the old data and the app opens', () => {
    const steps: [string, (deps: SwapDeps) => SwapDeps][] = [
      [
        'writing the new photo',
        (d) => ({
          ...d,
          files: {
            ...d.files,
            writePhoto: async () => {
              throw new Error('disk full');
            },
          },
        }),
      ],
      [
        'closing the live database',
        (d) => ({
          ...d,
          closeLive: async () => {
            throw new Error('busy');
          },
        }),
      ],
      [
        'moving the live file aside',
        (d) => ({
          ...d,
          databases: {
            ...d.databases,
            renameDatabase: async () => {
              throw new Error('rename');
            },
          },
        }),
      ],
      [
        'moving the new file into place',
        (d) => {
          let n = 0;
          return {
            ...d,
            databases: {
              ...d.databases,
              renameDatabase: async (a, b) => {
                if (++n === 2) throw new Error('rename');
                return databases.renameDatabase(a, b);
              },
            },
          };
        },
      ],
      [
        'opening the new file',
        (d) => ({
          ...d,
          openLive: async () => {
            throw new Error('corrupt');
          },
        }),
      ],
    ];

    it.each(steps)('a failure while %s', async (_name, inject) => {
      const source = await seededExport();
      const db = await otherPhone();
      const before = await dumpDatabase(db);
      const result = await prepared(source.text);

      await expect(swapImport(result, inject(swapDeps()))).rejects.toThrow();
      await discardImport(result, { databases });

      // The app opens, on the old data, with the old photo and no new one.
      const reopened = await livePhone();
      expect(await dumpDatabase(reopened)).toEqual(before);
      expect(profileFileNames()).toEqual(['photo-old.jpg']);
      expect(await dbNames()).toEqual([DATABASE_FILE]);
    });

    it('a temporary database that is gone (the screen dropped it) fails the swap and the old data stays', async () => {
      const source = await seededExport();
      const db = await otherPhone();
      const before = await dumpDatabase(db);
      const result = await prepared(source.text);
      await databases.deleteDatabase(result.tempDbName);

      await expect(swapImport(result, swapDeps())).rejects.toThrow();

      const reopened = await livePhone();
      expect(await dumpDatabase(reopened)).toEqual(before);
      expect(profileFileNames()).toEqual(['photo-old.jpg']);
    });

    it('a photo left behind by a swap killed before cleanup is removed by the launch sweep', async () => {
      const source = await seededExport();
      await otherPhone();
      const result = await prepared(source.text);
      // Killed after the new file was in place: the old photo is still there.
      await databases.renameDatabase(DATABASE_FILE, 'dayhelper.pre-import.db');
      await databases.renameDatabase(result.tempDbName, DATABASE_FILE);
      await importFiles.writePhoto(
        result.photo!.fileName,
        result.photo!.base64,
      );

      await photoFiles.sweepPhotos(result.photo!.fileName);

      expect(profileFileNames()).toEqual([result.photo!.fileName]);
    });

    it('a failure after the new file is in place (removing the old photo, the pre-import copy) keeps the import and reports it', async () => {
      const source = await seededExport();
      await otherPhone();
      const result = await prepared(source.text);
      const reported: string[] = [];
      let deletes = 0;

      await swapImport(
        result,
        swapDeps({
          files: {
            ...importFiles,
            removePhoto: async (n) => {
              if (n === 'photo-old.jpg') throw new Error('x');
            },
          },
          databases: {
            ...databases,
            deleteDatabase: async (n) => {
              // The first call clears a stale copy before the swap; the second is the cleanup.
              if (n === PRE_IMPORT_FILE && ++deletes === 2)
                throw new Error('x');
              return databases.deleteDatabase(n);
            },
          },
          onCleanupError: (_e, step) => {
            reported.push(step);
          },
        }),
      );

      expect(reported).toEqual([
        'remove the old photo',
        'remove the pre-import copy',
      ]);
      expect(withoutPhoto(await dumpDatabase(await livePhone()))).toEqual(
        withoutPhoto(source.dump),
      );
    });

    it('an app killed between the two renames: only the pre-import file exists at launch, and the old data comes back', async () => {
      await seededExport();
      const db = await otherPhone();
      const before = await dumpDatabase(db);
      await databases.renameDatabase(DATABASE_FILE, PRE_IMPORT_FILE);
      expect(await databases.databaseExists(DATABASE_FILE)).toBe(false);

      await repairInterruptedSwap(databases);

      expect(await dumpDatabase(await livePhone())).toEqual(before);
      expect(await dbNames()).toEqual([DATABASE_FILE]);
    });

    it('an app killed after the new file is in place: both files exist at launch, the live one opens and the copy goes after', async () => {
      const source = await seededExport();
      await otherPhone();
      const result = await prepared(source.text);
      await databases.renameDatabase(DATABASE_FILE, PRE_IMPORT_FILE);
      await databases.renameDatabase(result.tempDbName, DATABASE_FILE);

      await repairInterruptedSwap(databases);
      const live = await livePhone();
      expect(
        (await live.get<{ name: string }>('SELECT name FROM patient'))?.name,
      ).toBe('Juniper Fernsby');
      expect(await dbNames()).toContain(PRE_IMPORT_FILE);
      await cleanupAfterImport(databases);

      expect(await dbNames()).toEqual([DATABASE_FILE]);
    });

    it('a temporary import database left by a closed app is swept at the next launch', async () => {
      const source = await seededExport();
      const result = await prepared(source.text);
      expect(await dbNames()).toContain(result.tempDbName);

      await cleanupAfterImport(databases);

      expect(await dbNames()).toEqual([DATABASE_FILE]);
    });
  });

  it('a file whose photo could not be read imports without a photo and says so in the counts', async () => {
    const { file } = await seededExport();
    const text = JSON.stringify({ ...file, photo: null });
    const result = await prepared(text);
    expect(result.counts.hasPhoto).toBe(false);
    expect(result.photo).toBeNull();
    await swapImport(result, swapDeps({ oldPhotoFile: null }));
    const live = await livePhone();
    expect(await live.get('SELECT photo_file FROM patient')).toEqual({
      photo_file: null,
    });
  });

  it('a text larger than the ceiling is refused before it is parsed, even when no size was reported', async () => {
    await seededExport();
    expect(await prepare(' '.repeat(26 * 1024 * 1024))).toEqual({
      ok: false,
      refusal: { kind: 'too-large', what: 'file' },
    });
  });

  it('criterion 1: a file over the size limit is refused by its size alone, one at the limit is not', async () => {
    const { text } = await seededExport();
    expect(checkImportSize(MAX_IMPORT_BYTES + 1)).toEqual({
      kind: 'too-large',
      what: 'file',
    });
    expect(checkImportSize(MAX_IMPORT_BYTES)).toBeNull();
    expect(checkImportSize(null)).toBeNull();
    const parse = jest.spyOn(JSON, 'parse');
    expect(
      await prepareImport(
        text,
        TODAY,
        { databases },
        {
          sizeBytes: MAX_IMPORT_BYTES + 1,
        },
      ),
    ).toEqual({ ok: false, refusal: { kind: 'too-large', what: 'file' } });
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(await dbNames()).toEqual([DATABASE_FILE]);
    // A file over the limit that is also from a newer app is reported as too large.
    const newer = JSON.stringify({ ...JSON.parse(text), schemaVersion: 99 });
    expect(
      await prepareImport(
        newer,
        TODAY,
        { databases },
        {
          sizeBytes: MAX_IMPORT_BYTES + 1,
        },
      ),
    ).toEqual({ ok: false, refusal: { kind: 'too-large', what: 'file' } });
  });

  it('criterion 2: a photo over the limit is refused as too large, one just under still imports', async () => {
    const { file } = await seededExport();
    const over = JSON.stringify({
      ...file,
      photo: {
        ...file.photo!,
        base64: 'A'.repeat(MAX_IMPORT_PHOTO_BASE64 + 4),
      },
    });
    expect(await prepare(over)).toEqual({
      ok: false,
      refusal: { kind: 'too-large', what: 'photo' },
    });
    const under = JSON.stringify({
      ...file,
      photo: { ...file.photo!, base64: 'A'.repeat(MAX_IMPORT_PHOTO_BASE64) },
    });
    const result = await prepared(under);
    expect(result.counts.hasPhoto).toBe(true);
    await discardImport(result, { databases });
  });

  it('criterion 3: JSON nested 100,000 levels deep is refused without parsing or crashing', async () => {
    await seededExport();
    const parse = jest.spyOn(JSON, 'parse');
    for (const text of [
      '['.repeat(100_000),
      '{"a":'.repeat(100_000),
      `${'['.repeat(100_000)}${']'.repeat(100_000)}`,
    ]) {
      expect(await prepare(text)).toEqual({
        ok: false,
        refusal: { kind: 'too-large', what: 'nesting' },
      });
    }
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(await dbNames()).toEqual([DATABASE_FILE]);
  });

  it('criterion 3: depth exactly at the limit is not refused for nesting, one deeper is', async () => {
    const at = `${'['.repeat(MAX_IMPORT_DEPTH)}${']'.repeat(MAX_IMPORT_DEPTH)}`;
    expect(await prepare(at)).toEqual({
      ok: false,
      refusal: { kind: 'not-an-export' },
    });
    const deeper = `[${at}]`;
    expect(await prepare(deeper)).toEqual({
      ok: false,
      refusal: { kind: 'too-large', what: 'nesting' },
    });
  });

  it('a newer-version file nested deeper than an export is today is still told to update the app', async () => {
    const { file } = await seededExport();
    const newer = JSON.stringify({
      ...file,
      formatVersion: 99,
      extra: JSON.parse(`${'['.repeat(20)}${']'.repeat(20)}`),
    });
    expect(await prepare(newer)).toEqual({
      ok: false,
      refusal: { kind: 'newer', what: 'format' },
    });
  });

  it('an oversized photo is named as such even when a row is also bad', async () => {
    const { file } = await seededExport();
    const broken = JSON.parse(JSON.stringify(file));
    broken.tables.journal_entries[0].energy_level = 9;
    broken.photo = {
      ...file.photo!,
      base64: 'A'.repeat(MAX_IMPORT_PHOTO_BASE64 + 4),
    };
    expect(await prepare(JSON.stringify(broken))).toEqual({
      ok: false,
      refusal: { kind: 'too-large', what: 'photo' },
    });
  });

  it('criterion 3: brackets and escaped quotes inside strings do not count as nesting', async () => {
    const { file } = await seededExport();
    const tricky = '[[[[[[[[[[{{{{{{{{{{ \\" ]]]]]]]]]]}}}}}}}}}}';
    const text = edit(file, (tables) => {
      tables.journal_entries[0].notes = tricky;
    });
    const result = await prepared(text);
    await discardImport(result, { databases });
  });

  it('criterion 4: a real export of two years of daily doses (about 30,000 rows) is still imported', async () => {
    const { file } = await seededExport();
    const big = JSON.parse(JSON.stringify(file));
    const template = big.tables.medication_doses[0] as Record<string, unknown>;
    const rows: Record<string, unknown>[] = [];
    for (let day = 0; day < 730; day += 1) {
      const date = new Date(Date.UTC(2026, 11, 4) - day * 86_400_000)
        .toISOString()
        .slice(0, 10);
      for (let slot = 0; slot < 41; slot += 1) {
        const time = `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 ? '30' : '00'}`;
        rows.push({
          ...template,
          id: `big-${day}-${slot}`,
          date,
          time_of_day: time,
          taken_at: null,
        });
      }
    }
    big.tables.medication_doses = rows;
    const text = JSON.stringify(big);
    expect(text.length).toBeGreaterThan(5 * 1024 * 1024);
    expect(text.length).toBeLessThan(MAX_IMPORT_BYTES);
    const result = await prepareImport(
      text,
      TODAY,
      { databases },
      {
        sizeBytes: text.length,
      },
    );
    if (!result.ok) throw new Error(JSON.stringify(result.refusal));
    expect(result.counts.doses).toBe(rows.length);
    await discardImport(result, { databases });
  }, 120_000);
});
