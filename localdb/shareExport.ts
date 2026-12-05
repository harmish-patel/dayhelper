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
  // `title` is the share chooser's heading, `name` the file's name.
  share: (uri: string, name: string, title: string) => Promise<boolean>;
  // The chooser's heading: "Export my data", "Save a copy of my data".
  title: string;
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
  // writeCache removes its own partial file when it throws, so only a written file is removed here.
  let uri: string | null = null;
  try {
    uri = await deps.files.writeCache(name, serializeExport(file));
    return (await deps.share(uri, name, deps.title)) ? 'shared' : 'unavailable';
  } finally {
    if (uri !== null) await deps.files.removeUri(uri).catch(() => undefined);
  }
}
