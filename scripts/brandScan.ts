// Used by appName.test.ts: walks the app's source files and reports any that say the old product
// name "ALSLI" or "ALSLI-Lite" as a word. The lowercase ids (`@alsli-lite/shared`) never match.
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
  'coverage',
]);
const SOURCE = /\.(ts|tsx|js)$/;

// A file where the old name stays on purpose, with its reason. Only non-visible
// strings: nothing a person reads.
export const ALLOWED: Record<string, string> = {};

// `notScanned` is the caller's own exclusion: tests, declaration files.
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
