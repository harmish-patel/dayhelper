const variant = process.env.APP_VARIANT || 'dev';

const BASE_ID = 'com.harmishpatel.alslilite.mvp';

const VARIANTS = {
  dev: { name: 'ALSLI-Lite MVP (Dev)', suffix: '.dev' },
  preview: {
    name: 'ALSLI-Lite MVP (Preview)',
    suffix: '.preview',
    gatewayURL: 'https://api.alsli-lite.harmishpatel.com/graphql',
  },
  production: {
    name: 'ALSLI-Lite MVP',
    suffix: '',
    gatewayURL: 'https://api.alsli-lite.harmishpatel.com/graphql',
  },
};

if (!Object.prototype.hasOwnProperty.call(VARIANTS, variant)) {
  throw new Error(
    `Invalid APP_VARIANT "${variant}". Expected one of: ${Object.keys(VARIANTS).join(', ')}`,
  );
}

const { name, suffix, gatewayURL } = VARIANTS[variant];
const id = `${BASE_ID}${suffix}`;

module.exports = {
  name,
  slug: 'alsli-lite-mvp',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: id,
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    package: id,
  },
  extra: {
    gatewayURL,
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: ['expo-secure-store', '@react-native-community/datetimepicker'],
};
