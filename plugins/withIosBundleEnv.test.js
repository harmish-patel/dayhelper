/* global describe, it, expect */
const { applyBundleEnv } = require('./withIosBundleEnv');

const BASE = '# header\nexport NODE_BINARY=$(command -v node)\n';

describe('withIosBundleEnv', () => {
  it('criterion 1: writes the flavor and variant after the existing lines', () => {
    const out = applyBundleEnv(BASE, 'local', 'production');
    expect(out.startsWith(BASE)).toBe(true);
    expect(out).toContain('export APP_FLAVOR=local');
    expect(out).toContain('export APP_VARIANT=production');
  });

  it('criterion 1: a second prebuild replaces the pair instead of stacking it', () => {
    const once = applyBundleEnv(BASE, 'local', 'dev');
    const twice = applyBundleEnv(once, 'local', 'preview');
    expect(twice.match(/APP_FLAVOR/g)).toHaveLength(1);
    expect(twice).toContain('export APP_VARIANT=preview');
    expect(twice).not.toContain('APP_VARIANT=dev');
  });
});
