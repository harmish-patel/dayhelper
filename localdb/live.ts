import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocalDb } from './LocalDbProvider';
import type { LocalDb } from './sqlite';
import type { TableName } from './store';

export type LiveQueryResult<T> = {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  refetch(): Promise<void>;
};

// `useQuery`'s semantics for the local data (proposal sections 3.2 and 3.3): no data and `loading`
// false while skipped (or while the database is not ready); `loading` true until the first answer;
// `refetch` re-runs without setting `loading`; the last data stays while it re-runs. It re-runs by
// itself after any write that declares one of `tables`. `key` names the query ("patient",
// ["medicationsForDate", date]): the same key shows the last result at once when a screen
// remounts, and a changed key reads again.
export function useLiveQuery<T>(
  key: string | readonly unknown[],
  tables: readonly TableName[],
  fn: (db: LocalDb) => Promise<T>,
  { skip = false }: { skip?: boolean } = {},
): LiveQueryResult<T> {
  const { store } = useLocalDb();
  const cacheKey = JSON.stringify(key);
  const cached = store?.cache.get(cacheKey) as T | undefined;
  const [state, setState] = useState<{
    key: string;
    data: T | undefined;
    loading: boolean;
    error: Error | undefined;
  }>({
    key: cacheKey,
    data: cached,
    loading: !skip && cached === undefined,
    error: undefined,
  });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const tablesKey = tables.join(',');

  const run = useCallback(
    async (alive: () => boolean) => {
      if (!store) return;
      try {
        const data = await store.read((db) => fnRef.current(db));
        if (!alive()) return;
        store.cache.set(cacheKey, data);
        setState({ key: cacheKey, data, loading: false, error: undefined });
      } catch (caught) {
        if (!alive()) return;
        setState((prev) => ({
          key: cacheKey,
          data: prev.key === cacheKey ? prev.data : undefined,
          loading: false,
          error: caught instanceof Error ? caught : new Error(String(caught)),
        }));
      }
    },
    [store, cacheKey],
  );

  useEffect(() => {
    if (skip || !store) return;
    let active = true;
    const alive = () => active;
    setState((prev) =>
      prev.key === cacheKey
        ? { ...prev, loading: prev.data === undefined }
        : {
            key: cacheKey,
            data: store.cache.get(cacheKey) as T | undefined,
            loading: true,
            error: undefined,
          },
    );
    void run(alive);
    const unsubscribe = store.subscribe(
      tablesKey.split(',') as TableName[],
      () => run(alive),
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [skip, store, cacheKey, tablesKey, run]);

  const refetch = useCallback(() => run(() => true), [run]);

  if (skip || !store) {
    return { data: undefined, loading: false, error: undefined, refetch };
  }
  return {
    data: state.key === cacheKey ? state.data : cached,
    loading: state.key === cacheKey ? state.loading : true,
    error: state.key === cacheKey ? state.error : undefined,
    refetch,
  };
}
