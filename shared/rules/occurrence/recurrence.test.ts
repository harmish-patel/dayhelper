import { InvalidInputError } from '../date/today';
import {
  RepeatRule,
  assertValidRule,
  maskToWeekdays,
  nextOnOrAfter,
  normalizeRule,
  occurrencesInRange,
  weekdaysToMask,
} from './recurrence';

// Weekday bits, bit 0 = Sunday (R18). 1 November 2026 is a Sunday.
const SUN = 1;
const MON = 2;
const TUE = 4;
const WED = 8;
const THU = 16;
const FRI = 32;
const SAT = 64;

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

describe('occurrencesInRange', () => {
  it('criterion 1: weekly on Mondays from Mon 2 Nov, ending after 3 times, gives 2, 9 and 16 Nov', () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: MON,
      occurrenceCount: 3,
    };
    expect(
      occurrencesInRange(rule, '2026-11-02', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-02', '2026-11-09', '2026-11-16']);
  });

  it('criterion 2: daily every 2 days from 1 Nov, never ending, gives 1, 3, 5, 7 and 9 Nov', () => {
    const rule: RepeatRule = { frequency: 'daily', interval: 2 };
    expect(
      occurrencesInRange(rule, '2026-11-01', '2026-11-01', '2026-11-10'),
    ).toEqual([
      '2026-11-01',
      '2026-11-03',
      '2026-11-05',
      '2026-11-07',
      '2026-11-09',
    ]);
  });

  it('criterion 3: weekly every 2 weeks on Tue and Thu from Tue 3 Nov gives 3, 5, 17 and 19 Nov', () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 2,
      weekdays: TUE | THU,
    };
    expect(rule.weekdays).toBe(20);
    expect(
      occurrencesInRange(rule, '2026-11-03', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-03', '2026-11-05', '2026-11-17', '2026-11-19']);
  });

  it('criterion 4: weekdays 42 (Mon, Wed, Fri) from Sun 1 Nov gives 2, 4 and 6 Nov', () => {
    const rule: RepeatRule = { frequency: 'weekly', interval: 1, weekdays: 42 };
    expect(42).toBe(MON | WED | FRI);
    expect(
      occurrencesInRange(rule, '2026-11-01', '2026-11-01', '2026-11-07'),
    ).toEqual(['2026-11-02', '2026-11-04', '2026-11-06']);
  });

  it("criterion 5: weekly with no weekdays from Wed 4 Nov uses the start date's weekday", () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: null,
    };
    expect(
      occurrencesInRange(rule, '2026-11-04', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']);
    expect(normalizeRule(rule, '2026-11-04').weekdays).toBe(WED);
  });

  it('criterion 6: monthly from Sat 31 Oct 2026 skips months without a 31st', () => {
    const rule: RepeatRule = { frequency: 'monthly', interval: 1 };
    expect(
      occurrencesInRange(rule, '2026-10-31', '2026-10-31', '2027-03-31'),
    ).toEqual(['2026-10-31', '2026-12-31', '2027-01-31', '2027-03-31']);
  });

  it('criterion 7: monthly from 31 Oct 2026 ending after 3 times does not count a skipped month', () => {
    const rule: RepeatRule = {
      frequency: 'monthly',
      interval: 1,
      occurrenceCount: 3,
    };
    expect(
      occurrencesInRange(rule, '2026-10-31', '2026-10-31', '2027-12-31'),
    ).toEqual(['2026-10-31', '2026-12-31', '2027-01-31']);
  });

  it('criterion 8: yearly from Sat 5 Dec 2026, never ending, gives 5 Dec 2026, 2027 and 2028', () => {
    const rule: RepeatRule = { frequency: 'yearly', interval: 1 };
    expect(
      occurrencesInRange(rule, '2026-12-05', '2026-12-01', '2028-12-31'),
    ).toEqual(['2026-12-05', '2027-12-05', '2028-12-05']);
  });

  it('criterion 9: weekly on Fridays from Fri 6 Nov ending on 20 Nov includes the end date', () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: FRI,
      endsOn: '2026-11-20',
    };
    expect(
      occurrencesInRange(rule, '2026-11-06', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-06', '2026-11-13', '2026-11-20']);
  });

  it('criterion 10: daily every 2 days from 2 Nov gives nothing before the start and counts from it', () => {
    const rule: RepeatRule = { frequency: 'daily', interval: 2 };
    expect(
      occurrencesInRange(rule, '2026-11-02', '2026-11-01', '2026-11-06'),
    ).toEqual(['2026-11-02', '2026-11-04', '2026-11-06']);
  });

  it('counts weekly blocks of 7 days from the start, not calendar weeks', () => {
    // Decided in the contract check: anchor Thu 5 Nov, every 2 weeks, Tue + Thu.
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 2,
      weekdays: TUE | THU,
    };
    expect(
      occurrencesInRange(rule, '2026-11-05', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-05', '2026-11-10', '2026-11-19', '2026-11-24']);
  });

  it('gives 29 February in leap years only, and does not count a skipped year', () => {
    const rule: RepeatRule = { frequency: 'yearly', interval: 1 };
    expect(
      occurrencesInRange(rule, '2028-02-29', '2028-01-01', '2032-12-31'),
    ).toEqual(['2028-02-29', '2032-02-29']);
    const twice: RepeatRule = {
      frequency: 'yearly',
      interval: 1,
      occurrenceCount: 2,
    };
    expect(
      occurrencesInRange(twice, '2028-02-29', '2028-01-01', '2040-12-31'),
    ).toEqual(['2028-02-29', '2032-02-29']);
  });

  it('repeats every N months and every N years', () => {
    const quarterly: RepeatRule = { frequency: 'monthly', interval: 3 };
    expect(
      occurrencesInRange(quarterly, '2026-11-15', '2026-11-01', '2027-08-31'),
    ).toEqual(['2026-11-15', '2027-02-15', '2027-05-15', '2027-08-15']);
    const biennial: RepeatRule = { frequency: 'yearly', interval: 2 };
    expect(
      occurrencesInRange(biennial, '2026-12-05', '2026-01-01', '2031-12-31'),
    ).toEqual(['2026-12-05', '2028-12-05', '2030-12-05']);
  });

  it('counts occurrences from the start even when the range starts later', () => {
    const rule: RepeatRule = {
      frequency: 'daily',
      interval: 1,
      occurrenceCount: 5,
    };
    expect(
      occurrencesInRange(rule, '2026-11-01', '2026-11-04', '2026-11-30'),
    ).toEqual(['2026-11-04', '2026-11-05']);
  });

  it('crosses a year end', () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: SUN | SAT,
    };
    expect(
      occurrencesInRange(rule, '2026-12-26', '2026-12-26', '2027-01-03'),
    ).toEqual(['2026-12-26', '2026-12-27', '2027-01-02', '2027-01-03']);
  });

  it('treats a null rule as a one-off on its start date', () => {
    expect(
      occurrencesInRange(null, '2026-11-05', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-05']);
    expect(
      occurrencesInRange(null, '2026-12-05', '2026-11-01', '2026-11-30'),
    ).toEqual([]);
  });

  it('returns an empty list when from is after to', () => {
    const rule: RepeatRule = { frequency: 'daily', interval: 1 };
    expect(
      occurrencesInRange(rule, '2026-11-01', '2026-11-10', '2026-11-01'),
    ).toEqual([]);
  });

  it('refuses a range bound that is not a real date', () => {
    const rule: RepeatRule = { frequency: 'daily', interval: 1 };
    expectRefused(
      () => occurrencesInRange(rule, '2026-11-01', '2026-11-31', '2026-12-10'),
      'from is not a valid date.',
    );
    expectRefused(
      () => occurrencesInRange(rule, '2026-11-01', '2026-11-01', 'tomorrow'),
      'to is not a valid date.',
    );
  });

  it('treats an undefined rule (an omitted GraphQL field) as a one-off', () => {
    const omitted = undefined as unknown as RepeatRule | null;
    expect(
      occurrencesInRange(omitted, '2026-11-05', '2026-11-01', '2026-11-30'),
    ).toEqual(['2026-11-05']);
    expect(
      occurrencesInRange(omitted, '2026-12-05', '2026-11-01', '2026-11-30'),
    ).toEqual([]);
  });
});

describe('nextOnOrAfter', () => {
  it('criterion 11: the Friday rule of criterion 9 gives 13 Nov, then 13 Nov, then nothing', () => {
    const rule: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: FRI,
      endsOn: '2026-11-20',
    };
    expect(nextOnOrAfter(rule, '2026-11-06', '2026-11-07')).toBe('2026-11-13');
    expect(nextOnOrAfter(rule, '2026-11-06', '2026-11-13')).toBe('2026-11-13');
    expect(nextOnOrAfter(rule, '2026-11-06', '2026-11-21')).toBeNull();
  });

  it('gives the start date for a date before the series starts', () => {
    const rule: RepeatRule = { frequency: 'monthly', interval: 1 };
    expect(nextOnOrAfter(rule, '2026-10-31', '2026-01-01')).toBe('2026-10-31');
    expect(nextOnOrAfter(rule, '2026-10-31', '2026-11-01')).toBe('2026-12-31');
  });

  it('gives nothing once the number of times is used up', () => {
    const rule: RepeatRule = {
      frequency: 'monthly',
      interval: 1,
      occurrenceCount: 3,
    };
    expect(nextOnOrAfter(rule, '2026-10-31', '2027-01-31')).toBe('2027-01-31');
    expect(nextOnOrAfter(rule, '2026-10-31', '2027-02-01')).toBeNull();
  });

  it('treats a null rule as a one-off', () => {
    expect(nextOnOrAfter(null, '2027-05-29', '2026-11-29')).toBe('2027-05-29');
    expect(nextOnOrAfter(null, '2027-05-29', '2027-05-29')).toBe('2027-05-29');
    expect(nextOnOrAfter(null, '2027-05-29', '2027-05-30')).toBeNull();
  });

  it('treats an undefined rule (an omitted GraphQL field) as a one-off', () => {
    const omitted = undefined as unknown as RepeatRule | null;
    expect(nextOnOrAfter(omitted, '2027-05-29', '2026-11-29')).toBe(
      '2027-05-29',
    );
    expect(nextOnOrAfter(omitted, '2027-05-29', '2027-05-30')).toBeNull();
  });
});

