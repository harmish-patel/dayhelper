// The phone's database: expo-sqlite behind LocalDb. The only file that imports expo-sqlite (lint).
// Jest maps this module to testing/nodeSqlite.ts (jest.local.config.js).
import * as SQLite from 'expo-sqlite';
import { Directory, File } from 'expo-file-system';

import type { LocalDb, SqlParam } from './sqlite';

function wrap(native: SQLite.SQLiteDatabase): LocalDb {
  const db: LocalDb = {
    exec: (sql) => native.execAsync(sql),
    run: async (sql, params = []) => {
      await native.runAsync(sql, params);
    },
    all: <T>(sql: string, params: SqlParam[] = []) =>
      native.getAllAsync<T>(sql, params),
    get: async <T>(sql: string, params: SqlParam[] = []) =>
      (await native.getFirstAsync<T>(sql, params)) ?? undefined,
    transaction: async <T>(fn: (tx: LocalDb) => Promise<T>) => {
      await native.execAsync('BEGIN IMMEDIATE');
      try {
        const result = await fn(db);
        await native.execAsync('COMMIT');
        return result;
      } catch (error) {
        try {
          await native.execAsync('ROLLBACK');
        } catch {
          // Nothing open to roll back (the failure was the BEGIN or COMMIT itself).
        }
        throw error;
      }
    },
    readTransaction: async <T>(fn: (tx: LocalDb) => Promise<T>) => {
      await native.execAsync('BEGIN');
      try {
        return await fn(db);
      } finally {
        try {
          await native.execAsync('ROLLBACK');
        } catch {
          // Nothing open to end (the failure was the BEGIN itself).
        }
      }
    },
    snapshot: async (fileName) => {
      const copy = new File(directoryUri(), fileName);
      if (copy.exists) copy.delete();
      // A plain path: SQLite reads a file:// name only when URI handling is on.
      await native.execAsync(
        `VACUUM INTO '${directoryPath(fileName).replace(/'/g, "''")}'`,
      );
    },
    close: () => native.closeAsync(),
  };
  return db;
}

// `files/SQLite/` on Android, as a file:// URI.
function directoryUri(): string {
  const dir = String(SQLite.defaultDatabaseDirectory);
  return dir.startsWith('file://') ? dir : `file://${dir}`;
}

function directoryPath(fileName: string): string {
  const dir = directoryUri().replace(/^file:\/\//, '');
  return `${decodeURI(dir).replace(/\/+$/, '')}/${fileName}`;
}

export async function openDatabase(fileName: string): Promise<LocalDb> {
  return wrap(await SQLite.openDatabaseAsync(fileName));
}

// Moves the file and any journal/WAL/shm beside it to `asideName`. Never deletes: a name that is
// taken is an error, not an overwrite.
export async function moveDatabaseAside(
  fileName: string,
  asideName: string,
): Promise<void> {
  const suffixes = ['', '-journal', '-wal', '-shm'];
  if (suffixes.some((s) => new File(directoryUri(), asideName + s).exists)) {
    throw new Error(`${asideName} already exists`);
  }
  for (const suffix of suffixes) {
    const source = new File(directoryUri(), fileName + suffix);
    if (source.exists)
      await source.move(new File(directoryUri(), asideName + suffix));
  }
}

const SUFFIXES = ['', '-journal', '-wal', '-shm'];

export async function renameDatabase(from: string, to: string): Promise<void> {
  if (SUFFIXES.some((s) => new File(directoryUri(), to + s).exists)) {
    throw new Error(`${to} already exists`);
  }
  // A missing source is an error, never a quiet no-op: the caller would carry on as if it moved.
  if (!new File(directoryUri(), from).exists) {
    throw new Error(`${from} does not exist`);
  }
  for (const suffix of SUFFIXES) {
    const source = new File(directoryUri(), from + suffix);
    // File.move is asynchronous (expo-file-system 57): the next rename must not start before it ends.
    if (source.exists) await source.move(new File(directoryUri(), to + suffix));
  }
}

export async function deleteDatabase(fileName: string): Promise<void> {
  for (const suffix of SUFFIXES) {
    const file = new File(directoryUri(), fileName + suffix);
    if (file.exists) file.delete();
  }
}

export async function databaseExists(fileName: string): Promise<boolean> {
  return new File(directoryUri(), fileName).exists;
}

export async function modifiedMs(fileName: string): Promise<number | null> {
  return new File(directoryUri(), fileName).modificationTime ?? null;
}

export async function listDatabases(): Promise<string[]> {
  const folder = new Directory(directoryUri());
  if (!folder.exists) return [];
  return folder
    .list()
    .filter((entry): entry is File => entry instanceof File)
    .map((file) => file.name)
    .filter((name) => name.endsWith('.db'));
}
