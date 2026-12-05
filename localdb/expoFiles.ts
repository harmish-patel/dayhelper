// The phone's photo files: expo-file-system behind FileAdapter (photoFiles.ts). The only file
// importing expo-file-system for photos. Jest maps this module to testing/nodeFiles.ts.
import { Directory, File, Paths } from 'expo-file-system';

import type { ExportFiles } from './exportData';
import type { ImportFiles } from './importData';
import { createPhotoFiles, type FileAdapter } from './photoFiles';

// Under the documents directory (`files/` on Android), which backup covers; the cache does not.
const adapter: FileAdapter = {
  copyIn: async (sourceUri, path) => {
    const parts = path.split('/');
    const name = parts.pop() as string;
    const dir = new Directory(Paths.document, ...parts);
    dir.create({ intermediates: true, idempotent: true });
    new File(sourceUri).copy(new File(dir, name));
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
    new File(Paths.document, ...from.split('/')).move(new File(dir, name));
  },
  removeUri: async (uri) => {
    const file = new File(uri);
    if (file.exists) file.delete();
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

// What the import needs: Android's system file picker (any type: `.alsli.json` has no registered
// type, so the file is judged by its content), its text, and the profile photo's file.
export const importFiles: ImportFiles = {
  pick: async () => {
    const result = await File.pickFileAsync({});
    if (result.canceled) return null;
    return result.result.uri;
  },
  readText: (uri) => new File(uri).text(),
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
