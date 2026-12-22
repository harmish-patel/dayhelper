import fs from 'fs';

import { EXPORT_FORMAT, exportFileName } from './localdb/exportData';

// The store app's identity, read from the config Expo builds the production variant from.
type ExpoConfig = {
  name: string;
  slug: string;
  scheme: string;
  icon: string;
  ios: {
    bundleIdentifier: string;
    privacyManifests?: {
      NSPrivacyTracking: boolean;
      NSPrivacyTrackingDomains: string[];
      NSPrivacyCollectedDataTypes: unknown[];
      NSPrivacyAccessedAPITypes: {
        NSPrivacyAccessedAPIType: string;
        NSPrivacyAccessedAPITypeReasons: string[];
      }[];
    };
    infoPlist?: Record<string, unknown>;
  };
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

  it('criterion 1: is called DayHelper, with its own icon, adaptive icon and splash', () => {
    expect(local.name).toBe('DayHelper');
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

  it('criterion 3: has package com.harmishpatel.dayhelper, different from every other build', () => {
    expect(local.android.package).toBe('com.harmishpatel.dayhelper');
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

describe('the app is called DayHelper (issue #94)', () => {
  it('criterion 1: production reads "DayHelper"; dev and preview keep a suffix that tells them apart', () => {
    expect(configFor('local', 'production').name).toBe('DayHelper');
    expect(configFor('local', 'dev').name).toBe('DayHelper (Dev)');
    expect(configFor('local', 'preview').name).toBe('DayHelper (Preview)');
  });

  it('criterion 2: the camera permission text names DayHelper', () => {
    const picker = configFor('local', 'production').plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
    ) as [string, { cameraPermission: string }];
    expect(picker[1].cameraPermission).toBe(
      'DayHelper uses the camera only when you take a profile photo.',
    );
  });

  it('criterion 2: the connected app is named ALS Ally Cloud, suffixes unchanged', () => {
    expect(configFor('connected', 'production').name).toBe('ALS Ally Cloud');
    expect(configFor('connected', 'preview').name).toBe(
      'ALS Ally Cloud (Preview)',
    );
    expect(configFor('connected', 'dev').name).toBe('ALS Ally Cloud (Dev)');
  });

  it('criterion 3: the store build sits on the warm background with its own monochrome icon', () => {
    const local = configFor('local', 'production') as unknown as {
      android: {
        adaptiveIcon: { backgroundColor: string; monochromeImage: string };
      };
    };
    expect(local.android.adaptiveIcon.backgroundColor).toBe('#f4f1ec');
    expect(local.android.adaptiveIcon.monochromeImage).toBe(
      './assets/android-icon-monochrome.local.png',
    );
    // The badged dev build and the connected app keep the shared art.
    const dev = configFor('local', 'dev') as unknown as typeof local;
    expect(dev.android.adaptiveIcon.backgroundColor).toBe('#2d5a6b');
    expect(dev.android.adaptiveIcon.monochromeImage).toBe(
      './assets/android-icon-monochrome.png',
    );
  });

  it('criterion 3: the artwork files exist, and the Play icon is 512 x 512', () => {
    const png = (file: string) =>
      fs.readFileSync(`${__dirname}/assets/${file}`);
    for (const file of [
      'icon.local.png',
      'android-icon-foreground.local.png',
      'android-icon-monochrome.local.png',
      'splash-icon.local.png',
    ]) {
      expect(png(file).subarray(1, 4).toString()).toBe('PNG');
    }
    const play = png('play-icon.local.png');
    expect(play.subarray(1, 4).toString()).toBe('PNG');
    expect(play.readUInt32BE(16)).toBe(512); // IHDR width
    expect(play.readUInt32BE(20)).toBe(512); // IHDR height
  });

  it('criterion 6: the internal identifiers are DayHelper ones', () => {
    const local = configFor('local', 'production');
    expect(local.android.package).toBe('com.harmishpatel.dayhelper');
    expect(local.scheme).toBe('dayhelper');
    expect(local.slug).toBe('dayhelper');
    expect(EXPORT_FORMAT).toBe('dayhelper-export');
    expect(exportFileName('2026-12-05')).toBe('dayhelper-2026-12-05.json');
  });
});

describe('EAS project per flavor (issue #119)', () => {
  it('criterion 1: local is dayhelper with no EAS project yet; connected stays on alsli-lite-mvp', () => {
    const local = configFor('local', 'production');
    const connected = configFor('connected', 'production');
    const projectId = (c: unknown) =>
      (c as { extra: { eas?: { projectId: string } } }).extra.eas?.projectId;
    expect(local.slug).toBe('dayhelper');
    expect(connected.slug).toBe('alsli-lite-mvp');
    expect(projectId(connected)).toBe('4551ac9f-836a-4f00-a4fb-c5e049c11bb2');
    expect(projectId(local)).toBeUndefined();
  });
});

describe('package id (issue #95)', () => {
  it('criterion 1: local ids are com.harmishpatel.dayhelper with .preview and .dev; scheme and connected ids unchanged', () => {
    expect(configFor('local', 'production').android.package).toBe(
      'com.harmishpatel.dayhelper',
    );
    expect(configFor('local', 'preview').android.package).toBe(
      'com.harmishpatel.dayhelper.preview',
    );
    expect(configFor('local', 'dev').android.package).toBe(
      'com.harmishpatel.dayhelper.dev',
    );
    expect(configFor('local', 'production').scheme).toBe('dayhelper');
    expect(configFor('connected', 'production').android.package).toBe(
      'com.harmishpatel.alslilite.mvp',
    );
    expect(configFor('connected', 'dev').android.package).toBe(
      'com.harmishpatel.alslilite.mvp.dev',
    );
  });
});

describe('exported components (issue #107)', () => {
  it('criterion 2: only the local production build un-exports the profile installer receiver', () => {
    const has = (flavor: string, variant: string) =>
      configFor(flavor, variant).plugins.includes(
        './plugins/withReleaseUnexported',
      );
    expect(has('local', 'production')).toBe(true);
    for (const [flavor, variant] of installedNextToIt) {
      expect(has(flavor, variant)).toBe(false);
    }
  });
});

describe('iOS identity and privacy (issue #97)', () => {
  it('criterion 2: the three local variants have bundle ids ending nothing, .preview and .dev', () => {
    expect(configFor('local', 'production').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper',
    );
    expect(configFor('local', 'preview').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper.preview',
    );
    expect(configFor('local', 'dev').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper.dev',
    );
  });

  it('criterion 2: no local bundle id equals a connected one', () => {
    const connected = ['dev', 'preview', 'production'].map(
      (v) => configFor('connected', v).ios.bundleIdentifier,
    );
    for (const v of ['dev', 'preview', 'production']) {
      expect(connected).not.toContain(
        configFor('local', v).ios.bundleIdentifier,
      );
    }
  });

  it('criterion 4: the photo plugin asks for the camera in plain words naming DayHelper, nothing for library or microphone', () => {
    const picker = configFor('local', 'production').plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
    ) as [string, Record<string, unknown>];
    expect(picker[1].cameraPermission).toBe(
      'DayHelper uses the camera only when you take a profile photo.',
    );
    expect(picker[1].photosPermission).toBe(false);
    expect(picker[1].microphonePermission).toBe(false);
    // The picker plugin writes the Info.plist keys at prebuild, so `photosPermission: false`
    // (above) is what keeps NSPhotoLibraryUsageDescription out; QA reads the built Info.plist.
    expect(JSON.stringify(configFor('local', 'production'))).not.toMatch(
      /ALSLI|NSLocationWhenInUse|NSContactsUsage|NSMicrophoneUsage|NSUserTracking/,
    );
  });

  it('criterion 4: only the production build drops the dev launcher local-network keys', () => {
    const has = (variant: string) =>
      configFor('local', variant).plugins.includes(
        './plugins/withIosNoDevNetwork',
      );
    expect(has('production')).toBe(true);
    expect(has('dev')).toBe(false);
    expect(has('preview')).toBe(false);
  });

  it('criterion 1: every local iOS build carries its flavor and variant into the bundle phase; connected does not', () => {
    for (const v of ['dev', 'preview', 'production']) {
      expect(configFor('local', v).plugins).toContainEqual([
        './plugins/withIosBundleEnv',
        { flavor: 'local', variant: v },
      ]);
    }
    expect(
      JSON.stringify(configFor('connected', 'production').plugins),
    ).not.toContain('withIosBundleEnv');
  });

  it('criterion 5: the manifest declares no tracking, no collected data and a reason for every API category', () => {
    const manifest = configFor('local', 'production').ios.privacyManifests!;
    expect(manifest.NSPrivacyTracking).toBe(false);
    expect(manifest.NSPrivacyTrackingDomains).toEqual([]);
    expect(manifest.NSPrivacyCollectedDataTypes).toEqual([]);
    const categories = manifest.NSPrivacyAccessedAPITypes.map(
      (t) => t.NSPrivacyAccessedAPIType,
    );
    expect(categories).toEqual(
      expect.arrayContaining([
        'NSPrivacyAccessedAPICategoryUserDefaults',
        'NSPrivacyAccessedAPICategoryFileTimestamp',
        'NSPrivacyAccessedAPICategorySystemBootTime',
        'NSPrivacyAccessedAPICategoryDiskSpace',
      ]),
    );
    for (const t of manifest.NSPrivacyAccessedAPITypes) {
      expect(t.NSPrivacyAccessedAPITypeReasons.length).toBeGreaterThan(0);
    }
  });

  it('criterion 6: the connected config gets no iOS privacy manifest and no photo plugin', () => {
    const connected = configFor('connected', 'production');
    expect(connected.ios.privacyManifests).toBeUndefined();
    expect(connected.ios.infoPlist).toEqual({
      LSApplicationQueriesSchemes: ['tel'],
    });
    expect(
      connected.plugins.some(
        (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
      ),
    ).toBe(false);
  });
});

describe('the app is DayHelper (issue #3)', () => {
  it('criterion 1: the development and store builds have their DayHelper names and ids', () => {
    const dev = configFor('local', 'dev');
    expect(dev.name).toBe('DayHelper (Dev)');
    expect(dev.ios.bundleIdentifier).toBe('com.harmishpatel.dayhelper.dev');
    expect(dev.android.package).toBe('com.harmishpatel.dayhelper.dev');

    const store = configFor('local', 'production');
    expect(store.name).toBe('DayHelper');
    expect(store.ios.bundleIdentifier).toBe('com.harmishpatel.dayhelper');
    expect(store.android.package).toBe('com.harmishpatel.dayhelper');
  });
});
