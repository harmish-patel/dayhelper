import { IOSConfig } from 'expo/config-plugins';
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
    config?: { usesNonExemptEncryption?: boolean };
  };
  android: {
    package: string;
    adaptiveIcon: { foregroundImage: string };
    blockedPermissions?: string[];
  };
  plugins: unknown[];
};

function configFor(variant: string): ExpoConfig {
  const saved = { ...process.env };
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

const installedNextToIt = ['dev', 'preview'];

describe('production identity', () => {
  const local = configFor('production');

  it('criterion 1: is called DayHelper, with its own icon, adaptive icon and splash', () => {
    expect(local.name).toBe('DayHelper');
    expect(local.icon).toBe('./assets/icon.png');
    expect(local.android.adaptiveIcon.foregroundImage).toBe(
      './assets/android-icon-foreground.png',
    );
    const splash = local.plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-splash-screen',
    ) as [string, { image: string; backgroundColor: string }];
    expect(splash[1].image).toBe('./assets/splash-icon.store.png');
    // A dark or white background would flash before the artwork.
    expect(splash[1].backgroundColor).toBe('#f4f1ec');
  });

  it('criterion 3: has package com.harmishpatel.dayhelper, different from every other build', () => {
    expect(local.android.package).toBe('com.harmishpatel.dayhelper');
    for (const variant of installedNextToIt) {
      expect(configFor(variant).android.package).not.toBe(
        local.android.package,
      );
    }
  });

  it('criterion 1: the dev and preview builds keep their badged icons', () => {
    expect(configFor('dev').icon).toBe('./assets/icon.dev.png');
    expect(configFor('preview').icon).toBe('./assets/icon.preview.png');
  });
});

describe('network permission (issue #89)', () => {
  it('criterion 4: the production build does not request INTERNET; dev and preview keep it', () => {
    expect(configFor('production').android.blockedPermissions).toContain(
      'android.permission.INTERNET',
    );
    for (const variant of installedNextToIt) {
      expect(configFor(variant).android.blockedPermissions ?? []).not.toContain(
        'android.permission.INTERNET',
      );
    }
  });
});

describe('release permissions (issue #90)', () => {
  it('criterion 5: the production build blocks the permissions it does not use; dev and preview keep them', () => {
    const unused = [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.VIBRATE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ];
    expect(configFor('production').android.blockedPermissions).toEqual(
      expect.arrayContaining(unused),
    );
    for (const variant of installedNextToIt) {
      const blocked = configFor(variant).android.blockedPermissions ?? [];
      for (const permission of unused)
        expect(blocked).not.toContain(permission);
    }
  });
});

describe('the app is called DayHelper (issue #94)', () => {
  it('criterion 1: production reads "DayHelper"; dev and preview keep a suffix that tells them apart', () => {
    expect(configFor('production').name).toBe('DayHelper');
    expect(configFor('dev').name).toBe('DayHelper (Dev)');
    expect(configFor('preview').name).toBe('DayHelper (Preview)');
  });

  it('criterion 2: the camera permission text names DayHelper', () => {
    const picker = configFor('production').plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
    ) as [string, { cameraPermission: string }];
    expect(picker[1].cameraPermission).toBe(
      'DayHelper uses the camera only when you take a profile photo.',
    );
  });

  it('criterion 3: the store build sits on the icon’s teal with its own monochrome icon', () => {
    const local = configFor('production') as unknown as {
      android: {
        adaptiveIcon: { backgroundColor: string; monochromeImage: string };
      };
    };
    expect(local.android.adaptiveIcon.backgroundColor).toBe('#2d5a6b');
    expect(local.android.adaptiveIcon.monochromeImage).toBe(
      './assets/android-icon-monochrome.store.png',
    );
    // The badged dev build keeps its own art.
    const dev = configFor('dev') as unknown as typeof local;
    expect(dev.android.adaptiveIcon.backgroundColor).toBe('#2d5a6b');
    expect(dev.android.adaptiveIcon.monochromeImage).toBe(
      './assets/android-icon-monochrome.png',
    );
  });

  it('criterion 3: the artwork files exist, and the Play icon is 512 x 512', () => {
    const png = (file: string) =>
      fs.readFileSync(`${__dirname}/assets/${file}`);
    for (const file of [
      'icon.png',
      'android-icon-foreground.png',
      'android-icon-monochrome.store.png',
      'splash-icon.store.png',
    ]) {
      expect(png(file).subarray(1, 4).toString()).toBe('PNG');
    }
    const play = png('play-icon.png');
    expect(play.subarray(1, 4).toString()).toBe('PNG');
    expect(play.readUInt32BE(16)).toBe(512); // IHDR width
    expect(play.readUInt32BE(20)).toBe(512); // IHDR height
  });

  it('criterion 6: the internal identifiers are DayHelper ones', () => {
    const local = configFor('production');
    expect(local.android.package).toBe('com.harmishpatel.dayhelper');
    expect(local.scheme).toBe('dayhelper');
    expect(local.slug).toBe('dayhelper');
    expect(EXPORT_FORMAT).toBe('dayhelper-export');
    expect(exportFileName('2026-12-05')).toBe('dayhelper-2026-12-05.json');
  });
});

describe('EAS project (issue #63)', () => {
  it('criterion 1: every variant is dayhelper, linked to its own EAS project', () => {
    for (const variant of ['dev', 'preview', 'production']) {
      const config = configFor(variant) as unknown as {
        slug: string;
        extra: { eas?: { projectId?: string } };
      };
      expect(config.slug).toBe('dayhelper');
      expect(config.extra.eas?.projectId).toBe(
        '6e84decb-e9ac-4688-be96-16e5ab0d8d46',
      );
    }
  });
});

