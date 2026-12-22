import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { LATEST_VERSION, MIGRATIONS, type Migration } from './index';
import { migrate, readUserVersion } from '../migrate';
import { dumpDatabase } from '../dump';
import { openDatabase } from '../expoSqlite';
import type { LocalDb } from '../sqlite';
import { resetTestDatabases, testDatabase } from '../testing/nodeSqlite';

const SCHEMA_FILE = join(__dirname, '..', 'schema.sql');
const FIXTURE_V1 = join(__dirname, 'fixtures', 'v1.sql');

const TABLES = [
  'profile',
  'medications',
  'medication_schedule_times',
  'medication_doses',
  'medication_day_notes',
  'appointments',
  'appointment_occurrences',
  'care_routines',
  'care_routine_occurrences',
  'journal_entries',
];

// The schema as the file holds it, printed in a stable order: what localdb/schema.sql contains.
async function printSchema(db: LocalDb): Promise<string> {
  const rows = await db.all<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type DESC, name",
  );
  return (
    '-- Printed from a fresh database at the latest version by 0001_initial.test.ts\n' +
    '-- (npm run localdb:schema rewrites it). The test fails when it drifts from the migrations.\n\n' +
    rows.map((row) => `${row.sql};`).join('\n\n') +
    '\n'
  );
}

async function counts(db: LocalDb): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const table of TABLES) {
    const row = await db.get<{ n: number }>(
      `SELECT count(*) AS n FROM ${table}`,
    );
    out[table] = row?.n ?? 0;
  }
  return out;
}

beforeEach(() => resetTestDatabases());

describe('migration 1 (the whole local schema)', () => {
  it('fresh install: migrates a new file from 0 to the latest and equals schema.sql', async () => {
    const db = await openDatabase('fresh.db');
    expect(await readUserVersion(db)).toBe(0);

    expect(await migrate(db)).toEqual({ status: 'ready' });

    expect(await readUserVersion(db)).toBe(LATEST_VERSION);
    const printed = await printSchema(db);
    if (process.env.UPDATE_SCHEMA) writeFileSync(SCHEMA_FILE, printed);
    expect(printed).toBe(readFileSync(SCHEMA_FILE, 'utf8'));
    const tables = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual([...TABLES].sort());
  });

  it('criterion 2: a new database is built by one step to version 1, matches the saved snapshot and has no column for a score, weight, condition, diagnosis, dose amount or medicine category', async () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual([1]);
    const db = await openDatabase('one-step.db');
    await migrate(db);
    expect(await readUserVersion(db)).toBe(1);
    expect(await printSchema(db)).toBe(readFileSync(SCHEMA_FILE, 'utf8'));

    const columns: string[] = [];
    const tables = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    for (const { name } of tables) {
      const info = await db.all<{ name: string }>(`PRAGMA table_info(${name})`);
      columns.push(...info.map((column) => `${name}.${column.name}`));
    }
    expect(columns).toContain('medications.name');
    // A task's category (health, home, errands, personal) is the one category DayHelper stores.
    const removed =
      /score|frs|weight|condition|diagnos|dosage|strength|amount|categor/i;
    expect(columns.filter((column) => removed.test(column))).toEqual([
      'care_routines.category',
    ]);
  });

  it('criterion 1: the starting schema has a profile table and no patient table, at version 1 with no upgrade step, as the saved snapshot says', async () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual([1]);
    const db = await openDatabase('profile-table.db');
    await migrate(db);
    expect(await readUserVersion(db)).toBe(1);

    const tables = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    const names = tables.map((table) => table.name);
    expect(names).toContain('profile');
    expect(names).not.toContain('patient');
    const printed = await printSchema(db);
    expect(printed).toBe(readFileSync(SCHEMA_FILE, 'utf8'));
    expect(printed).not.toMatch(/patient/i);
  });

  it('sets the connection pragmas the app depends on (foreign keys on, synchronous full; journal_mode DELETE cannot show in memory)', async () => {
    const db = await openDatabase('pragmas.db');
    await migrate(db);
    expect(
      (await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))
        ?.foreign_keys,
    ).toBe(1);
    expect(
      (await db.get<{ synchronous: number }>('PRAGMA synchronous'))
        ?.synchronous,
    ).toBe(2);
  });

  it('writes nothing but empty tables on first launch', async () => {
    const db = await openDatabase('empty.db');
    await migrate(db);
    expect(Object.values(await counts(db)).every((n) => n === 0)).toBe(true);
  });

  it('runs again on a migrated file without changing it, and takes no snapshot', async () => {
    const db = await openDatabase('again.db');
    await migrate(db);
    expect(await migrate(db)).toEqual({ status: 'ready' });
    expect(testDatabase('dayhelper.pre-v1.db')).toBeUndefined();
  });

  it('upgrades a version-0 file that already holds unrelated tables, leaving them alone', async () => {
    const db = await openDatabase('unversioned.db');
    await db.exec(
      "CREATE TABLE unrelated (x TEXT); INSERT INTO unrelated VALUES ('keep me');",
    );

    expect(await migrate(db)).toEqual({ status: 'ready' });

    expect(await db.all('SELECT x FROM unrelated')).toEqual([{ x: 'keep me' }]);
    expect(await readUserVersion(db)).toBe(1);
  });

  it('the frozen v1 fixture loads at version 1 with a row in every table and passes the integrity checks', async () => {
    const db = await openDatabase('fixture.db');
    await migrate(db);
    await db.exec(readFileSync(FIXTURE_V1, 'utf8'));

    const rows = await counts(db);
    for (const table of TABLES)
      expect({ table, rows: rows[table] }).toEqual({
        table,
        rows: expect.any(Number),
      });
    expect(Object.values(rows).every((n) => n >= 1)).toBe(true);
    expect(await db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(
      (await db.get<{ quick_check: string }>('PRAGMA quick_check'))
        ?.quick_check,
    ).toBe('ok');
  });

  it('refuses what the schema forbids (an impossible date, a second patient)', async () => {
    const db = await openDatabase('checks.db');
    await migrate(db);
    await db.exec(readFileSync(FIXTURE_V1, 'utf8'));
    await expect(
      db.run('UPDATE journal_entries SET entry_date = ?', ['2026-02-30']),
    ).rejects.toThrow();
    await expect(
      db.run(
        "INSERT INTO profile (id, singleton, name, created_at, updated_at) VALUES ('x', 1, 'Two', 'a', 'a')",
      ),
    ).rejects.toThrow();
  });
});

