import { useLocalDb, type DataStatus } from '../../../localdb/LocalDbProvider';

export type { DataStatus };

// Whether the phone's data is open and current, before any screen reads it: `loading`, `ready`,
// `failed` (a migration could not finish; the file stays at its last whole version) or `newer`
// (the file was saved by a newer app; nothing is written). `retry` runs the migrations again.
export function useDataStatus(): DataStatus & { retry(): Promise<void> } {
  const { status, retry } = useLocalDb();
  return { ...status, retry };
}
