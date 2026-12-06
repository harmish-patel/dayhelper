// Issue #134, the connected half of appName.local.test.ts: the connected app is "ALS Ally Cloud".
// Every source file the connected bundle can import is scanned for "ALSLI" and "ALSLI-Lite" as a
// word (the lowercase ids, `@alsli-lite/shared`, the scheme and the API stay), so a person-facing
// old name that slips back in fails CI. This file is not renamed `.connected.`: it runs in the
// default (connected) Jest run.
import { BRAND_NAME } from './shared/utils/brand';
import { filesWithOldName, sources } from './scripts/brandScan';

const ROOT = __dirname;
// Tests, the local half of a pair and declaration files are not the connected bundle.
const NOT_SCANNED = /\.(test|local)\.|\.d\.ts$/;

describe('the connected app is called ALS Ally Cloud (issue #134)', () => {
  it('criterion 1: the connected brand name is ALS Ally Cloud', () => {
    expect(BRAND_NAME).toBe('ALS Ally Cloud');
  });

  it('criterion 3: no source file the connected bundle imports says "ALSLI" or "ALSLI-Lite"', () => {
    const files = sources(ROOT, NOT_SCANNED);
    expect(files.length).toBeGreaterThan(50);
    expect(filesWithOldName(ROOT, files)).toEqual([]);
  });
});
