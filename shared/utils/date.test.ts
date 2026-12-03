import {
  combineDateAndTime,
  formatVisitDateTime,
  toTimeOfDay,
  calculateAge,
  formatDate,
  formatDateTime,
  formatShortMonthYear,
  formatTimeOfDay,
  parseDate,
  parseDoseTimes,
  startOfWeek,
  toISODateString,
} from './date';

// The suite runs in whatever zone the machine (or `TZ=...`) says; these tests must hold in all.
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('formatDate', () => {
  it('criterion 1: a date with no time reads as that calendar day, default and short formats', () => {
    expect(formatDate('2026-03-14')).toBe('March 14, 2026');
    expect(formatDate('2026-03-14', { month: 'short', day: 'numeric' })).toBe(
      'Mar 14',
    );
  });
});

describe('formatDateTime', () => {
  it('criterion 4: a date with a time still converts to the phone zone', () => {
    const expected: Record<string, [string, string]> = {
      'America/Chicago': ['Saturday, March 14, 2026', '9:30 AM'],
      'Pacific/Auckland': ['Sunday, March 15, 2026', '3:30 AM'],
      UTC: ['Saturday, March 14, 2026', '2:30 PM'],
    };
    const [datePart, timePart] = formatDateTime('2026-03-14T14:30:00.000Z')
      .replace(/\u202f/g, ' ')
      .split('\n');
    if (expected[ZONE]) {
      expect([datePart, timePart]).toEqual(expected[ZONE]);
    } else if (process.env.TZ) {
      // CI sets TZ explicitly; an unlisted zone name must not run the weak check silently.
      throw new Error(`Add ${ZONE} to the expected zones of this test`);
    } else {
      expect(timePart).toMatch(/^\d{1,2}:\d{2} (AM|PM)$/);
    }
  });
});

describe('formatDateTime with a date-only value', () => {
  it('reads the date and the time from the same local noon', () => {
    expect(formatDateTime('2026-03-14').replace(/\u202f/g, ' ')).toBe(
      'Saturday, March 14, 2026\n12:00 PM',
    );
  });
});

describe('parseDate', () => {
  it('criterion 6: a date-only value is local noon, so an hour of engine offset error (seen on the device for a 1958 birth date) cannot change the day', () => {
    const date = parseDate('1958-03-14');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
      1958, 2, 14,
    ]);
    expect(date.getHours()).toBe(12);
    // Same instant moved back two hours: still March 14.
    const early = new Date(date.getTime() - 2 * 60 * 60 * 1000);
    expect(early.getDate()).toBe(14);
    expect(formatDate('1958-03-14')).toBe('March 14, 1958');
  });

  it('gives an invalid date for a day that does not exist', () => {
    expect(Number.isNaN(parseDate('2026-02-30').getTime())).toBe(true);
    expect(Number.isNaN(parseDate('2026-13-01').getTime())).toBe(true);
    expect(formatDate('2026-02-30')).toBe('Invalid Date');
  });

  it('keeps a year below 100 as written', () => {
    expect(parseDate('0050-06-15').getFullYear()).toBe(50);
  });

  it('accepts 29 February in a leap year', () => {
    expect(formatDate('2024-02-29')).toBe('February 29, 2024');
  });
});

describe('calculateAge', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 2, 14, 12, 0, 0)); // 14 March 2026, local noon
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('criterion 3: the age is 26 on the birthday itself and 25 the day before it', () => {
    expect(calculateAge('2000-03-14')).toBe(26);
    expect(calculateAge('2000-03-15')).toBe(25);
  });

  it('handles a 29 February birth date on 28 February and 1 March', () => {
    jest.setSystemTime(new Date(2026, 1, 28, 12, 0, 0));
    expect(calculateAge('2000-02-29')).toBe(25);
    jest.setSystemTime(new Date(2026, 2, 1, 12, 0, 0));
    expect(calculateAge('2000-02-29')).toBe(26);
  });

  it('returns a full year age when the birthday already happened this year', () => {
    expect(calculateAge('2000-01-01')).toBe(26);
  });

  it('subtracts one year when the birthday has not happened yet this year', () => {
    expect(calculateAge('2000-12-25')).toBe(25);
  });
});

describe('formatShortMonthYear', () => {
  it('criterion 2: the first of a month stays in that month ("Mar \'25")', () => {
    expect(formatShortMonthYear('2025-03-01')).toBe("Mar '25");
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

describe('a visit day and time of day', () => {
  it('combineDateAndTime and toTimeOfDay: a day and "HH:MM" make a local Date that gives them back, in every zone', () => {
    const picked = combineDateAndTime('2026-12-08', '14:05');
    expect(toISODateString(picked)).toBe('2026-12-08');
    expect(toTimeOfDay(picked)).toBe('14:05');
    expect(toTimeOfDay(new Date(2026, 0, 1, 9, 0))).toBe('09:00');
  });

  it('combineDateAndTime: a time that is not "HH:MM", or an impossible day, gives an invalid Date, not noon', () => {
    expect(Number.isNaN(combineDateAndTime('2026-12-08', '').getTime())).toBe(
      true,
    );
    expect(
      Number.isNaN(combineDateAndTime('2026-12-08', 'noon').getTime()),
    ).toBe(true);
    expect(
      Number.isNaN(combineDateAndTime('2026-02-30', '10:00').getTime()),
    ).toBe(true);
  });

  it('formatVisitDateTime: the day and the local time on two lines, never shifted by the zone', () => {
    const [day, time] = formatVisitDateTime('2026-12-11', '14:00')
      .replace(/\u202f/g, ' ')
      .split('\n');
    expect(day).toBe('Friday, December 11, 2026');
    expect(time).toBe('2:00 PM');
  });
});

describe('parseDoseTimes', () => {
  it('reads 12 h and 24 h times into HH:MM, in the order typed', () => {
    expect(parseDoseTimes('8:00 AM, 2:00 PM, 8:00 PM')).toEqual({
      times: ['08:00', '14:00', '20:00'],
      error: null,
    });
    expect(parseDoseTimes('12:30 am,12:30PM, 07:05')).toEqual({
      times: ['00:30', '12:30', '07:05'],
      error: null,
    });
  });

  it('keeps a repeated time once', () => {
    expect(parseDoseTimes('8:00 AM, 08:00').times).toEqual(['08:00']);
  });

  it('asks for a time when there is none', () => {
    expect(parseDoseTimes('').error).toBe('Add at least one dose time');
    expect(parseDoseTimes(' , ').error).toBe('Add at least one dose time');
  });

  it('names the first entry that is not a time', () => {
    expect(parseDoseTimes('8:00 AM, lunchtime').error).toBe(
      '"lunchtime" is not a time',
    );
    expect(parseDoseTimes('13:00 PM').error).toBe('"13:00 PM" is not a time');
    expect(parseDoseTimes('9:75 AM').error).toBe('"9:75 AM" is not a time');
  });
});
