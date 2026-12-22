// One codebase, two apps. A build is a pair:
//
//   APP_FLAVOR   which app: `connected` (talks to the backend; the default) or `local` (keeps
//                everything on the phone in SQLite, no accounts). Metro, Jest and TypeScript use
//                it to pick `name.connected.ts` or `name.local.ts` (metro.config.js).
//   APP_VARIANT  which build of it: `dev` (dev client, the default), `preview` or `production`.
//
// Each pair has its own application id, so all of them can sit on one phone side by side.
const flavor = process.env.APP_FLAVOR || 'connected';
const variant = process.env.APP_VARIANT || 'dev';
// Metro inlines EXPO_PUBLIC_* values at build time, which lets the production bundle drop code
// that only dev and preview builds use (the dev seed, features/profile/hooks/useDevSeedLink.local.ts).
process.env.EXPO_PUBLIC_APP_VARIANT = variant;

const GATEWAY_URL = 'https://api.alsli-lite.harmishpatel.com/graphql';

// Each flavor is its own EAS project: its own builds, credentials and
// version counter. The slug is the project's name under the Expo account (@harmish-expo/<slug>)
// and the project ID is what EAS CLI reads from `extra.eas.projectId` (the CLI cannot write it
// into a dynamic config, so it is copied here by hand after `eas init`).
const FLAVORS = {
  connected: {
    slug: 'alsli-lite-mvp',
    easProjectId: '4551ac9f-836a-4f00-a4fb-c5e049c11bb2',
    baseId: 'com.harmishpatel.alslilite.mvp',
    baseName: 'ALS Ally Cloud',
    // Each flavor has its own scheme, and the dev client opens dev-server links on it. The
    // dev client's usual extra scheme exp+<slug> is turned off below: both flavors share the slug,
    // so with both installed a link on it would open either app (or ask which).
    scheme: 'alslilite-mvp',
    plugins: ['expo-secure-store'],
    // expo-image-picker is autolinked into this build too (its own manifest declares CAMERA);
    // the connected app has no photo, so it must not gain the permission.
    blockedPermissions: ['android.permission.CAMERA'],
  },
  local: {
    slug: 'dayhelper',
    // No EAS project yet: `eas init` creates one when the first EAS build needs it.
    baseId: 'com.harmishpatel.dayhelper',
    baseName: 'DayHelper',
    scheme: 'dayhelper',
    // The store app has its own artwork files (the heart mark on the app's colours), so it can
    // change without touching the connected app. The dev and preview variants keep the shared
    // badged icons, so a badge tells them from the store build.
    productionAssets: {
      icon: './assets/icon.local.png',
      androidForeground: './assets/android-icon-foreground.local.png',
      androidMonochrome: './assets/android-icon-monochrome.local.png',
      // The mark is the primary colour on the app's warm background (issue #94).
      androidBackground: '#f4f1ec',
      splash: './assets/splash-icon.local.png',
    },
    // The profile photo. `photosPermission: false` leaves the library to Android's system photo
    // picker (no READ_MEDIA_IMAGES, which Google Play restricts to apps whose core purpose is
    // photos); only "Take photo" needs CAMERA. The connected app has no photo, so no plugin.
    plugins: [
      [
        'expo-image-picker',
        {
          photosPermission: false,
          cameraPermission:
            'DayHelper uses the camera only when you take a profile photo.',
          microphonePermission: false,
        },
      ],
    ],
    // The iOS privacy manifest (issue #97). The store app tracks nothing and collects nothing
    // (no network, no accounts). Expo's defaults already declare UserDefaults, FileTimestamp
    // and SystemBootTime; this adds the DiskSpace category and the file-timestamp reasons
    // for the app's own file access (backup, export, import: C617.1 files in the app container,
    // 3B52.1 files the user gave the app). 0A2A.1 is for third-party SDK wrappers and is left to
    // expo-file-system's own manifest. Merged with Expo's defaults.
    iosPrivacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1', '3B52.1'],
        },
        {
          NSPrivacyAccessedAPIType:
            'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
        },
      ],
    },
    // Never requested, whatever a library's own manifest adds.
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
    ],
  },
};

const VARIANTS = {
  dev: {
    nameSuffix: ' (Dev)',
    idSuffix: '.dev',
    icon: './assets/icon.dev.png',
    androidForeground: './assets/android-icon-foreground.dev.png',
  },
  preview: {
    nameSuffix: ' (Preview)',
    idSuffix: '.preview',
    icon: './assets/icon.preview.png',
    androidForeground: './assets/android-icon-foreground.preview.png',
    gatewayURL: GATEWAY_URL,
  },
  production: {
    nameSuffix: '',
    idSuffix: '',
    icon: './assets/icon.png',
    androidForeground: './assets/android-icon-foreground.png',
    gatewayURL: GATEWAY_URL,
  },
};

function pick(table, key, envName) {
  if (!Object.prototype.hasOwnProperty.call(table, key)) {
    throw new Error(
      `Invalid ${envName} "${key}". Expected one of: ${Object.keys(table).join(', ')}`,
    );
  }
  return table[key];
}

