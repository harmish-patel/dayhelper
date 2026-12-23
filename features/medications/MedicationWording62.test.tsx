import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { openDatabase } from '../../localdb/expoSqlite';
import { migrate } from '../../localdb/migrate';
import { createMedication } from '../../localdb/medications';
import { DATABASE_FILE } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { assertRemovable } from '../../shared/rules/medication/removable';
import {
  editLine,
  LABELS_ONLY,
  NO_CHANGE_YET,
  startLine,
} from './hooks/medicationEditLine';
import MedicationsScreen from './MedicationsScreen';

// The medication form and messages of a personal organizer (issue #62).
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

beforeEach(() => resetLocalDataForTests());
afterEach(() => jest.restoreAllMocks());
afterAll(restoreLocalClock);

const INPUT = {
  name: 'Calcium',
  frequencyLabel: 'Once daily',
  scheduleTimes: ['08:00'],
  startDate: '2026-12-01',
  instructions: 'With food.',
  refillDate: '2026-12-20',
};

async function renderScreen(withMedication: boolean) {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  if (withMedication) await createMedication(db, INPUT);
  await render(
    <LocalDbHarness>
      <MedicationsScreen />
    </LocalDbHarness>,
  );
  await screen.findByText(withMedication ? 'Calcium' : 'No medicines yet');
}

function expectNewForm() {
  expect(screen.getByText('NOTES')).toBeOnTheScreen();
  expect(screen.getByText('STARTS')).toBeOnTheScreen();
  expect(
    screen.queryByText(/prescriber|instructions|effective from|dose/i),
  ).toBeNull();
  expect(screen.queryByPlaceholderText(/prescriber|dose/i)).toBeNull();
  expect(screen.queryByLabelText(/prescriber|instructions|dose/i)).toBeNull();
}

describe('the medication form and list (issue #62)', () => {
  it('criterion 12: the add form has "NOTES" and "STARTS" and no prescriber', async () => {
    await renderScreen(false);
    await fireEvent.press(screen.getByText('Add first medication'));
    await screen.findByText('Save medication');

    expectNewForm();
  });

  it('criterion 12: the edit form and the list have no prescriber', async () => {
    await renderScreen(true);
    expect(screen.queryByText(/prescriber/i)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Edit Calcium'));
    await screen.findByText('Save changes');

    expectNewForm();
  });

  it('criterion 14: the subtitle, empty list and medical notice are unchanged', async () => {
    await renderScreen(false);

    for (const text of [
      'The medicines you take',
      'No medicines yet',
      'Add the medicines you take to tick them off in your Journal.',
      'Ticking off your medicines lives in Journal',
      /not a medical device/i,
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  it('criterion 14: the banner, name, schedule, times, refill date and start date are unchanged', async () => {
    await renderScreen(true);

    for (const text of [
      'Calcium',
      'Once daily',
      '8:00 AM',
      'Scheduled times',
      /Refill: December 20, 2026/,
      'Open Journal →',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByLabelText('Edit Calcium'));
    await screen.findByText('Save changes');
    for (const text of ['REFILL DATE', 'From today']) {
      expect(screen.getByText(new RegExp(text))).toBeOnTheScreen();
    }
  });
});

const preview = (
  rows: [string, string][],
  firstChangedDate: string | null = null,
  backfillFrom: string | null = null,
) =>
  ({
    firstChangedDate,
    backfillFrom,
    today: rows.map(([timeOfDay, change]) => ({
      timeOfDay,
      taken: change === 'KEPT_LOGGED',
      change,
    })),
  }) as never;

describe('messages say "time" (issue #62)', () => {
  it('criterion 13: the lines under the edit and add forms', () => {
    const original = { ...INPUT, scheduleTimes: ['08:00', '13:00'] };
    expect(
      editLine(
        { ...original, scheduleTimes: ['13:00'] },
        original,
        TODAY,
        preview(
          [
            ['08:00', 'KEPT_LOGGED'],
            ['13:00', 'REMOVED'],
          ],
          '2026-12-06',
        ),
      ),
    ).toBe(
      "1 time already ticked off today, so the new schedule starts tomorrow, Sun, Dec 6. Today's 1:00 PM time is removed.",
    );
    expect(NO_CHANGE_YET).toBe(
      'No change to times yet. Past days in your Journal stay as they were.',
    );
    expect(LABELS_ONLY).toBe(
      'No change to times. The new details show on every day, past days included.',
    );
    expect(startLine(TODAY, TODAY, preview([['08:00', 'ADDED']]))).toBe(
      'Starts today: the 8:00 AM time is the first one.',
    );
    expect(
      startLine('2026-12-01', TODAY, preview([], null, '2026-12-01')),
    ).toBe(
      'Starts Tue, Dec 1. Times from Dec 1 to yesterday will show as not taken until you tick them.',
    );
  });

  it('criterion 13: the banner counts the times ticked off today', async () => {
    await renderScreen(true);

    expect(screen.getByText('0/1 ticked off today')).toBeOnTheScreen();
    expect(screen.queryByText(/logged/i)).toBeNull();
  });

  it('criterion 13: the confirmation before a medication is removed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen(true);
    await fireEvent.press(screen.getByLabelText('Edit Calcium'));
    await fireEvent.press(await screen.findByText(/^(Remove|Stop taking)$/));

    const message = alert.mock.calls[0]![1]!;
    expect(message).toMatch(/\btimes\b/i);
    expect(message).not.toMatch(/dose/i);
  });

  it('criterion 13: the refusal to remove a medication with a time ticked off', () => {
    expect(() =>
      assertRemovable(
        TODAY,
        TODAY,
        [{ takenAt: new Date() }],
        new Date('2026-12-05T12:00:00'),
      ),
    ).toThrow('A medication with a time ticked off cannot be removed.');
  });
});
