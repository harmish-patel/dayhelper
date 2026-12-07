// The phone's photo files: expo-file-system behind FileAdapter (photoFiles.ts). The only file
// importing expo-file-system for photos. Jest maps this module to testing/nodeFiles.ts.
import { Directory, File, Paths } from 'expo-file-system';

import {
  PENDING_FILE,
  CorruptPendingRecord,
  parsePendingRecord,
  type CacheFiles,
  type PendingRecordStore,
} from './deleteData';
import type { ExportFiles } from './exportData';
import type { ImportFiles } from './importData';
import { applyBackupPolicy } from './backupExclusion';
import { createPhotoFiles, type FileAdapter } from './photoFiles';

// Under the documents directory (`files/` on Android), which backup covers; the cache does not.
const adapter: FileAdapter = {
  copyIn: async (sourceUri, path) => {
    const parts = path.split('/');
    const name = parts.pop() as string;
    const dir = new Directory(Paths.document, ...parts);
    dir.create({ intermediates: true, idempotent: true });
    await new File(sourceUri).copy(new File(dir, name));
  },
  remove: async (path) => {
    const file = new File(Paths.document, ...path.split('/'));
    if (file.exists) file.delete();
  },
  list: async (dir) => {
    const folder = new Directory(Paths.document, dir);
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((entry): entry is File => entry instanceof File)
      .map((file) => file.name);
  },
  uriOf: (path) => new File(Paths.document, ...path.split('/')).uri,
  move: async (from, to) => {
    const parts = to.split('/');
    const name = parts.pop() as string;
    const dir = new Directory(Paths.document, ...parts);
    dir.create({ intermediates: true, idempotent: true });
    await new File(Paths.document, ...from.split('/')).move(
      new File(dir, name),
    );
    // Start over moves photos into `profile-failed-*`, which is out of the iPhone's backup.
    await applyBackupPolicy(to);
  },
  removeUri: async (uri) => {
    const file = new File(uri);
    if (file.exists) file.delete();
  },
  removeDir: async (dir) => {
    const folder = new Directory(Paths.document, ...dir.split('/'));
    if (folder.exists) folder.delete();
  },
  listDirs: async (parent) => {
    const folder = new Directory(
      Paths.document,
      ...parent.split('/').filter(Boolean),
    );
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((entry): entry is Directory => entry instanceof Directory)
      .map((dir) => dir.name);
  },
};

export const photoFiles = createPhotoFiles(adapter);

// What the export needs: the profile photo's bytes (documents directory) and a throwaway copy of
// the export file in the cache (never backed up, deleted after the share sheet).
export const exportFiles: ExportFiles = {
  readBase64: async (path) => {
    const file = new File(Paths.document, ...path.split('/'));
    return file.exists ? await file.base64() : null;
  },
  writeCache: async (name, text) => {
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    try {
      file.create();
      file.write(text);
    } catch (error) {
      // A partial file (disk full) must not stay behind in the cache.
      try {
        if (file.exists) file.delete();
      } catch {
        // Nothing more to do.
      }
      throw error;
    }
    return file.uri;
  },
  removeUri: async (uri) => {
    const file = new File(uri);
    if (file.exists) file.delete();
  },
};

// What the import needs: the system file picker, Android's or iOS's (any type: `.alsli.json` has no registered
// type, so the file is judged by its content), its text, and the profile photo's file.
export const importFiles: ImportFiles = {
  pick: async () => {
    const result = await File.pickFileAsync({});
    if (result.canceled) return null;
    return result.result.uri;
  },
  readText: async (uri, maxBytes) => {
    const file = new File(uri);
    if (maxBytes !== undefined) {
      // Counted chunk by chunk and thrown away, so a huge file never sits in memory.
      const reader = file.readableStream().getReader();
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return null;
        }
      }
    }
    return file.text();
  },
  // null (never 0) when the size cannot be measured, e.g. a content:// URI that reports nothing.
  size: async (uri) => {
    try {
      const bytes = new File(uri).size;
      return typeof bytes === 'number' && bytes > 0 ? bytes : null;
    } catch {
      return null;
    }
  },
  writePhoto: async (fileName, base64) => {
    const dir = new Directory(Paths.document, 'profile');
    dir.create({ intermediates: true, idempotent: true });
    const file = new File(dir, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(base64, { encoding: 'base64' });
  },
  removePhoto: async (fileName) => {
    const file = new File(Paths.document, 'profile', fileName);
    if (file.exists) file.delete();
  },
};

// What Delete all my data needs besides the database files: the export's leftovers in the cache,
// and the pending-cleanup record in the documents folder (written to a temporary name and renamed,
// so it is whole or absent).
export const deleteCache: CacheFiles = {
  list: async () => {
    const folder = new Directory(Paths.cache);
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((entry): entry is File => entry instanceof File)
      .map((file) => file.name);
  },
  remove: async (name) => {
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
  },
  modifiedMs: async (name) =>
    new File(Paths.cache, name).modificationTime ?? null,
  // expo-image-picker copies a chosen or taken photo into this folder of the cache.
  removePickerCache: async () => {
    const folder = new Directory(Paths.cache, 'ImagePicker');
    if (folder.exists) folder.delete();
  },
};

const TEMP_PENDING_FILE = `${PENDING_FILE}.tmp`;

export const pendingRecord: PendingRecordStore = {
  read: async () => {
    const file = new File(Paths.document, PENDING_FILE);
    if (!file.exists) {
      // A write killed after it deleted the old record and before it moved the new one in.
      const temp = new File(Paths.document, TEMP_PENDING_FILE);
      return temp.exists ? parsePendingRecord(await temp.text()) : null;
    }
    const record = parsePendingRecord(await file.text());
    if (!record) throw new CorruptPendingRecord();
    return record;
  },
  write: async (record) => {
    const temp = new File(Paths.document, TEMP_PENDING_FILE);
    if (temp.exists) temp.delete();
    temp.create();
    temp.write(JSON.stringify(record));
    await applyBackupPolicy(TEMP_PENDING_FILE);
    const live = new File(Paths.document, PENDING_FILE);
    if (live.exists) live.delete();
    await temp.move(live);
    await applyBackupPolicy(PENDING_FILE);
  },
  remove: async () => {
    const live = new File(Paths.document, PENDING_FILE);
    if (live.exists) live.delete();
  },
  discardTemp: async () => {
    const temp = new File(Paths.document, TEMP_PENDING_FILE);
    if (temp.exists) temp.delete();
  },
};
