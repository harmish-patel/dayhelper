import { computeTrendPerMonth } from './assessmentTrend';

describe('computeTrendPerMonth', () => {
  it('counts whole calendar days across a daylight-saving change, in every zone', () => {
    // 2026-03-01 to 2026-11-01 is 245 days and spans both US daylight-saving changes
    // (8 March, 1 November) and the New Zealand ones. Raw local-midnight milliseconds would be
    // an hour short or long here and give a slightly different rate in those zones.
    const rate = computeTrendPerMonth([
      { assessmentDate: '2026-03-01', total: 40 },
      { assessmentDate: '2026-11-01', total: 30 },
    ]);
    expect(rate).toBe(-10 / (245 / 30.44));
  });
});
