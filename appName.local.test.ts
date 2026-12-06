// Issue #94: the app is called "ALS Ally". Every source file the local bundle can import is
// scanned for the old names, so a person-facing "ALSLI" or "ALSLI-Lite" that slips back in fails CI.
// \b: "ALSLI_RELEASE_*" (signing properties) and the lowercase ids do not match.
// Scanned: all .ts/.tsx/.js outside node_modules (config plugins included, since they write
// person-facing text into native resources), except tests, the connected half of a hook pair
// and the Node-only folders (scripts, e2e). The case matters: the internal identifiers
// (`alsli-lite-export`, `alsli-lite-<date>.alsli.json`, `alsli-lite.pre-v<n>.db`) are lowercase
// and stay as they are (criterion 6).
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
]);
const SOURCE = /\.(ts|tsx|js)$/;
const NOT_SCANNED = /\.(test|connected)\.|\.d\.ts$/;

// A file where the old name stays on purpose, with its reason (issue #134, criterion 3). Only
// non-visible strings: nothing a person reads.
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

describe('the local app is called ALS Ally (issues #94, #134)', () => {
  it('criterion 1: the local brand name is ALS Ally', () => {
    expect(BRAND_NAME).toBe('ALS Ally');
  });

  it('criterion 3: no source file the local bundle imports says "ALSLI" or "ALSLI-Lite"', () => {
    const files = sources(ROOT);
    // The scan is real: it reaches the screens, the hooks and the policy text.
    expect(files.length).toBeGreaterThan(50);
    const hits = files
      .map((file) => path.relative(ROOT, file))
      .filter((rel) => !(rel in ALLOWED))
      .filter((rel) =>
        /\bALSLI\b/.test(fs.readFileSync(path.join(ROOT, rel), 'utf8')),
      );
    expect(hits).toEqual([]);
  });

  it('criterion 2: the first-launch screen names the app "ALS Ally"', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'features/profile/LocalSetupScreen.local.tsx'),
      'utf8',
    );
    expect(source).toContain('WELCOME TO ALS ALLY');
    expect(source).toContain('WHO IS SETTING UP ALS ALLY?');
  });

  it('criterion 2: the sentences the issue names read "ALS Ally"', () => {
    const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
    expect(read('features/profile/privacyPolicy.ts')).toContain(
      'ALS Ally is not medical advice.',
    );
    expect(read('features/profile/hooks/useImportMyData.local.ts')).toContain(
      'This file was made by a newer version of ALS Ally. Update the app first.',
    );
    expect(read('features/profile/hooks/usePickPhoto.local.ts')).toContain(
      'ALS Ally needs the camera to take a photo.',
    );
  });
});
