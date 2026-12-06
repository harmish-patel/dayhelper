import { PRE_IMPORT_FILE, type ImportDatabases } from './importData';
import type { PhotoFiles } from './photoFiles';
import { DATABASE_FILE } from './sqlite';

// Delete all my data (ARCHITECTURE.md section 8.5, L-D14, proposal 5.4): the files go, never
// `DELETE FROM`, and the app reopens empty. A crash at any point leaves the whole old data or the
// setup screen, never a half-deleted app.
//
// Two files say where a delete got to:
// - DELETING_FILE (the marker) is the old database under a new name. While it exists, the new
//   database has never been opened, so no new data can exist and the delete is safe to redo in full.
// - The pending record (a small JSON file, not a `.db` name, so no database sweep sees it) lists the
//   exact old copies still to be removed. It exists only once the marker is gone.

export const DELETING_FILE = 'alsli-lite.deleting.db';
export const PENDING_FILE = 'alsli-lite.delete-pending.json';
// What the export leaves in the cache if the app dies while the share sheet is open.
export const CACHE_EXPORT =
  /^(?:alsli-lite-.*\.alsli\.json|als-ally-.*\.json)$/;

export interface PendingRecord {
  // When the record was made (ms since the epoch). A listed file changed after it is newer data
  // that reuses a name, and is left alone.
  writtenAt: number;
  databases: string[];
  photoDirs: string[];
  cacheFiles: string[];
  // The modification time each listed database and cache file had when the record was made. A file
  // whose time is different now was made again under the same name and is left alone. This holds
  // when the phone's clock moved back, which the `writtenAt` comparison alone cannot handle (it
  // stays the rule for a name with no time here: a record from before this field, or no time).
  modified?: Record<string, number>;
}

// A record that is there but is not a record. It is the only read failure that drops the record.
export class CorruptPendingRecord extends Error {
  constructor() {
    super('The cleanup record cannot be read');
  }
}

export interface PendingRecordStore {
  // The record, or null when there is none. When the record file is missing but the temporary file
  // of a write killed between its two steps is whole, that is the record. Throws
  // CorruptPendingRecord for a record that is there and is not one; any other throw is an I/O
  // error that may pass.
  read(): Promise<PendingRecord | null>;
  // Whole or absent: written to a temporary name and renamed into place.
  write(record: PendingRecord): Promise<void>;
  // Removes the record.
  remove(): Promise<void>;
  // Removes the temporary file of a write the app was killed in. It is never read as the record.
  discardTemp(): Promise<void>;
}

export interface CacheFiles {
  // The names of the files in the cache folder.
  list(): Promise<string[]>;
  remove(name: string): Promise<void>;
  modifiedMs(name: string): Promise<number | null>;
  // Removes the image picker's cache folder (the profile photos it copied there).
  removePickerCache(): Promise<void>;
}

export interface DeleteDeps {
  databases: Pick<
    ImportDatabases,
    'renameDatabase' | 'deleteDatabase' | 'databaseExists' | 'listDatabases'
  > & { modifiedMs(fileName: string): Promise<number | null> };
  photos: Pick<
    PhotoFiles,
    'removeProfile' | 'listFailedDirs' | 'removeFailedDir'
  >;
  cache: CacheFiles;
  pendingRecord: PendingRecordStore;
  now(): number;
  // Closes the live connection (the caller has drained its queue).
  closeLive(): Promise<void>;
  // A step that failed (reported, never thrown unless it is a required step; see the result).
  onCleanupError?(error: unknown, step: string): void;
}

// 'deleted': the old data is gone, open a new empty database (old copies may be left for the next
//   launch). 'incomplete': past the point of no return and a required step failed; open nothing,
//   "Try again" finishes it at launch. 'failed': nothing was changed; reopen the old file.
export type DeleteOutcome = 'deleted' | 'incomplete' | 'failed';

// Steps 2 to 6. Every one is required: if one throws, the marker stays and nothing is opened.
// Returns the record, for step 7.
async function removeOldData(deps: DeleteDeps): Promise<PendingRecord> {
  const { databases, photos, cache, pendingRecord } = deps;
  // The live name's journal files too (a `-wal` left behind would be replayed into the new file).
  await databases.deleteDatabase(DATABASE_FILE);
  // Or `repairInterruptedSwap` would bring the old data back.
  await databases.deleteDatabase(PRE_IMPORT_FILE);
  // After the new database opens this folder may belong to new data.
  await photos.removeProfile();
  // The photos the picker copied to the cache are old health data too.
  await cache.removePickerCache();
  await pendingRecord.discardTemp();
  const writtenAt = deps.now();
  const databaseNames = (await databases.listDatabases()).filter(
    (name) => name !== DATABASE_FILE && name !== DELETING_FILE,
  );
  const cacheNames = (await cache.list()).filter((name) =>
    CACHE_EXPORT.test(name),
  );
  const modified: Record<string, number> = {};
  for (const name of databaseNames) {
    const ms = await databases.modifiedMs(name);
    if (ms !== null) modified[name] = ms;
  }
  for (const name of cacheNames) {
    const ms = await cache.modifiedMs(name);
    if (ms !== null) modified[name] = ms;
  }
  const record: PendingRecord = {
    writtenAt,
    databases: databaseNames,
    photoDirs: await photos.listFailedDirs(),
    cacheFiles: cacheNames,
    modified,
  };
  await pendingRecord.write(record);
  // The old records leave the phone here, before the new database can open.
  await databases.deleteDatabase(DELETING_FILE);
  return record;
}

