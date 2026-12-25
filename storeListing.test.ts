// The App Store text in docs/store-listing.md is copied into the store by hand (#21), so it has to
// fit the store's fields as it stands.
import fs from 'fs';
import path from 'path';

import { SUPPORT_URL } from './shared/appInfo';
import { PRIVACY_POLICY_URL } from './shared/privacyPolicy';

const file = fs.readFileSync(
  path.join(__dirname, 'docs/store-listing.md'),
  'utf8',
);

// Each field is a "## Name" heading, one line about its length, then the value in a text block.
const fields = new Map(
  [...file.matchAll(/^## (.+)\n\n(.+)\n\n```text\n([\s\S]*?)\n```$/gm)].map(
    ([, name, length, value]) => [name, { length, value }],
  ),
);

// Apple's limits. It counts keywords in bytes.
const LIMITS = {
  Name: [30, 'characters'],
  Subtitle: [30, 'characters'],
  'Promotional text': [170, 'characters'],
  Description: [4000, 'characters'],
  Keywords: [100, 'bytes'],
} as const;

const UNLIMITED = [
  'Category',
  'Countries',
  'Support URL',
  'Privacy policy URL',
  'Copyright',
];

describe('the App Store listing (issue #19)', () => {
  it('criterion 1: holds all ten fields, each within its limit and with its real count', () => {
    expect([...fields.keys()].sort()).toEqual(
      [...Object.keys(LIMITS), ...UNLIMITED].sort(),
    );

    for (const [name, [limit, unit]] of Object.entries(LIMITS)) {
      const { length, value } = fields.get(name)!;
      const count =
        unit === 'bytes' ? Buffer.byteLength(value) : [...value].length;
      expect([name, length]).toEqual([
        name,
        `Count: ${count} of ${limit} ${unit}`,
      ]);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(limit);
    }
    for (const name of UNLIMITED) {
      expect(fields.get(name)!.length).toBe('No length limit');
    }

    expect(fields.get('Name')!.value).toBe('DayHelper');
    for (const keyword of fields.get('Keywords')!.value.split(',')) {
      expect(keyword).toBe(keyword.trim());
      expect(keyword.length).toBeGreaterThan(2);
    }
    expect(fields.get('Countries')!.value).toBe('United States\nCanada');
    expect(fields.get('Support URL')!.value).toBe(SUPPORT_URL);
    expect(fields.get('Privacy policy URL')!.value).toBe(PRIVACY_POLICY_URL);
  });

  it('criterion 3: holds no email address', () => {
    expect(file).not.toMatch(/[^\s]+@[^\s]+\.[a-z]{2,}/i);
  });
});

describe('the store category (issue #60)', () => {
  it('criterion 2: is Productivity first and Lifestyle second', () => {
    expect(fields.get('Category')!.value).toBe(
      'Primary: Productivity\nSecondary: Lifestyle',
    );
  });
});
