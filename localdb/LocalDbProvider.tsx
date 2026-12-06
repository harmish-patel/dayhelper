import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { reportError } from '../shared/utils/reportError';
import { failedDatabaseName, repairBackupFlags } from './backupExclusion';
import {
  deleteCache,
  importFiles,
  pendingRecord,
  photoFiles,
} from './expoFiles';
import {
  deleteAllData,
  finishInterruptedDelete,
  type DeleteDeps,
  type DeleteOutcome,
} from './deleteData';
import * as databases from './expoSqlite';
import { moveDatabaseAside, openDatabase } from './expoSqlite';
import {
  cleanupAfterImport,
  repairInterruptedSwap,
  swapImport,
  type PreparedImportFile,
} from './importData';
import { getPatient } from './profile';
import { migrate, readUserVersion } from './migrate';
import { createStore, type LocalStore } from './store';
import { DATABASE_FILE, type LocalDb } from './sqlite';

// What the app knows about its data before any screen reads (ARCHITECTURE.md section 8.2).
export type DataStatus =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'failed'; message: string }
  | { status: 'newer'; fileVersion: number; appVersion: number };

type Value = {
  status: DataStatus;
  // Only while `ready`.
  store: LocalStore | null;
  // The open file in every state it could be opened in, for "Save a copy of my data".
  db: LocalDb | null;
  retry(): Promise<void>;
  // Moves the file aside (never deletes it) and opens a new empty one.
  startOver(): Promise<void>;
  // The schema version the file is at now, for a problem report. Null if it cannot be read.
  fileVersion(): Promise<number | null>;
  // Import's swap (importData.ts): once the queue has drained, the prepared temporary database
  // becomes the live one and a new store is made, so no open screen keeps the old data. A failure
  // leaves the old file open again and is rethrown.
  replaceDatabase(prepared: PreparedImportFile): Promise<void>;
  // Delete all my data (deleteData.ts): on the store's queue, then the store is retired and a new
  // empty database opens, so no open screen keeps an old record. 'incomplete' leaves the failed
  // state ("Try again" finishes the delete); 'failed' means nothing changed and the old file is
  // open again.
  deleteAllData(): Promise<DeleteOutcome>;
};

// What the delete runs over on the phone.
function deleteDeps(closeLive: () => Promise<void>): DeleteDeps {
  return {
    databases,
    photos: photoFiles,
    cache: deleteCache,
    pendingRecord,
    now: () => Date.now(),
    closeLive,
    onCleanupError: (error, step) => reportError(error, `delete: ${step}`),
  };
}

const LocalDbContext = createContext<Value | null>(null);

type State = {
  status: DataStatus;
  store: LocalStore | null;
  db: LocalDb | null;
};

// Opens the file if `current` is not open, then runs the runner. Never throws: a failure is a
// state to show.
async function openAndMigrate(current: LocalDb | null): Promise<State> {
  let db = current;
  try {
    if (!db) {
      // A delete the app was killed in finishes first: `repairInterruptedSwap` would otherwise put
      // the old data back from a leftover pre-import copy.
      await finishInterruptedDelete(deleteDeps(async () => {}));
      // A swap the app was killed in: the old data comes back before anything is opened.
      await repairInterruptedSwap(databases);
      // After both repairs, which rename files: every backup flag is put where it belongs (iOS).
      await repairBackupFlags();
      db = await openDatabase(DATABASE_FILE);
    }
    const result = await migrate(db);
    if (result.status === 'ready') {
      return { status: { status: 'ready' }, store: createStore(db), db };
    }
    if (result.status === 'newer') return { status: result, store: null, db };
    reportError(result.error, 'database migration');
    return {
      status: { status: 'failed', message: result.error.message },
      store: null,
      db,
    };
  } catch (error) {
    reportError(error, 'open database');
    return {
      status: {
        status: 'failed',
        message: error instanceof Error ? error.message : String(error),
      },
      store: null,
      db,
    };
  }
}

