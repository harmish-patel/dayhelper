// The database as the data layer sees it: a handful of async calls, so the same code runs on the
// phone (expoSqlite.ts) and in Jest (testing/nodeSqlite.ts, over better-sqlite3). Nothing outside
// those two files knows which one is behind it.
export type SqlParam = string | number | null;

export interface LocalDb {
  // Runs one or more statements with no parameters and no result (DDL, pragmas, BEGIN/COMMIT).
  exec(sql: string): Promise<void>;
  // Runs one statement with parameters and no result.
  run(sql: string, params?: SqlParam[]): Promise<void>;
  all<T = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[],
  ): Promise<T[]>;
  get<T = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[],
  ): Promise<T | undefined>;
  // BEGIN IMMEDIATE, `fn`, COMMIT; any throw rolls back and rethrows. One connection and the
  // serial queue (store.ts) make this safe: nothing else runs on the connection meanwhile.
  transaction<T>(fn: (tx: LocalDb) => Promise<T>): Promise<T>;
  // BEGIN (deferred: no write lock, so it works on a read-only, locked or newer file), `fn`, then
  // ROLLBACK (it only reads). For a consistent view across several reads.
  readTransaction<T>(fn: (tx: LocalDb) => Promise<T>): Promise<T>;
  // A consistent copy of the database as the file `fileName`, next to the database file, replacing
  // an older copy of that name (VACUUM INTO).
  snapshot(fileName: string): Promise<void>;
  close(): Promise<void>;
}

// What an adapter module (expoSqlite.ts, testing/nodeSqlite.ts) exports.
export interface DatabaseFiles {
  openDatabase(fileName: string): Promise<LocalDb>;
  // Renames the database file `fileName` to `asideName` (never deletes it). The database must be
  // closed first.
  moveDatabaseAside(fileName: string, asideName: string): Promise<void>;
  // Renames the database file `from` (and any journal beside it) to `to`, which must not exist
  // (an error, never an overwrite). The database must be closed first. Atomic: same folder.
  renameDatabase(from: string, to: string): Promise<void>;
  // Deletes the file and its journal files; a missing file is not an error.
  deleteDatabase(fileName: string): Promise<void>;
  databaseExists(fileName: string): Promise<boolean>;
  // When the file was last changed, in milliseconds since the epoch; null when the system gives no
  // time.
  modifiedMs(fileName: string): Promise<number | null>;
  // The names of the database files in the SQLite folder (journal files left out).
  listDatabases(): Promise<string[]>;
}

export const DATABASE_FILE = 'alsli-lite.db';
