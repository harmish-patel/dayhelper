import { InvalidInputError } from '../date/today';
import { DatedVisit } from './logged';
import {
  ScheduledAppointment,
  nextVisitDate,
  upcomingAppointments,
  visitsRemaining,
} from './nextVisit';
import { orderVisits } from './visitOrder';
import { RepeatRule, weekdaysToMask } from './recurrence';

const TODAY = '2026-11-29'; // a Sunday

const FRIDAYS: RepeatRule = {
  frequency: 'weekly',
  interval: 1,
  weekdays: weekdaysToMask([5]),
};
const DAILY: RepeatRule = { frequency: 'daily', interval: 1 };

function appt(extra: Partial<ScheduledAppointment> = {}): ScheduledAppointment {
  return {
    title: 'Visit',
    scheduleFrom: '2026-11-06',
    rule: null,
    timeOfDay: '14:00',
    visits: [],
    ...extra,
  };
}

function visit(date: string, extra: Partial<DatedVisit> = {}): DatedVisit {
  return { date, ...extra };
}

const therapy = (): ScheduledAppointment =>
  appt({
    title: 'Physical Therapy',
    rule: FRIDAYS,
    visits: [
      visit('2026-11-27', { outcome: 'attended' }),
      visit('2026-12-04'),
      visit('2026-12-11'),
    ],
  });

function expectRefused(fn: () => unknown): void {
  expect(fn).toThrow(InvalidInputError);
}

describe('nextVisitDate', () => {
  it('criterion 1: a weekly Friday series with 27 November attended has 4 December next', () => {
    expect(nextVisitDate(therapy(), TODAY)).toBe('2026-12-04');
  });

  it('criterion 2: a daily series stays on today until today is logged', () => {
    const daily = (visits: DatedVisit[]) =>
      appt({ rule: DAILY, scheduleFrom: '2026-11-20', visits });
    expect(nextVisitDate(daily([visit(TODAY)]), TODAY)).toBe('2026-11-29');
    expect(nextVisitDate(daily([]), TODAY)).toBe('2026-11-29');
    expect(
      nextVisitDate(daily([visit(TODAY, { outcome: 'attended' })]), TODAY),
    ).toBe('2026-11-30');
    expect(
      nextVisitDate(
        daily([visit(TODAY, { visitSummary: 'Labs normal' })]),
        TODAY,
      ),
    ).toBe('2026-11-30');
    const prepOnly = { date: TODAY, prepNotes: 'Bring band' } as DatedVisit;
    expect(nextVisitDate(daily([prepOnly]), TODAY)).toBe('2026-11-29');
  });

  it('criterion 3: a past one-off is not upcoming, a future one is', () => {
    expect(
      nextVisitDate(appt({ scheduleFrom: '2026-11-28' }), TODAY),
    ).toBeNull();
    expect(nextVisitDate(appt({ scheduleFrom: '2026-12-13' }), TODAY)).toBe(
      '2026-12-13',
    );
  });

  it('criterion 3: a one-off today is upcoming until logged', () => {
    expect(nextVisitDate(appt({ scheduleFrom: TODAY }), TODAY)).toBe(TODAY);
    const logged = appt({
      scheduleFrom: TODAY,
      visits: [visit(TODAY, { outcome: 'missed' })],
    });
    expect(nextVisitDate(logged, TODAY)).toBeNull();
  });

  it('criterion 4: a series that ended on 27 November has no next visit', () => {
    const ended = appt({ rule: { ...FRIDAYS, endsOn: '2026-11-27' } });
    expect(nextVisitDate(ended, TODAY)).toBeNull();
  });

  it('refuses bad dates, bad outcomes and bad rules with InvalidInputError', () => {
    expectRefused(() => nextVisitDate(appt(), '2026-02-30'));
    expectRefused(() => nextVisitDate(appt({ scheduleFrom: 'soon' }), TODAY));
    const badOutcome = {
      date: TODAY,
      outcome: 'late',
    } as unknown as DatedVisit;
    expectRefused(() => nextVisitDate(appt({ visits: [badOutcome] }), TODAY));
    expectRefused(() =>
      nextVisitDate(appt({ rule: { frequency: 'daily', interval: 0 } }), TODAY),
    );
  });
});

