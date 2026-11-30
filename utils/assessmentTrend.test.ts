import { computeTrendPerMonth } from './assessmentTrend';

describe('computeTrendPerMonth', () => {
  it('measures the months between date-only assessments the same in every zone', () => {
    // 2026-01-01 to 2026-03-02 is 60 days = 60 / 30.44 months, whatever the phone's zone.
    const rate = computeTrendPerMonth([
      { assessmentDate: '2026-01-01', total: 40 },
      { assessmentDate: '2026-03-02', total: 30 },
    ]);
    expect(rate).toBeCloseTo(-10 / (60 / 30.44), 1);
  });
});
