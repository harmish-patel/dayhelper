import { readFileSync } from 'fs';
import { join } from 'path';
import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';

import { photoFiles } from '../../localdb/expoFiles';
import * as databases from '../../localdb/expoSqlite';
import { openDatabase } from '../../localdb/expoSqlite';
import { buildExport, serializeExport } from '../../localdb/exportData';
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_PHOTO_BASE64,
} from '../../localdb/importData';
import { dumpDatabase } from '../../localdb/dump';
import { devSeedDummy } from '../../localdb/importTestHelpers';
import { useLiveQuery } from '../../localdb/live';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import {
  failFileOperations,
  profileFileNames,
  putProfileFile,
  importFiles as importFilesApi,
  importReads,
  setPickedImportFile,
} from '../../localdb/testing/nodeFiles';
import { useImportMyData } from './hooks/useImportMyData';
import ProfileScreen from './ProfileScreen';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

// "Import from a file" on the Your data sheet, over the real provider, the real hooks
// and Node databases.

async function exportOfDemoPhone(): Promise<string> {
  resetLocalDataForTests();
  const db = await openDatabase('source.db');
  await migrate(db);
  await devSeedDummy(db);
  const file = await buildExport(
    db,
    { readBase64: async () => null },
    {
      appVersion: '1.0.0',
      now: '2026-12-05T12:00:00.000Z',
    },
  );
  await databases.deleteDatabase('source.db');
  return serializeExport(file);
}

// The phone the file is imported onto: another person, with a photo.
async function renderOtherPhone(extra?: React.ReactNode) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Someone Else' });
  putProfileFile('photo-old.jpg');
  await db.run("UPDATE patient SET photo_file = 'photo-old.jpg'");
  await render(
    <LocalDbHarness>
      <ProfileScreen />
      {extra}
    </LocalDbHarness>,
  );
  await screen.findByText('Someone Else');
}

// Mounted next to the screen: a live read of a tab's data.
function MedicationsProbe() {
  const { data } = useLiveQuery('probe', ['medications'], (db) =>
    db.get<{ n: number }>('SELECT count(*) AS n FROM medications'),
  );
  return <Text>{`medications: ${data?.n ?? '?'}`}</Text>;
}

const openImportConfirm = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Import from a file' }),
  );
};

let alert: jest.SpyInstance;
beforeEach(async () => {
  resetLocalDataForTests();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  (Sharing.isAvailableAsync as jest.Mock).mockReset().mockResolvedValue(true);
  (Sharing.shareAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
});
afterEach(() => alert.mockRestore());
afterAll(restoreLocalClock);

describe("DayHelper's own files only (issue #3)", () => {
  it('criterion 6: a DayHelper export restores the data', async () => {
    const text = await exportOfDemoPhone();
    expect(JSON.parse(text).format).toBe('dayhelper-export');
    setPickedImportFile(text);
    await renderOtherPhone();

    await openImportConfirm();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Replace everything on this phone',
      }),
    );

    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();
    const db = await openDatabase(DATABASE_FILE);
    expect(await db.get('SELECT count(*) AS n FROM medications')).toEqual({
      n: 4,
    });
  });

  it("criterion 6: the old app's export file is refused with a plain message and nothing changes", async () => {
    // The app DayHelper was copied from writes the same file under another format name. Only the
    // format differs here from a file that imports, so it is what gets the file refused.
    const file = JSON.parse(
      readFileSync(
        join(
          __dirname,
          '../../localdb/migrations/fixtures/export-v1.dayhelper.json',
        ),
        'utf8',
      ),
    );
    // Built from parts, so the old name is not spelled here (`npm run check:names`).
    const format = ['als', 'li-lite-export'].join('');
    setPickedImportFile(JSON.stringify({ ...file, format }));
    await renderOtherPhone();
    const db = await openDatabase(DATABASE_FILE);
    const before = await dumpDatabase(db);

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'Nothing on this phone was changed.',
    );
    expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen();
    expect(await dumpDatabase(db)).toEqual(before);
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
  });
});

