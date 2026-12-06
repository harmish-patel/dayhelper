// The profile photo's file side (ARCHITECTURE.md section 8.5, proposal 5.1). The database row names
// the file (`patient.photo_file`, a name relative to the profile directory); this module owns the
// files. It runs over a small adapter: expoFiles.ts on the phone (the only file importing
// expo-file-system for photos), testing/nodeFiles.ts in Jest.
import { newId } from './ids';

// What an adapter does. Paths are relative to the app's own files directory (the one Android
// backs up), never the cache.
export interface FileAdapter {
  // Copies the file at `sourceUri` to `path`, creating its folder.
  copyIn(sourceUri: string, path: string): Promise<void>;
  // Deletes the file at `path`; a missing file is not an error.
  remove(path: string): Promise<void>;
  // The names of the files in the folder `dir` (none when it does not exist).
  list(dir: string): Promise<string[]>;
  // The file:// URI of `path`.
  uriOf(path: string): string;
  // Deletes a file anywhere by URI (the picker's cached copy); a missing file is not an error.
  removeUri(uri: string): Promise<void>;
  // Moves the file at `from` to `to`, creating its folder.
  move(from: string, to: string): Promise<void>;
  // Deletes the folder `dir` and everything in it; a missing folder is not an error.
  removeDir(dir: string): Promise<void>;
  // The names of the folders directly in `parent` ('' is the app's files directory).
  listDirs(parent: string): Promise<string[]>;
}

export const PHOTO_DIR = 'profile';
// Start over keeps its photos in `profile-failed-<stamp>/`.
export const FAILED_DIR_PREFIX = 'profile-failed-';

export interface PhotoFiles {
  // The file:// URI the screens show, or null for no photo.
  photoUri(fileName: string | null): string | null;
  // Copies the picked, already resized JPEG in as `profile/photo-<uuid>.jpg`; returns the name.
  storePhoto(tempUri: string): Promise<string>;
  // Best effort: a failure here never fails a save (the next launch's sweep removes the file).
  deletePhoto(fileName: string): Promise<void>;
  // Deletes every file in `profile/` that `keep` does not name.
  sweepPhotos(keep: string | null): Promise<void>;
  // sweepPhotos at most once per app launch (the first call wins; later ones do nothing).
  sweepOnce(keep: string | null): Promise<void>;
  // For tests: the next sweepOnce runs again.
  forgetLaunch(): void;
  // Moves every file in `profile/` into the folder `asideDir` (start over: the photos stay with
  // the set-aside database that names them, and the sweep never looks there).
  setAside(asideDir: string): Promise<void>;
  // Delete all my data: removes the whole `profile/` folder. Throws if it cannot.
  removeProfile(): Promise<void>;
  // The names of the `profile-failed-*` folders start-overs left.
  listFailedDirs(): Promise<string[]>;
  // Removes one of those folders; refuses any other name. Throws if it cannot.
  removeFailedDir(name: string): Promise<void>;
  // Deletes the picker's cached copy (best effort).
  discardCached(uri: string | null | undefined): Promise<void>;
}

export function createPhotoFiles(adapter: FileAdapter): PhotoFiles {
  let swept = false;
  const files: PhotoFiles = {
    photoUri: (fileName) =>
      fileName ? adapter.uriOf(`${PHOTO_DIR}/${fileName}`) : null,
    storePhoto: async (tempUri) => {
      const fileName = `photo-${newId()}.jpg`;
      await adapter.copyIn(tempUri, `${PHOTO_DIR}/${fileName}`);
      return fileName;
    },
    deletePhoto: async (fileName) => {
      try {
        await adapter.remove(`${PHOTO_DIR}/${fileName}`);
      } catch {
        // Ignored on purpose: the sweep at the next launch catches it.
      }
    },
    sweepPhotos: async (keep) => {
      for (const name of await adapter.list(PHOTO_DIR)) {
        if (name === keep) continue;
        try {
          await adapter.remove(`${PHOTO_DIR}/${name}`);
        } catch {
          // Ignored on purpose; tried again next launch.
        }
      }
    },
    sweepOnce: async (keep) => {
      if (swept) return;
      swept = true;
      await files.sweepPhotos(keep);
    },
    setAside: async (asideDir) => {
      for (const name of await adapter.list(PHOTO_DIR)) {
        await adapter.move(`${PHOTO_DIR}/${name}`, `${asideDir}/${name}`);
      }
    },
    removeProfile: () => adapter.removeDir(PHOTO_DIR),
    listFailedDirs: async () =>
      (await adapter.listDirs('')).filter((name) =>
        name.startsWith(FAILED_DIR_PREFIX),
      ),
    removeFailedDir: async (name) => {
      if (!name.startsWith(FAILED_DIR_PREFIX) || name.includes('/')) {
        throw new Error(`${name} is not a set-aside photo folder`);
      }
      await adapter.removeDir(name);
    },
    forgetLaunch: () => {
      swept = false;
    },
    discardCached: async (uri) => {
      if (!uri) return;
      try {
        await adapter.removeUri(uri);
      } catch {
        // Tidy only.
      }
    },
  };
  return files;
}

// What a profile photo change is: a new picture (the picker's cached, resized JPEG) or none.
export type PhotoChange = { kind: 'replace'; uri: string } | { kind: 'remove' };
