// What Android's backup puts back (issue #86): the database file, its journal and the photo
// folder, restored before the first launch. There is no restore code in the app: the provider's
// runner opens whatever file is there, so these tests build the restored files and launch.
import { act, render, screen } from '@testing-library/react-native';
import Database from 'better-sqlite3';
import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Text } from 'react-native';

import { useLocalDb } from './LocalDbProvider';
import { migrate, readUserVersion } from './migrate';
import { MIGRATIONS } from './migrations';
import { dumpDatabase } from './dump';
import { openDatabase } from './expoSqlite';
import { photoFiles } from './expoFiles';
import { backupNative } from './backupNative';
import { DATABASE_FILE } from './sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import { hasFile, profileFileNames, putProfileFile } from './testing/nodeFiles';
import {
  DOCUMENTS,
  allFlagged,
  putPath,
  resetFakeBackup,
} from './testing/fakeBackupNative';
import {
  adoptTestDatabase,
  listDatabases,
  testDatabase,
} from './testing/nodeSqlite';

const FIXTURES = join(__dirname, 'migrations', 'fixtures');

beforeEach(() => {
  resetLocalDataForTests();
  resetFakeBackup();
});
afterAll(restoreLocalClock);

function Probe() {
  const { status } = useLocalDb();
  return (
    <Text testID="status">
      {status.status === 'newer'
        ? `newer ${status.fileVersion} ${status.appVersion}`
        : status.status}
    </Text>
  );
}

async function launch(): Promise<string> {
  await render(
    <LocalDbHarness any>
      <Probe />
    </LocalDbHarness>,
  );
  const node = await screen.findByTestId('status');
  return String(node.props.children);
}

// A restored file at schema version `version`, with that version's frozen fixture rows in it.
async function restoreFileAt(version: number): Promise<void> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(
    db,
    MIGRATIONS.filter((m) => m.version <= version),
  );
  await db.exec(readFileSync(join(FIXTURES, `v${version}.sql`), 'utf8'));
}

// The fixture versions on disk: v1.sql, v2.sql ...
const FIXTURE_VERSIONS = readdirSync(FIXTURES)
  .map((f) => /^v(\d+)\.sql$/.exec(f)?.[1])
  .filter((v): v is string => v !== undefined)
  .map(Number)
  .sort((a, b) => a - b);

