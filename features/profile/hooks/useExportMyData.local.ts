import { useCallback, useRef, useState } from 'react';
import Constants from 'expo-constants';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { localToday, nowIso } from '../../../localdb/clock';
import { exportFiles } from '../../../localdb/expoFiles';
import { shareFile } from '../../../localdb/expoShare';
import { shareExport } from '../../../localdb/shareExport';
import { reportError } from '../../../shared/utils/reportError';

export type ExportResult = 'shared' | 'unavailable' | 'failed';

// "Export my data": every record to one file, handed to the share sheet. One export at a time: a
// call while one runs returns that one's result and starts nothing. Only the read holds the
// store's queue; the share sheet does not.
export function useExportMyData() {
  const { store } = useLocalDb();
  const running = useRef<Promise<ExportResult> | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportData = useCallback((): Promise<ExportResult> => {
    if (running.current) return running.current;
    if (!store) return Promise.resolve('failed');
    setExporting(true);
    const run = shareExport((fn) => store.read(fn), {
      files: exportFiles,
      share: shareFile,
      title: 'Export my data',
      appVersion: Constants.expoConfig?.version ?? 'unknown',
      now: nowIso,
      today: localToday,
    })
      .catch((error): ExportResult => {
        reportError(error, 'export my data');
        return 'failed';
      })
      .finally(() => {
        running.current = null;
        setExporting(false);
      });
    running.current = run;
    return run;
  }, [store]);

  return { exportData, exporting };
}
