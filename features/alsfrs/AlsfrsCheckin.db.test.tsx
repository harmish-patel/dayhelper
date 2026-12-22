import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { localToday, setNowForTests } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
import { getFunctionalAssessments } from '../../localdb/alsfrs';
import { openDatabase } from '../../localdb/expoSqlite';
import { photoFiles } from '../../localdb/expoFiles';
import { migrate } from '../../localdb/migrate';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import ProfileScreen from '../profile/ProfileScreen';

// The local app's Profile tab with its ALSFRS-R card, on the Node database (the dev client's
// SQLite stand-in). The connected app's AlsfrsCheckin tests cover the same screens over Apollo.
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));

async function setup(seeded: boolean) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  // The seed loads into an empty app and brings its own patient.
  if (seeded) await loadDevSeed(db, localToday());
  else await createPatientProfile(db, photoFiles, { name: 'Margaret Chen' });
  return db;
}

async function renderScreen() {
  return await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
}

// The sheet starts on the real today, so the data layer's clock follows the real one here (ids and
// files are still reset); a fixed date would be "in the future" in a zone ahead of the test's.
beforeEach(() => {
  resetLocalDataForTests();
  setNowForTests(null);
});
afterAll(restoreLocalClock);

describe('Local Profile tab, ALSFRS-R', () => {
  it('criterion 1: the first check-in replaces the empty card with the chart card, and survives a reopen', async () => {
    const db = await setup(false);
    const first = await renderScreen();
    await fireEvent.press(await screen.findByText('Add first check-in'));
    await fireEvent.press(screen.getByLabelText('Bulbar score 9'));
    await fireEvent.press(screen.getByLabelText('Fine Motor score 8'));
    await fireEvent.press(screen.getByLabelText('Gross Motor score 7'));
    await fireEvent.press(screen.getByLabelText('Respiratory score 6'));
    // No visits yet: "Other clinic visit" is the choice, so the label field is there.
    await fireEvent.changeText(
      screen.getByLabelText('Clinic or provider label'),
      'Neurology',
    );
    await fireEvent.press(screen.getByText('Save post-visit scores'));

    await waitFor(() =>
      expect(screen.queryByText('Add first check-in')).not.toBeOnTheScreen(),
    );
    expect((await screen.findAllByText('30/48')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Neurology/)).length).toBeGreaterThan(0);
    expect(await getFunctionalAssessments(db)).toHaveLength(1);

    // Closing and reopening the app: a new provider over the same database.
    await first.unmount();
    await renderScreen();
    expect((await screen.findAllByText('30/48')).length).toBeGreaterThan(0);
  });

  it('criterion 2: with the dev seed the card shows the weight line and the entries', async () => {
    await setup(true);
    await renderScreen();

    expect(
      await screen.findByText('weight: 129.5 lbs (-12 lbs since first entry)'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Add first check-in')).not.toBeOnTheScreen();
  });

  it('criterion 3: "Update after visit" links a visit from the Appointments data and "Prior" shows the newest earlier weight', async () => {
    const db = await setup(true);
    await renderScreen();
    await fireEvent.press(await screen.findByText('Update after visit'));
    await screen.findByText('Update scores after a visit');
    expect(await screen.findByText('Prior: 129.5 lbs')).toBeOnTheScreen();

    // The picker offers the seeded visits (the Appointments data) before "Other".
    await fireEvent.press(screen.getByLabelText('Clinic visit'));
    const visit = await screen.findAllByText(/Dr\. /);
    expect(visit.length).toBeGreaterThan(1);
    await fireEvent.press(visit[visit.length - 1]);
    await fireEvent.changeText(
      screen.getByLabelText('Weight in pounds'),
      '128',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Optional visit note'),
      'after the visit',
    );
    await fireEvent.press(screen.getByText('Save post-visit scores'));

    await waitFor(async () => {
      const all = await getFunctionalAssessments(db);
      expect(all).toHaveLength(11);
    });
    const saved = (await getFunctionalAssessments(db)).find(
      (e) => e.notes === 'after the visit',
    )!;
    expect(saved.weightLbs).toBe(128);
    expect(saved.appointmentId).not.toBeNull();
    expect(saved.visitLabel).toMatch(/ · /);
  });

  it('criterion 4: a second entry for the same date keeps the sheet open with the duplicate message', async () => {
    await setup(true);
    await renderScreen();
    for (const round of [1, 2]) {
      await fireEvent.press(await screen.findByText('Update after visit'));
      await screen.findByText('Update scores after a visit');
      await fireEvent.press(screen.getByText('Save post-visit scores'));
      if (round === 1) {
        await waitFor(() =>
          expect(
            screen.queryByText('Update scores after a visit'),
          ).not.toBeOnTheScreen(),
        );
      }
    }
    expect(
      await screen.findByText(
        /There is already an entry for .*Edit that entry/,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Update scores after a visit')).toBeOnTheScreen();
  });
});
