import type { LocalDb } from './sqlite';
import { MIGRATIONS, type Migration } from './migrations';

// What the runner found. `failed` leaves the file at the last whole version; `newer` wrote nothing.
export type MigrationResult =
  | { status: 'ready' }
  | { status: 'failed'; error: Error }
  | { status: 'newer'; fileVersion: number; appVersion: number };

export async function readUserVersion(db: LocalDb): Promise<number> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

// The runner, before any screen reads (ARCHITECTURE.md section 8.2; proposal section 2.1):
//  - a file written by a newer app is not touched (no pragma, no write);
//  - an older file with data is first copied (`alsli-lite.pre-v<v>.db`, one snapshot);
//  - each pending migration runs with foreign keys off (so a table can be rebuilt), inside
//    BEGIN IMMEDIATE: up, set user_version, foreign_key_check empty, quick_check ok, COMMIT.
//    Any error rolls back and stops, so the file is never half-migrated.
export async function migrate(
  db: LocalDb,
  migrations: readonly Migration[] = MIGRATIONS,
  // `snapshot: false` skips the pre-version copy: for a temporary import database, which has
  // nothing worth copying (importData.ts).
  options: { snapshot?: boolean } = {},
): Promise<MigrationResult> {
  const appVersion = migrations[migrations.length - 1]?.version ?? 0;
  try {
    const fileVersion = await readUserVersion(db);
    if (fileVersion > appVersion) {
      return { status: 'newer', fileVersion, appVersion };
    }

    // One whole file whenever no transaction is open, which is what backup copies.
    await db.exec(
      'PRAGMA foreign_keys = ON; PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL;',
    );
    if (fileVersion === appVersion) return { status: 'ready' };

    if (fileVersion > 0 && options.snapshot !== false) {
      await db.snapshot(`alsli-lite.pre-v${fileVersion}.db`);
    }

    for (const migration of migrations) {
      if (migration.version <= fileVersion) continue;
      await runOne(db, migration);
    }
    return { status: 'ready' };
  } catch (error) {
    return {
      status: 'failed',
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

async function runOne(db: LocalDb, migration: Migration): Promise<void> {
  // A no-op inside a transaction, so it is set before it.
  await db.exec('PRAGMA foreign_keys = OFF');
  try {
    await db.exec('BEGIN IMMEDIATE');
    try {
      await migration.up(db);
      await db.exec(`PRAGMA user_version = ${migration.version}`);
      const broken = await db.all('PRAGMA foreign_key_check');
      if (broken.length > 0) {
        throw new Error(
          `Migration ${migration.version} (${migration.name}) left ${broken.length} broken foreign key(s)`,
        );
      }
      const check = await db.get<{ quick_check: string }>('PRAGMA quick_check');
      if (check?.quick_check !== 'ok') {
        throw new Error(
          `Migration ${migration.version} (${migration.name}) failed the integrity check: ${check?.quick_check}`,
        );
      }
      await db.exec('COMMIT');
    } catch (error) {
      try {
        await db.exec('ROLLBACK');
      } catch {
        // Already closed by the failure itself.
      }
      throw error;
    }
  } finally {
    try {
      await db.exec('PRAGMA foreign_keys = ON');
    } catch {
      // Keep the migration's own error, not this one.
    }
  }
}
