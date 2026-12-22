// The local app is called DayHelper (issue #3). Every source file the local bundle can import is
// scanned for the old names. Scanned: all .ts/.tsx/.js outside node_modules (config plugins
// included, since they write person-facing text into native resources), except tests, the
// connected half of a hook pair and the Node-only folders (scripts, e2e).
import fs from 'fs';
import path from 'path';

import { BRAND_NAME } from './shared/utils/brand';
import { exportFileName } from './localdb/exportData';
import { filesWithOldName, sources } from './scripts/brandScan';

const ROOT = __dirname;
const NOT_SCANNED = /\.(test|connected)\.|\.d\.ts$/;

describe('the local app is called DayHelper (issue #3)', () => {
  it('criterion 4: the local brand name is DayHelper', () => {
    expect(BRAND_NAME).toBe('DayHelper');
  });

  it('criterion 4: no source file the local bundle imports says "ALSLI" or "ALSLI-Lite"', () => {
    const files = sources(ROOT, NOT_SCANNED);
    // The scan is real: it reaches the screens, the hooks and the policy text.
    expect(files.length).toBeGreaterThan(50);
    expect(filesWithOldName(ROOT, files)).toEqual([]);
  });

  it('criterion 4: no source file of the local app says "ALS Ally"', () => {
    const files = sources(ROOT, NOT_SCANNED)
      .map((file) => path.relative(ROOT, file))
      // The connected app's own config and brand name stay until that flavor is deleted.
      .filter((rel) => rel !== 'app.config.js');
    expect(
      files.filter((rel) =>
        /ALS Ally/i.test(fs.readFileSync(path.join(ROOT, rel), 'utf8')),
      ),
    ).toEqual([]);
  });

  it('criterion 4: the first-launch screen names the app and never says "ALS"', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'features/profile/LocalSetupScreen.local.tsx'),
      'utf8',
    );
    expect(source).toContain('WELCOME TO DAYHELPER');
    expect(source).toContain('WHO IS SETTING UP DAYHELPER?');
    expect(source).not.toMatch(/\bALS\b/);
  });
});
