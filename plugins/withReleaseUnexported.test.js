/* global describe, it, expect */
const plugin = require('./withReleaseUnexported');

describe('withReleaseUnexported', () => {
  it('criterion 2: the merged receiver is declared not exported, replacing the library value', () => {
    const manifest = { manifest: { $: {}, application: [{ $: {} }] } };
    plugin.applyUnexported(manifest);
    plugin.applyUnexported(manifest); // idempotent

    const receivers = manifest.manifest.application[0].receiver;
    expect(receivers).toHaveLength(1);
    expect(receivers[0].$).toEqual({
      'android:name': 'androidx.profileinstaller.ProfileInstallReceiver',
      'android:exported': 'false',
      'tools:node': 'merge',
      'tools:replace': 'android:exported',
    });
    expect(manifest.manifest.$['xmlns:tools']).toBe(
      'http://schemas.android.com/tools',
    );
  });

  it('throws when <application> is missing', () => {
    expect(() => plugin.applyUnexported({ manifest: {} })).toThrow(
      /withReleaseUnexported/,
    );
  });
});
