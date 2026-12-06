// Issue #115: the real file moves behind renameDatabase / moveDatabaseAside, on a fake file system
// whose File.move and File.copy are asynchronous, as they are in expo-file-system 57 (the
// synchronous ones are moveSync / copySync). expo-sqlite itself is not touched here.
const mockFiles = new Set<string>();
let mockFailMove: string | null = null;

jest.mock('expo-sqlite', () => ({
  defaultDatabaseDirectory: '/data/SQLite',
  openDatabaseAsync: jest.fn(),
}));

// The iOS backup flag: the in-memory fake (a flag per path).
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
  put('alsli-lite.db', 'alsli-lite.db-journal', 'import-1.db');

  await renameDatabase('alsli-lite.db', 'pre-import.db');
  // Before the fix this threw "alsli-lite.db already exists": the first move had not finished.
  await renameDatabase('import-1.db', 'alsli-lite.db');

  expect(names()).toEqual([
    'alsli-lite.db',
    'pre-import.db',
    'pre-import.db-journal',
  ]);
});

test('criterion 2: a rename is complete when it returns (the journal moves with the file)', async () => {
  put('alsli-lite.db', 'alsli-lite.db-journal');

  await renameDatabase('alsli-lite.db', 'pre-import.db');

  expect(await databaseExists('alsli-lite.db')).toBe(false);
  expect(names()).toEqual(['pre-import.db', 'pre-import.db-journal']);
});

test('criterion 3: delete all data renames the live file away, then deletes it, in order', async () => {
  put('alsli-lite.db', 'alsli-lite.db-journal');

  await renameDatabase('alsli-lite.db', 'alsli-lite.deleting.db');
  await deleteDatabase('alsli-lite.deleting.db');

  expect(names()).toEqual([]);
});

test('criterion 3: the migration recovery sets the file aside and a fresh one can take its name at once', async () => {
  put('alsli-lite.db');

  await moveDatabaseAside('alsli-lite.db', 'alsli-lite.failed-v1-1.db');

  expect(await databaseExists('alsli-lite.db')).toBe(false);
  expect(names()).toEqual(['alsli-lite.failed-v1-1.db']);
  // A second start-over finds the first copy and refuses to replace it.
  put('alsli-lite.db');
  await expect(
    moveDatabaseAside('alsli-lite.db', 'alsli-lite.failed-v1-1.db'),
  ).rejects.toThrow('already exists');
});

test('criterion 3: a journal move that fails leaves the old data whole (import rollback, start over)', async () => {
  put('alsli-lite.db', 'alsli-lite.db-journal');
  mockFailMove = `${DIR}/alsli-lite.db-journal`;

  await expect(
    renameDatabase('alsli-lite.db', 'pre-import.db'),
  ).rejects.toThrow('move failed');
  // The main file did not move first, so nothing sits half-moved and the journal is not lost.
  expect(names()).toEqual(['alsli-lite.db', 'alsli-lite.db-journal']);

  await expect(
    moveDatabaseAside('alsli-lite.db', 'alsli-lite.failed-v1-1.db'),
  ).rejects.toThrow('move failed');
  expect(names()).toEqual(['alsli-lite.db', 'alsli-lite.db-journal']);
});

test('criterion 3: a failure on the main file puts the already moved journal back', async () => {
  put('alsli-lite.db', 'alsli-lite.db-journal');
  mockFailMove = `${DIR}/alsli-lite.db`;

  await expect(
    renameDatabase('alsli-lite.db', 'alsli-lite.deleting.db'),
  ).rejects.toThrow('move failed');

  expect(names()).toEqual(['alsli-lite.db', 'alsli-lite.db-journal']);
});

test('criterion 1: a rename onto the live name leaves it unflagged, though the file brought its flag along', async () => {
  const live = `${DOCUMENTS}/SQLite/alsli-lite.db`;
  put('alsli-lite.pre-import.db');
  const preImport = `${DOCUMENTS}/SQLite/alsli-lite.pre-import.db`;
  putPath(preImport);
  // The pre-import copy is flagged; the real move carries the flag onto the live name.
  backupNative()?.setExcludedFromBackup(preImport, true);

  await renameDatabase('alsli-lite.pre-import.db', 'alsli-lite.db');

  expect(isFlagged(live)).toBe(false);
});

test('criterion 2: start over flags the set-aside database as soon as it is moved', async () => {
  const aside = `${DOCUMENTS}/SQLite/alsli-lite.failed-v1-1.db`;
  put('alsli-lite.db');
  putPath(`${DOCUMENTS}/SQLite/alsli-lite.db`);

  await moveDatabaseAside('alsli-lite.db', 'alsli-lite.failed-v1-1.db');

  expect(isFlagged(aside)).toBe(true);
});