describe('package id (issue #95)', () => {
  it('criterion 1: ids are com.harmishpatel.dayhelper with .preview and .dev; scheme unchanged', () => {
    expect(configFor('production').android.package).toBe(
      'com.harmishpatel.dayhelper',
    );
    expect(configFor('preview').android.package).toBe(
      'com.harmishpatel.dayhelper.preview',
    );
    expect(configFor('dev').android.package).toBe(
      'com.harmishpatel.dayhelper.dev',
    );
    expect(configFor('production').scheme).toBe('dayhelper');
  });
});

describe('exported components (issue #107)', () => {
  it('criterion 2: only the production build un-exports the profile installer receiver', () => {
    const has = (variant: string) =>
      configFor(variant).plugins.includes('./plugins/withReleaseUnexported');
    expect(has('production')).toBe(true);
    for (const variant of installedNextToIt) {
      expect(has(variant)).toBe(false);
    }
  });
});

describe('Android release signing (issue #70)', () => {
  it('criterion 3: only the production build takes the upload key', () => {
    const has = (variant: string) =>
      configFor(variant).plugins.includes(
        './plugins/withAndroidReleaseSigning',
      );
    expect(has('production')).toBe(true);
    for (const variant of installedNextToIt) {
      expect(has(variant)).toBe(false);
    }
  });
});

describe('iOS identity and privacy (issue #97)', () => {
  it('criterion 2: the three variants have bundle ids ending nothing, .preview and .dev', () => {
    expect(configFor('production').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper',
    );
    expect(configFor('preview').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper.preview',
    );
    expect(configFor('dev').ios.bundleIdentifier).toBe(
      'com.harmishpatel.dayhelper.dev',
    );
  });

  it('criterion 4: the photo plugin asks for the camera in plain words naming DayHelper, nothing for library or microphone', () => {
    const picker = configFor('production').plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
    ) as [string, Record<string, unknown>];
    expect(picker[1].cameraPermission).toBe(
      'DayHelper uses the camera only when you take a profile photo.',
    );
    expect(picker[1].photosPermission).toBe(false);
    expect(picker[1].microphonePermission).toBe(false);
    // The picker plugin writes the Info.plist keys at prebuild, so `photosPermission: false`
    // (above) is what keeps NSPhotoLibraryUsageDescription out; QA reads the built Info.plist.
    expect(JSON.stringify(configFor('production'))).not.toMatch(
      /NSLocationWhenInUse|NSContactsUsage|NSMicrophoneUsage|NSUserTracking/,
    );
  });

  it('criterion 4: only the production build drops the dev launcher local-network keys', () => {
    const has = (variant: string) =>
      configFor(variant).plugins.includes('./plugins/withIosNoDevNetwork');
    expect(has('production')).toBe(true);
    expect(has('dev')).toBe(false);
    expect(has('preview')).toBe(false);
  });

  it('criterion 1: every iOS build carries its variant into the bundle phase', () => {
    for (const v of ['dev', 'preview', 'production']) {
      expect(configFor(v).plugins).toContainEqual([
        './plugins/withIosBundleEnv',
        { variant: v },
      ]);
    }
  });

  it('criterion 5: the manifest declares no tracking, no collected data and a reason for every API category', () => {
    const manifest = configFor('production').ios.privacyManifests!;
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
});

describe('the app is DayHelper (issue #3)', () => {
  it('criterion 1: the development and store builds have their DayHelper names and ids', () => {
    const dev = configFor('dev');
    expect(dev.name).toBe('DayHelper (Dev)');
    expect(dev.ios.bundleIdentifier).toBe('com.harmishpatel.dayhelper.dev');
    expect(dev.android.package).toBe('com.harmishpatel.dayhelper.dev');

    const store = configFor('production');
    expect(store.name).toBe('DayHelper');
    expect(store.ios.bundleIdentifier).toBe('com.harmishpatel.dayhelper');
    expect(store.android.package).toBe('com.harmishpatel.dayhelper');
  });
});

describe('the store icon (issue #14)', () => {
  it('criterion 6: the store icon is 1024 x 1024 with no transparency', () => {
    const data = fs.readFileSync(
      `${__dirname}/${configFor('production').icon}`,
    );
    expect(data.subarray(1, 4).toString()).toBe('PNG');
    expect(data.readUInt32BE(16)).toBe(1024); // IHDR width
    expect(data.readUInt32BE(20)).toBe(1024); // IHDR height
    // Colour types 4 and 6 carry an alpha channel; a tRNS chunk adds transparency to the others.
    expect([0, 2, 3]).toContain(data.readUInt8(25));
    const chunks: string[] = [];
    for (let at = 8; at < data.length; at += 12 + data.readUInt32BE(at)) {
      chunks.push(data.toString('latin1', at + 4, at + 8));
    }
    expect(chunks).toContain('IEND');
    expect(chunks).not.toContain('tRNS');
  });
});

describe('export compliance (issue #60)', () => {
  it('criterion 5: the production Info.plist says the app uses no non-exempt encryption', () => {
    // Expo's own step from the config to the Info.plist, which prebuild runs.
    const infoPlist =
      IOSConfig.UsesNonExemptEncryption.setUsesNonExemptEncryption(
        { ios: { config: configFor('production').ios.config } },
        {},
      );
    expect(infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });
});
