import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LocalDbProvider, useLocalDb } from '../LocalDbProvider';
import { setIdSourceForTests } from '../ids';
import { setNowForTests } from '../clock';
import { resetTestFiles } from './nodeFiles';
import { resetTestDatabases } from './nodeSqlite';

export const TEST_NOW = new Date(2026, 11, 5, 12, 0, 0);

// Every local test starts from no files, a fixed clock (5 December 2026, local noon) and
// predictable ids.
export function resetLocalDataForTests() {
  resetTestDatabases();
  resetTestFiles();
  setNowForTests(() => TEST_NOW);
  let n = 0;
  setIdSourceForTests(
    () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  );
}

export function restoreLocalClock() {
  setNowForTests(null);
  setIdSourceForTests(null);
}

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// Children render once the data is ready (or in a problem state, when `any` is set), the way the
// app's gate would show them.
function When({ children, any }: { children: ReactNode; any: boolean }) {
  const { status } = useLocalDb();
  const show = any ? status.status !== 'loading' : status.status === 'ready';
  return show ? <>{children}</> : null;
}

export function LocalDbHarness({
  children,
  any = false,
}: {
  children: ReactNode;
  any?: boolean;
}) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <LocalDbProvider>
        <When any={any}>{children}</When>
      </LocalDbProvider>
    </SafeAreaProvider>
  );
}