// Opens the database file and runs the migration runner before any child can read; children render
// in every state (the app's gate decides what to show) but `store` is set only when `ready`.
export function LocalDbProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({
    status: { status: 'loading' },
    store: null,
    db: null,
  });
  const dbRef = useRef<LocalDb | null>(null);
  const cleaned = useRef(false);

  const load = useCallback(async () => {
    const next = await openAndMigrate(dbRef.current);
    dbRef.current = next.db;
    setState(next);
    // Once per launch, when the data is ready: the copy of the data an import replaced and any
    // temporary import database.
    if (next.status.status === 'ready' && !cleaned.current) {
      cleaned.current = true;
      void cleanupAfterImport(databases);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Try again.
  const retry = useCallback(async () => {
    setState((prev) => ({
      ...prev,
      status: { status: 'loading' },
      store: null,
    }));
    await load();
  }, [load]);

  const startOver = useCallback(async () => {
    const current = dbRef.current;
    let version = 0;
    setState((prev) => ({
      ...prev,
      status: { status: 'loading' },
      store: null,
    }));
    try {
      if (current) {
        try {
          version = await readUserVersion(current);
        } catch {
          // An unreadable file is moved aside all the same.
        }
        await current.close();
        dbRef.current = null;
      }
      // A name no earlier copy has, so a second start-over never replaces the first.
      const stamp = `v${version}-${Date.now()}`;
      await moveDatabaseAside(DATABASE_FILE, failedDatabaseName(stamp));
      // The photos go with the set-aside database that names them; the new empty one has none,
      // and the orphan sweep would delete them otherwise. Best effort: the database is aside. The
      // photo move flags the new folder (expoFiles move), so nothing more is needed here.
      try {
        await photoFiles.setAside(`profile-failed-${stamp}`);
      } catch (error) {
        reportError(error, 'set profile photos aside');
      }
    } catch (error) {
      reportError(error, 'start over');
      // The original file is still there: open it again so the problem screen returns.
      await load();
      throw error;
    }
    await load();
  }, [load]);

  const fileVersion = useCallback(async () => {
    const current = dbRef.current;
    if (!current) return null;
    try {
      return await readUserVersion(current);
    } catch {
      return null;
    }
  }, []);

  const replaceDatabase = useCallback(
    async (prepared: PreparedImportFile) => {
      const store = state.store;
      const current = dbRef.current;
      if (!store || !current) throw new Error('The data is not ready');
      try {
        // On the store's queue: calls made meanwhile wait for the swap, and the swap waits for
        // any write in flight, so nothing is cut off mid-transaction.
        await store.read(async (db) => {
          const old = await getPatient(db);
          await swapImport(prepared, {
            databases,
            files: importFiles,
            oldPhotoFile: old?.photoFile ?? null,
            closeLive: () => current.close(),
            openLive: async () => {
              // expo-sqlite would create an empty file in its place and migrate it to ready.
              if (!(await databases.databaseExists(DATABASE_FILE))) {
                throw new Error('The imported data is missing');
              }
              const next = await openDatabase(DATABASE_FILE);
              const result = await migrate(next);
              if (result.status !== 'ready') {
                await next.close().catch(() => undefined);
                throw new Error('The imported data did not open');
              }
              dbRef.current = next;
            },
            onCleanupError: (error, step) =>
              reportError(error, `import: ${step}`),
          });
          // Calls queued behind the swap must not run on the closed connection.
          store.retire();
        });
      } catch (error) {
        reportError(error, 'import my data');
        // The old file is back in place (swapImport); open it again on a fresh connection. The old
        // connection is closed first unless the swap already closed it (a second one would leak).
        try {
          await current.close();
        } catch {
          // Already closed.
        }
        dbRef.current = null;
        await load();
        throw error;
      }
      await load();
    },
    [load, state.store],
  );

  const deleteAll = useCallback(async (): Promise<DeleteOutcome> => {
    const store = state.store;
    const current = dbRef.current;
    if (!store || !current) throw new Error('The data is not ready');
    // Set inside the queued call, so it is held in an object the compiler does not narrow.
    const result: { outcome: DeleteOutcome } = { outcome: 'failed' };
    try {
      // On the store's queue, like the import's swap: it waits for any write in flight.
      await store.read(async () => {
        try {
          result.outcome = await deleteAllData(
            deleteDeps(() => current.close()),
          );
        } finally {
          // The connection is closed by now in every outcome (`closeLive` runs first), so calls
          // queued behind the delete must not run on it. `load()` below opens a new store.
          store.retire();
        }
      });
    } catch (error) {
      reportError(error, 'delete all my data');
      result.outcome = 'failed';
      try {
        await current.close();
      } catch {
        // Already closed.
      }
    }
    const { outcome } = result;
    // The connection is closed in every case.
    dbRef.current = null;
    if (outcome === 'incomplete') {
      // Nothing opens until "Try again" has finished the delete (see finishInterruptedDelete).
      setState({
        status: {
          status: 'failed',
          message: 'Your data could not be fully deleted. Try again.',
        },
        store: null,
        db: null,
      });
      return outcome;
    }
    // 'deleted': a new empty file opens. 'failed': the old file opens again.
    await load();
    return outcome;
  }, [load, state.store]);

  const value = useMemo<Value>(
    () => ({
      ...state,
      retry,
      startOver,
      fileVersion,
      replaceDatabase,
      deleteAllData: deleteAll,
    }),
    [state, retry, startOver, fileVersion, replaceDatabase, deleteAll],
  );
  return (
    <LocalDbContext.Provider value={value}>{children}</LocalDbContext.Provider>
  );
}

export function useLocalDb(): Value {
  const value = useContext(LocalDbContext);
  if (!value) throw new Error('LocalDbProvider is missing');
  return value;
}
