import { isDevSeedEnabled } from './appVariant';

describe('isDevSeedEnabled', () => {
  it('criterion 4: dev and preview allow the seed link, production and unknown do not', () => {
    expect(isDevSeedEnabled('dev')).toBe(true);
    expect(isDevSeedEnabled('preview')).toBe(true);
    expect(isDevSeedEnabled('production')).toBe(false);
    expect(isDevSeedEnabled('staging')).toBe(false);
    expect(isDevSeedEnabled('')).toBe(false);
    expect(isDevSeedEnabled(undefined)).toBe(false);
  });
});
