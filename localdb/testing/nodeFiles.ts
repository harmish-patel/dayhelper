// The Jest photo files: an in-memory folder behind FileAdapter (jest.local.config.js maps
// ./expoFiles here). Never imported by app code.
import {
  PENDING_FILE,
  CorruptPendingRecord,
  parsePendingRecord,
  type CacheFiles,
  type PendingRecordStore,
} from '../deleteData';
import type { ExportFiles } from '../exportData';
import type { ImportFiles } from '../importData';
import { createPhotoFiles, type FileAdapter } from '../photoFiles';

// path -> content label. Files outside the profile folder (the picker's cache) are keyed by URI.
const files = new Map<string, string>();
const failing = { copyIn: false, remove: false };

export function resetTestFiles(): void {
  photoFiles.forgetLaunch();
  files.clear();
  cacheFiles.clear();
  documents.clear();
  cacheFolder.clear();
  picked.text = undefined;
  failing.copyIn = false;
  failing.remove = false;
}

// Puts a file where the picker would leave one.
export function putCachedFile(uri: string): void {
  files.set(uri, uri);
}

export function cachedFileUris(): string[] {
  return [...files.keys()].filter((uri) => uri.startsWith('file:///cache/'));
}

// Any file under the files directory, by path (`profile-failed-v1-1/photo-x.jpg`).
export function putFile(path: string): void {
  files.set(path, path);
}

// Every path under the files directory, sorted.
export function allFilePaths(): string[] {
  return [...files.keys()].sort();
}

export function putProfileFile(name: string): void {
  files.set(`profile/${name}`, name);
}

// The names in the profile folder, sorted.
export function profileFileNames(): string[] {
  return [...files.keys()]
    .filter((key) => key.startsWith('profile/'))
    .map((key) => key.slice('profile/'.length))
    .sort();
}

// The names of the files set aside by a start over (any `profile-failed-*` folder), sorted.
export function asideFileNames(): string[] {
  return [...files.keys()]
    .filter((key) => key.startsWith('profile-failed-'))
    .map((key) => key.slice(key.indexOf('/') + 1))
    .sort();
}

export function hasFile(uriOrPath: string): boolean {
  return files.has(uriOrPath);
}

export function failFileOperations(kind: 'copyIn' | 'remove', on = true): void {
  failing[kind] = on;
}

const adapter: FileAdapter = {
  copyIn: async (sourceUri, path) => {
    if (failing.copyIn) throw new Error('copy failed');
    files.set(path, sourceUri);
  },
  remove: async (path) => {
    if (failing.remove) throw new Error('remove failed');
    files.delete(path);
  },
  list: async (dir) =>
    [...files.keys()]
      .filter((key) => key.startsWith(`${dir}/`))
      .map((key) => key.slice(dir.length + 1)),
  uriOf: (path) => `file:///data/files/${path}`,
  move: async (from, to) => {
    const content = files.get(from);
    if (content === undefined) return;
    files.delete(from);
    files.set(to, content);
  },
  removeUri: async (uri) => {
    files.delete(uri);
  },
  removeDir: async (dir) => {
    if (failing.remove) throw new Error('remove failed');
    for (const key of [...files.keys()]) {
      if (key.startsWith(`${dir}/`)) files.delete(key);
    }
  },
  listDirs: async (parent) => {
    const prefix = parent === '' ? '' : `${parent}/`;
    const names = new Set<string>();
    for (const key of files.keys()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash > 0) names.add(rest.slice(0, slash));
    }
    return [...names];
  },
};

export const photoFiles = createPhotoFiles(adapter);

// Cache files the export writes, by URI, with their text.
const cacheFiles = new Map<string, string>();
export function cacheFileUris(): string[] {
  return [...cacheFiles.keys()];
}

export function cacheText(uri: string): string | undefined {
  return cacheFiles.get(uri);
}

