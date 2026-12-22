import { addDays, isRealCalendarDate } from './calendar';
import { InvalidInputError } from './errors';

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

describe('addDays', () => {
  it('adds and subtracts days across month, year and leap-day boundaries', () => {
    expect(addDays('2026-11-29', 90)).toBe('2027-02-27');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-11-29', 0)).toBe('2026-11-29');
  });

  it('throws InvalidInputError for a date that is not real or a step that is not whole', () => {
    expectRefused(() => addDays('2026-11-31', 1), 'date is not a valid date.');
    expectRefused(
      () => addDays('2026-11-29', 0.5),
      'n must be a whole number.',
    );
  });

  it('reaches both ends of the date range and refuses to step past either', () => {
    expect(addDays('9999-12-30', 1)).toBe('9999-12-31');
    expect(addDays('0100-01-02', -1)).toBe('0100-01-01');
    expectRefused(
      () => addDays('9999-12-30', 5),
      'The date is outside 0100-01-01 to 9999-12-31.',
    );
    expectRefused(
      () => addDays('0100-01-01', -1),
      'The date is outside 0100-01-01 to 9999-12-31.',
    );
  });
});

describe('isRealCalendarDate', () => {
  it('accepts real dates and refuses impossible or malformed ones', () => {
    expect(isRealCalendarDate('2028-02-29')).toBe(true);
    expect(isRealCalendarDate('2026-02-29')).toBe(false);
    expect(isRealCalendarDate('2026-11-31')).toBe(false);
    expect(isRealCalendarDate('0099-01-01')).toBe(false);
    expect(isRealCalendarDate('2026-1-1')).toBe(false);
    expect(isRealCalendarDate(20261101)).toBe(false);
  });
});
