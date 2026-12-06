// The Jest stand-in for the iOS backup flag (jest.local.config.js maps ./backupNative here): an
// in-memory folder tree with a flag per path. Never imported by app code.
import type { BackupNative } from '../backupNative';

export const DOCUMENTS = '/data/Documents';
export const APP_SUPPORT = '/data/Library/Application Support';

// Every file and folder that exists, and the ones that carry the flag.
const paths = new Set<string>();
const flagged = new Set<string>();
const calls: string[] = [];
let ios = true;

export function resetFakeBackup(): void {
  paths.clear();
  flagged.clear();
  calls.length = 0;
  ios = true;
}

// Off iOS the module is not there.
export function setFakePlatformIos(value: boolean): void {
  ios = value;
}

// Creates a file or folder (and the folders above it) with no flag, as a fresh file has.
export function putPath(path: string): void {
  const parts = path.split('/').filter(Boolean);
  for (let i = 1; i <= parts.length; i++)
    paths.add(`/${parts.slice(0, i).join('/')}`);
}

// A file moved by rename keeps its flag, like an extended attribute does.
export function renamePath(from: string, to: string): void {
  const had = flagged.has(from);
  paths.delete(from);
  flagged.delete(from);
  putPath(to);
  if (had) flagged.add(to);
}

export function isFlagged(path: string): boolean {
  return flagged.has(path);
}

export function flagCalls(): string[] {
  return [...calls];
}

export function allFlagged(): string[] {
  return [...flagged].sort();
}

const impl: BackupNative = {
  setExcludedFromBackup: (path, excluded) => {
    calls.push(`${excluded ? 'exclude' : 'include'} ${path}`);
    if (!paths.has(path)) return false;
    if (excluded) flagged.add(path);
    else flagged.delete(path);
    return true;
  },
  isExcludedFromBackup: (path) => flagged.has(path),
  listDirectory: (path) => {
    const prefix = `${path}/`;
    const names = new Set<string>();
    for (const p of paths) {
      if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0]);
    }
    return [...names].sort();
  },
  directories: () => ({
    documents: DOCUMENTS,
    applicationSupport: APP_SUPPORT,
  }),
};

export function backupNative(): BackupNative | null {
  return ios ? impl : null;
}