const flavorConfig = pick(FLAVORS, flavor, 'APP_FLAVOR');
const variantConfig = pick(VARIANTS, variant, 'APP_VARIANT');

const id = `${flavorConfig.baseId}${variantConfig.idSuffix}`;
const name = `${flavorConfig.baseName}${variantConfig.nameSuffix}`;
const assets =
  variant === 'production' && flavorConfig.productionAssets
    ? flavorConfig.productionAssets
    : {
        icon: variantConfig.icon,
        androidForeground: variantConfig.androidForeground,
        androidMonochrome: './assets/android-icon-monochrome.png',
        androidBackground: '#2d5a6b',
        splash: './assets/splash-icon.png',
      };
const {
  icon,
  androidForeground,
  androidMonochrome,
  androidBackground,
  splash,
} = assets;
// Only the connected app has a backend.
const gatewayURL =
  flavor === 'connected' ? variantConfig.gatewayURL : undefined;

// Only the dev variant may talk plain HTTP (the local stack). Release builds block cleartext
// traffic anyway, but failing here catches a bad URL at config time, not on a device.
if (
  flavor === 'connected' &&
  variant !== 'dev' &&
  !String(gatewayURL).startsWith('https://')
) {
  throw new Error(
    `APP_VARIANT "${variant}" needs an https:// gatewayURL, got "${gatewayURL}"`,
  );
}

// The local store build makes no network call (issue #89, the privacy policy says so), so it
// does not ask for the INTERNET permission. Dev and preview keep it: Metro and the dev client
// need it. For the same reason the store build drops what only the dev tools or the connected
// app use (issue #90): the dev menu's overlay, vibration (the app never vibrates), and
// biometrics (expo-secure-store holds the connected app's login; the local app has no login).
const blockedPermissions = [
  ...(flavorConfig.blockedPermissions ?? []),
  ...(flavor === 'local' && variant === 'production'
    ? [
        'android.permission.INTERNET',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.VIBRATE',
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ]
    : []),
];

const plugins = [
  // The iOS project carries its own flavor, so a Release build embeds the right bundle (#97).
  ...(flavor === 'local'
    ? [['./plugins/withIosBundleEnv', { flavor, variant }]]
    : []),
  // iOS 27 refuses an app without the UIScene life cycle (issue #116). Not tied to the flavor:
  // the connected app can opt in with the same line.
  ...(flavor === 'local' ? ['./plugins/withIosSceneLifecycle'] : []),
  // No exp+<slug> scheme (see `scheme` above). Expo CLI then launches the dev client with the
  // flavor's own scheme, e.g. when you press `a` in Metro.
  // The store build asks for no local network on iOS (issue #97): the dev launcher's keys go.
  // Production is built as a Release configuration only (a Debug build could not find Metro).
  // Listed before expo-dev-client: a later plugin's mod runs first, and this must run after.
  ...(flavor === 'local' && variant === 'production'
    ? ['./plugins/withIosNoDevNetwork']
    : []),
  ['expo-dev-client', { addGeneratedScheme: false }],
  ...flavorConfig.plugins,
  '@react-native-community/datetimepicker',
  [
    'expo-splash-screen',
    {
      image: splash,
      backgroundColor: '#f4f1ec',
      imageWidth: 200,
      resizeMode: 'contain',
    },
  ],
];

// Only the connected production build is signed with our own keystore (see the plugin). The
// local app gets its own upload key when it goes to Play. EAS_BUILD is set to true by EAS Build;
// there the plugin is skipped, because the builders have no ~/.gradle/gradle.properties and EAS
// signs with the keystore uploaded to it (the same key).
if (
  flavor === 'connected' &&
  variant === 'production' &&
  !process.env.EAS_BUILD
) {
  plugins.push('./plugins/withReleaseSigning');
}

// Android's backup of the local app: the database and the profile photo, nothing else. The
// connected app keeps its data on the server and turns backup off.
if (flavor === 'local') {
  plugins.push('./plugins/withAndroidBackup');
}

// The store build exports only its main activity (issue #107).
if (flavor === 'local' && variant === 'production') {
  plugins.push('./plugins/withReleaseUnexported');
}

module.exports = {
  name,
  slug: flavorConfig.slug,
  scheme: flavorConfig.scheme,
  version: '1.0.0',
  orientation: 'portrait',
  icon,
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: id,
    // Lets Linking.canOpenURL('tel:') answer on iOS: false where there is no Phone app (an iPad,
    // including "Designed for iPhone" mode), so the call button can say so (#144 criterion 6).
    infoPlist: { LSApplicationQueriesSchemes: ['tel'] },
    ...(flavorConfig.iosPrivacyManifests && {
      privacyManifests: flavorConfig.iosPrivacyManifests,
    }),
  },
  android: {
    adaptiveIcon: {
      backgroundColor: androidBackground,
      foregroundImage: androidForeground,
      monochromeImage: androidMonochrome,
    },
    predictiveBackGestureEnabled: false,
    package: id,
    ...(blockedPermissions.length > 0 && { blockedPermissions }),
  },
  extra: {
    flavor,
    variant,
    gatewayURL,
    ...(flavorConfig.easProjectId && {
      eas: { projectId: flavorConfig.easProjectId },
    }),
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins,
};