describe('the runner', () => {
  // A later version that adds a column, so there is something to upgrade from version 1.
  const second: Migration = {
    version: 2,
    name: 'test_add_column',
    up: async (tx) => {
      await tx.exec('ALTER TABLE profile ADD COLUMN test_extra TEXT');
    },
  };

  async function fileAtV1WithData(name: string): Promise<LocalDb> {
    const db = await openDatabase(name);
    await migrate(db, MIGRATIONS);
    await db.exec(readFileSync(FIXTURE_V1, 'utf8'));
    return db;
  }

  it('criterion 3: the next upgrade of the DayHelper version 1 fixture loses nothing, and a snapshot is taken first', async () => {
    const db = await fileAtV1WithData('upgrade.db');
    const before = await counts(db);
    const { tables } = await dumpDatabase(db);
    expect(tables.profile).toMatchObject([{ name: 'Sam Rivera' }]);

    expect(await migrate(db, [...MIGRATIONS, second])).toEqual({
      status: 'ready',
    });

    expect(await readUserVersion(db)).toBe(2);
    expect(await counts(db)).toEqual(before);
    // Every value of every row, the added column aside.
    expect((await dumpDatabase(db)).tables).toEqual({
      ...tables,
      profile: [{ ...tables.profile![0], test_extra: null }],
    });
    expect(await db.all('PRAGMA foreign_key_check')).toEqual([]);
    // One consistent copy of the pre-update state, holding the old data at the old version.
    const snapshot = testDatabase('dayhelper.pre-v1.db');
    expect(snapshot?.pragma('user_version', { simple: true })).toBe(1);
    expect(
      snapshot?.prepare('SELECT count(*) AS n FROM profile').get(),
    ).toEqual({ n: 1 });
  });

  it('a failing migration changes nothing: version, tables and rows stay, and the result says failed', async () => {
    const db = await fileAtV1WithData('failing.db');
    const before = await counts(db);
    const failing: Migration = {
      version: 2,
      name: 'test_fails_half_way',
      up: async (tx) => {
        await tx.exec('ALTER TABLE profile ADD COLUMN half_done TEXT');
        await tx.exec('DELETE FROM medications');
        throw new Error('boom');
      },
    };

    const result = await migrate(db, [...MIGRATIONS, failing]);

    expect(result.status).toBe('failed');
    expect(result.status === 'failed' && result.error.message).toBe('boom');
    expect(await readUserVersion(db)).toBe(1);
    expect(await counts(db)).toEqual(before);
    const columns = await db.all<{ name: string }>(
      'PRAGMA table_info(profile)',
    );
    expect(columns.map((c) => c.name)).not.toContain('half_done');
    // The connection is usable afterwards, foreign keys back on.
    expect(
      (await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))
        ?.foreign_keys,
    ).toBe(1);
  });

  it('a migration that leaves a broken foreign key is rolled back', async () => {
    const db = await fileAtV1WithData('fk.db');
    const bad: Migration = {
      version: 2,
      name: 'test_breaks_foreign_key',
      up: async (tx) => {
        await tx.exec(
          "DELETE FROM medications WHERE id = '33333333-3333-4333-8333-333333333333'",
        );
      },
    };
    // With foreign keys off during the migration, the cascade does not run: orphans are caught.
    const result = await migrate(db, [...MIGRATIONS, bad]);
    expect(result.status).toBe('failed');
    expect(await readUserVersion(db)).toBe(1);
    expect((await counts(db)).medications).toBe(1);
  });

  it('a newer file is not touched: newer is reported and nothing is written', async () => {
    const db = await openDatabase('newer.db');
    await db.exec(
      'PRAGMA user_version = 5; CREATE TABLE from_the_future (x TEXT);',
    );
    const bytesBefore = testDatabase('newer.db')?.serialize();

    expect(await migrate(db)).toEqual({
      status: 'newer',
      fileVersion: 5,
      appVersion: LATEST_VERSION,
    });

    expect(testDatabase('newer.db')?.serialize().equals(bytesBefore!)).toBe(
      true,
    );
    expect(testDatabase('dayhelper.pre-v5.db')).toBeUndefined();
  });

  it('the generic dump reads any version, including a file the app cannot open', async () => {
    const db = await openDatabase('dump.db');
    await db.exec(
      "PRAGMA user_version = 9; CREATE TABLE odd (a TEXT, b INTEGER); INSERT INTO odd VALUES ('x', 2);",
    );
    expect(await dumpDatabase(db)).toEqual({
      format: 'dayhelper-dump',
      schemaVersion: 9,
      tables: { odd: [{ a: 'x', b: 2 }] },
    });
  });
});
