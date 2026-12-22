import { InvalidInputError } from '../date/today';
import {
  DoseSchedule,
  HORIZON_DAYS,
  dosesInRange,
  generationHorizon,
  nextDoseDate,
  rangeToGenerate,
} from './generation';
import { RepeatRule, nextOnOrAfter } from './recurrence';

const TODAY = '2026-11-29';

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

function slots(
  dates: string[],
  times: string[],
): { date: string; timeOfDay: string }[] {
  return dates.flatMap((date) =>
    times.map((timeOfDay) => ({ date, timeOfDay })),
  );
}

describe('dosesInRange', () => {
  it('criterion 12: both times on each day from start to end, every day with no end, none before the start', () => {
    const times = ['08:00', '20:00'];
    const ended: DoseSchedule = {
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      times,
    };
    expect(dosesInRange(ended, '2026-11-01', '2026-11-05')).toEqual(
      slots(['2026-11-01', '2026-11-02', '2026-11-03'], times),
    );

    const open: DoseSchedule = {
      startDate: '2026-11-01',
      endDate: null,
      times,
    };
    const openDoses = dosesInRange(open, '2026-11-01', '2026-11-05');
    expect(openDoses).toHaveLength(10);
    expect(openDoses).toEqual(
      slots(
        ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'],
        times,
      ),
    );

    const later: DoseSchedule = { startDate: '2026-11-10', times };
    expect(dosesInRange(later, '2026-11-01', '2026-11-05')).toEqual([]);
  });

  it('sorts by date, then time, whatever order the times come in', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-01',
      times: ['20:00', '08:00', '13:30'],
    };
    expect(dosesInRange(schedule, '2026-11-01', '2026-11-01')).toEqual(
      slots(['2026-11-01'], ['08:00', '13:30', '20:00']),
    );
  });

  it('gives nothing for a medication that ended the day before it began', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-02',
      endDate: '2026-11-01',
      times: ['08:00'],
    };
    expect(dosesInRange(schedule, '2026-11-01', '2026-11-05')).toEqual([]);
  });

  it('gives nothing when from is after to', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-01',
      times: ['08:00'],
    };
    expect(dosesInRange(schedule, '2026-11-05', '2026-11-01')).toEqual([]);
  });

  it('refuses times that are missing, not HH:MM, or repeated', () => {
    const message =
      'A medication needs at least one time, each HH:MM and different.';
    const base = { startDate: '2026-11-01' };
    expectRefused(
      () => dosesInRange({ ...base, times: [] }, '2026-11-01', '2026-11-02'),
      message,
    );
    expectRefused(
      () =>
        dosesInRange(
          { ...base, times: ['08:00:00'] },
          '2026-11-01',
          '2026-11-02',
        ),
      message,
    );
    expectRefused(
      () =>
        dosesInRange({ ...base, times: ['24:00'] }, '2026-11-01', '2026-11-02'),
      message,
    );
    expectRefused(
      () =>
        dosesInRange(
          { ...base, times: ['08:00', '08:00'] },
          '2026-11-01',
          '2026-11-02',
        ),
      message,
    );
  });

  it('refuses an end date more than one day before the start', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-03',
      endDate: '2026-11-01',
      times: ['08:00'],
    };
    expectRefused(
      () => dosesInRange(schedule, '2026-11-01', '2026-11-05'),
      'The end date is before the start date.',
    );
  });

  it('refuses dates that are not real', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-01',
      times: ['08:00'],
    };
    expectRefused(
      () => dosesInRange(schedule, '2026-11-31', '2026-12-01'),
      'from is not a valid date.',
    );
    expectRefused(
      () =>
        dosesInRange(
          { ...schedule, startDate: '2026-1-1' },
          '2026-11-01',
          '2026-12-01',
        ),
      'startDate is not a valid date.',
    );
  });

  it('runs up to the last date a date string can hold, 9999-12-31', () => {
    const schedule: DoseSchedule = {
      startDate: '9999-12-30',
      endDate: null,
      times: ['08:00'],
    };
    expect(dosesInRange(schedule, '9999-12-01', '9999-12-31')).toEqual(
      slots(['9999-12-30', '9999-12-31'], ['08:00']),
    );
  });
});

