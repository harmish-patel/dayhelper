// The Google Play text in docs/play-listing.md and the pictures in docs/play-store are put into the
// store by hand (#71), so they have to fit Google's rules as they stand.
import fs from 'fs';
import path from 'path';

import { SUPPORT_URL } from './shared/appInfo';
import { PRIVACY_POLICY_URL } from './shared/privacyPolicy';

const docs = path.join(__dirname, 'docs');
const file = fs.readFileSync(path.join(docs, 'play-listing.md'), 'utf8');

// Each field is a "## Name" heading, one line about its length, then the value in a text block.
const fields = new Map(
  [...file.matchAll(/^## (.+)\n\n(.+)\n\n```text\n([\s\S]*?)\n```$/gm)].map(
    ([, name, length, value]) => [name, { length, value }],
  ),
);

// Google's limits, in characters.
const LIMITS = {
  'App name': 30,
  'Short description': 80,
  'Full description': 4000,
};

const UNLIMITED = ['Category', 'Countries', 'Website', 'Privacy policy URL'];

// The PNG header: width, height, bits per channel, and colour type (2 = RGB, 6 = RGB with alpha).
function picture(name: string) {
  const png = fs.readFileSync(path.join(docs, 'play-store', name));
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  return {
    size: [png.readUInt32BE(16), png.readUInt32BE(20)],
    depth: png[24],
    colour: png[25],
    bytes: png.length,
  };
}

describe('the Google Play listing (issue #71)', () => {
  it('criterion 1: holds every field, each within its limit and with its real count', () => {
    expect([...fields.keys()].sort()).toEqual(
      [...Object.keys(LIMITS), ...UNLIMITED].sort(),
    );

    for (const [name, limit] of Object.entries(LIMITS)) {
      const { length, value } = fields.get(name)!;
      const count = [...value].length;
      expect([name, length]).toEqual([
        name,
        `Count: ${count} of ${limit} characters`,
      ]);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(limit);
    }
    for (const name of UNLIMITED) {
      expect(fields.get(name)!.length).toBe('No length limit');
    }

    expect(fields.get('App name')!.value).toBe('DayHelper');
    expect(fields.get('Category')!.value).toBe('Productivity');
    expect(fields.get('Countries')!.value).toBe('United States\nCanada');
    expect(fields.get('Website')!.value).toBe(SUPPORT_URL);
    expect(fields.get('Privacy policy URL')!.value).toBe(PRIVACY_POLICY_URL);
  });

  it('criterion 1: describes only what the Android app does, so no medications', () => {
    for (const name of ['Short description', 'Full description']) {
      expect(fields.get(name)!.value).not.toMatch(
        /medication|medicine|\bmeds\b|dose|refill/i,
      );
    }
  });

  it('criterion 1: says it is not a medical device and gives no medical advice', () => {
    expect(fields.get('Full description')!.value).toContain(
      'It is not a medical device and does not give medical advice.',
    );
  });

  it('holds no email address', () => {
    expect(file).not.toMatch(/[^\s]+@[^\s]+\.[a-z]{2,}/i);
  });

  it('criterion 2: the icon is 512 x 512 with alpha, up to 1 MB', () => {
    const icon = picture('icon.png');
    expect(icon).toMatchObject({ size: [512, 512], depth: 8, colour: 6 });
    expect(icon.bytes).toBeLessThanOrEqual(1024 * 1024);
  });

  it('criterion 2: the feature graphic is 1024 x 500 without alpha', () => {
    expect(picture('feature-graphic.png')).toMatchObject({
      size: [1024, 500],
      depth: 8,
      colour: 2,
    });
  });

  it('criterion 2: the screenshots match the iPhone screens, with a journal entry for medications', () => {
    const names = (dir: string) =>
      fs
        .readdirSync(path.join(docs, dir))
        .filter((name) => name.endsWith('.png'))
        .sort();
    const shots = names('play-store/screenshots');
    expect(shots).toHaveLength(6);
    expect(shots).toEqual(
      names('store-screenshots').map((name) =>
        name === '04-medications.png' ? '04-journal-entry.png' : name,
      ),
    );

    for (const name of shots) {
      expect(picture(`screenshots/${name}`)).toMatchObject({
        size: [1080, 2400],
        depth: 8,
        colour: 2,
      });
    }
  });
});
