// Issue #134, the connected half of appName.local.test.ts: the connected app is "ALS Ally Cloud".
// Every source file the connected bundle can import is scanned for "ALSLI" and "ALSLI-Lite" as a
// word (the lowercase ids, `@alsli-lite/shared`, the scheme and the API stay), so a person-facing
// old name that slips back in fails CI. This file is not renamed `.connected.`: it runs in the
// default (connected) Jest run.
import fs from 'fs';
import path from 'path';

import { BRAND_NAME } from './shared/utils/brand';

const ROOT = __dirname;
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
// Tests, the local half of a pair and declaration files are not the connected bundle.
const NOT_SCANNED = /\.(test|local)\.|\.d\.ts$/;

// A file that says "ALSLI" on purpose, with its reason: nothing a person reads.
const ALLOWED: Record<string, string> = {
  'shared/utils/reportError.ts':
    'the greppable log tag "[ALSLI]" in console output, not shown to a person',
};

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(full, out);
    else if (SOURCE.test(entry.name) && !NOT_SCANNED.test(entry.name))
      out.push(full);
  }
  return out;
}

describe('the connected app is called ALS Ally Cloud (issue #134)', () => {
  it('criterion 1: the connected brand name is ALS Ally Cloud', () => {
    expect(BRAND_NAME).toBe('ALS Ally Cloud');
  });

  it('criterion 3: no source file the connected bundle imports says "ALSLI" or "ALSLI-Lite"', () => {
    const files = sources(ROOT);
    expect(files.length).toBeGreaterThan(50);
    const hits = files
      .map((file) => path.relative(ROOT, file))
      .filter((rel) => !(rel in ALLOWED))
      .filter((rel) =>
        /\bALSLI\b/.test(fs.readFileSync(path.join(ROOT, rel), 'utf8')),
      );
    expect(hits).toEqual([]);
  });
});