describe('nextDoseDate', () => {
  const times = ['08:00'];

  it('gives the date itself inside the schedule, the start before it, and null after the end', () => {
    const schedule: DoseSchedule = {
      startDate: '2026-11-10',
      endDate: '2026-11-20',
      times,
    };
    expect(nextDoseDate(schedule, '2026-11-15')).toBe('2026-11-15');
    expect(nextDoseDate(schedule, '2026-11-01')).toBe('2026-11-10');
    expect(nextDoseDate(schedule, '2026-11-20')).toBe('2026-11-20');
    expect(nextDoseDate(schedule, '2026-11-21')).toBeNull();
  });

  it('never ends with no end date', () => {
    expect(nextDoseDate({ startDate: '2026-11-01', times }, '2030-01-01')).toBe(
      '2030-01-01',
    );
  });

  it('validates the schedule like dosesInRange', () => {
    expect(() =>
      nextDoseDate({ startDate: '2026-11-01', times: [] }, '2026-11-01'),
    ).toThrow(InvalidInputError);
  });
});

describe('generationHorizon', () => {
  const today = '2026-11-29';

  it('criterion 13: today + 90 days for a daily template, at least the next occurrence for a yearly one', () => {
    expect(HORIZON_DAYS).toBe(90);

    const daily: RepeatRule = { frequency: 'daily', interval: 1 };
    expect(
      generationHorizon(today, nextOnOrAfter(daily, '2026-11-01', today)),
    ).toBe('2027-02-27');

    const medication: DoseSchedule = {
      startDate: '2026-11-01',
      times: ['08:00'],
    };
    expect(generationHorizon(today, nextDoseDate(medication, today))).toBe(
      '2027-02-27',
    );

    const yearly: RepeatRule = { frequency: 'yearly', interval: 1 };
    expect(nextOnOrAfter(yearly, '2027-12-05', today)).toBe('2027-12-05');
    expect(
      generationHorizon(today, nextOnOrAfter(yearly, '2027-12-05', today)),
    ).toBe('2027-12-05');
  });

  it('reaches the start date of a medication that starts after the 90 days', () => {
    const medication: DoseSchedule = {
      startDate: '2027-06-01',
      times: ['08:00'],
    };
    expect(generationHorizon(today, nextDoseDate(medication, today))).toBe(
      '2027-06-01',
    );
  });

  it('reaches a one-off appointment six months out', () => {
    expect(
      generationHorizon(today, nextOnOrAfter(null, '2027-05-29', today)),
    ).toBe('2027-05-29');
  });

  it('gives today + 90 days for a medication that has ended', () => {
    const medication: DoseSchedule = {
      startDate: '2026-10-01',
      endDate: '2026-11-01',
      times: ['08:00'],
    };
    expect(nextDoseDate(medication, today)).toBeNull();
    expect(generationHorizon(today, nextDoseDate(medication, today))).toBe(
      '2027-02-27',
    );
  });

  it('refuses dates that are not real', () => {
    expectRefused(
      () => generationHorizon('2026-11-31', null),
      'today is not a valid date.',
    );
    expectRefused(
      () => generationHorizon(today, '2027-02-30'),
      'nextOccurrence is not a valid date.',
    );
  });

  it('refuses a horizon past 9999-12-31 with InvalidInputError', () => {
    expectRefused(
      () => generationHorizon('9999-12-01', null),
      'The date is outside 0100-01-01 to 9999-12-31.',
    );
  });
});

