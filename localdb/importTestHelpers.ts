import { loadDevSeed } from './devSeed';
import type { LocalDb } from './sqlite';

// The demo record (dev seed), dated from the test clock's today.
export async function devSeedDummy(db: LocalDb): Promise<void> {
  await loadDevSeed(db, '2026-12-05');
}
