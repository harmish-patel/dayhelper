import {
  READ_LIMIT_DAYS,
  START_DATE_LIMIT_DAYS,
  assertReadRange,
  assertStartDate,
  earliestStartDate,
  MAX_RANGE_DAYS,
  readLimit,
} from './limits';
import { InvalidInputError } from './today';

// Today is Sunday 29 November 2026 in every criterion of alsli-lite-docs#33.
const TODAY = '2026-11-29';
const TOO_EARLY = 'The start date can be at most one year before today.';

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

describe('limits', () => {
  it('the two numbers are 730 days ahead and 365 days back', () => {
    expect(READ_LIMIT_DAYS).toBe(730);
    expect(START_DATE_LIMIT_DAYS).toBe(365);
  });

  it('readLimit is today + 730 days and earliestStartDate is today - 365 days', () => {
    expect(readLimit(TODAY)).toBe('2028-11-28');
    expect(earliestStartDate(TODAY)).toBe('2025-11-29');
  });

  it('refuses a today that is not a real date, and one too near 9999-12-31 for the read limit', () => {
    expectRefused(() => readLimit('2026-11-31'), 'today is not a valid date.');
    expectRefused(() => earliestStartDate('x'), 'today is not a valid date.');
    expect(() => readLimit('9999-12-31')).toThrow(InvalidInputError);
  });
});

describe('assertStartDate', () => {
  it('criterion 4: today - 365 days and any later date are accepted', () => {
    expect(() => assertStartDate('2025-11-29', TODAY)).not.toThrow();
    expect(() => assertStartDate('2025-11-30', TODAY)).not.toThrow();
    expect(() => assertStartDate(TODAY, TODAY)).not.toThrow();
    expect(() => assertStartDate('2030-01-01', TODAY)).not.toThrow();
  });

  it('criterion 4: an earlier date is refused with the shared message', () => {
    expectRefused(() => assertStartDate('2025-11-28', TODAY), TOO_EARLY);
    expectRefused(() => assertStartDate('0100-01-01', TODAY), TOO_EARLY);
    expectRefused(
      () => assertStartDate('2025-11-28', TODAY, { oneOff: false }),
      TOO_EARLY,
    );
  });

  it('criterion 5: a one-off appointment may be dated further back', () => {
    expect(() =>
      assertStartDate('2025-11-28', TODAY, { oneOff: true }),
    ).not.toThrow();
    expect(() =>
      assertStartDate('2020-01-01', TODAY, { oneOff: true }),
    ).not.toThrow();
  });

  it('criterion 5: a one-off date must still be a real date', () => {
    expectRefused(
      () => assertStartDate('2020-02-30', TODAY, { oneOff: true }),
      'startDate is not a valid date.',
    );
  });

  it('criterion 6: an edit that keeps an old start date is accepted, a moved one is limited', () => {
    const current = '2025-03-01';
    expect(() =>
      assertStartDate(current, TODAY, { currentStartDate: current }),
    ).not.toThrow();
    expectRefused(
      () => assertStartDate('2025-03-02', TODAY, { currentStartDate: current }),
      TOO_EARLY,
    );
    expect(() =>
      assertStartDate('2025-11-29', TODAY, { currentStartDate: current }),
    ).not.toThrow();
    expectRefused(
      () => assertStartDate(current, TODAY, { currentStartDate: null }),
      TOO_EARLY,
    );
  });

  it('refuses a today that is not a real date on the one-off and unchanged-date paths too', () => {
    expectRefused(
      () => assertStartDate('2020-01-01', '2026-02-30', { oneOff: true }),
      'today is not a valid date.',
    );
    expectRefused(
      () =>
        assertStartDate('2025-03-01', 'x', { currentStartDate: '2025-03-01' }),
      'today is not a valid date.',
    );
  });

  it('refuses a start date or a today that is not a real date', () => {
    expectRefused(
      () => assertStartDate('x', TODAY),
      'startDate is not a valid date.',
    );
    expectRefused(
      () => assertStartDate('2026-11-29', '2026-02-30'),
      'today is not a valid date.',
    );
  });
});

describe('assertReadRange', () => {
  it('criterion 5: accepts a one-day range and a 366-day range', () => {
    expect(() => assertReadRange('2026-12-01', '2026-12-01')).not.toThrow();
    expect(() => assertReadRange('2026-12-01', '2027-12-01')).not.toThrow();
  });

  it('criterion 6: refuses 367 days and names the limit', () => {
    expect(() => assertReadRange('2026-12-01', '2027-12-02')).toThrow(
      InvalidInputError,
    );
    expect(() => assertReadRange('2026-12-01', '2027-12-02')).toThrow(
      '366 days',
    );
    expect(MAX_RANGE_DAYS).toBe(366);
  });

  it('criterion 6: refuses a start after the end and dates that are not real', () => {
    expect(() => assertReadRange('2026-12-02', '2026-12-01')).toThrow(
      InvalidInputError,
    );
    expect(() => assertReadRange('2026-11-31', '2026-12-01')).toThrow(
      InvalidInputError,
    );
    expect(() => assertReadRange('2026-12-01', 'tomorrow')).toThrow(
      InvalidInputError,
    );
  });
});