describe('rangeToGenerate', () => {
  it('criterion 14: tops up from the day after the generated rows, never past the end date', () => {
    expect(rangeToGenerate('2026-11-30', '2026-12-10', null, TODAY)).toEqual({
      from: '2026-12-01',
      to: '2026-12-10',
    });
    expect(rangeToGenerate('2026-12-15', '2026-12-10', null, TODAY)).toBeNull();
    expect(
      rangeToGenerate('2026-11-30', '2026-12-10', '2026-11-30', TODAY),
    ).toBeNull();
    expect(
      rangeToGenerate('2026-11-20', '2026-12-10', '2026-11-30', TODAY),
    ).toEqual({
      from: '2026-11-21',
      to: '2026-11-30',
    });
  });

  it('gives nothing when the rows already reach the read', () => {
    expect(rangeToGenerate('2026-12-10', '2026-12-10', null, TODAY)).toBeNull();
    expect(rangeToGenerate('9999-12-31', '9999-12-31', null, TODAY)).toBeNull();
  });

  it('tops up to the read limit, not to 9999-12-31', () => {
    expect(rangeToGenerate('9999-12-30', '9999-12-31', null, TODAY)).toBeNull();
    expect(rangeToGenerate('2028-11-27', '9999-12-31', null, TODAY)).toEqual({
      from: '2028-11-28',
      to: '2028-11-28',
    });
  });

  it('accepts a null end date', () => {
    expect(rangeToGenerate('2026-12-31', '2027-01-02', null, TODAY)).toEqual({
      from: '2027-01-01',
      to: '2027-01-02',
    });
  });

  it('refuses dates that are not real', () => {
    expectRefused(
      () => rangeToGenerate('2026-11-31', '2026-12-10', null, TODAY),
      'generatedThrough is not a valid date.',
    );
    expectRefused(
      () => rangeToGenerate('2026-11-30', 'x', null, TODAY),
      'through is not a valid date.',
    );
    expectRefused(
      () => rangeToGenerate('2026-11-30', '2026-12-10', '2026-02-29', TODAY),
      'endDate is not a valid date.',
    );
  });

  describe('the read limit (alsli-lite-docs#33), today = 2026-11-29', () => {
    it('criterion 1: a read within the limit still tops up as before', () => {
      expect(rangeToGenerate('2026-12-31', '2027-01-10', null, TODAY)).toEqual({
        from: '2027-01-01',
        to: '2027-01-10',
      });
    });

    it('criterion 2: a read past the limit tops up to today + 730 days and no later', () => {
      const expected = { from: '2027-01-01', to: '2028-11-28' };
      expect(rangeToGenerate('2026-12-31', '2028-11-28', null, TODAY)).toEqual(
        expected,
      );
      expect(rangeToGenerate('2026-12-31', '2028-11-29', null, TODAY)).toEqual(
        expected,
      );
      expect(rangeToGenerate('2026-12-31', '9999-12-31', null, TODAY)).toEqual(
        expected,
      );
    });

    it('criterion 3: rows already past the limit make nothing, and a far read does not throw', () => {
      expect(
        rangeToGenerate('2028-12-31', '2029-01-01', null, TODAY),
      ).toBeNull();
      expect(
        rangeToGenerate('2028-12-31', '9999-12-31', null, TODAY),
      ).toBeNull();
    });

    it('stops at the limit when the end date is already past it', () => {
      expect(
        rangeToGenerate('2026-12-31', '2030-01-01', '2030-01-01', TODAY),
      ).toEqual({
        from: '2027-01-01',
        to: '2028-11-28',
      });
    });

    it('an end date before the limit still wins', () => {
      expect(
        rangeToGenerate('2026-12-31', '2028-06-01', '2027-03-01', TODAY),
      ).toEqual({
        from: '2027-01-01',
        to: '2027-03-01',
      });
    });

    it('refuses a today that is not a real date', () => {
      expectRefused(
        () => rangeToGenerate('2026-11-30', '2026-12-10', null, '2026-11-31'),
        'today is not a valid date.',
      );
    });
  });
});
