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
// When each file was last changed (ms since the epoch); a test sets one with `setTestModified`.
const modified = new Map<string, number>();
const touch = (name: string) => modified.set(name, Date.now());

// Pretends the file `fileName` was last changed at `ms` (null: the system gave no time).
export function setTestModified(fileName: string, ms: number | null): void {
  if (ms === null) modified.delete(fileName);
  else modified.set(fileName, ms);
}

export function resetTestDatabases(): void {
  for (const db of [...files.values(), ...copies.values()]) {
    if (db.open) db.close();
  }
  files.clear();
  copies.clear();
  modified.clear();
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
      touch(name);
    },
    // Kept open in `files`, so the next open of the same name sees the data.
    close: async () => {},
  };
  return db;
}

// Puts an already open database (a file a test built on disk, say a restored backup) where the
// app will find it under `fileName`.
export function adoptTestDatabase(
  fileName: string,
  native: Database.Database,
): void {
  files.set(fileName, native);
  touch(fileName);
}

export async function openDatabase(fileName: string): Promise<LocalDb> {
  let native = files.get(fileName);
  if (!native || !native.open) {
    native = new Database(':memory:');
    files.set(fileName, native);
    touch(fileName);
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
  const time = modified.get(fileName);
  modified.delete(fileName);
  if (time !== undefined) modified.set(asideName, time);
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
  const time = modified.get(from);
  modified.delete(from);
  if (time !== undefined) modified.set(to, time);
}

export async function deleteDatabase(fileName: string): Promise<void> {
  for (const map of [files, copies]) {
    const native = map.get(fileName);
    if (native?.open) native.close();
    map.delete(fileName);
  }
  modified.delete(fileName);
}

export async function databaseExists(fileName: string): Promise<boolean> {
  return files.has(fileName) || copies.has(fileName);
}

export async function modifiedMs(fileName: string): Promise<number | null> {
  return modified.get(fileName) ?? null;
}

export async function listDatabases(): Promise<string[]> {
  return [...files.keys(), ...copies.keys()];
}
