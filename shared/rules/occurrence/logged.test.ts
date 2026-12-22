import { InvalidInputError } from '../date/today';
import {
  DatedVisit,
  VisitOutcome,
  isDoseLogged,
  isSessionLogged,
  isVisitLogged,
  isVisitPast,
  isVisitUpcoming,
  splitVisits,
  visitNeedsOutcome,
} from './logged';

const TODAY = '2026-11-29';

function visit(date: string, extra: Partial<DatedVisit> = {}): DatedVisit {
  return { date, ...extra };
}

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

describe('isDoseLogged', () => {
  it('criterion 1: a dose with a ticked time is logged, one with none is not, a day note never counts', () => {
    expect(isDoseLogged({ takenAt: '2026-11-29T08:05:00.000Z' })).toBe(true);
    expect(
      isDoseLogged({ takenAt: new Date('2026-11-29T08:05:00.000Z') }),
    ).toBe(true);
    expect(isDoseLogged({ takenAt: null })).toBe(false);
    expect(isDoseLogged({})).toBe(false);
    const withDayNote = { takenAt: null, dayNote: 'Felt dizzy' };
    expect(isDoseLogged(withDayNote)).toBe(false);
  });
});

describe('isSessionLogged', () => {
  it('criterion 2: done counts, with or without a note', () => {
    expect(isSessionLogged({ done: true })).toBe(true);
    expect(isSessionLogged({ done: true, note: '' })).toBe(true);
    expect(isSessionLogged({ done: true, note: 'Went well' })).toBe(true);
  });

  it('criterion 2: not done counts only with a note, "Too tired" does, empty, spaces, null and missing do not', () => {
    expect(isSessionLogged({ done: false, note: 'Too tired' })).toBe(true);
    expect(isSessionLogged({ done: false, note: '' })).toBe(false);
    expect(isSessionLogged({ done: false, note: '   ' })).toBe(false);
    expect(isSessionLogged({ done: false, note: null })).toBe(false);
    expect(isSessionLogged({ done: false })).toBe(false);
  });

  it('criterion 2: done is tested by truthiness, so SQLite 1 and 0 work', () => {
    expect(isSessionLogged({ done: 1 as unknown as boolean })).toBe(true);
    expect(isSessionLogged({ done: 0 as unknown as boolean })).toBe(false);
    expect(
      isSessionLogged({ done: 0 as unknown as boolean, note: 'Too tired' }),
    ).toBe(true);
  });
});

describe('non-string text fields', () => {
  it('count as not set instead of throwing', () => {
    const bad = [5, true, {}] as unknown as string[];
    for (const value of bad) {
      expect(isSessionLogged({ done: false, note: value })).toBe(false);
      expect(isVisitLogged({ visitSummary: value })).toBe(false);
    }
  });
});

describe('isVisitLogged', () => {
  it('criterion 3: attended, cancelled and missed count', () => {
    for (const outcome of [
      'attended',
      'cancelled',
      'missed',
    ] as VisitOutcome[]) {
      expect(isVisitLogged({ outcome })).toBe(true);
    }
  });

  it('criterion 3: no outcome counts with the summary "Labs normal"', () => {
    expect(isVisitLogged({ outcome: null, visitSummary: 'Labs normal' })).toBe(
      true,
    );
    expect(isVisitLogged({ visitSummary: 'Labs normal' })).toBe(true);
  });

  it('criterion 3: no outcome and an empty, spaces, null or missing summary does not, even with prep notes', () => {
    expect(isVisitLogged({ outcome: null, visitSummary: '' })).toBe(false);
    expect(isVisitLogged({ outcome: null, visitSummary: '   ' })).toBe(false);
    expect(isVisitLogged({ outcome: null, visitSummary: null })).toBe(false);
    expect(isVisitLogged({})).toBe(false);
    const withPrep = {
      outcome: null,
      visitSummary: '  ',
      prepNotes: 'Bring the lab results',
    };
    expect(isVisitLogged(withPrep)).toBe(false);
  });

  it('refuses an outcome that is not attended, cancelled or missed', () => {
    expectRefused(
      () => isVisitLogged({ outcome: 'late' as unknown as VisitOutcome }),
      'The visit outcome must be attended, cancelled or missed.',
    );
  });
});

