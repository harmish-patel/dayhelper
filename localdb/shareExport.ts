import {
  buildExport,
  exportFileName,
  serializeExport,
  type ExportFiles,
} from './exportData';
import type { LocalDb } from './sqlite';

export interface ShareDeps {
  files: ExportFiles;
  // Opens the share sheet for the file; resolves when it closes (expoShare.ts on the phone).
  // Returns false when sharing is not available on the phone.
  share: (uri: string, name: string) => Promise<boolean>;
  appVersion: string;
  now: () => string;
  today: () => string;
}

// Runs a read on the database: the store's serial queue in the app, the bare connection on the
// failure screens (no store there).
export type ReadDb = <T>(fn: (db: LocalDb) => Promise<T>) => Promise<T>;

// Builds the export on the queue (only that part holds it), then writes the cache file, shows the
// share sheet and deletes the file afterwards, in every case (sent, closed, failed).
export async function shareExport(
  read: ReadDb,
  deps: ShareDeps,
): Promise<'shared' | 'unavailable'> {
  const file = await read((db) =>
    buildExport(db, deps.files, {
      appVersion: deps.appVersion,
      now: deps.now(),
    }),
  );
  const name = exportFileName(deps.today());
  const uri = await deps.files.writeCache(name, serializeExport(file));
  try {
    return (await deps.share(uri, name)) ? 'shared' : 'unavailable';
  } finally {
    await deps.files.removeUri(uri).catch(() => undefined);
  }
}
