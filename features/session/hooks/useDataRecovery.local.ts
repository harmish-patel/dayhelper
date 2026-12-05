import { useCallback } from 'react';
import { Share } from 'react-native';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { dumpDatabase } from '../../../localdb/dump';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { LATEST_VERSION } from '../../../localdb/migrations';
import { reportError } from '../../../shared/utils/reportError';
import { toISODateString } from '../../../shared/utils/date';

export type SaveCopyResult = 'saved' | 'failed';

// What the "couldn't open your data" screens do besides try again.
export function useDataRecovery() {
  const { db, status, startOver, fileVersion } = useLocalDb();

  // A copy of whatever the file holds (any version), as a JSON file handed to the share sheet.
  const saveCopy = useCallback(async (): Promise<SaveCopyResult> => {
    if (!db) return 'failed';
    try {
      const dump = await dumpDatabase(db);
      const file = new File(
        Paths.cache,
        `alsli-lite-${toISODateString(new Date())}.alsli.json`,
      );
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(dump, null, 2));
      if (!(await Sharing.isAvailableAsync())) return 'failed';
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Save a copy of my data',
      });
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
      'ALSLI-Lite problem report',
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
      await Share.share({
        title: 'ALSLI-Lite problem report',
        message: lines.join('\n'),
      });
    } catch (error) {
      reportError(error, 'send a problem report');
    }
  }, [fileVersion, status]);

  return { saveCopy, sendReport, startOver };
}