describe('isVisitUpcoming and isVisitPast', () => {
  it('criterion 4: a visit on 30 November is upcoming, logged or not', () => {
    expect(isVisitUpcoming(visit('2026-11-30'), TODAY)).toBe(true);
    expect(isVisitPast(visit('2026-11-30'), TODAY)).toBe(false);
    expect(
      isVisitUpcoming(visit('2026-11-30', { outcome: 'attended' }), TODAY),
    ).toBe(true);
  });

  it('criterion 4: a visit on 29 November with nothing logged is upcoming, a logged one is past', () => {
    expect(isVisitUpcoming(visit(TODAY), TODAY)).toBe(true);
    expect(isVisitPast(visit(TODAY), TODAY)).toBe(false);
    expect(isVisitUpcoming(visit(TODAY, { outcome: 'missed' }), TODAY)).toBe(
      false,
    );
    expect(
      isVisitPast(visit(TODAY, { visitSummary: 'Labs normal' }), TODAY),
    ).toBe(true);
  });

  it('criterion 4: visits on 28 November are past, logged or not', () => {
    expect(isVisitPast(visit('2026-11-28'), TODAY)).toBe(true);
    expect(
      isVisitPast(visit('2026-11-28', { outcome: 'attended' }), TODAY),
    ).toBe(true);
    expect(isVisitUpcoming(visit('2026-11-28'), TODAY)).toBe(false);
  });

  it('refuses a today or visit date that is not a real date', () => {
    expectRefused(
      () => isVisitUpcoming(visit('2026-11-30'), '2026-02-30'),
      'today is not a valid date.',
    );
    expectRefused(
      () => isVisitUpcoming(visit('29/11/2026'), TODAY),
      'date is not a valid date.',
    );
    expectRefused(
      () => isVisitPast(visit('2026-11-30'), 'soon'),
      'today is not a valid date.',
    );
  });

  it('refuses a bad outcome on a visit before today as well', () => {
    expectRefused(
      () =>
        isVisitUpcoming(
          visit('2026-11-28', { outcome: 'late' as unknown as VisitOutcome }),
          TODAY,
        ),
      'The visit outcome must be attended, cancelled or missed.',
    );
  });
});

describe('visitNeedsOutcome', () => {
  it('criterion 5: 28 November with nothing logged needs one, a logged one does not', () => {
    expect(visitNeedsOutcome(visit('2026-11-28'), TODAY)).toBe(true);
    expect(
      visitNeedsOutcome(visit('2026-11-28', { outcome: 'attended' }), TODAY),
    ).toBe(false);
    expect(
      visitNeedsOutcome(
        visit('2026-11-28', { visitSummary: 'Labs normal' }),
        TODAY,
      ),
    ).toBe(false);
  });

  it('criterion 5: 29 November with nothing logged does not (still upcoming), nor does 30 November', () => {
    expect(visitNeedsOutcome(visit(TODAY), TODAY)).toBe(false);
    expect(visitNeedsOutcome(visit('2026-11-30'), TODAY)).toBe(false);
  });

  it('refuses a today or visit date that is not a real date', () => {
    expectRefused(
      () => visitNeedsOutcome(visit('2026-11-28'), '2026-13-01'),
      'today is not a valid date.',
    );
    expectRefused(
      () => visitNeedsOutcome(visit('nope'), TODAY),
      'date is not a valid date.',
    );
  });
});

describe('splitVisits', () => {
  const visits: (DatedVisit & { id: number })[] = [
    { id: 1, date: '2026-11-28' },
    { id: 2, date: '2026-11-30' },
    { id: 3, date: TODAY, outcome: 'attended' },
    { id: 4, date: TODAY },
    { id: 5, date: '2026-11-27', visitSummary: 'Labs normal' },
    { id: 6, date: '2026-12-02' },
  ];

  it('criterion 4: splits into upcoming and past by the same rule', () => {
    const { upcoming, past } = splitVisits(visits, TODAY);
    expect(upcoming.map((v) => v.id)).toEqual([2, 4, 6]);
    expect(past.map((v) => v.id)).toEqual([1, 3, 5]);
  });

  it('keeps the input order and loses no visit', () => {
    const { upcoming, past } = splitVisits(visits, TODAY);
    expect(upcoming.length + past.length).toBe(visits.length);
    expect(splitVisits([], TODAY)).toEqual({ upcoming: [], past: [] });
  });

  it('refuses a today that is not a real date, even with no visits', () => {
    expectRefused(
      () => splitVisits([], '2026-02-30'),
      'today is not a valid date.',
    );
  });
});
