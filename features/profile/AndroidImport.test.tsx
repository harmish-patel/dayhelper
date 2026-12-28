import { Alert, Platform, type AlertButton } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import { photoFiles } from '../../localdb/expoFiles';
import * as databases from '../../localdb/expoSqlite';
import { openDatabase } from '../../localdb/expoSqlite';
import { buildExport, serializeExport } from '../../localdb/exportData';
import { MEDICATION_TABLES, prepareImport } from '../../localdb/importData';
import { devSeedDummy } from '../../localdb/importTestHelpers';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { setPickedImportFile } from '../../localdb/testing/nodeFiles';
import * as platformFeatures from '../../shared/platformFeatures';
import ProfileScreen from './ProfileScreen';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

// Importing on the Android app, which has no medications (issue #72).

const LEFT_OUT =
  'This file also holds records the Android app does not use. They will not be imported, so keep the file if you need them.';
const TODAY = '2026-12-05';
const realOS = Platform.OS;

const exportText = async (db: LocalDb) =>
  serializeExport(
    await buildExport(
      db,
      { readBase64: async () => null },
      { appVersion: '1.0.1', now: '2026-12-05T12:00:00.000Z' },
    ),
  );

// A file as the iPhone app writes it, from the demo record (medications, times, ticked-off times
// and a day note).
async function iPhoneExport(change?: (db: LocalDb) => Promise<void>) {
  const db = await openDatabase('source.db');
  await migrate(db);
  await devSeedDummy(db);
  await change?.(db);
  const text = await exportText(db);
  await databases.deleteDatabase('source.db');
  return text;
}

const medicationRows = (text: string) =>
  MEDICATION_TABLES.map((name) => JSON.parse(text).tables[name]);
const otherTables = (text: string) =>
  Object.fromEntries(
    Object.entries(JSON.parse(text).tables as Record<string, unknown[]>).filter(
      ([name]) => !MEDICATION_TABLES.includes(name),
    ),
  );

async function renderPhone() {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  await createPatientProfile(db, photoFiles, { name: 'Someone Else' });
  await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
  await screen.findByText('Someone Else');
}

async function chooseFile(text: string) {
  setPickedImportFile(text);
  await fireEvent.press(screen.getByRole('button', { name: 'Your data' }));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Import from a file' }),
  );
}

const confirm = async () =>
  fireEvent.press(
    await screen.findByRole('button', {
      name: 'Replace everything on this phone',
    }),
  );

const scratchDatabases = async () =>
  (await databases.listDatabases()).filter((name) =>
    /^import-.*\.db$/.test(name),
  );

