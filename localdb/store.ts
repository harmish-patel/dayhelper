import { reportError } from '../shared/utils/reportError';
import { createQueue } from './queue';
import type { LocalDb } from './sqlite';

// The tables a write declares it changed and a live query declares it reads.
export type TableName =
  | 'patient'
  | 'functional_assessments'
  | 'medications'
  | 'medication_schedule_times'
  | 'medication_doses'
  | 'medication_day_notes'
  | 'appointments'
  | 'appointment_occurrences'
  | 'care_routines'
  | 'care_routine_occurrences'
  | 'journal_entries';

type Listener = { tables: readonly TableName[]; rerun: () => Promise<void> };

// What replaces Apollo's cache: one serial queue for every call, and a refresh after every write
// (proposal section 3.3). A write declares the tables it changes; once it commits, every mounted
// live query reading one of them re-runs, and the write resolves after those re-runs settle (a
// failed re-run is logged, not thrown). A failed write refreshes nothing. Top-up (a read that
// writes rows every reader would make) is a `read`, so it never refreshes: no read-write loop.
export interface LocalStore {
  db: LocalDb;
  read<T>(fn: (db: LocalDb) => Promise<T>): Promise<T>;
  write<T>(
    tables: readonly TableName[],
    fn: (db: LocalDb) => Promise<T>,
  ): Promise<T>;
  // For useLiveQuery: `rerun` is called after a write touching one of `tables`.
  subscribe(
    tables: readonly TableName[],
    rerun: () => Promise<void>,
  ): () => void;
  // The last result of each live query, so a screen that remounts shows it at once.
  cache: Map<string, unknown>;
  // After an import replaced the file this store was reading: calls still waiting in its queue
  // fail with a clear error instead of running on the closed connection. Call it as the last step
  // of the swap, on the queue.
  retire(): void;
}

export const DATA_REPLACED_MESSAGE =
  'Your data was replaced while this was waiting. Try again.';

export function createStore(db: LocalDb): LocalStore {
  const queue = createQueue();
  const listeners = new Set<Listener>();
  const cache = new Map<string, unknown>();
  let retired = false;
  const run = <T>(fn: (db: LocalDb) => Promise<T>) =>
    queue(async () => {
      if (retired) throw new Error(DATA_REPLACED_MESSAGE);
      return fn(db);
    });

  return {
    db,
    cache,
    retire: () => {
      retired = true;
    },
    read: (fn) => run(fn),
    write: async (tables, fn) => {
      const result = await run(fn);
      const touched = [...listeners].filter((listener) =>
        listener.tables.some((table) => tables.includes(table)),
      );
      await Promise.all(
        touched.map((listener) =>
          listener.rerun().catch((error) => reportError(error, 'live query')),
        ),
      );
      return result;
    },
    subscribe: (tables, rerun) => {
      const listener = { tables, rerun };
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
