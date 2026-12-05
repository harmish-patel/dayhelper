import Constants from 'expo-constants';

// Which build of the app this is (`dev`, `preview` or `production`; APP_VARIANT in app.config.js
// puts it in `extra.variant`). Not a data rule, so it lives here and not in @alsli-lite/shared.
export function appVariant(): string | undefined {
  const variant: unknown = Constants.expoConfig?.extra?.variant;
  return typeof variant === 'string' ? variant : undefined;
}

// The dev seed link works in the dev and preview builds only; production and anything unknown
// ignore it (decision L-D3: users never get sample data).
export function isDevSeedEnabled(variant: string | undefined): boolean {
  return variant === 'dev' || variant === 'preview';
}