// The names of the databases a medication row was ever inserted into.
function watchMedicationWrites(): Set<string> {
  const written = new Set<string>();
  const open = databases.openDatabase;
  jest.spyOn(databases, 'openDatabase').mockImplementation(async (name) => {
    const db = await open(name);
    const watch = (inner: LocalDb): LocalDb => ({
      ...inner,
      run: async (sql, params) => {
        if (/INSERT INTO "medication/.test(sql)) written.add(name);
        return inner.run(sql, params);
      },
      transaction: (fn) => inner.transaction((tx) => fn(watch(tx))),
    });
    return watch(db);
  });
  return written;
}

let alert: jest.SpyInstance;
beforeEach(() => {
  resetLocalDataForTests();
  Platform.OS = 'android';
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
});
afterEach(() => {
  Platform.OS = realOS;
  jest.restoreAllMocks();
});
afterAll(restoreLocalClock);

describe('importing on Android (issue #72)', () => {
  it('criterion 7: the sheet lists no medication rows and says what is left behind, also to a screen reader', async () => {
    const file = await iPhoneExport();
    await renderPhone();
    await chooseFile(file);

    expect(await screen.findByText('Replace your data?')).toBeOnTheScreen();
    for (const row of [
      'Profile',
      'Appointments',
      'Tasks',
      'Tasks ticked off',
      'Journal entries',
    ]) {
      expect(screen.getByText(row)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Medications')).toBeNull();
    expect(screen.queryByText('Times ticked off')).toBeNull();
    expect(screen.getByText(LEFT_OUT)).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^1 profile, .*journal entries$/).props
        .accessibilityLabel,
    ).not.toMatch(/medication|\btimes? ticked off/);
  });

  it('criterion 7: a file without medications does not show the two sentences', async () => {
    const file = await iPhoneExport((db) => db.exec('DELETE FROM medications'));
    await renderPhone();
    await chooseFile(file);

    expect(await screen.findByText('Replace your data?')).toBeOnTheScreen();
    expect(screen.queryByText(LEFT_OUT)).toBeNull();
  });

  it('criterion 7: a medication with no time ticked off still counts as a medication record', async () => {
    const file = await iPhoneExport(async (db) => {
      await db.exec('DELETE FROM medication_day_notes');
      await db.exec('DELETE FROM medication_doses');
    });
    await renderPhone();
    await chooseFile(file);

    expect(await screen.findByText(LEFT_OUT)).toBeOnTheScreen();
  });

  it('criterion 8: Cancel changes nothing', async () => {
    const file = await iPhoneExport();
    await renderPhone();
    const before = await exportText(await openDatabase(DATABASE_FILE));
    await chooseFile(file);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    expect(await exportText(await openDatabase(DATABASE_FILE))).toBe(before);
  });

  it('criterion 8: replacing keeps the shown records and never writes a medication, also after a restart', async () => {
    const file = await iPhoneExport();
    for (const rows of medicationRows(file)) {
      expect(rows.length).toBeGreaterThan(0);
    }
    await renderPhone();
    const written = watchMedicationWrites();
    await chooseFile(file);
    await confirm();
    expect(await screen.findByText('Juniper Fernsby')).toBeOnTheScreen();

    const after = await exportText(await openDatabase(DATABASE_FILE));
    expect(medicationRows(after)).toEqual([[], [], [], []]);
    expect(otherTables(after)).toEqual({
      ...otherTables(file),
      profile: expect.any(Array),
    });

    // Only the scratch database that the file was checked in ever had them, and it is gone.
    expect(written.size).toBe(1);
    const [checked] = [...written];
    expect(checked).toMatch(/^import-.*\.db$/);
    expect(await databases.databaseExists(checked!)).toBe(false);

    await screen.unmount();
    await render(
      <LocalDbHarness>
        <ProfileScreen />
      </LocalDbHarness>,
    );
    await screen.findByText('Juniper Fernsby');
    const restarted = await exportText(await openDatabase(DATABASE_FILE));
    expect(medicationRows(restarted)).toEqual([[], [], [], []]);
  });

  it('criterion 9: the Android export is accepted by the iPhone app with the same records and no medications', async () => {
    const file = await iPhoneExport();
    await renderPhone();
    await chooseFile(file);
    await confirm();
    await screen.findByText('Juniper Fernsby');
    const android = await exportText(await openDatabase(DATABASE_FILE));

    Platform.OS = 'ios';
    const result = await prepareImport(android, TODAY, { databases });

    expect(result).toMatchObject({
      ok: true,
      counts: { profiles: 1, medications: 0, doses: 0 },
    });
    if (!result.ok) return;
    const onPhone = await exportText(await openDatabase(result.tempDbName));
    expect(otherTables(onPhone)).toEqual(otherTables(android));
  });

  it.each([
    ['a medication with an empty name', "UPDATE medications SET name = ''"],
    [
      'a medication day note that is not clean',
      "UPDATE medication_day_notes SET note = '  padded  '",
    ],
    [
      'a time ticked off after today',
      "UPDATE medication_doses SET date = '2030-01-01', taken_at = '2030-01-01T08:00:00.000Z' WHERE id = (SELECT id FROM medication_doses LIMIT 1)",
    ],
  ])(
    'criterion 10: a file with %s is refused, nothing changes and the message does not mention medications',
    async (_, damage) => {
      // Damaged after the export, past what the database itself would let through.
      const file = await iPhoneExport(async (db) => {
        await db.exec('PRAGMA ignore_check_constraints = ON');
        await db.exec(damage);
      });
      await renderPhone();
      const before = await exportText(await openDatabase(DATABASE_FILE));
      await chooseFile(file);

      await waitFor(() => expect(alert).toHaveBeenCalled());
      const [title, message] = alert.mock.calls[0] as [
        string,
        string | undefined,
        AlertButton[],
      ];
      expect(title).toBe("This file can't be imported");
      expect(`${title} ${message ?? ''}`).not.toMatch(
        /medication|medicine|\bmeds?\b/i,
      );
      expect(screen.queryByText('Replace your data?')).toBeNull();
      await act(async () => {});
      expect(await exportText(await openDatabase(DATABASE_FILE))).toBe(before);
      expect(await scratchDatabases()).toEqual([]);
    },
  );

  it('criterion 10: a file refused before any database is made deletes nothing', async () => {
    const remove = jest.spyOn(databases, 'deleteDatabase');

    const result = await prepareImport('not an export', TODAY, { databases });

    expect(result).toMatchObject({ ok: false });
    expect(remove).not.toHaveBeenCalled();
    expect(await scratchDatabases()).toEqual([]);
  });

  it('criterion 8: a failure while building without medications keeps the data and leaves no scratch database', async () => {
    const file = await iPhoneExport();
    await renderPhone();
    const before = await exportText(await openDatabase(DATABASE_FILE));
    // The second scratch database fails after its rows are in.
    const open = databases.openDatabase;
    const scratch: string[] = [];
    jest.spyOn(databases, 'openDatabase').mockImplementation(async (name) => {
      const db = await open(name);
      if (!name.startsWith('import-')) return db;
      scratch.push(name);
      if (scratch.length !== 2) return db;
      return {
        ...db,
        exec: async (sql) => {
          if (sql === 'PRAGMA foreign_keys = ON') throw new Error('disk full');
          return db.exec(sql);
        },
      };
    });
    await chooseFile(file);

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0]![0]).toBe("This file can't be imported");
    expect(screen.queryByText('Replace your data?')).toBeNull();
    expect(scratch).toHaveLength(2);
    expect(await scratchDatabases()).toEqual([]);
    expect(await exportText(await openDatabase(DATABASE_FILE))).toBe(before);
  });

  it('criterion 15: with medications on, the same file is imported with them', async () => {
    jest.spyOn(platformFeatures, 'hasMedications').mockReturnValue(true);
    const file = await iPhoneExport();
    await renderPhone();
    await chooseFile(file);

    expect(await screen.findByText('Times ticked off')).toBeOnTheScreen();
    expect(screen.queryByText(LEFT_OUT)).toBeNull();
    await confirm();
    await screen.findByText('Juniper Fernsby');
    const after = await exportText(await openDatabase(DATABASE_FILE));
    expect(medicationRows(after)).toEqual(medicationRows(file));
  });
});
