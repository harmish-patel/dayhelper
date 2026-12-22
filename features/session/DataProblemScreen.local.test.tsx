import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert, Platform, Share } from 'react-native';
import * as Sharing from 'expo-sharing';

import DataProblemScreen from './DataProblemScreen';
import { useDataStatus } from './hooks/useDataStatus';
import * as expoSqlite from '../../localdb/expoSqlite';
import { moveDatabaseAside, openDatabase } from '../../localdb/expoSqlite';
import { DATABASE_FILE } from '../../localdb/sqlite';
import { asideNames, testDatabase } from '../../localdb/testing/nodeSqlite';
import { cacheText } from '../../localdb/testing/nodeFiles';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';

// Issue #74, criteria 9 and 10: what the app shows when it cannot open the data. QA cannot make
// a failed or newer database on a phone, so these run the real provider and runner on a Node
// database made that way.

const mockWritten: string[] = [];
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

// A file at version 0 that already has a table the first migration creates: the migration fails.
async function makeFailingFile() {
  const db = await openDatabase(DATABASE_FILE);
  await db.exec(
    "CREATE TABLE patient (note TEXT); INSERT INTO patient VALUES ('my records');",
  );
}

// A file saved by an app from the future.
async function makeNewerFile() {
  const db = await openDatabase(DATABASE_FILE);
  await db.exec(
    "PRAGMA user_version = 7; CREATE TABLE later (x TEXT); INSERT INTO later VALUES ('from v7');",
  );
}

// Shows what the app's gate shows: the problem screen in a problem state, a marker when ready.
function Gate() {
  const data = useDataStatus();
  if (data.status === 'failed' || data.status === 'newer') {
    return <DataProblemScreen />;
  }
  return data.status === 'ready' ? <></> : null;
}

async function renderProblem() {
  await render(
    <LocalDbHarness any>
      <Gate />
    </LocalDbHarness>,
  );
}

const alertSpy = jest.spyOn(Alert, 'alert');
const lastAlert = () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
// Presses a button of the most recent dialog, as the person would.
async function pressDialog(label: string) {
  const buttons = lastAlert()[2] ?? [];
  const button = buttons.find((b) => b.text === label);
  if (!button)
    throw new Error(`No "${label}" in ${buttons.map((b) => b.text)}`);
  await button.onPress?.();
}

// The failures are the point of these tests; reportError would print each one.
jest.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
  resetLocalDataForTests();
  mockWritten.length = 0;
  alertSpy.mockReset();
  alertSpy.mockImplementation(() => {});
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  // The file is deleted once the sheet closes, so its text is taken while it is open.
  (Sharing.shareAsync as jest.Mock).mockImplementation(async (uri: string) => {
    mockWritten.push(cacheText(uri) ?? '');
  });
});
afterAll(restoreLocalClock);

