import { addDays } from '../date/calendar';
import { readLimit } from '../date/limits';
import { InvalidInputError } from '../date/today';
import { dosesInRange, rangeToGenerate } from './generation';
import { RepeatRule, occurrencesInRange } from './recurrence';
import {
  planAppointmentTopUp,
  planCareRoutineTopUp,
  planDoseTopUp,
} from './topUp';

const TODAY = '2026-11-29';
const TIMES = ['08:00', '20:00'];

function medication(
  over: Partial<Parameters<typeof planDoseTopUp>[0]['medication']> = {},
) {
  return {
    startDate: '2026-11-01',
    endDate: null,
    times: TIMES,
    dosage: '10 mg',
    instructions: 'with food',
    generatedThrough: '2026-11-28',
    ...over,
  };
}

describe('planDoseTopUp', () => {
  it('criterion 1: nothing to add when rows already reach the date', () => {
    const plan = planDoseTopUp({
      medication: medication(),
      through: '2026-11-28',
      today: TODAY,
    });
    expect(plan).toBeNull();
  });

  it('criterion 1: one day gives one row per time, copying dosage and instructions', () => {
    const plan = planDoseTopUp({
      medication: medication(),
      through: '2026-11-29',
      today: TODAY,
    });
    expect(plan).toEqual({
      rows: [
        {
          date: '2026-11-29',
          timeOfDay: '08:00',
          dosage: '10 mg',
          instructions: 'with food',
        },
        {
          date: '2026-11-29',
          timeOfDay: '20:00',
          dosage: '10 mg',
          instructions: 'with food',
        },
      ],
      range: { from: '2026-11-29', to: '2026-11-29' },
      generatedThrough: '2026-11-29',
    });
  });

  it('criterion 1: a gap of weeks gives every missing day and time, sorted', () => {
    const plan = planDoseTopUp({
      medication: medication({ generatedThrough: '2026-11-10' }),
      through: '2026-12-01',
      today: TODAY,
    })!;
    expect(plan.rows).toHaveLength(21 * 2);
    expect(plan.rows[0]).toMatchObject({
      date: '2026-11-11',
      timeOfDay: '08:00',
    });
    expect(plan.rows.at(-1)).toMatchObject({
      date: '2026-12-01',
      timeOfDay: '20:00',
    });
    expect(plan.generatedThrough).toBe('2026-12-01');
  });

  it('criterion 1: null instructions stay null when undefined', () => {
    const plan = planDoseTopUp({
      medication: medication({ instructions: undefined }),
      through: '2026-11-29',
      today: TODAY,
    })!;
    expect(plan.rows[0]?.instructions).toBeNull();
  });

  it('criterion 1: a medication that ended stops at its end date', () => {
    const plan = planDoseTopUp({
      medication: medication({ endDate: '2026-12-01' }),
      through: '2027-03-01',
      today: TODAY,
    })!;
    expect(plan.range.to).toBe('2026-12-01');
    expect(plan.rows.at(-1)!.date).toBe('2026-12-01');
    expect(
      planDoseTopUp({
        medication: medication({
          endDate: '2026-12-01',
          generatedThrough: '2026-12-01',
        }),
        through: '2027-03-01',
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('criterion 1: a medication that starts later gets no row before its start', () => {
    const plan = planDoseTopUp({
      medication: medication({
        startDate: '2026-12-05',
        generatedThrough: '2026-11-28',
      }),
      through: '2026-12-06',
      today: TODAY,
    })!;
    expect(plan.rows.map((r) => r.date)).toEqual([
      '2026-12-05',
      '2026-12-05',
      '2026-12-06',
      '2026-12-06',
    ]);
    expect(plan.generatedThrough).toBe('2026-12-06');
  });

  it('criterion 1: a request beyond the read limit is cut at today + 730 days', () => {
    const limit = readLimit(TODAY);
    const plan = planDoseTopUp({
      medication: medication({ generatedThrough: addDays(limit, -2) }),
      through: '2099-01-01',
      today: TODAY,
    })!;
    expect(plan.range.to).toBe(limit);
    expect(plan.rows.map((r) => r.date)).toEqual([
      addDays(limit, -1),
      addDays(limit, -1),
      limit,
      limit,
    ]);
    expect(
      planDoseTopUp({
        medication: medication({ generatedThrough: limit }),
        through: '2099-01-01',
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('criterion 3: slots in existing are not returned, but generatedThrough still advances', () => {
    const plan = planDoseTopUp({
      medication: medication(),
      through: '2026-11-29',
      today: TODAY,
      existing: [{ date: '2026-11-29', timeOfDay: '08:00' }],
    })!;
    expect(plan.rows.map((r) => r.timeOfDay)).toEqual(['20:00']);
    expect(plan.generatedThrough).toBe('2026-11-29');
  });

  it('criterion 3: existing slots in Postgres form (HH:MM:SS) are matched too', () => {
    const plan = planDoseTopUp({
      medication: medication(),
      through: '2026-11-29',
      today: TODAY,
      existing: [{ date: '2026-11-29', timeOfDay: '08:00:00' }],
    })!;
    expect(plan.rows.map((r) => r.timeOfDay)).toEqual(['20:00']);
  });

  it('criterion 3: rows already past the limit give no plan, so nothing is stored', () => {
    // rows already past the limit (a save's horizon): nothing to do, nothing stored
    const far = addDays(readLimit(TODAY), 30);
    expect(
      planDoseTopUp({
        medication: medication({ generatedThrough: far }),
        through: far,
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('criterion 4: a year-old medication, first call returns rows, second returns null', () => {
    const m = medication({
      startDate: '2025-11-29',
      generatedThrough: '2025-11-28',
    });
    const first = planDoseTopUp({
      medication: m,
      through: TODAY,
      today: TODAY,
    })!;
    expect(first.rows).toHaveLength(366 * 2);
    expect(
      planDoseTopUp({
        medication: { ...m, generatedThrough: first.generatedThrough },
        through: TODAY,
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('criterion 1: matches rangeToGenerate + dosesInRange', () => {
    const m = medication({ generatedThrough: '2026-10-01' });
    const range = rangeToGenerate(
      m.generatedThrough,
      '2026-12-20',
      null,
      TODAY,
    )!;
    const slots = dosesInRange(
      { startDate: m.startDate, times: m.times },
      range.from,
      range.to,
    );
    const plan = planDoseTopUp({
      medication: m,
      through: '2026-12-20',
      today: TODAY,
    })!;
    expect(
      plan.rows.map(({ date, timeOfDay }) => ({ date, timeOfDay })),
    ).toEqual(slots);
  });

  it('refuses an invalid time or date like dosesInRange', () => {
    expect(() =>
      planDoseTopUp({
        medication: medication({ times: ['8am'] }),
        through: '2026-12-01',
        today: TODAY,
      }),
    ).toThrow(InvalidInputError);
    expect(() =>
      planDoseTopUp({
        medication: medication(),
        through: '2026-02-30',
        today: TODAY,
      }),
    ).toThrow(InvalidInputError);
  });
});

const RULES = {
  daily: { frequency: 'daily', interval: 1 },
  'weekly with weekdays': {
    frequency: 'weekly',
    interval: 1,
    weekdays: 0b0101010,
  },
  'monthly interval 2': { frequency: 'monthly', interval: 2 },
} satisfies Record<string, RepeatRule>;

describe('planCareRoutineTopUp', () => {
  const base = {
    scheduleFrom: '2026-10-01',
    endDate: null,
    timeOfDay: '09:00',
    durationMinutes: 15,
    instructions: 'stretch',
    generatedThrough: '2026-09-30',
  };

  it.each(Object.entries(RULES))(
    'criterion 2: %s equals occurrencesInRange',
    (_name, rule) => {
      const plan = planCareRoutineTopUp({
        routine: { ...base, rule },
        through: '2027-03-01',
        today: TODAY,
      })!;
      const dates = occurrencesInRange(
        rule,
        base.scheduleFrom,
        '2026-10-01',
        '2027-03-01',
      );
      expect(plan.rows).toEqual(
        dates.map((date) => ({
          date,
          timeOfDay: '09:00',
          durationMinutes: 15,
          instructions: 'stretch',
        })),
      );
      expect(plan.generatedThrough).toBe('2027-03-01');
    },
  );

  it('criterion 2: stops at the end date', () => {
    const plan = planCareRoutineTopUp({
      routine: { ...base, rule: RULES.daily, endDate: '2026-10-05' },
      through: '2027-01-01',
      today: TODAY,
    })!;
    expect(plan.rows.map((r) => r.date)).toHaveLength(5);
    expect(plan.generatedThrough).toBe('2026-10-05');
  });

  it('startDate earlier than scheduleFrom plays no part: no sessions before scheduleFrom', () => {
    const plan = planCareRoutineTopUp({
      routine: {
        ...base,
        rule: RULES.daily,
        scheduleFrom: '2026-10-10',
        generatedThrough: '2026-09-01',
      },
      through: '2026-10-11',
      today: TODAY,
    })!;
    expect(plan.rows.map((r) => r.date)).toEqual(['2026-10-10', '2026-10-11']);
  });

  it('an empty range is still a plan, so generatedThrough is stored', () => {
    // weekly on Sunday only (bit 0), range Mon..Tue holds none
    const plan = planCareRoutineTopUp({
      routine: {
        ...base,
        rule: { frequency: 'weekly', interval: 1, weekdays: 0b0000001 },
        scheduleFrom: '2026-11-22',
        generatedThrough: '2026-11-29',
      },
      through: '2026-12-01',
      today: TODAY,
    });
    expect(plan).toEqual({
      rows: [],
      range: { from: '2026-11-30', to: '2026-12-01' },
      generatedThrough: '2026-12-01',
    });
  });

  it('criterion 3: existing dates are not returned', () => {
    const plan = planCareRoutineTopUp({
      routine: { ...base, rule: RULES.daily },
      through: '2026-10-03',
      today: TODAY,
      existing: ['2026-10-02'],
    })!;
    expect(plan.rows.map((r) => r.date)).toEqual(['2026-10-01', '2026-10-03']);
  });

  it('criterion 4: started a year ago, second call returns null', () => {
    const routine = {
      ...base,
      rule: RULES.daily,
      scheduleFrom: '2025-11-29',
      generatedThrough: '2025-11-28',
    };
    const first = planCareRoutineTopUp({
      routine,
      through: TODAY,
      today: TODAY,
    })!;
    expect(first.rows).toHaveLength(366);
    expect(
      planCareRoutineTopUp({
        routine: { ...routine, generatedThrough: first.generatedThrough },
        through: TODAY,
        today: TODAY,
      }),
    ).toBeNull();
  });
});

describe('planAppointmentTopUp', () => {
  const base = {
    scheduleFrom: '2026-01-15',
    timeOfDay: '10:30',
    providerName: 'Dr A',
    location: 'Clinic',
    modality: 'in person',
    generatedThrough: '2026-01-14',
  };
  const visit = (date: string) => ({
    date,
    timeOfDay: '10:30',
    providerName: 'Dr A',
    location: 'Clinic',
    modality: 'in person',
    prepNotes: null,
  });
  const rules: [string, RepeatRule | null][] = [
    ['one-off', null],
    ['daily', { frequency: 'daily', interval: 3 }],
    ['weekly', { frequency: 'weekly', interval: 2, weekdays: 0b0100010 }],
    ['monthly', { frequency: 'monthly', interval: 1 }],
    ['yearly', { frequency: 'yearly', interval: 1 }],
    ['ends on', { frequency: 'weekly', interval: 1, endsOn: '2026-03-01' }],
    ['after a count', { frequency: 'daily', interval: 2, occurrenceCount: 4 }],
    ['never', { frequency: 'monthly', interval: 3 }],
  ];

  it.each(rules)('criterion 2: %s equals occurrencesInRange', (_n, rule) => {
    const plan = planAppointmentTopUp({
      appointment: { ...base, rule },
      through: '2027-01-01',
      today: TODAY,
    })!;
    const end =
      rule?.endsOn && rule.endsOn < '2027-01-01' ? rule.endsOn : '2027-01-01';
    expect(plan.rows).toEqual(
      occurrencesInRange(rule, base.scheduleFrom, '2026-01-15', end).map(visit),
    );
    expect(plan.generatedThrough).toBe(end);
  });

  it('criterion 2: a count-limited series stops after the count', () => {
    const plan = planAppointmentTopUp({
      appointment: {
        ...base,
        rule: { frequency: 'daily', interval: 2, occurrenceCount: 4 },
      },
      through: '2027-01-01',
      today: TODAY,
    })!;
    expect(plan.rows.map((r) => r.date)).toEqual([
      '2026-01-15',
      '2026-01-17',
      '2026-01-19',
      '2026-01-21',
    ]);
  });

  it('a one-off already past, with nothing in range, is an empty plan', () => {
    const plan = planAppointmentTopUp({
      appointment: { ...base, rule: null, generatedThrough: '2026-01-15' },
      through: '2026-02-01',
      today: TODAY,
    });
    expect(plan).toEqual({
      rows: [],
      range: { from: '2026-01-16', to: '2026-02-01' },
      generatedThrough: '2026-02-01',
    });
  });

  it('criterion 3: existing visits are not returned', () => {
    const plan = planAppointmentTopUp({
      appointment: { ...base, rule: { frequency: 'daily', interval: 1 } },
      through: '2026-01-17',
      today: TODAY,
      existing: ['2026-01-16'],
    })!;
    expect(plan.rows.map((r) => r.date)).toEqual(['2026-01-15', '2026-01-17']);
  });

  it('criterion 4: started a year ago, second call returns null', () => {
    const appointment = {
      ...base,
      rule: { frequency: 'weekly', interval: 1 } as RepeatRule,
      scheduleFrom: '2025-11-29',
      generatedThrough: '2025-11-28',
    };
    const first = planAppointmentTopUp({
      appointment,
      through: TODAY,
      today: TODAY,
    })!;
    expect(first.rows.length).toBeGreaterThan(50);
    expect(
      planAppointmentTopUp({
        appointment: {
          ...appointment,
          generatedThrough: first.generatedThrough,
        },
        through: TODAY,
        today: TODAY,
      }),
    ).toBeNull();
  });

  it('is cut at the read limit', () => {
    const plan = planAppointmentTopUp({
      appointment: {
        ...base,
        rule: { frequency: 'daily', interval: 1 },
        generatedThrough: '2028-11-01',
      },
      through: '2099-01-01',
      today: TODAY,
    })!;
    expect(plan.range.to).toBe(readLimit(TODAY));
  });
});
