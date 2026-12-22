import { InvalidInputError } from '../date/today';
import { stopAction } from '../occurrence/occurrencePlan';
import { assertRemovable } from './removable';

const now = new Date('2026-11-30T12:00:00Z');

describe('assertRemovable', () => {
  it('criterion 1: passes for a medication that starts today', () => {
    expect(() =>
      assertRemovable('2026-11-30', '2026-11-30', [], now),
    ).not.toThrow();
  });

  it('criterion 2: passes for a medication that starts after today', () => {
    expect(() =>
      assertRemovable('2026-12-01', '2026-11-30', [], now),
    ).not.toThrow();
  });

  it('criterion 3: refuses a medication that started before today', () => {
    expect(() => assertRemovable('2026-11-29', '2026-11-30', [], now)).toThrow(
      InvalidInputError,
    );
  });

  it('criterion 4: refuses a today that is not a plausible date', () => {
    for (const bad of ['2020-01-01', '2026-11-31', 'today', '']) {
      expect(() => assertRemovable('2026-12-01', bad, [], now)).toThrow(
        InvalidInputError,
      );
    }
  });

  it('refuses a start date that is not a real date', () => {
    expect(() => assertRemovable('2026-02-30', '2026-11-30', [], now)).toThrow(
      InvalidInputError,
    );
  });
});

describe('assertRemovable with dose rows (alsli-lite-docs#109)', () => {
  const ticked = { takenAt: new Date('2026-11-30T08:00:00Z') };
  const open = { takenAt: null };

  it('criterion 2: refuses a medication starting today when a dose is ticked', () => {
    expect(() =>
      assertRemovable('2026-11-30', '2026-11-30', [open, ticked], now),
    ).toThrow('A medication with a logged dose cannot be removed.');
  });

  it('refuses a dose ticked on any date, even for a medication that starts later', () => {
    expect(() =>
      assertRemovable('2026-12-05', '2026-11-30', [ticked], now),
    ).toThrow(InvalidInputError);
  });

  it('keeps removing one with no ticked dose', () => {
    expect(() =>
      assertRemovable('2026-11-30', '2026-11-30', [open, open], now),
    ).not.toThrow();
  });

  it('uses the date message when the medication started before today', () => {
    expect(() =>
      assertRemovable('2026-11-29', '2026-11-30', [ticked], now),
    ).toThrow('A medication that has already started cannot be removed.');
  });

  it('criterion 2: exactly one of Remove and End is allowed for every start and logged state', () => {
    for (const startDate of ['2026-11-29', '2026-11-30', '2026-12-01']) {
      for (const logged of [false, true]) {
        const removable = (() => {
          try {
            assertRemovable(
              startDate,
              '2026-11-30',
              logged ? [ticked] : [open],
              now,
            );
            return true;
          } catch {
            return false;
          }
        })();
        expect(removable).toBe(
          stopAction(startDate, '2026-11-30', logged) === 'remove',
        );
      }
    }
  });
});