describe('assertValidRule', () => {
  const start = '2026-11-01';

  it('criterion 15: refuses every 0 days, after 0 times, an end before the start, and both ends', () => {
    expectRefused(
      () => assertValidRule({ frequency: 'daily', interval: 0 }, start),
      'The repeat interval must be a whole number of at least 1.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'daily', interval: 1, occurrenceCount: 0 },
          start,
        ),
      'The number of times must be a whole number of at least 1.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'daily', interval: 1, endsOn: '2026-10-31' },
          start,
        ),
      "The end date is before the schedule's start.",
    );
    expectRefused(
      () =>
        assertValidRule(
          {
            frequency: 'daily',
            interval: 1,
            endsOn: '2026-11-30',
            occurrenceCount: 3,
          },
          start,
        ),
      'A repeat can end on a date or after a number of times, not both.',
    );
  });

  it('accepts an end date equal to the start', () => {
    expect(() =>
      assertValidRule(
        { frequency: 'daily', interval: 1, endsOn: start },
        start,
      ),
    ).not.toThrow();
  });

  it('refuses intervals and counts that are not whole numbers', () => {
    expectRefused(
      () => assertValidRule({ frequency: 'daily', interval: 1.5 }, start),
      'The repeat interval must be a whole number of at least 1.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'daily', interval: 1, occurrenceCount: -2 },
          start,
        ),
      'The number of times must be a whole number of at least 1.',
    );
  });

  it('refuses weekdays outside 1..127 or on a repeat that is not weekly', () => {
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'weekly', interval: 1, weekdays: 0 },
          start,
        ),
      'The weekdays must be a bitmask from 1 to 127.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'weekly', interval: 1, weekdays: 128 },
          start,
        ),
      'The weekdays must be a bitmask from 1 to 127.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'daily', interval: 1, weekdays: MON },
          start,
        ),
      'Weekdays can only be set on a weekly repeat.',
    );
  });

  it('refuses an unknown frequency and dates that are not real', () => {
    expectRefused(
      () =>
        assertValidRule({ frequency: 'hourly' as never, interval: 1 }, start),
      'The repeat frequency must be daily, weekly, monthly or yearly.',
    );
    expectRefused(
      () => assertValidRule({ frequency: 'daily', interval: 1 }, '2026-02-29'),
      'scheduleFrom is not a valid date.',
    );
    expectRefused(
      () =>
        assertValidRule(
          { frequency: 'daily', interval: 1, endsOn: '2026-13-01' },
          start,
        ),
      'endsOn is not a valid date.',
    );
  });

  it('is called by occurrencesInRange and nextOnOrAfter', () => {
    const bad: RepeatRule = { frequency: 'daily', interval: 0 };
    expect(() => occurrencesInRange(bad, start, start, start)).toThrow(
      InvalidInputError,
    );
    expect(() => nextOnOrAfter(bad, start, start)).toThrow(InvalidInputError);
  });
});

