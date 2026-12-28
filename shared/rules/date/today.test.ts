import { InvalidInputError as ErrorsInvalidInputError } from './errors';
import {
  InvalidInputError,
  assertNotAfter,
  assertPlausibleToday,
  planDateOf,
  plausibleToday,
} from './today';

describe('plausibleToday', () => {
  it('returns the dates at UTC-12 and UTC+14', () => {
    expect(plausibleToday(new Date('2026-11-29T12:00:00Z'))).toEqual({
      earliest: '2026-11-29',
      latest: '2026-11-30',
    });
  });

  it('spans a month end', () => {
    expect(plausibleToday(new Date('2026-11-30T20:00:00Z'))).toEqual({
      earliest: '2026-11-30',
      latest: '2026-12-01',
    });
  });

  it('flips earliest exactly at 12:00 UTC and latest exactly at 10:00 UTC', () => {
    expect(plausibleToday(new Date('2026-11-29T11:59:59Z')).earliest).toBe(
      '2026-11-28',
    );
    expect(plausibleToday(new Date('2026-11-29T12:00:00Z')).earliest).toBe(
      '2026-11-29',
    );
    expect(plausibleToday(new Date('2026-11-29T09:59:59Z')).latest).toBe(
      '2026-11-29',
    );
    expect(plausibleToday(new Date('2026-11-29T10:00:00Z')).latest).toBe(
      '2026-11-30',
    );
  });
});

describe('assertPlausibleToday', () => {
  const now = new Date('2026-11-30T20:00:00Z'); // window 2026-11-30 .. 2026-12-01

  it('accepts both edges and the UTC date', () => {
    expect(() => assertPlausibleToday('2026-11-30', now)).not.toThrow();
    expect(() => assertPlausibleToday('2026-12-01', now)).not.toThrow();
    const midWindow = new Date('2026-11-29T14:00:00Z'); // earliest 11-29, utc 11-29, latest 11-30
    expect(() => assertPlausibleToday('2026-11-29', midWindow)).not.toThrow();
    const threeDates = new Date('2026-11-29T11:00:00Z'); // earliest 11-28, utc 11-29, latest 11-30
    expect(() => assertPlausibleToday('2026-11-29', threeDates)).not.toThrow();
  });

  it('rejects an impossible date inside a month-end window', () => {
    expect(() => assertPlausibleToday('2026-11-31', now)).toThrow(
      InvalidInputError,
    );
  });

  it('rejects an impossible leap day and accepts a real one', () => {
    const feb28 = new Date('2026-02-28T20:00:00Z'); // window 2026-02-28 .. 2026-03-01
    expect(() => assertPlausibleToday('2026-02-29', feb28)).toThrow(
      InvalidInputError,
    );
    const leap = new Date('2028-02-29T12:00:00Z');
    expect(() => assertPlausibleToday('2028-02-29', leap)).not.toThrow();
  });

  it('rejects a date one day outside either edge', () => {
    expect(() => assertPlausibleToday('2026-11-29', now)).toThrow(
      InvalidInputError,
    );
    expect(() => assertPlausibleToday('2026-12-02', now)).toThrow(
      InvalidInputError,
    );
  });

  it('rejects malformed strings', () => {
    for (const bad of [
      '',
      'tomorrow',
      '2026-1-1',
      '20261130',
      '2026-11-30T00:00:00Z',
    ]) {
      expect(() => assertPlausibleToday(bad, now)).toThrow(InvalidInputError);
    }
  });

  it('throws the exact message and code', () => {
    expect.assertions(3);
    try {
      assertPlausibleToday('2026-11-31', now);
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidInputError);
      expect((error as InvalidInputError).message).toBe(
        "Today's date is not a valid current date.",
      );
      expect((error as InvalidInputError).code).toBe('BAD_USER_INPUT');
    }
  });
});

describe('assertNotAfter', () => {
  it('accepts equal and earlier dates', () => {
    expect(() => assertNotAfter('2026-11-30', '2026-11-30')).not.toThrow();
    expect(() => assertNotAfter('2026-11-29', '2026-11-30')).not.toThrow();
  });

  it('rejects a later date with the exact message', () => {
    expect(() => assertNotAfter('2026-12-01', '2026-11-30')).toThrow(
      InvalidInputError,
    );
    expect(() => assertNotAfter('2026-12-01', '2026-11-30')).toThrow(
      'The date is after today.',
    );
  });

  it('has the name and code a caller can match without instanceof', () => {
    expect.assertions(2);
    try {
      assertNotAfter('2026-12-01', '2026-11-30');
    } catch (error) {
      expect((error as Error).name).toBe('InvalidInputError');
      expect((error as InvalidInputError).code).toBe('BAD_USER_INPUT');
    }
  });
});

describe('InvalidInputError', () => {
  it('is the same class as the one in errors.ts, re-exported unchanged', () => {
    expect(InvalidInputError).toBe(ErrorsInvalidInputError);
    const error = new InvalidInputError('x');
    expect(error.code).toBe('BAD_USER_INPUT');
    expect(error.name).toBe('InvalidInputError');
  });
});

describe('planDateOf', () => {
  const now = new Date('2026-12-09T09:00:00Z');

  it("keeps the phone's date and any earlier real date", () => {
    for (const sheetDate of ['2026-12-09', '2026-12-08', '2025-01-31']) {
      expect(planDateOf(sheetDate, '2026-12-09', now)).toBe(sheetDate);
    }
  });

  it("gives the phone's date for a sheet's date after it", () => {
    expect(planDateOf('2026-12-10', '2026-12-09', now)).toBe('2026-12-09');
    expect(planDateOf('2027-03-01', '2026-12-09', now)).toBe('2026-12-09');
  });

  it('refuses an impossible sheet date and a phone date that is not current', () => {
    expect(() => planDateOf('2026-11-31', '2026-12-09', now)).toThrow();
    expect(() => planDateOf('2026-12-32', '2026-12-09', now)).toThrow();
    expect(() => planDateOf('2026-12-01', '2026-12-01', now)).toThrow();
    expect(() => planDateOf('2026-12-01', undefined, now)).toThrow();
  });
});
