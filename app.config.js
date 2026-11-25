const variant = process.env.APP_VARIANT || 'dev';

const BASE_ID = 'com.harmishpatel.alslilite.mvp';
const EAS_PROJECT_ID = '4551ac9f-836a-4f00-a4fb-c5e049c11bb2';

const VARIANTS = {
  dev: {
    name: 'ALSLI-Lite MVP (Dev)',
    suffix: '.dev',
    icon: './assets/icon.dev.png',
    androidForeground: './assets/android-icon-foreground.dev.png',
  },
  preview: {
    name: 'ALSLI-Lite MVP (Preview)',
    suffix: '.preview',
    icon: './assets/icon.preview.png',
    androidForeground: './assets/android-icon-foreground.preview.png',
    gatewayURL: 'https://api.alsli-lite.harmishpatel.com/graphql',
  },
  production: {
    name: 'ALSLI-Lite MVP',
    suffix: '',
    icon: './assets/icon.png',
    androidForeground: './assets/android-icon-foreground.png',
    gatewayURL: 'https://api.alsli-lite.harmishpatel.com/graphql',
  },
};

if (!Object.prototype.hasOwnProperty.call(VARIANTS, variant)) {
  throw new Error(
    `Invalid APP_VARIANT "${variant}". Expected one of: ${Object.keys(VARIANTS).join(', ')}`,
  );
}

const { name, suffix, gatewayURL, icon, androidForeground } = VARIANTS[variant];
const id = `${BASE_ID}${suffix}`;

// Only the dev flavor may talk plain HTTP (the local stack). Release builds block cleartext
// traffic anyway, but failing here catches a bad URL at config time, not on a device.
if (variant !== 'dev' && !String(gatewayURL).startsWith('https://')) {
  throw new Error(
    `APP_VARIANT "${variant}" needs an https:// gatewayURL, got "${gatewayURL}"`,
  );
}

const plugins = [
  'expo-secure-store',
  '@react-native-community/datetimepicker',
  [
    'expo-splash-screen',
    {
      image: './assets/splash-icon.png',
      backgroundColor: '#f4f1ec',
      imageWidth: 200,
      resizeMode: 'contain',
    },
  ],
];

// Only the production flavor's release build is signed with our own keystore (see the plugin).
// EAS_BUILD is set to true by EAS Build; there the plugin is skipped, because the builders have
// no ~/.gradle/gradle.properties and EAS signs with the keystore uploaded to it (the same key).
if (variant === 'production' && !process.env.EAS_BUILD) {
  plugins.push('./plugins/withReleaseSigning');
}

module.exports = {
  name,
  slug: 'alsli-lite-mvp',
  version: '1.0.0',
  orientation: 'portrait',
  icon,
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: id,
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#2d5a6b',
      foregroundImage: androidForeground,
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    package: id,
  },
  extra: {
    gatewayURL,
    eas: { projectId: EAS_PROJECT_ID },
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins,
};
