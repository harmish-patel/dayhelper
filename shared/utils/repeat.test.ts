import type { RepeatFrequency, Weekday } from '../../gql/graphql';
import { formatRepeatSummary, formatRoutineRepeat } from './repeat';

describe('formatRepeatSummary', () => {
  it('writes a weekly rule with its weekday and end date', () => {
    expect(
      formatRepeatSummary({
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: ['FRIDAY'],
        endsOn: '2026-12-31',
      }),
    ).toBe('Weekly on Fri · until Dec 31');
  });

  it('writes an interval, several weekdays and no end', () => {
    expect(
      formatRepeatSummary({
        frequency: 'WEEKLY',
        interval: 2,
        weekdays: ['MONDAY', 'THURSDAY'],
      }),
    ).toBe('Every 2 weeks on Mon, Thu');
  });

  it('writes an occurrence count', () => {
    expect(
      formatRepeatSummary({
        frequency: 'DAILY',
        interval: 1,
        weekdays: [],
        occurrenceCount: 5,
      }),
    ).toBe('Daily · 5 occurrences');
  });
});

describe('formatRoutineRepeat', () => {
  const rule = (
    frequency: RepeatFrequency,
    interval = 1,
    weekdays: Weekday[] = [],
  ) => ({ frequency, interval, weekdays });
  it('reads a care routine repeat as a card line', () => {
    expect(formatRoutineRepeat(rule('DAILY'))).toBe('Every day');
    expect(
      formatRoutineRepeat(rule('WEEKLY', 1, ['MONDAY', 'WEDNESDAY', 'FRIDAY'])),
    ).toBe('Every Mon, Wed, Fri');
    expect(formatRoutineRepeat(rule('WEEKLY', 2, ['MONDAY']))).toBe(
      'Every 2 weeks on Mon',
    );
    expect(formatRoutineRepeat(rule('MONTHLY'))).toBe('Every month');
    expect(formatRoutineRepeat(rule('DAILY', 3))).toBe('Every 3 days');
  });
});
