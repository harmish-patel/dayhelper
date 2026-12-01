import { formatRepeatSummary } from './repeat';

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