export const exportFiles: ExportFiles = {
  readBase64: async (path) => {
    const content = files.get(path);
    return content === undefined
      ? null
      : Buffer.from(content).toString('base64');
  },
  writeCache: async (name, text) => {
    const uri = `file:///cache/${name}`;
    cacheFiles.set(uri, text);
    return uri;
  },
  removeUri: async (uri) => {
    cacheFiles.delete(uri);
    files.delete(uri);
  },
};

// The file the next "Import from a file" picker returns: its text, or null for a closed picker.
const picked: {
  text: string | null | undefined;
  size: number | null | undefined;
} = { text: undefined, size: undefined };
// `size` overrides what the file reports (so a test need not build a 25 MB text); null is a
// platform that cannot measure.
export function setPickedImportFile(
  text: string | null,
  size?: number | null,
): void {
  picked.text = text;
  picked.size = size;
}
export const importReads = { count: 0 };

export const importFiles: ImportFiles = {
  pick: async () => {
    if (picked.text === undefined || picked.text === null) return null;
    return 'content://picked/export.alsli.json';
  },
  readText: async (_uri, maxBytes) => {
    importReads.count += 1;
    const text = picked.text ?? '';
    if (maxBytes !== undefined && Buffer.byteLength(text) > maxBytes) {
      return null;
    }
    return text;
  },
  size: async () =>
    picked.size !== undefined
      ? picked.size
      : Buffer.byteLength(picked.text ?? ''),
  writePhoto: async (fileName, base64) => {
    if (failing.copyIn) throw new Error('write failed');
    files.set(`profile/${fileName}`, Buffer.from(base64, 'base64').toString());
  },
  removePhoto: async (fileName) => {
    if (failing.remove) throw new Error('remove failed');
    files.delete(`profile/${fileName}`);
  },
};

// The cache folder by file name (the export's leftovers) with each file's modification time, and
// the documents folder's loose files (the pending record and its temporary file), by name.
const cacheFolder = new Map<string, { text: string; modified: number }>();
const documents = new Map<string, string>();
const TEMP_PENDING_FILE = `${PENDING_FILE}.tmp`;

// Where expo-image-picker leaves the photos it copies.
export const PICKER_CACHE = 'file:///cache/ImagePicker/';

export function putCacheExport(name: string, modified = Date.now()): void {
  cacheFolder.set(name, { text: 'health data', modified });
}
export function cacheExportNames(): string[] {
  return [...cacheFolder.keys()].sort();
}
export function pendingRecordText(): string | undefined {
  return documents.get(PENDING_FILE);
}
export function putPendingRecordText(text: string): void {
  documents.set(PENDING_FILE, text);
}
export function putTempPendingText(text: string): void {
  documents.set(TEMP_PENDING_FILE, text);
}
export function hasTempPending(): boolean {
  return documents.has(TEMP_PENDING_FILE);
}

export const deleteCache: CacheFiles = {
  list: async () => [...cacheFolder.keys()],
  remove: async (name) => {
    cacheFolder.delete(name);
  },
  modifiedMs: async (name) => cacheFolder.get(name)?.modified ?? null,
  removePickerCache: async () => {
    for (const uri of [...files.keys()]) {
      if (uri.startsWith(PICKER_CACHE)) files.delete(uri);
    }
  },
};

export const pendingRecord: PendingRecordStore = {
  read: async () => {
    const text = documents.get(PENDING_FILE);
    if (text === undefined) {
      const temp = documents.get(TEMP_PENDING_FILE);
      return temp === undefined ? null : parsePendingRecord(temp);
    }
    const record = parsePendingRecord(text);
    if (!record) throw new CorruptPendingRecord();
    return record;
  },
  write: async (record) => {
    documents.set(TEMP_PENDING_FILE, JSON.stringify(record));
    documents.set(PENDING_FILE, documents.get(TEMP_PENDING_FILE) as string);
    documents.delete(TEMP_PENDING_FILE);
  },
  remove: async () => {
    documents.delete(PENDING_FILE);
  },
  discardTemp: async () => {
    documents.delete(TEMP_PENDING_FILE);
  },
};
