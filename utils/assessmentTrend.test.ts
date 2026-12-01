import {
  computeChangeSincePrior,
  computeTrendPerMonth,
  formatSignedChange,
} from './assessmentTrend';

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

describe('computeChangeSincePrior', () => {
  const entry = (b: number, fm: number, gm: number, r: number) => ({
    bulbar: b,
    fineMotor: fm,
    grossMotor: gm,
    respiratory: r,
    total: b + fm + gm + r,
  });

  it('is null with fewer than two entries', () => {
    expect(computeChangeSincePrior([])).toBeNull();
    expect(computeChangeSincePrior([entry(6, 6, 6, 6)])).toBeNull();
  });

  it('subtracts the second-newest from the newest, for the total and each domain', () => {
    expect(
      computeChangeSincePrior([
        entry(1, 1, 1, 1),
        entry(6, 6, 6, 6),
        entry(6, 5, 7, 4),
      ]),
    ).toEqual({
      total: -2,
      bulbar: 0,
      fineMotor: -1,
      grossMotor: 1,
      respiratory: -2,
    });
  });
});

describe('formatSignedChange', () => {
  it('uses + for a rise and a real minus sign for a drop', () => {
    expect(formatSignedChange(3)).toBe('+3');
    expect(formatSignedChange(-2)).toBe('−2');
  });
});