describe('the data problem screens (issue #74)', () => {
  it('criterion 9: a file the app cannot update shows the problem screen with its four buttons and nothing else', async () => {
    await makeFailingFile();

    await renderProblem();

    expect(
      await screen.findByText("DayHelper couldn't finish updating your data."),
    ).toBeOnTheScreen();
    for (const label of [
      'Try again',
      'Save a copy of my data',
      'Send a problem report',
      'Start over',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
    }
    expect(screen.queryByText('Create your care profile')).toBeNull();
  });

  it('criterion 9: Try again runs the update again, and shows the problem again while it still fails', async () => {
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByText("DayHelper couldn't finish updating your data."),
    ).toBeOnTheScreen();
  });

  it('criterion 9: Try again gets through once the cause is gone', async () => {
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");
    const db = await openDatabase(DATABASE_FILE);
    await db.exec('DROP TABLE patient');

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(
        screen.queryByText("DayHelper couldn't finish updating your data."),
      ).toBeNull(),
    );
  });

  it('criterion 9: "Start over" never runs by itself and asks twice; the file is moved aside, never deleted', async () => {
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");
    // Showing the screen did nothing to the file.
    expect(alertSpy).not.toHaveBeenCalled();
    expect(testDatabase(DATABASE_FILE)).toBeDefined();

    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    expect(lastAlert()[0]).toBe('Save a copy first?');
    expect(testDatabase(DATABASE_FILE)).toBeDefined();

    await pressDialog("Don't save a copy");
    expect(lastAlert()[0]).toBe('Start over?');
    expect(testDatabase(DATABASE_FILE)).toBeDefined();

    await pressDialog('Continue');
    expect(lastAlert()[0]).toBe('Are you sure?');
    expect(testDatabase(DATABASE_FILE)).toBeDefined();
    expect(asideNames()).toEqual([]);

    await pressDialog('Yes, start over');

    // The old file is set aside with its records, and a new empty file is open (first launch).
    await waitFor(() => expect(asideNames()).toHaveLength(1));
    expect(
      testDatabase(asideNames()[0])?.prepare('SELECT note FROM patient').all(),
    ).toEqual([{ note: 'my records' }]);
    await waitFor(() =>
      expect(
        screen.queryByText("DayHelper couldn't finish updating your data."),
      ).toBeNull(),
    );
    expect(
      testDatabase(DATABASE_FILE)
        ?.prepare('SELECT count(*) AS n FROM patient')
        .get(),
    ).toEqual({ n: 0 });
  });

  it('criterion 9: cancelling at any step leaves the file where it was', async () => {
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog('Cancel');
    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog("Don't save a copy");
    await pressDialog('Cancel');
    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog("Don't save a copy");
    await pressDialog('Continue');
    await pressDialog('Cancel');

    expect(asideNames()).toEqual([]);
    expect(
      testDatabase(DATABASE_FILE)?.prepare('SELECT note FROM patient').all(),
    ).toEqual([{ note: 'my records' }]);
  });

  it('criterion 9: when the file cannot be moved aside, the problem screen comes back with the data as it was and says so', async () => {
    const move = jest
      .spyOn(expoSqlite, 'moveDatabaseAside')
      .mockRejectedValueOnce(new Error('disk full'));
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog("Don't save a copy");
    await pressDialog('Continue');
    await pressDialog('Yes, start over');

    await waitFor(() => expect(lastAlert()[0]).toBe("Couldn't start over"));
    expect(
      await screen.findByText("DayHelper couldn't finish updating your data."),
    ).toBeOnTheScreen();
    expect(asideNames()).toEqual([]);
    expect(
      testDatabase(DATABASE_FILE)?.prepare('SELECT note FROM patient').all(),
    ).toEqual([{ note: 'my records' }]);
    move.mockRestore();
  });

  it('criterion 9: a second Start over never replaces the copy the first one set aside', async () => {
    await makeFailingFile();
    await moveDatabaseAside(DATABASE_FILE, 'dayhelper.failed-v0-1.db');
    await makeFailingFile();
    await expect(
      moveDatabaseAside(DATABASE_FILE, 'dayhelper.failed-v0-1.db'),
    ).rejects.toThrow('already exists');
    expect(testDatabase('dayhelper.failed-v0-1.db')).toBeDefined();
    expect(testDatabase(DATABASE_FILE)).toBeDefined();
  });

  it('criterion 9: choosing "Save a copy" in Start over saves the copy first and only then asks to start over', async () => {
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog('Save a copy');

    await waitFor(() => expect(lastAlert()[0]).toBe('Start over?'));
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockWritten[0])).toMatchObject({
      format: 'dayhelper-export',
      schemaVersion: 0,
      tables: { patient: [{ note: 'my records' }] },
      photo: null,
    });
  });

  it('criterion 9: when the copy cannot be saved, Start over does not go on', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog('Save a copy');

    await waitFor(() => expect(lastAlert()[0]).toBe('Could not save a copy'));
    expect(alertSpy.mock.calls.map((c) => c[0])).not.toContain('Start over?');
  });

  it('criterion 9: "Save a copy of my data" and "Send a problem report" hand the copy and the report to the share sheet', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({
      action: 'dismissedAction',
    });
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(
      screen.getByRole('button', { name: 'Save a copy of my data' }),
    );
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    await fireEvent.press(
      screen.getByRole('button', { name: 'Send a problem report' }),
    );

    await waitFor(() => expect(share).toHaveBeenCalled());
    const message = share.mock.calls[0][0].message ?? '';
    expect(message).toContain('Data version on this phone: 0');
    expect(message).toContain('Data version this app expects: 1');
    expect(message).toContain('already exists');
    // A report holds versions and the error, never records.
    expect(message).not.toContain('my records');
  });

  it('criterion 10: a file saved by a newer version shows only the newer-data screen with two buttons, and writes nothing', async () => {
    await makeNewerFile();
    const before = testDatabase(DATABASE_FILE)?.serialize();
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      await renderProblem();

      expect(
        await screen.findByText(
          'This data was saved by a newer version of DayHelper.',
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByText('Update the app from Google Play to open it.'),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: 'Save a copy of my data' }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: 'Send a problem report' }),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
      expect(testDatabase(DATABASE_FILE)?.serialize().equals(before!)).toBe(
        true,
      );
      expect(testDatabase('dayhelper.pre-v7.db')).toBeUndefined();
    } finally {
      Platform.OS = original;
    }
  });

  it('criterion 2 (#144): the newer-data screen names the App Store on iOS and Google Play on Android', async () => {
    await makeNewerFile();
    const original = Platform.OS;
    try {
      Platform.OS = 'ios';
      const ios = await render(
        <LocalDbHarness any>
          <Gate />
        </LocalDbHarness>,
      );
      expect(
        await screen.findByText(
          'Update the app from the App Store to open it.',
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/Google Play/)).toBeNull();
      ios.unmount();

      resetLocalDataForTests();
      await makeNewerFile();
      Platform.OS = 'android';
      await renderProblem();
      expect(
        await screen.findByText('Update the app from Google Play to open it.'),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/App Store/)).toBeNull();
    } finally {
      Platform.OS = original;
    }
  });

  it('criterion 10: its "Save a copy of my data" saves what the newer file holds', async () => {
    await makeNewerFile();
    await renderProblem();
    await screen.findByText(
      'This data was saved by a newer version of DayHelper.',
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Save a copy of my data' }),
    );

    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(JSON.parse(mockWritten[0])).toMatchObject({
      format: 'dayhelper-export',
      schemaVersion: 7,
      tables: { later: [{ x: 'from v7' }] },
    });
  });
});

