// The real file moves behind renameDatabase / moveDatabaseAside, on a fake file system
// whose File.move and File.copy are asynchronous, as they are in expo-file-system 57 (the
// synchronous ones are moveSync / copySync). expo-sqlite itself is not touched here.
const mockFiles = new Set<string>();
let mockFailMove: string | null = null;

jest.mock('expo-sqlite', () => ({
  defaultDatabaseDirectory: '/data/SQLite',
  openDatabaseAsync: jest.fn(),
}));

// The iOS backup flag: the in-memory fake (a flag per path).
// This file tests the real adapter, so the stand-in from jest.setup.ts comes off.
jest.unmock('./expoSqlite');
jest.mock('./backupNative', () => require('./testing/fakeBackupNative'));

jest.mock('expo-file-system', () => {
  const later = () => new Promise<void>((resolve) => setTimeout(resolve, 5));
  class FakeFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = parts
        .map((p) => (typeof p === 'string' ? p : (p as FakeFile).uri))
        .join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get name() {
      return this.uri.split('/').pop();
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async move(to: FakeFile) {
      await later();
      // Like the real File.move: an existing destination is refused, and a test can fail a move.
      if (mockFiles.has(to.uri)) throw new Error('destination exists');
      if (mockFailMove === this.uri) throw new Error('move failed');
      mockFiles.delete(this.uri);
      mockFiles.add(to.uri);
      // The iOS flag lives on the file and goes along with a real move.
      const fake = require('./testing/fakeBackupNative');
      const tree = (uri: string) =>
        uri.replace('file:///data/SQLite', `${fake.DOCUMENTS}/SQLite`);
      fake.renamePath(tree(this.uri), tree(to.uri));
    }
    async copy(to: FakeFile) {
      await later();
      if (mockFiles.has(to.uri)) throw new Error('destination exists');
      mockFiles.add(to.uri);
    }
  }
  class FakeDirectory {
    uri = '';
    exists = true;
    list() {
      return [];
    }
  }
  return { File: FakeFile, Directory: FakeDirectory };
});

import { backupNative } from './backupNative';
import {
  DOCUMENTS,
  isFlagged,
  putPath,
  resetFakeBackup,
} from './testing/fakeBackupNative';
import {
  databaseExists,
  deleteDatabase,
  moveDatabaseAside,
  renameDatabase,
} from './expoSqlite';

const DIR = 'file:///data/SQLite';
const put = (...names: string[]) =>
  names.forEach((name) => mockFiles.add(`${DIR}/${name}`));
const names = () =>
  [...mockFiles].map((uri) => uri.slice(DIR.length + 1)).sort();

beforeEach(() => {
  mockFiles.clear();
  mockFailMove = null;
  resetFakeBackup();
});

test('criterion 2: the import swap (live aside, then the new file in) finishes each move before the next starts', async () => {
  put('dayhelper.db', 'dayhelper.db-journal', 'import-1.db');

  await renameDatabase('dayhelper.db', 'pre-import.db');
  // Before the fix this threw "dayhelper.db already exists": the first move had not finished.
  await renameDatabase('import-1.db', 'dayhelper.db');

  expect(names()).toEqual([
    'dayhelper.db',
    'pre-import.db',
    'pre-import.db-journal',
  ]);
});

test('criterion 2: a rename is complete when it returns (the journal moves with the file)', async () => {
  put('dayhelper.db', 'dayhelper.db-journal');

  await renameDatabase('dayhelper.db', 'pre-import.db');

  expect(await databaseExists('dayhelper.db')).toBe(false);
  expect(names()).toEqual(['pre-import.db', 'pre-import.db-journal']);
});

test('criterion 3: delete all data renames the live file away, then deletes it, in order', async () => {
  put('dayhelper.db', 'dayhelper.db-journal');

  await renameDatabase('dayhelper.db', 'dayhelper.deleting.db');
  await deleteDatabase('dayhelper.deleting.db');

  expect(names()).toEqual([]);
});

test('criterion 3: the migration recovery sets the file aside and a fresh one can take its name at once', async () => {
  put('dayhelper.db');

  await moveDatabaseAside('dayhelper.db', 'dayhelper.failed-v1-1.db');

  expect(await databaseExists('dayhelper.db')).toBe(false);
  expect(names()).toEqual(['dayhelper.failed-v1-1.db']);
  // A second start-over finds the first copy and refuses to replace it.
  put('dayhelper.db');
  await expect(
    moveDatabaseAside('dayhelper.db', 'dayhelper.failed-v1-1.db'),
  ).rejects.toThrow('already exists');
});

test('criterion 3: a journal move that fails leaves the old data whole (import rollback, start over)', async () => {
  put('dayhelper.db', 'dayhelper.db-journal');
  mockFailMove = `${DIR}/dayhelper.db-journal`;

  await expect(renameDatabase('dayhelper.db', 'pre-import.db')).rejects.toThrow(
    'move failed',
  );
  // The main file did not move first, so nothing sits half-moved and the journal is not lost.
  expect(names()).toEqual(['dayhelper.db', 'dayhelper.db-journal']);

  await expect(
    moveDatabaseAside('dayhelper.db', 'dayhelper.failed-v1-1.db'),
  ).rejects.toThrow('move failed');
  expect(names()).toEqual(['dayhelper.db', 'dayhelper.db-journal']);
});

test('criterion 3: a failure on the main file puts the already moved journal back', async () => {
  put('dayhelper.db', 'dayhelper.db-journal');
  mockFailMove = `${DIR}/dayhelper.db`;

  await expect(
    renameDatabase('dayhelper.db', 'dayhelper.deleting.db'),
  ).rejects.toThrow('move failed');

  expect(names()).toEqual(['dayhelper.db', 'dayhelper.db-journal']);
});

test('criterion 1: a rename onto the live name leaves it unflagged, though the file brought its flag along', async () => {
  const live = `${DOCUMENTS}/SQLite/dayhelper.db`;
  put('dayhelper.pre-import.db');
  const preImport = `${DOCUMENTS}/SQLite/dayhelper.pre-import.db`;
  putPath(preImport);
  // The pre-import copy is flagged; the real move carries the flag onto the live name.
  backupNative()?.setExcludedFromBackup(preImport, true);

  await renameDatabase('dayhelper.pre-import.db', 'dayhelper.db');

  expect(isFlagged(live)).toBe(false);
});

test('criterion 2: start over flags the set-aside database as soon as it is moved', async () => {
  const aside = `${DOCUMENTS}/SQLite/dayhelper.failed-v1-1.db`;
  put('dayhelper.db');
  putPath(`${DOCUMENTS}/SQLite/dayhelper.db`);

  await moveDatabaseAside('dayhelper.db', 'dayhelper.failed-v1-1.db');

  expect(isFlagged(aside)).toBe(true);
});