describe('a restored backup', () => {
  it('criterion 3: a restored file newer than the app is left untouched and shows newer data', async () => {
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await db.exec(readFileSync(join(FIXTURES, 'v1.sql'), 'utf8'));
    const newer = MIGRATIONS.length + 5;
    await db.exec(`PRAGMA user_version = ${newer}`);
    const before = await dumpDatabase(db);
    const namesBefore = await listDatabases();

    expect(await launch()).toBe(`newer ${newer} ${MIGRATIONS.length}`);

    // Same bytes, same version, no snapshot, no second file.
    expect(await readUserVersion(db)).toBe(newer);
    expect(await dumpDatabase(db)).toEqual(before);
    expect(await listDatabases()).toEqual(namesBefore);
  });

  it.each(FIXTURE_VERSIONS)(
    'criterion 4: a restored version-%i file is snapshotted, migrated to the latest and keeps every row',
    async (version) => {
      await restoreFileAt(version);
      const db = (await openDatabase(DATABASE_FILE))!;
      const before = await db.get<{ n: number }>(
        'SELECT count(*) AS n FROM medication_doses',
      );

      expect(await launch()).toBe('ready');

      expect(await readUserVersion(db)).toBe(MIGRATIONS.length);
      const after = await db.get<{ n: number }>(
        'SELECT count(*) AS n FROM medication_doses',
      );
      expect(after).toEqual(before);
      expect(
        (await db.get<{ n: number }>('SELECT count(*) AS n FROM patient'))?.n,
      ).toBe(1);
      if (version < MIGRATIONS.length) {
        const snapshot = testDatabase(`alsli-lite.pre-v${version}.db`);
        expect(snapshot?.pragma('user_version', { simple: true })).toBe(
          version,
        );
      } else {
        expect(testDatabase(`alsli-lite.pre-v${version}.db`)).toBeUndefined();
      }
    },
  );

  it('criterion 1: a restored file with a profile opens to ready with the data and keeps the photo the profile names', async () => {
    await restoreFileAt(1);
    // The fixture's patient names photo-aaaa.jpg.
    putProfileFile('photo-aaaa.jpg');
    putProfileFile('photo-stray.jpg');

    expect(await launch()).toBe('ready');
    const db = (await openDatabase(DATABASE_FILE))!;
    const patient = await db.get<{ name: string; photo_file: string }>(
      'SELECT name, photo_file FROM patient',
    );
    expect(patient).toEqual({
      name: 'Margaret Chen',
      photo_file: 'photo-aaaa.jpg',
    });

    // The launch sweep keeps the named photo (and removes a file nothing names).
    await act(async () => {
      await photoFiles.sweepOnce(patient!.photo_file);
    });
    expect(profileFileNames()).toEqual(['photo-aaaa.jpg']);
    expect(hasFile('profile/photo-aaaa.jpg')).toBe(true);
  });

  it('criterion 3: an iOS restore of Documents/ (the database and profile/) opens to ready, keeps the photo, and the launch sweep leaves both unflagged', async () => {
    await restoreFileAt(MIGRATIONS.length);
    putProfileFile('photo-aaaa.jpg');
    // The restored layout on the phone: only what the backup held.
    putPath(`${DOCUMENTS}/SQLite/${DATABASE_FILE}`);
    putPath(`${DOCUMENTS}/profile/photo-aaaa.jpg`);
    backupNative()?.setExcludedFromBackup(
      `${DOCUMENTS}/SQLite/${DATABASE_FILE}`,
      true,
    );

    expect(await launch()).toBe('ready');

    expect(allFlagged()).toEqual([]);
    expect(hasFile('profile/photo-aaaa.jpg')).toBe(true);
  });

  it('criterion 4: an iOS restore of a copy newer than the app shows newer data and writes nothing to the database', async () => {
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await db.exec(readFileSync(join(FIXTURES, 'v1.sql'), 'utf8'));
    const newer = MIGRATIONS.length + 5;
    await db.exec(`PRAGMA user_version = ${newer}`);
    putPath(`${DOCUMENTS}/SQLite/${DATABASE_FILE}`);
    const before = await dumpDatabase(db);
    const namesBefore = await listDatabases();

    expect(await launch()).toBe(`newer ${newer} ${MIGRATIONS.length}`);

    expect(await readUserVersion(db)).toBe(newer);
    expect(await dumpDatabase(db)).toEqual(before);
    expect(await listDatabases()).toEqual(namesBefore);
  });

  it('a restore holding only the database file (no snapshots) opens to ready', async () => {
    await restoreFileAt(MIGRATIONS.length);

    expect(await listDatabases()).toEqual([DATABASE_FILE]);
    expect(await launch()).toBe('ready');
    expect(await listDatabases()).toEqual([DATABASE_FILE]);
  });

  it('a restored file with a hot journal from a transaction killed mid-commit opens to the pre-transaction state and ready', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'restore-journal-'));
    try {
      // The phone's file: journal_mode DELETE, the app's schema and the frozen rows. A tiny page
      // cache makes a big transaction spill pages into the database file before it commits, so
      // the file is half written while the journal holds the old pages.
      const source = join(dir, 'phone.db');
      const phone = new Database(source);
      phone.pragma('journal_mode = DELETE');
      phone.pragma('synchronous = FULL');
      phone.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
      phone.exec(readFileSync(join(FIXTURES, 'v1.sql'), 'utf8'));
      phone.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);

      // 300 committed diary entries with long notes, then a transaction that rewrites them all.
      const insert = phone.prepare(
        `INSERT INTO journal_entries (id, entry_date, overall_feeling, notes, created_at, updated_at)
         VALUES (?, date('2030-01-01', '+' || ? || ' days'), 'good', ?, 'a', 'a')`,
      );
      for (let i = 0; i < 300; i++)
        insert.run(`base-${i}`, i, `kept ${'x'.repeat(4000)}`);
      phone.pragma('cache_size = 2');
      phone.exec('BEGIN IMMEDIATE');
      phone.exec(
        `UPDATE journal_entries SET notes = 'lost ${'y'.repeat(4000)}' WHERE id LIKE 'base-%'`,
      );
      // The backup copies what is on disk now: the database and its hot journal.
      const restored = join(dir, 'restored.db');
      copyFileSync(source, restored);
      copyFileSync(`${source}-journal`, `${restored}-journal`);
      phone.exec('ROLLBACK');
      phone.close();

      // The first open of the restored pair rolls the interrupted write back.
      adoptTestDatabase(DATABASE_FILE, new Database(restored));

      expect(await launch()).toBe('ready');
      const db = await openDatabase(DATABASE_FILE);
      const count = async (where: string) =>
        (
          await db.get<{ n: number }>(
            `SELECT count(*) AS n FROM journal_entries WHERE ${where}`,
          )
        )?.n;
      expect(await count("notes LIKE 'lost%'")).toBe(0);
      expect(await count("notes LIKE 'kept%'")).toBe(300);
      expect(
        (await db.get<{ quick_check: string }>('PRAGMA quick_check'))
          ?.quick_check,
      ).toBe('ok');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