describe('the data problem screen is DayHelper (issue #3)', () => {
  // Every text on the screen and in its dialogs.
  const shown = () =>
    JSON.stringify([
      screen.toJSON(),
      alertSpy.mock.calls.map((c) => c.slice(0, 2)),
    ]);

  it('criterion 4: a file that cannot be updated names DayHelper on the screen, in the dialogs and in the report, never ALS', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'dismissedAction' });
    await makeFailingFile();
    await renderProblem();
    await screen.findByText("DayHelper couldn't finish updating your data.");

    await fireEvent.press(
      screen.getByRole('button', { name: 'Send a problem report' }),
    );
    await waitFor(() => expect(share).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole('button', { name: 'Start over' }));
    await pressDialog("Don't save a copy");
    await pressDialog('Continue');

    const text = shown() + JSON.stringify(share.mock.calls);
    expect(text).toContain('removes everything on this phone from DayHelper');
    expect(text).toContain('DayHelper will open empty');
    expect(text).toContain('DayHelper problem report');
    expect(text).not.toMatch(/\bALS\b|ALSLI/i);
  });

  it('criterion 4: the newer-data screen names DayHelper, never ALS', async () => {
    await makeNewerFile();
    await renderProblem();
    await screen.findByText(
      'This data was saved by a newer version of DayHelper.',
    );

    expect(shown()).not.toMatch(/\bALS\b|ALSLI/i);
  });
});
