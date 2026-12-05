import type { LocalDb } from './sqlite';
import { readUserVersion } from './migrate';

// A copy of whatever the file holds, made without the app's own schema, so it works at any
// version, even a half-understood or newer one: every table's rows, by the file's own column
// names. A test helper only: nothing the person can save uses this format; the one export file
// is exportData.ts's (the dev seed and migration tests compare databases with this).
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
