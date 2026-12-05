import type { LocalDb } from '../sqlite';
import { initial } from './0001_initial';

// One step from `version - 1` to `version`. Forward only (no down); `up` runs inside the runner's
// transaction, which sets user_version afterwards and checks the result (migrate.ts).
export interface Migration {
  version: number;
  name: string;
  up(tx: LocalDb): Promise<void>;
}

// In order; versions are 1, 2, 3... with no gaps. The last one is the version this app expects.
export const MIGRATIONS: readonly Migration[] = [initial];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
