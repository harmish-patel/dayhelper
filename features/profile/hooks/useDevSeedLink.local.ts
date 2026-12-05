import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { localToday } from '../../../localdb/clock';
import { DEV_SEED_TABLES, loadDevSeed } from '../../../localdb/devSeed';
import { appVariant, isDevSeedEnabled } from '../../../shared/utils/appVariant';
import { reportError } from '../../../shared/utils/reportError';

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
      running.current = true;
      store
        .write(DEV_SEED_TABLES, (db) => loadDevSeed(db, localToday()))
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
