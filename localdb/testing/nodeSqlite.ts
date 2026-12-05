// The Jest database: better-sqlite3 behind LocalDb (jest.local.config.js maps ./expoSqlite here).
// Never imported by app code, so the device bundle holds no Node-only module.
//
// A "file" lives in memory under its name for as long as the test run keeps it, so closing and
// opening the same name again (a phone's relaunch) finds the same data. `resetTestDatabases()`
// forgets them all; a test calls it first.
import Database from 'better-sqlite3';

import type { LocalDb, SqlParam } from '../sqlite';

const files = new Map<string, Database.Database>();
const copies = new Map<string, Database.Database>();

export function resetTestDatabases(): void {
  for (const db of [...files.values(), ...copies.values()]) {
    if (db.open) db.close();
  }
  files.clear();
  copies.clear();
}

// The database a test sees behind a file name (a snapshot is under its own name).
export function testDatabase(fileName: string): Database.Database | undefined {
  return files.get(fileName) ?? copies.get(fileName);
}

// The names of the files set aside by a start over.
export function asideNames(): string[] {
  return [...copies.keys()].filter((name) =>
    name.startsWith('alsli-lite.failed-'),
  );
}

function wrap(native: Database.Database): LocalDb {
  const db: LocalDb = {
    exec: async (sql) => {
      native.exec(sql);
    },
    run: async (sql, params = []) => {
      native.prepare(sql).run(...params);
    },
    all: async <T>(sql: string, params: SqlParam[] = []) =>
      native.prepare(sql).all(...params) as T[],
    get: async <T>(sql: string, params: SqlParam[] = []) =>
      native.prepare(sql).get(...params) as T | undefined,
    transaction: async <T>(fn: (tx: LocalDb) => Promise<T>) => {
      native.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(db);
        native.exec('COMMIT');
        return result;
      } catch (error) {
        if (native.inTransaction) native.exec('ROLLBACK');
        throw error;
      }
    },
    readTransaction: async <T>(fn: (tx: LocalDb) => Promise<T>) => {
      native.exec('BEGIN');
      try {
        return await fn(db);
      } finally {
        if (native.inTransaction) native.exec('ROLLBACK');
      }
    },
    snapshot: async (name) => {
      const old = copies.get(name);
      if (old?.open) old.close();
      // better-sqlite3 serializes a database to a Buffer, which opens as a new database.
      copies.set(name, new Database(native.serialize()));
    },
    // Kept open in `files`, so the next open of the same name sees the data.
    close: async () => {},
  };
  return db;
}

export async function openDatabase(fileName: string): Promise<LocalDb> {
  let native = files.get(fileName);
  if (!native || !native.open) {
    native = new Database(':memory:');
    files.set(fileName, native);
  }
  return wrap(native);
}

export async function moveDatabaseAside(
  fileName: string,
  asideName: string,
): Promise<void> {
  const native = files.get(fileName);
  if (!native) return;
  if (copies.has(asideName)) throw new Error(`${asideName} already exists`);
  files.delete(fileName);
  copies.set(asideName, native);
}

// Renames in the test "folder": a database lives in `files` or, once snapshotted or set aside, in
// `copies`; after a rename it is a plain file under its new name.
export async function renameDatabase(from: string, to: string): Promise<void> {
  if (files.has(to) || copies.has(to)) throw new Error(`${to} already exists`);
  const native = files.get(from) ?? copies.get(from);
  if (!native) throw new Error(`${from} does not exist`);
  files.delete(from);
  copies.delete(from);
  files.set(to, native);
}

export async function deleteDatabase(fileName: string): Promise<void> {
  for (const map of [files, copies]) {
    const native = map.get(fileName);
    if (native?.open) native.close();
    map.delete(fileName);
  }
}

export async function databaseExists(fileName: string): Promise<boolean> {
  return files.has(fileName) || copies.has(fileName);
}

export async function listDatabases(): Promise<string[]> {
  return [...files.keys(), ...copies.keys()];
}
