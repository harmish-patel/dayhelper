import type { LocalDb } from './sqlite';
import { readUserVersion } from './migrate';

// A copy of whatever the file holds, made without the app's own schema, so it works at any
// version, even a half-understood or newer one: every table's rows, by the file's own column
// names. This is what "Save a copy of my data" writes when the app cannot open the data. (The
// full export with its envelope and photo comes with the export story.)
export interface DataDump {
  format: 'alsli-lite-dump';
  schemaVersion: number;
  tables: Record<string, Record<string, unknown>[]>;
}

export async function dumpDatabase(db: LocalDb): Promise<DataDump> {
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const dump: DataDump = {
    format: 'alsli-lite-dump',
    schemaVersion: await readUserVersion(db),
    tables: {},
  };
  for (const { name } of tables) {
    dump.tables[name] = await db.all(
      `SELECT * FROM "${name.replace(/"/g, '""')}"`,
    );
  }
  return dump;
}
