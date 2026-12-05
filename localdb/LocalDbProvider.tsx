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
import { photoFiles } from './expoFiles';
import { openDatabase, moveDatabaseAside } from './expoSqlite';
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
};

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
    db ??= await openDatabase(DATABASE_FILE);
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

  const load = useCallback(async () => {
    const next = await openAndMigrate(dbRef.current);
    dbRef.current = next.db;
    setState(next);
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
      await moveDatabaseAside(DATABASE_FILE, `alsli-lite.failed-${stamp}.db`);
      // The photos go with the set-aside database that names them; the new empty one has none,
      // and the orphan sweep would delete them otherwise. Best effort: the database is aside.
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

  const value = useMemo<Value>(
    () => ({ ...state, retry, startOver, fileVersion }),
    [state, retry, startOver, fileVersion],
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