// Step 7, best effort: deletes the names on the record and nothing else. A failure leaves the name
// on the record for the next launch. The record is rewritten once at the end, so a kill part-way
// never leaves it missing.
async function cleanUp(deps: DeleteDeps, record: PendingRecord): Promise<void> {
  const { databases, photos, cache, pendingRecord } = deps;
  const left: PendingRecord = {
    writtenAt: record.writtenAt,
    databases: [],
    photoDirs: [],
    cacheFiles: [],
    modified: {},
  };
  // A file changed since the record was made is new data under a reused name (a snapshot of the
  // same name, say): skipped and dropped. The time the record holds for the name is the one to
  // match; without one, a time after `writtenAt` counts as changed. No time from the system counts
  // as not changed.
  const isChanged = async (name: string, time: Promise<number | null>) => {
    const ms = await time;
    if (ms === null) return false;
    const recorded = record.modified?.[name];
    return recorded === undefined ? ms > record.writtenAt : ms !== recorded;
  };
  const keep = (name: string) => {
    const ms = record.modified?.[name];
    if (ms !== undefined && left.modified) left.modified[name] = ms;
  };
  for (const name of record.databases) {
    try {
      if (await isChanged(name, databases.modifiedMs(name))) continue;
      await databases.deleteDatabase(name);
    } catch (error) {
      deps.onCleanupError?.(error, `delete ${name}`);
      left.databases.push(name);
      keep(name);
    }
  }
  for (const name of record.photoDirs) {
    try {
      await photos.removeFailedDir(name);
    } catch (error) {
      deps.onCleanupError?.(error, `delete ${name}`);
      left.photoDirs.push(name);
    }
  }
  for (const name of record.cacheFiles) {
    try {
      if (await isChanged(name, cache.modifiedMs(name))) continue;
      await cache.remove(name);
    } catch (error) {
      deps.onCleanupError?.(error, `delete ${name}`);
      left.cacheFiles.push(name);
      keep(name);
    }
  }
  try {
    if (
      left.databases.length + left.photoDirs.length + left.cacheFiles.length ===
      0
    ) {
      await pendingRecord.remove();
    } else {
      await pendingRecord.write(left);
    }
  } catch (error) {
    deps.onCleanupError?.(error, 'update the cleanup record');
  }
}

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === 'string');

// The record as stored text; null for anything that is not a record.
export function parsePendingRecord(text: string): PendingRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.writtenAt !== 'number' ||
    !isNames(r.databases) ||
    !isNames(r.photoDirs) ||
    !isNames(r.cacheFiles)
  ) {
    return null;
  }
  return {
    writtenAt: r.writtenAt,
    databases: r.databases,
    photoDirs: r.photoDirs,
    cacheFiles: r.cacheFiles,
    modified: parseModified(r.modified),
  };
}

function parseModified(value: unknown): Record<string, number> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, number> = {};
  for (const [name, ms] of Object.entries(value)) {
    if (typeof ms === 'number') result[name] = ms;
  }
  return result;
}

// The delete. The caller closed nothing yet: `closeLive` does it, on the store's queue.
export async function deleteAllData(deps: DeleteDeps): Promise<DeleteOutcome> {
  const { databases } = deps;
  await deps.closeLive();
  // 1. The point of no return. The rename moves the main file first and then its journal files, so
  // a throw is judged by the files: no marker means nothing moved.
  try {
    await databases.renameDatabase(DATABASE_FILE, DELETING_FILE);
  } catch (error) {
    let moved = false;
    try {
      moved = await databases.databaseExists(DELETING_FILE);
    } catch (checkError) {
      // Cannot tell whether the marker is there. Reopening the old file could find a marker and
      // delete it behind the person's back, so nothing opens and "Try again" decides at launch.
      deps.onCleanupError?.(checkError, 'check the data set aside');
      return 'incomplete';
    }
    if (!moved) {
      deps.onCleanupError?.(error, 'set the data aside');
      return 'failed';
    }
  }
  let record: PendingRecord;
  try {
    record = await removeOldData(deps);
  } catch (error) {
    deps.onCleanupError?.(error, 'delete the data');
    return 'incomplete';
  }
  await cleanUp(deps, record);
  return 'deleted';
}

// At launch, before anything opens the database and before `repairInterruptedSwap`. Throws only
// when a required step of Case A fails (the caller shows its failed state and the marker stays).
export async function finishInterruptedDelete(deps: DeleteDeps): Promise<void> {
  const { databases, pendingRecord } = deps;
  if (await databases.databaseExists(DELETING_FILE)) {
    // Case A: the new database never opened, so nothing new can be lost. Any record found is
    // ignored and written again.
    await cleanUp(deps, await removeOldData(deps));
    return;
  }
  // Case B: the old data is gone; only the names on the record remain, and nothing else is touched
  // (not the live database, its journals, `profile/`, nor a name created after the delete).
  try {
    // The temporary file is read only when the record file is missing (a write killed between
    // its two steps), and removed once the cleanup has run.
    const record = await pendingRecord.read();
    if (record) await cleanUp(deps, record);
    await pendingRecord.discardTemp();
  } catch (error) {
    deps.onCleanupError?.(error, 'finish the cleanup');
    // A record that is not a record would be tried for ever; it names only old copies. Any other
    // failure may pass, so the record stays for the next launch.
    if (error instanceof CorruptPendingRecord) {
      await pendingRecord.remove().catch(() => undefined);
      await pendingRecord.discardTemp().catch(() => undefined);
    }
  }
}
