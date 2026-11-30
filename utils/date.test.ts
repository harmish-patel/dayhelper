import {
  calculateAge,
  formatDate,
  formatDateTime,
  formatShortMonthYear,
  formatTimeOfDay,
  startOfWeek,
  toISODateString,
} from './date';

describe('formatDate', () => {
  it('formats a date string with the default long month/day/year options', () => {
    expect(formatDate('2026-03-14')).toBe('March 14, 2026');
  });

  it('honors custom Intl.DateTimeFormatOptions', () => {
    expect(formatDate('2026-03-14', { month: 'short', day: 'numeric' })).toBe(
      'Mar 14',
    );
  });
});

describe('formatDateTime', () => {
  it('combines a long weekday date with a short time, separated by a newline', () => {
    // 14:30 UTC on a date-only-safe ISO datetime string.
    const result = formatDateTime('2026-03-14T14:30:00.000Z');
    const [datePart, timePart] = result.split('\n');
    expect(datePart).toMatch(/^\w+day, March 14, 2026$/);
    expect(timePart).toMatch(/^\d{1,2}:\d{2}\s?(AM|PM)$/);
  });
});

describe('calculateAge', () => {
  const RealDate = Date;

  function mockToday(isoDate: string) {
    class MockDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(isoDate);
        } else {
          // @ts-expect-error - forwarding arbitrary constructor args to the real Date
          super(...args);
        }
      }
    }
    // @ts-expect-error - stubbing the global Date constructor for this test
    globalThis.Date = MockDate;
  }

  afterEach(() => {
    globalThis.Date = RealDate;
  });

  it('returns a full year age when the birthday already happened this year', () => {
    mockToday('2026-06-15T00:00:00.000Z');
    expect(calculateAge('2000-06-15')).toBe(26);
    expect(calculateAge('2000-01-01')).toBe(26);
  });

  it('subtracts one year when the birthday has not happened yet this year', () => {
    mockToday('2026-06-15T00:00:00.000Z');
    expect(calculateAge('2000-12-25')).toBe(25);
    expect(calculateAge('2000-07-01')).toBe(25);
  });
});

describe('formatShortMonthYear', () => {
  it('formats as abbreviated month + apostrophe + 2-digit year', () => {
    expect(formatShortMonthYear('2025-03-14')).toBe("Mar '25");
  });
});

describe('toISODateString', () => {
  it('reads local calendar fields rather than converting to UTC first', () => {
    // A local time close to midnight where a UTC-based conversion (Date#toISOString) could
    // shift the calendar date by a day, depending on the runner's timezone offset. Using
    // local getFullYear/getMonth/getDate must always reproduce the same local date that was
    // passed in.
    const date = new Date(2026, 6, 5, 23, 30); // July 5, 2026, 11:30 PM local time
    expect(toISODateString(date)).toBe('2026-07-05');
  });

  it('pads single-digit months and days', () => {
    const date = new Date(2026, 0, 5); // January 5, 2026
    expect(toISODateString(date)).toBe('2026-01-05');
  });
});

describe('startOfWeek', () => {
  it('returns the preceding Sunday at local midnight for a mid-week date', () => {
    const wednesday = new Date(2026, 8, 16); // Sept 16, 2026 is a Wednesday
    const result = startOfWeek(wednesday);
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(8);
    expect(result.getDate()).toBe(13); // Sunday, Sept 13
    expect(result.getDay()).toBe(0);
  });

  it('returns the same date when given a Sunday', () => {
    const sunday = new Date(2026, 8, 13);
    const result = startOfWeek(sunday);
    expect(result.getDate()).toBe(13);
  });
});

describe('formatTimeOfDay', () => {
  it('formats morning, noon, afternoon and midnight times', () => {
    expect(formatTimeOfDay('07:00')).toBe('7:00 AM');
    expect(formatTimeOfDay('12:00')).toBe('12:00 PM');
    expect(formatTimeOfDay('13:00')).toBe('1:00 PM');
    expect(formatTimeOfDay('21:30')).toBe('9:30 PM');
    expect(formatTimeOfDay('00:30')).toBe('12:30 AM');
  });

  it('accepts seconds and leaves other strings alone', () => {
    expect(formatTimeOfDay('08:00:00')).toBe('8:00 AM');
    expect(formatTimeOfDay('7:00 AM')).toBe('7:00 AM');
  });
});