describe('normalizeRule', () => {
  it('fills in explicit nulls and keeps chosen weekdays', () => {
    expect(
      normalizeRule(
        { frequency: 'weekly', interval: 2, weekdays: TUE | THU },
        '2026-11-03',
      ),
    ).toEqual({
      frequency: 'weekly',
      interval: 2,
      weekdays: TUE | THU,
      endsOn: null,
      occurrenceCount: null,
    });
    expect(
      normalizeRule(
        { frequency: 'monthly', interval: 1, occurrenceCount: 3 },
        '2026-10-31',
      ),
    ).toEqual({
      frequency: 'monthly',
      interval: 1,
      weekdays: null,
      endsOn: null,
      occurrenceCount: 3,
    });
  });

  it('refuses an invalid rule', () => {
    expect(() =>
      normalizeRule({ frequency: 'daily', interval: 0 }, '2026-11-01'),
    ).toThrow(InvalidInputError);
  });
});

describe('weekdaysToMask', () => {
  it('turns weekday numbers (0 = Sunday) into the stored bitmask', () => {
    expect(weekdaysToMask([1, 3, 5])).toBe(42);
    expect(weekdaysToMask([0])).toBe(SUN);
    expect(weekdaysToMask([6])).toBe(SAT);
    expect(weekdaysToMask([0, 1, 2, 3, 4, 5, 6])).toBe(127);
  });

  it("gives null for no weekdays (the start date's weekday is used)", () => {
    expect(weekdaysToMask([])).toBeNull();
  });

  it('accepts duplicates and any order', () => {
    expect(weekdaysToMask([4, 2, 4, 2])).toBe(TUE | THU);
  });

  it('refuses a day that is not a whole number from 0 to 6', () => {
    const message =
      'Each weekday must be a whole number from 0 (Sunday) to 6 (Saturday).';
    expectRefused(() => weekdaysToMask([7]), message);
    expectRefused(() => weekdaysToMask([-1]), message);
    expectRefused(() => weekdaysToMask([1.5]), message);
  });
});

describe('maskToWeekdays', () => {
  it('turns the stored bitmask into weekday numbers, ascending', () => {
    expect(maskToWeekdays(42)).toEqual([1, 3, 5]);
    expect(maskToWeekdays(127)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('gives an empty list for null', () => {
    expect(maskToWeekdays(null)).toEqual([]);
  });

  it('round-trips with weekdaysToMask', () => {
    for (let mask = 1; mask <= 127; mask++) {
      expect(weekdaysToMask(maskToWeekdays(mask))).toBe(mask);
    }
  });

  it('refuses a mask outside 1..127', () => {
    const message = 'The weekdays must be a bitmask from 1 to 127.';
    expectRefused(() => maskToWeekdays(0), message);
    expectRefused(() => maskToWeekdays(128), message);
    expectRefused(() => maskToWeekdays(2.5), message);
  });
});
