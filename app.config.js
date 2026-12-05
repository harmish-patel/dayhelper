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

const EAS_PROJECT_ID = '4551ac9f-836a-4f00-a4fb-c5e049c11bb2';
const GATEWAY_URL = 'https://api.alsli-lite.harmishpatel.com/graphql';

const FLAVORS = {
  connected: {
    baseId: 'com.harmishpatel.alslilite.mvp',
    baseName: 'ALSLI-Lite MVP',
    // The dev launcher opens links on any of the app's schemes. Each flavor has its own, so a
    // link meant for one dev client never asks Android which app should open it (both also
    // register exp+<slug>, which they share).
    scheme: 'alslilite-mvp',
    plugins: ['expo-secure-store'],
  },
  local: {
    baseId: 'com.harmishpatel.alslilite',
    baseName: 'ALSLI-Lite',
    scheme: 'alslilite',
    plugins: [],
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
const { icon, androidForeground } = variantConfig;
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

const plugins = [
  ...flavorConfig.plugins,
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

module.exports = {
  name,
  // One EAS project for both flavors. The slug also names the dev client's
  // exp+<slug> link scheme, which both flavors share; see `scheme` above.
  slug: 'alsli-lite-mvp',
  scheme: flavorConfig.scheme,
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
    flavor,
    gatewayURL,
    eas: { projectId: EAS_PROJECT_ID },
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins,
};
