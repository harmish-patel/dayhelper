// APP_VARIANT picks which build of the app this is: `dev` (dev client, the default), `preview` or
// `production`. Each has its own application id, so all of them can sit on one phone side by side.
const variant = process.env.APP_VARIANT || 'dev';
// Metro inlines EXPO_PUBLIC_* values at build time, which lets the production bundle drop code
// that only dev and preview builds use (the dev seed, features/profile/hooks/useDevSeedLink.ts).
process.env.EXPO_PUBLIC_APP_VARIANT = variant;

const BASE_ID = 'com.harmishpatel.dayhelper';
const BASE_NAME = 'DayHelper';

// The iOS privacy manifest. The app tracks nothing and collects nothing (no network, no
// accounts). Expo's defaults already declare UserDefaults, FileTimestamp and SystemBootTime; this
// adds the DiskSpace category and the file-timestamp reasons for the app's own file access
// (backup, export, import: C617.1 files in the app container, 3B52.1 files the user gave the
// app). 0A2A.1 is for third-party SDK wrappers and is left to expo-file-system's own manifest.
// Merged with Expo's defaults.
const IOS_PRIVACY_MANIFESTS = {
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
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
      NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
    },
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
      NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
    },
  ],
};

const VARIANTS = {
  // The dev and preview builds have badged icons, so a badge tells them from the store build.
  dev: {
    nameSuffix: ' (Dev)',
    idSuffix: '.dev',
    icon: './assets/icon.dev.png',
    androidForeground: './assets/android-icon-foreground.dev.png',
    androidMonochrome: './assets/android-icon-monochrome.png',
    splash: './assets/splash-icon.png',
  },
  preview: {
    nameSuffix: ' (Preview)',
    idSuffix: '.preview',
    icon: './assets/icon.preview.png',
    androidForeground: './assets/android-icon-foreground.preview.png',
    androidMonochrome: './assets/android-icon-monochrome.png',
    splash: './assets/splash-icon.png',
  },
  production: {
    nameSuffix: '',
    idSuffix: '',
    icon: './assets/icon.png',
    androidForeground: './assets/android-icon-foreground.png',
    androidMonochrome: './assets/android-icon-monochrome.store.png',
    splash: './assets/splash-icon.store.png',
  },
};

if (!Object.prototype.hasOwnProperty.call(VARIANTS, variant)) {
  throw new Error(
    `Invalid APP_VARIANT "${variant}". Expected one of: ${Object.keys(VARIANTS).join(', ')}`,
  );
}
const {
  nameSuffix,
  idSuffix,
  icon,
  androidForeground,
  androidMonochrome,
  splash,
} = VARIANTS[variant];

const id = `${BASE_ID}${idSuffix}`;
const name = `${BASE_NAME}${nameSuffix}`;
const production = variant === 'production';

// The store build makes no network call (the privacy policy says so), so it does not ask for the
// INTERNET permission. Dev and preview keep it: Metro and the dev client need it. For the same
// reason the store build drops what only the dev tools use or the app never does: the dev menu's
// overlay, vibration and biometrics.
const blockedPermissions = [
  // Never requested, whatever a library's own manifest adds.
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.RECORD_AUDIO',
  ...(production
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
  // The iOS project carries its own variant, so a Release build embeds the right bundle.
  ['./plugins/withIosBundleEnv', { variant }],
  // iOS 27 refuses an app without the UIScene life cycle.
  './plugins/withIosSceneLifecycle',
  // The store build asks for no local network on iOS: the dev launcher's keys go.
  // Production is built as a Release configuration only (a Debug build could not find Metro).
  // Listed before expo-dev-client: a later plugin's mod runs first, and this must run after.
  ...(production ? ['./plugins/withIosNoDevNetwork'] : []),
  // No exp+<slug> scheme: Expo CLI then launches the dev client with the app's own scheme, e.g.
  // when you press `a` in Metro.
  ['expo-dev-client', { addGeneratedScheme: false }],
  // The profile photo. `photosPermission: false` leaves the library to Android's system photo
  // picker (no READ_MEDIA_IMAGES, which Google Play restricts to apps whose core purpose is
  // photos); only "Take photo" needs CAMERA.
  [
    'expo-image-picker',
    {
      photosPermission: false,
      cameraPermission:
        'DayHelper uses the camera only when you take a profile photo.',
      microphonePermission: false,
    },
  ],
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
  // Android's backup: the database and the profile photo, nothing else.
  './plugins/withAndroidBackup',
  // The store build exports only its main activity.
  ...(production ? ['./plugins/withReleaseUnexported'] : []),
  // Built on the Mac, the store build is signed with the upload key; EAS signs its own.
  ...(production ? ['./plugins/withAndroidReleaseSigning'] : []),
];

module.exports = {
  name,
  slug: 'dayhelper',
  scheme: 'dayhelper',
  version: '1.0.1',
  orientation: 'portrait',
  icon,
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: id,
    // Writes ITSAppUsesNonExemptEncryption to Info.plist: the app has no encryption of its own
    // that export rules cover, so App Store Connect need not ask for each build.
    config: { usesNonExemptEncryption: false },
    privacyManifests: IOS_PRIVACY_MANIFESTS,
  },
  android: {
    adaptiveIcon: {
      // The icon's own background: the mark on it is cream (scripts/icon.svg).
      backgroundColor: '#2d5a6b',
      foregroundImage: androidForeground,
      monochromeImage: androidMonochrome,
    },
    predictiveBackGestureEnabled: false,
    package: id,
    blockedPermissions,
  },
  extra: {
    variant,
    // Links the repo to its EAS project, for cloud builds only. An identifier, not a secret.
    eas: { projectId: '6e84decb-e9ac-4688-be96-16e5ab0d8d46' },
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins,
};
