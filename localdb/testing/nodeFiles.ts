// The Jest photo files: an in-memory folder behind FileAdapter (jest.local.config.js maps
// ./expoFiles here). Never imported by app code.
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
  picked.text = undefined;
  failing.copyIn = false;
  failing.remove = false;
}

// Puts a file where the picker would leave one.
export function putCachedFile(uri: string): void {
  files.set(uri, uri);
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
const picked: { text: string | null | undefined } = { text: undefined };
export function setPickedImportFile(text: string | null): void {
  picked.text = text;
}

export const importFiles: ImportFiles = {
  pick: async () => {
    if (picked.text === undefined || picked.text === null) return null;
    return 'content://picked/export.alsli.json';
  },
  readText: async () => picked.text ?? '',
  writePhoto: async (fileName, base64) => {
    if (failing.copyIn) throw new Error('write failed');
    files.set(`profile/${fileName}`, Buffer.from(base64, 'base64').toString());
  },
  removePhoto: async (fileName) => {
    if (failing.remove) throw new Error('remove failed');
    files.delete(`profile/${fileName}`);
  },
};
