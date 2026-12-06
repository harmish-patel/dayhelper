// Issue #94: the app is called "ALS Ally". Every source file the local bundle can import is
// scanned for the old names, so a person-facing "ALSLI" or "ALSLI-Lite" that slips back in fails CI.
// \b: "ALSLI_RELEASE_*" (signing properties) and the lowercase ids do not match.
// Scanned: all .ts/.tsx/.js outside node_modules (config plugins included, since they write
// person-facing text into native resources), except tests, the connected half of a hook pair
// and the Node-only folders (scripts, e2e). The case matters: the internal identifiers
// (`alsli-lite-export`, `als-ally-<date>.json`, `alsli-lite.pre-v<n>.db`) are lowercase
// and stay as they are (criterion 6).
import fs from 'fs';
import path from 'path';

import { BRAND_NAME } from './shared/utils/brand';
import { exportFileName } from './localdb/exportData';
import { filesWithOldName, sources } from './scripts/brandScan';

const ROOT = __dirname;
const NOT_SCANNED = /\.(test|connected)\.|\.d\.ts$/;

describe('the local app is called ALS Ally (issues #94, #134)', () => {
  it('criterion 1: the local brand name is ALS Ally', () => {
    expect(BRAND_NAME).toBe('ALS Ally');
  });

  it('criterion 3: no source file the local bundle imports says "ALSLI" or "ALSLI-Lite"', () => {
    const files = sources(ROOT, NOT_SCANNED);
    // The scan is real: it reaches the screens, the hooks and the policy text.
    expect(files.length).toBeGreaterThan(50);
    expect(filesWithOldName(ROOT, files)).toEqual([]);
  });

  it('criterion 3: the export file the person shares carries no old name, in any letter case', () => {
    // The word scan above is case-sensitive, so it cannot see a lowercase file name.
    expect(exportFileName('2026-12-05')).toBe('als-ally-2026-12-05.json');
    expect(exportFileName('2026-12-05')).not.toMatch(/alsli/i);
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