describe('upcomingAppointments', () => {
  it('criterion 5: one card per appointment, soonest first, past logged one-offs left out', () => {
    const nutrition = appt({
      title: 'Nutrition',
      scheduleFrom: TODAY,
      timeOfDay: '11:30',
    });
    const speech = appt({
      title: 'Speech',
      scheduleFrom: '2026-12-04',
      timeOfDay: '10:30',
    });
    const neurology = appt({
      title: 'Neurology',
      scheduleFrom: '2026-12-12',
      timeOfDay: '14:00',
    });
    const labs = appt({
      title: 'Lab Work',
      scheduleFrom: '2026-11-19',
      visits: [visit('2026-11-19', { outcome: 'attended' })],
    });
    const list = [neurology, labs, therapy(), speech, nutrition];

    const result = upcomingAppointments(list, TODAY);

    expect(
      result.map((r) => [r.appointment.title, r.date, r.timeOfDay]),
    ).toEqual([
      ['Nutrition', '2026-11-29', '11:30'],
      ['Speech', '2026-12-04', '10:30'],
      ['Physical Therapy', '2026-12-04', '14:00'],
      ['Neurology', '2026-12-12', '14:00'],
    ]);
    expect(result).toHaveLength(4);
    expect(result[0]?.appointment).toBe(nutrition);
    expect(result[2]?.appointment).toBe(list[2]);
  });

  it('criterion 7 (#34): the order equals orderVisits of the next visits', () => {
    const list = [
      appt({
        title: 'Neurology',
        scheduleFrom: '2026-12-12',
        timeOfDay: '14:00',
      }),
      appt({
        title: 'Lab Work',
        scheduleFrom: '2026-11-19',
        visits: [visit('2026-11-19', { outcome: 'attended' })],
      }),
      therapy(),
      appt({ title: 'Speech', scheduleFrom: '2026-12-04', timeOfDay: '10:30' }),
      appt({ title: 'Nutrition', scheduleFrom: TODAY, timeOfDay: '11:30' }),
    ];
    const keys = list.flatMap((a) => {
      const date = nextVisitDate(a, TODAY);
      return date === null
        ? []
        : [{ title: a.title, date, timeOfDay: a.timeOfDay }];
    });
    const expected = ['Nutrition', 'Speech', 'Physical Therapy', 'Neurology'];
    expect(orderVisits(keys).map((k) => k.title)).toEqual(expected);
    expect(
      upcomingAppointments(list, TODAY).map((r) => r.appointment.title),
    ).toEqual(expected);
  });

  it('keeps its own error messages for a bad title and a bad time (#34)', () => {
    const badTitle = appt({ title: 5 as unknown as string });
    expect(() => upcomingAppointments([badTitle], TODAY)).toThrow(
      InvalidInputError,
    );
    expect(() => upcomingAppointments([badTitle], TODAY)).toThrow(
      'A title must be text.',
    );
    for (const timeOfDay of ['14:00:00', '2:00 PM']) {
      const badTime = appt({ timeOfDay });
      expect(() => upcomingAppointments([badTime], TODAY)).toThrow(
        InvalidInputError,
      );
      expect(() => upcomingAppointments([badTime], TODAY)).toThrow(
        'A time must be HH:MM.',
      );
    }
  });

  it('criterion 6: the same date and time are ordered by title, A to Z', () => {
    const b = appt({ title: 'B visit', scheduleFrom: '2026-12-04' });
    const a = appt({ title: 'A visit', scheduleFrom: '2026-12-04' });
    expect(
      upcomingAppointments([b, a], TODAY).map((r) => r.appointment.title),
    ).toEqual(['A visit', 'B visit']);
  });

  it('criterion 6: titles compare without regard to case, then by code unit, then keep input order', () => {
    const make = (title: string) => appt({ title, scheduleFrom: '2026-12-04' });
    const lower = make('apple');
    const upperB = make('Banana');
    expect(
      upcomingAppointments([upperB, lower], TODAY).map((r) => r.appointment),
    ).toEqual([lower, upperB]);
    const upperA = make('Apple');
    expect(
      upcomingAppointments([lower, upperA], TODAY).map((r) => r.appointment),
    ).toEqual([upperA, lower]);
    const first = make('Same');
    const second = make('Same');
    const result = upcomingAppointments([first, second], TODAY);
    expect(result[0]?.appointment).toBe(first);
    expect(result[1]?.appointment).toBe(second);
  });

  it('returns an empty list for no appointments, and refuses a time that is not HH:MM', () => {
    expect(upcomingAppointments([], TODAY)).toEqual([]);
    expectRefused(() =>
      upcomingAppointments([appt({ timeOfDay: '14:00:00' })], TODAY),
    );
    expectRefused(() =>
      upcomingAppointments([appt({ timeOfDay: '9:00' })], TODAY),
    );
  });
});

