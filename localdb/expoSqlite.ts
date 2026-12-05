// The phone's database: expo-sqlite behind LocalDb. The only file that imports expo-sqlite (lint).
// Jest maps this module to testing/nodeSqlite.ts (jest.local.config.js).
import * as SQLite from 'expo-sqlite';
import { File } from 'expo-file-system';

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
    snapshot: async (fileName) => {
      const copy = new File(directoryUri(), fileName);
      if (copy.exists) copy.delete();
      await native.execAsync(`VACUUM INTO '${copy.uri.replace(/'/g, "''")}'`);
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

export async function openDatabase(fileName: string): Promise<LocalDb> {
  return wrap(await SQLite.openDatabaseAsync(fileName));
}

export async function moveDatabaseAside(
  fileName: string,
  asideName: string,
): Promise<void> {
  const target = new File(directoryUri(), asideName);
  if (target.exists) target.delete();
  new File(directoryUri(), fileName).move(target);
}
