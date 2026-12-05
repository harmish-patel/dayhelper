import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import type { ReactNode } from 'react';

import { photoFiles } from '../../../localdb/expoFiles';
import { openDatabase } from '../../../localdb/expoSqlite';
import { migrate } from '../../../localdb/migrate';
import { createPatientProfile } from '../../../localdb/profile';
import { DATABASE_FILE } from '../../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../../localdb/testing/localDbTestUtils';
import { useExportMyData } from './useExportMyData.local';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

// Issue #84, criterion 6: the hook's own single-flight guard, called directly (not through the
// disabled button).

afterAll(restoreLocalClock);

it('criterion 6: calling exportData twice while one runs starts one export and both calls get its result', async () => {
  resetLocalDataForTests();
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  let finish: () => void = () => {};
  (Sharing.shareAsync as jest.Mock)
    .mockReset()
    .mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Margaret Chen' });
  const { result } = await renderHook(() => useExportMyData(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <LocalDbHarness>{children}</LocalDbHarness>
    ),
  });
  await waitFor(() => expect(result.current.exportData).toBeDefined());

  let first!: Promise<string>;
  let second!: Promise<string>;
  await act(async () => {
    first = result.current.exportData();
    second = result.current.exportData();
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  });
  await act(async () => finish());

  expect(await first).toBe('shared');
  expect(await second).toBe('shared');
  expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
});