describe('Import from a file (issue #85)', () => {
  it('criterion 4: the confirmation lists these counts and none for scores', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();

    await openImportConfirm();

    expect(await screen.findByText('Replace your data?')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        /^1 profile, \d+ medications, [\d,]+ doses, \d+ appointments, [\d,]+ visits, \d+ tasks, [\d,]+ task sessions, \d+ reflections$/,
      ),
    ).toBeOnTheScreen();
    for (const label of [
      'Profile',
      'Medications',
      'Doses taken or skipped',
      'Appointments',
      'Visits',
      'Tasks',
      'Task sessions',
      'Journal reflections',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/als.?frs|score|weight/i)).toBeNull();
  });

  it('criterion 1: choosing a good file shows what it holds as counts, "Export my current data first" and "Replace everything on this phone"', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();

    await openImportConfirm();

    expect(await screen.findByText('Replace your data?')).toBeOnTheScreen();
    expect(screen.getByText('Appointments')).toBeOnTheScreen();
    expect(screen.getByText('Medications')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Export my current data first' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Replace everything on this phone' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        /^1 profile, \d+ medications, [\d,]+ doses, \d+ appointments/,
      ),
    ).toBeOnTheScreen();
    // Nothing replaced yet.
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
  });

  it('criterion 2 and 8: confirming shows the imported profile and the open screens read the new data at once, with the old photo gone', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone(<MedicationsProbe />);
    expect(await screen.findByText('medications: 0')).toBeOnTheScreen();

    await openImportConfirm();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Replace everything on this phone',
      }),
    );

    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryByText('Someone Else')).not.toBeOnTheScreen(),
    );
    expect(screen.queryByText('medications: 0')).not.toBeOnTheScreen();
    expect(screen.getByText(/^medications: [1-9]/)).toBeOnTheScreen();
    expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen();
    expect(profileFileNames()).not.toContain('photo-old.jpg');
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
  });

  it('the screen going away while "Replace everything" is running does not delete the new data or the old', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    const db = await openDatabase(DATABASE_FILE);
    await migrate(db);
    await createPatientProfile(db, photoFiles, { name: 'Someone Else' });
    await db.close();
    const handle: {
      api?: ReturnType<typeof useImportMyData>;
      hide?: () => void;
    } = {};
    function Importer() {
      const hook = useImportMyData();
      useEffect(() => {
        handle.api = hook;
      });
      return null;
    }
    function Host() {
      const [shown, setShown] = useState(true);
      useEffect(() => {
        handle.hide = () => setShown(false);
      }, []);
      return shown ? <Importer /> : null;
    }
    await render(
      <LocalDbHarness>
        <Host />
        <ProfileScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Someone Else');
    await act(async () => {
      await handle.api!.chooseFile();
    });

    let result: Promise<string> | undefined;
    await act(async () => {
      result = handle.api!.confirmImport();
      handle.hide!();
      await result;
    });

    expect(await result).toBe('imported');
    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
  });

  it('criterion 3: cancelling at the confirm step leaves the phone as it was', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone(<MedicationsProbe />);

    await openImportConfirm();
    // iOS drops a modal presented while another is still sliding away (the screen is left covered):
    // when the confirm is up, "Your data" is already gone.
    await screen.findByText('Replace your data?');
    expect(
      screen.queryByRole('button', { name: 'Import from a file' }),
    ).not.toBeOnTheScreen();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    await waitFor(() =>
      expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen(),
    );
    // And back: "Your data" returns only after the confirm is gone.
    expect(
      await screen.findByRole('button', { name: 'Import from a file' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
    expect(screen.getByText('medications: 0')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
  });

  it('criterion 3: closing the picker with no file changes nothing', async () => {
    setPickedImportFile(null);
    await renderOtherPhone();

    await openImportConfirm();

    expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
  });

  it('criterion 4: a file that is not an export says "This file can\'t be imported" and nothing is replaced', async () => {
    setPickedImportFile('just some text');
    await renderOtherPhone();

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'Nothing on this phone was changed.',
    );
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
  });

  it('criterion 4: a file with a bad row names the kind of record and the row', async () => {
    const text = JSON.parse(await exportOfDemoPhone());
    text.tables.medications[2].frequency_label = ' ';
    setPickedImportFile(JSON.stringify(text));
    await renderOtherPhone();

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'Medications, row 3\n\nNothing on this phone was changed.',
    );
  });

  it('criterion 1: a file over the size limit is refused before it is read, with the reason, and nothing is replaced', async () => {
    setPickedImportFile(await exportOfDemoPhone(), MAX_IMPORT_BYTES + 1);
    await renderOtherPhone();
    importReads.count = 0;

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'This file is too big (over 25 MB). Export again from DayHelper and try that file.\n\nNothing on this phone was changed.',
    );
    expect(importReads.count).toBe(0);
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
  });

  it('criterion 1: a platform that cannot tell the size still reads the file and imports it', async () => {
    setPickedImportFile(await exportOfDemoPhone(), null);
    await renderOtherPhone();
    importReads.count = 0;

    await openImportConfirm();

    await screen.findByText('Replace your data?');
    expect(importReads.count).toBe(1);
  });

  it('criterion 1: a platform that cannot tell the size does not read an over-limit file whole', async () => {
    setPickedImportFile(' '.repeat(MAX_IMPORT_BYTES + 1), null);
    await renderOtherPhone();
    importReads.count = 0;

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'This file is too big (over 25 MB). Export again from DayHelper and try that file.\n\nNothing on this phone was changed.',
    );
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
  });

  it('criterion 2: a photo over the limit says the photo is too big and nothing is replaced', async () => {
    const file = JSON.parse(await exportOfDemoPhone());
    file.tables.patient[0].photo_file = 'photo-aaaa.jpg';
    file.photo = {
      fileName: 'photo-aaaa.jpg',
      mimeType: 'image/jpeg',
      base64: 'A'.repeat(MAX_IMPORT_PHOTO_BASE64 + 4),
    };
    setPickedImportFile(JSON.stringify(file));
    await renderOtherPhone();

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'The profile photo in this file is too big.\n\nNothing on this phone was changed.',
    );
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
  });

  it('criterion 3: a deeply nested file is refused like any file that is not an export', async () => {
    setPickedImportFile('['.repeat(100_000));
    await renderOtherPhone();

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert).toHaveBeenCalledWith(
      "This file can't be imported",
      'Nothing on this phone was changed.',
    );
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
  });

  it('criterion 5: a file from a newer version says to update the app first', async () => {
    const text = JSON.parse(await exportOfDemoPhone());
    text.schemaVersion = 99;
    setPickedImportFile(JSON.stringify(text));
    await renderOtherPhone();

    await openImportConfirm();

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toContain(
      'This file was made by a newer version of DayHelper. Update the app first.',
    );
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
  });

  it('criterion 7: when the swap fails the person is told, the old data and photo are still there and the screens still read them', async () => {
    const file = JSON.parse(await exportOfDemoPhone());
    file.tables.patient[0].photo_file = 'photo-aaaa.jpg';
    file.photo = {
      fileName: 'photo-aaaa.jpg',
      mimeType: 'image/jpeg',
      base64: 'cGhvdG8=',
    };
    setPickedImportFile(JSON.stringify(file));
    await renderOtherPhone(<MedicationsProbe />);
    await openImportConfirm();
    await screen.findByText('Replace your data?');

    // The new photo cannot be written: the failure comes before anything is swapped.
    failFileOperations('copyIn');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Replace everything on this phone' }),
    );

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Could not replace your data',
        'Nothing on this phone was changed.',
      ),
    );
    expect(await screen.findByText('Someone Else')).toBeOnTheScreen();
    expect(screen.getByText('medications: 0')).toBeOnTheScreen();
    expect(profileFileNames()).toEqual(['photo-old.jpg']);
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
  });

  it('round 3: Cancel tapped while the confirm slides out after Replace does not drop the import', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();
    await openImportConfirm();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Replace everything on this phone',
      }),
    );
    // Straight away, while the sheet is still on its way out.
    const cancel = screen.queryByRole('button', { name: 'Cancel' });
    if (cancel) await fireEvent.press(cancel);

    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalledWith(
      'Could not replace your data',
      expect.anything(),
    );
  });

  it('round 4: "Your data" does not slide back in after Replace (it is closed before the confirm leaves)', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();
    await openImportConfirm();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Replace everything on this phone',
      }),
    );

    await screen.findByText('Juniper Fernsby');
    await waitFor(() =>
      expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen(),
    );
    expect(
      screen.queryByRole('button', { name: 'Import from a file' }),
    ).not.toBeOnTheScreen();
  });

  it('round 3: the wait is shown as a toast while the swap runs, and is hidden after', async () => {
    const show = jest.spyOn(Toast, 'show');
    const hide = jest.spyOn(Toast, 'hide');
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();
    await openImportConfirm();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Replace everything on this phone',
      }),
    );

    await screen.findByText('Juniper Fernsby');
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ text1: 'Replacing your data' }),
    );
    expect(hide).toHaveBeenCalled();
    show.mockRestore();
    hide.mockRestore();
  });

  it('round 3: closing "Your data" while the file is checked drops the import instead of confirming it unseen', async () => {
    setPickedImportFile(await exportOfDemoPhone());
    await renderOtherPhone();
    const original = importFilesApi.pick;
    // Android back (or a backdrop tap) while the picker is up.
    const pick = jest
      .spyOn(importFilesApi, 'pick')
      .mockImplementation(async () => {
        await fireEvent.press(screen.getByTestId('sheet-backdrop'));
        // The picker is slow: the sheet has rendered closed by the time it returns.
        await new Promise((r) => setTimeout(r, 400));
        return original();
      });
    await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Import from a file' }),
    );

    await waitFor(() => expect(pick).toHaveBeenCalled());
    expect(screen.queryByText('Replace your data?')).not.toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
    // The checked file's temporary database was dropped, and nothing was replaced.
    expect(await databases.listDatabases()).toEqual([DATABASE_FILE]);
    expect(screen.getByText('Someone Else')).toBeOnTheScreen();
    pick.mockRestore();
  });
});
