// Shared by appName.test.ts (connected) and appName.local.test.ts (local), issue #134: walks the
// UI source files of a flavor and reports any that say the old product name "ALSLI" or
// "ALSLI-Lite" as a word. The lowercase ids (`@alsli-lite/shared`, the scheme, the API) never match.
// It lives in scripts/ so the scan skips it and Metro never sees it.
import fs from 'fs';
import path from 'path';

const SKIP_DIRS = new Set([
  'node_modules',
  'android',
  'ios',
  'dist',
  '.expo',
  '.git',
  'scripts',
  'e2e',
  'gql',
  'coverage',
]);
const SOURCE = /\.(ts|tsx|js)$/;

// A file where the old name stays on purpose, with its reason (criterion 3). Only non-visible
// strings: nothing a person reads.
export const ALLOWED: Record<string, string> = {
  'shared/utils/reportError.ts':
    'the greppable log tag "[ALSLI]" in console output, not shown to a person',
};

// `notScanned` is the flavor's own exclusion: tests, the other half of a pair, declaration files.
export function sources(
  root: string,
  notScanned: RegExp,
  dir: string = root,
  out: string[] = [],
): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(root, notScanned, full, out);
    else if (SOURCE.test(entry.name) && !notScanned.test(entry.name))
      out.push(full);
  }
  return out;
}

// Relative paths of the files that name the old product, minus the allow-list.
export function filesWithOldName(root: string, files: string[]): string[] {
  return files
    .map((file) => path.relative(root, file))
    .filter((rel) => !(rel in ALLOWED))
    .filter((rel) =>
      /\bALSLI\b/.test(fs.readFileSync(path.join(root, rel), 'utf8')),
    );
}
