// The store app's identity, read from the config Expo builds the production variant from.
type ExpoConfig = {
  name: string;
  scheme: string;
  icon: string;
  android: {
    package: string;
    adaptiveIcon: { foregroundImage: string };
    blockedPermissions?: string[];
  };
  plugins: unknown[];
};

function configFor(flavor: string, variant: string): ExpoConfig {
  const saved = { ...process.env };
  process.env.APP_FLAVOR = flavor;
  process.env.APP_VARIANT = variant;
  try {
    let config!: ExpoConfig;
    jest.isolateModules(() => {
      config = require('./app.config.js');
    });
    return config;
  } finally {
    process.env = saved;
  }
}

const installedNextToIt = [
  ['connected', 'dev'],
  ['connected', 'preview'],
  ['connected', 'production'],
  ['local', 'dev'],
  ['local', 'preview'],
];

describe('local production identity', () => {
  const local = configFor('local', 'production');

  it('criterion 1: is called ALSLI-Lite, with its own icon, adaptive icon and splash', () => {
    expect(local.name).toBe('ALSLI-Lite');
    expect(local.icon).toBe('./assets/icon.local.png');
    expect(local.android.adaptiveIcon.foregroundImage).toBe(
      './assets/android-icon-foreground.local.png',
    );
    const splash = local.plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-splash-screen',
    ) as [string, { image: string; backgroundColor: string }];
    expect(splash[1].image).toBe('./assets/splash-icon.local.png');
    // A dark or white background would flash before the artwork.
    expect(splash[1].backgroundColor).toBe('#f4f1ec');
  });

  it('criterion 3: has package com.harmishpatel.alslilite, different from every other build', () => {
    expect(local.android.package).toBe('com.harmishpatel.alslilite');
    for (const [flavor, variant] of installedNextToIt) {
      expect(configFor(flavor, variant).android.package).not.toBe(
        local.android.package,
      );
    }
  });

  it('criterion 1: the dev and preview builds keep their badged icons', () => {
    expect(configFor('local', 'dev').icon).toBe('./assets/icon.dev.png');
    expect(configFor('local', 'preview').icon).toBe(
      './assets/icon.preview.png',
    );
    expect(configFor('connected', 'production').icon).toBe('./assets/icon.png');
  });
});

describe('network permission (issue #89)', () => {
  it('criterion 4: the local production build does not request INTERNET; dev, preview and connected keep it', () => {
    expect(
      configFor('local', 'production').android.blockedPermissions,
    ).toContain('android.permission.INTERNET');
    for (const [flavor, variant] of installedNextToIt) {
      expect(
        configFor(flavor, variant).android.blockedPermissions ?? [],
      ).not.toContain('android.permission.INTERNET');
    }
    expect(
      configFor('connected', 'production').android.blockedPermissions ?? [],
    ).not.toContain('android.permission.INTERNET');
  });
});

describe('release permissions (issue #90)', () => {
  it('criterion 5: the local production build blocks the permissions it does not use; dev, preview and connected keep them', () => {
    const unused = [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.VIBRATE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ];
    expect(configFor('local', 'production').android.blockedPermissions).toEqual(
      expect.arrayContaining(unused),
    );
    for (const [flavor, variant] of installedNextToIt) {
      const blocked =
        configFor(flavor, variant).android.blockedPermissions ?? [];
      for (const permission of unused)
        expect(blocked).not.toContain(permission);
    }
  });
});
