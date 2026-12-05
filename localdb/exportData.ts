import { readUserVersion } from './migrate';
import type { LocalDb } from './sqlite';

// The one export code (ARCHITECTURE.md section 8.5, proposal 5.2): "Export my data" and the
// "Save a copy of my data" of the failure screens both call it, so there is one file format.
// It knows no schema: every table the file holds, by the file's own column names, so it works at
// any version, even a half-understood or newer one.

export const EXPORT_FORMAT = 'alsli-lite-export';
export const EXPORT_FORMAT_VERSION = 1;

// What the phone's files give the export (expoFiles.ts on the phone, testing/nodeFiles.ts in Jest).
export interface ExportFiles {
  // The content of a file under the app's files directory as base64, or null when it is missing.
  readBase64(path: string): Promise<string | null>;
  // Writes a text file into the cache; returns its URI.
  writeCache(name: string, text: string): Promise<string>;
  // Deletes a file by URI; a missing file is not an error.
  removeUri(uri: string): Promise<void>;
}

export interface ExportPhoto {
  fileName: string;
  mimeType: 'image/jpeg';
  base64: string;
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
  // Tables the file lists but whose rows could not be read (damaged file). Left out of `tables`;
  // present only when there are any, so an import can refuse the file clearly.
  unreadableTables?: string[];
  photo: ExportPhoto | null;
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

// The rows of one table in a stable order: by rowid; a table without one falls back to its
// primary key, and failing that to no ORDER BY.
async function readTable(db: LocalDb, name: string) {
  const table = quote(name);
  try {
    return await db.all(`SELECT * FROM ${table} ORDER BY rowid`);
  } catch {
    const columns = await db.all<{ name: string; pk: number }>(
      `PRAGMA table_info(${table})`,
    );
    const pk = columns
      .filter((c) => c.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map((c) => quote(c.name));
    return db.all(
      `SELECT * FROM ${table}${pk.length > 0 ? ` ORDER BY ${pk.join(', ')}` : ''}`,
    );
  }
}

// Reads everything in one deferred read transaction (a consistent view, no write lock, so it works
// on a file that is read-only, locked or newer). A table that cannot be read is listed in
// `unreadableTables` and the rest still export. The caller runs it on the store's serial queue,
// and only this: sharing the file must not hold the queue.
export async function buildExport(
  db: LocalDb,
  files: Pick<ExportFiles, 'readBase64'>,
  meta: { appVersion: string; now: string },
): Promise<ExportFile> {
  return db.readTransaction(async (tx) => {
    const names = await tx.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    const tables: ExportFile['tables'] = {};
    const unreadableTables: string[] = [];
    for (const { name } of names) {
      try {
        tables[name] = await readTable(tx, name);
      } catch {
        unreadableTables.push(name);
      }
    }

    let photo: ExportPhoto | null = null;
    const patient = tables.patient?.[0];
    const photoFile = patient?.photo_file;
    if (typeof photoFile === 'string' && photoFile !== '') {
      const base64 = await files.readBase64(`profile/${photoFile}`);
      if (base64 !== null) {
        photo = { fileName: photoFile, mimeType: 'image/jpeg', base64 };
      }
    }

    return {
      format: EXPORT_FORMAT,
      formatVersion: EXPORT_FORMAT_VERSION,
      schemaVersion: await readUserVersion(tx),
      appVersion: meta.appVersion,
      exportedAt: meta.now,
      tables,
      ...(unreadableTables.length > 0 ? { unreadableTables } : {}),
      photo,
    };
  });
}

// Fixed key order, so the same data gives the same text apart from `exportedAt`.
export function serializeExport(file: ExportFile): string {
  return JSON.stringify(
    {
      format: file.format,
      formatVersion: file.formatVersion,
      schemaVersion: file.schemaVersion,
      appVersion: file.appVersion,
      exportedAt: file.exportedAt,
      tables: file.tables,
      ...(file.unreadableTables
        ? { unreadableTables: file.unreadableTables }
        : {}),
      photo: file.photo,
    },
    null,
    2,
  );
}

export function exportFileName(today: string): string {
  return `alsli-lite-${today}.alsli.json`;
}