describe('visitsRemaining', () => {
  it('criterion 7: ten Friday visits with 27 November attended leaves 6', () => {
    const series = appt({
      rule: { ...FRIDAYS, occurrenceCount: 10 },
      visits: [visit('2026-11-27', { outcome: 'attended' })],
    });
    expect(visitsRemaining(series, TODAY)).toBe(6);
  });

  it('criterion 8: five visits every 2 days leaves 3, or 2 once today is attended', () => {
    const rule: RepeatRule = {
      frequency: 'daily',
      interval: 2,
      occurrenceCount: 5,
    };
    const series = (visits: DatedVisit[]) =>
      appt({ rule, scheduleFrom: '2026-11-25', visits });
    expect(visitsRemaining(series([visit(TODAY)]), TODAY)).toBe(3);
    expect(
      visitsRemaining(series([visit(TODAY, { outcome: 'attended' })]), TODAY),
    ).toBe(2);
  });

  it('criterion 8: a series whose last visit was 27 November has none left', () => {
    const rule: RepeatRule = {
      frequency: 'daily',
      interval: 2,
      occurrenceCount: 2,
    };
    const ended = appt({ rule, scheduleFrom: '2026-11-25' });
    expect(nextVisitDate(ended, TODAY)).toBeNull();
    expect(visitsRemaining(ended, TODAY)).toBe(0);
  });

  it('criterion 9: an open series, a series ending on a date and a one-off have no count', () => {
    expect(visitsRemaining(appt({ rule: FRIDAYS }), TODAY)).toBeNull();
    expect(
      visitsRemaining(
        appt({ rule: { ...FRIDAYS, endsOn: '2026-12-25' } }),
        TODAY,
      ),
    ).toBeNull();
    expect(
      visitsRemaining(appt({ scheduleFrom: '2026-12-13' }), TODAY),
    ).toBeNull();
  });

  it('refuses a rule with both endsOn and occurrenceCount, as everywhere', () => {
    const both = appt({
      rule: { ...FRIDAYS, endsOn: '2026-12-25', occurrenceCount: 10 },
    });
    expectRefused(() => visitsRemaining(both, TODAY));
  });
});

describe('round 2 fixes', () => {
  it('visitsRemaining counts a huge occurrenceCount exactly, without building the visits', () => {
    const rule: RepeatRule = {
      frequency: 'daily',
      interval: 1,
      occurrenceCount: 5_000_000,
    };
    const series = appt({ rule, scheduleFrom: '2026-11-25' });
    // 25, 26, 27, 28 November are before today, so 5,000,000 - 4 remain (past year 9999 too).
    expect(visitsRemaining(series, TODAY)).toBe(5_000_000 - 4);
  });

  it('nextVisitDate gives null, not an error, on 9999-12-31 with that day logged', () => {
    const series = appt({
      rule: DAILY,
      scheduleFrom: '9999-12-30',
      visits: [visit('9999-12-31', { outcome: 'attended' })],
    });
    expect(nextVisitDate(series, '9999-12-31')).toBeNull();
    expect(nextVisitDate({ ...series, visits: [] }, '9999-12-31')).toBe(
      '9999-12-31',
    );
  });

  it('nextVisitDate counts any logged row dated today, whatever the row order', () => {
    const logged = visit(TODAY, { outcome: 'attended' });
    const blank = visit(TODAY);
    expect(
      nextVisitDate(appt({ rule: DAILY, visits: [blank, logged] }), TODAY),
    ).toBe('2026-11-30');
    expect(
      nextVisitDate(appt({ rule: DAILY, visits: [logged, blank] }), TODAY),
    ).toBe('2026-11-30');
  });

  it('upcomingAppointments refuses a title that is not text', () => {
    const noTitle = appt({
      title: undefined as unknown as string,
      scheduleFrom: '2026-12-04',
    });
    expectRefused(() => upcomingAppointments([noTitle], TODAY));
  });

  it('nextVisitDate ignores rows not dated today, even bad ones, and still refuses a bad row today', () => {
    const oldBad = {
      date: '2026-11-01',
      outcome: 'late',
    } as unknown as DatedVisit;
    const notADate = visit('2026-13-01');
    expect(
      nextVisitDate(appt({ rule: DAILY, visits: [oldBad, notADate] }), TODAY),
    ).toBe(TODAY);
    const todayBad = { date: TODAY, outcome: 'late' } as unknown as DatedVisit;
    expectRefused(() =>
      nextVisitDate(appt({ rule: DAILY, visits: [todayBad] }), TODAY),
    );
  });
});
