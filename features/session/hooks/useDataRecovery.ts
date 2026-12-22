import { useCallback } from 'react';
import { Share } from 'react-native';
import Constants from 'expo-constants';

import { localToday, nowIso } from '../../../localdb/clock';
import { exportFiles } from '../../../localdb/expoFiles';
import { shareFile } from '../../../localdb/expoShare';
import { shareExport } from '../../../localdb/shareExport';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { LATEST_VERSION } from '../../../localdb/migrations';
import { reportError } from '../../../shared/utils/reportError';
import { SUPPORT_EMAIL } from '../../../shared/appInfo';

export type SaveCopyResult = 'saved' | 'failed';

// What the "couldn't open your data" screens do besides try again.
export function useDataRecovery() {
  const { db, status, startOver, fileVersion } = useLocalDb();

  // A copy of whatever the file holds (any version), as a JSON file handed to the share sheet.
  const saveCopy = useCallback(async (): Promise<SaveCopyResult> => {
    if (!db) return 'failed';
    try {
      // No store here (the data may not be open for use), so the read is the bare connection.
      const result = await shareExport((fn) => fn(db), {
        files: exportFiles,
        share: shareFile,
        title: 'Save a copy of my data',
        appVersion: Constants.expoConfig?.version ?? 'unknown',
        now: nowIso,
        today: localToday,
      });
      if (result === 'unavailable') return 'failed';
      return 'saved';
    } catch (error) {
      reportError(error, 'save a copy of the data');
      return 'failed';
    }
  }, [db]);

  // The app and schema versions and the error text, no data, handed to the share sheet.
  const sendReport = useCallback(async (): Promise<void> => {
    const version = await fileVersion();
    const lines = [
      `Send this to ${SUPPORT_EMAIL}`,
      'DayHelper problem report',
      `App version: ${Constants.expoConfig?.version ?? 'unknown'}`,
      `Data version on this phone: ${version ?? 'unknown'}`,
      `Data version this app expects: ${LATEST_VERSION}`,
      `Problem: ${
        status.status === 'failed'
          ? status.message
          : status.status === 'newer'
            ? 'The data was saved by a newer version'
            : 'none'
      }`,
    ];
    try {
      await Share.share(
        { title: 'DayHelper problem report', message: lines.join('\n') },
        // iOS ignores `title`; its mail share takes the subject from here.
        { subject: 'DayHelper problem report' },
      );
    } catch (error) {
      reportError(error, 'send a problem report');
    }
  }, [fileVersion, status]);

  return { saveCopy, sendReport, startOver };
}
