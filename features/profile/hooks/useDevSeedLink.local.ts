import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { localToday } from '../../../localdb/clock';
import { appVariant, isDevSeedEnabled } from '../../../shared/utils/appVariant';
import { reportError } from '../../../shared/utils/reportError';

type DevSeedModule = typeof import('../../../localdb/devSeed');

// The seed (clinic names, sample medicines) must not ship in the production bundle. Metro inlines
// EXPO_PUBLIC_* values (app.config.js sets this one from APP_VARIANT), folds the comparison and
// drops the branch, so in a production build this require is never bundled. The run-time check in
// isDevSeedEnabled stays as the second guard.
function loadSeedModule(): DevSeedModule | null {
  if (
    process.env.EXPO_PUBLIC_APP_VARIANT === 'dev' ||
    process.env.EXPO_PUBLIC_APP_VARIANT === 'preview'
  ) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../../../localdb/devSeed') as DevSeedModule;
  }
  return null;
}

export type DevSeedNotice = 'refused' | 'failed' | null;

const SEED_LINK = /^alslilite:\/\/dev\/seed\/?(\?.*)?$/;

// The launch link is the same for the whole process: it is handled once, not again each time the
// app's data screen is left and re-entered. Later links arrive through the `url` event.
let initialUrlHandled = false;
export function resetDevSeedLinkForTests(): void {
  initialUrlHandled = false;
}

// A link that arrives while the store is not ready (loading, data problem screen) is not heard:
// the listener exists only once the database is ready.
// Loads the demo record when the app is opened with alslilite://dev/seed (dev and preview builds
// only, an empty app only; see localdb/devSeed.ts). The patient gate flips by itself: the write
// re-runs its live query. A refused or failed load is a notice the app shows; nothing was written
// then. No button or menu opens this, and production does nothing at all.
export function useDevSeedLink(): {
  notice: DevSeedNotice;
  dismiss: () => void;
} {
  const { store } = useLocalDb();
  const [notice, setNotice] = useState<DevSeedNotice>(null);
  const running = useRef(false);

  useEffect(() => {
    if (!store || !isDevSeedEnabled(appVariant())) return;
    let active = true;

    const handle = (url: string | null) => {
      if (!url || !SEED_LINK.test(url) || running.current) return;
      const seed = loadSeedModule();
      if (!seed) return;
      running.current = true;
      store
        .write(seed.DEV_SEED_TABLES, (db) => seed.loadDevSeed(db, localToday()))
        .then((result) => {
          if (active && result.status === 'refused') setNotice('refused');
        })
        .catch((error) => {
          reportError(error, 'load the dev seed');
          if (active) setNotice('failed');
        })
        .finally(() => {
          running.current = false;
        });
    };

    if (!initialUrlHandled) {
      initialUrlHandled = true;
      Linking.getInitialURL().then(handle, () => undefined);
    }
    const subscription = Linking.addEventListener('url', ({ url }) =>
      handle(url),
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, [store]);

  const dismiss = useCallback(() => setNotice(null), []);
  return { notice, dismiss };
}
