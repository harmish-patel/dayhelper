import { addDays } from '../date/calendar';
import { InvalidInputError } from '../date/today';
import { dosesInRange } from './generation';
import {
  AppointmentRegimen,
  CareRoutineRegimen,
  DoseEditPlan,
  ExistingDose,
  ExistingSession,
  ExistingVisit,
  MedicationRegimen,
  PlanEditArgs,
  StoredMedication,
  StoredSchedule,
  hasHistory,
  stopAction,
  planAppointmentEdit,
  planCareRoutineEdit,
  planCareRoutineEnd,
  planMedicationEdit,
  planMedicationEnd,
} from './occurrencePlan';
import { RepeatRule, occurrencesInRange } from './recurrence';

// Sunday 29 November 2026 in every criterion. Fridays: 4, 11, 18 and 25 December.
const TODAY = '2026-11-29';
const TOMORROW = '2026-11-30';
const HORIZON = addDays(TODAY, 90); // 2027-02-27

function expectRefused(fn: () => unknown, message: string): void {
  expect(fn).toThrow(InvalidInputError);
  expect(fn).toThrow(message);
}

function datesFrom(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  return dates;
}

// ---------- medications ----------

const MED_STORED: StoredMedication = {
  startDate: '2026-11-01',
  generatedThrough: HORIZON,
};

function medRegimen(extra: Partial<MedicationRegimen> = {}): MedicationRegimen {
  return {
    startDate: '2026-11-01',
    times: ['08:00'],
    dosage: '10 mg',
    ...extra,
  };
}

/** Unticked doses on every day from `from` to `to`, at each time. */
function doseRows(
  from: string,
  to: string,
  times: string[],
  dosage = '10 mg',
): ExistingDose[] {
  return dosesInRange({ startDate: from, endDate: to, times }, from, to).map(
    (slot) => ({
      id: `dose-${slot.date}-${slot.timeOfDay}`,
      ...slot,
      dosage,
      instructions: null,
      takenAt: null,
    }),
  );
}

function tick(
  rows: ExistingDose[],
  date: string,
  times: string[],
): ExistingDose[] {
  return rows.map((row) =>
    row.date === date && times.includes(row.timeOfDay)
      ? { ...row, takenAt: `${date}T${row.timeOfDay}:05:00.000Z` }
      : row,
  );
}

function planMed(
  regimen: MedicationRegimen,
  rows: ExistingDose[],
  stored: StoredMedication | null = MED_STORED,
): DoseEditPlan {
  return planMedicationEdit({ today: TODAY, stored, regimen, rows });
}

/** A day's doses after the save: kept and inserted, by time. */
function dosesOn(
  plan: DoseEditPlan,
  date: string,
): { time: string; dosage: string; taken: boolean }[] {
  return [
    ...plan.keep
      .filter((row) => row.date === date)
      .map((row) => ({
        time: row.timeOfDay,
        dosage: row.dosage,
        taken: row.takenAt != null,
      })),
    ...plan.insert
      .filter((row) => row.date === date)
      .map((row) => ({
        time: row.timeOfDay,
        dosage: row.dosage,
        taken: false,
      })),
  ].sort((a, b) => (a.time < b.time ? -1 : 1));
}

function timesOn(plan: DoseEditPlan, date: string): string[] {
  return dosesOn(plan, date).map((dose) => dose.time);
}

const THREE_TIMES = ['08:00', '14:00', '20:00'];

describe('planMedicationEdit', () => {
  it('criterion 1: past days are never touched: an unticked dose on 28 November is neither deleted nor replaced', () => {
    const past = doseRows('2026-11-28', '2026-11-28', ['08:00']);
    const rows = [...past, ...doseRows(TODAY, HORIZON, ['08:00'])];
    const plan = planMed(medRegimen({ dosage: '20 mg' }), rows);

    expect(plan.delete).not.toContainEqual(past[0]);
    expect(plan.keep).not.toContainEqual(past[0]);
    expect(plan.insert.filter((row) => row.date < TODAY)).toEqual([]);
    expect(plan.delete.every((row) => row.date >= TODAY)).toBe(true);
  });

  it('criterion 2: an edit that changes nothing about doses or times keeps every row with its id', () => {
    const rows = doseRows(TODAY, HORIZON, ['08:00']);
    const plan = planMed(medRegimen(), rows);

    expect(plan.insert).toEqual([]);
    expect(plan.delete).toEqual([]);
    expect(plan.keep).toEqual(rows);
    expect(plan.keep).toContainEqual(
      expect.objectContaining({ id: 'dose-2026-11-30-08:00' }),
    );
    expect(plan.keep).toContainEqual(
      expect.objectContaining({ id: 'dose-2026-12-01-08:00' }),
    );
  });

  it('criterion 3: a future dose at a new strength is replaced; a removed time is deleted with nothing added', () => {
    const rows = doseRows(TODAY, HORIZON, ['08:00']);
    const raised = planMed(medRegimen({ dosage: '20 mg' }), rows);
    expect(raised.delete).toContainEqual(
      expect.objectContaining({ id: 'dose-2026-11-30-08:00' }),
    );
    expect(raised.insert).toContainEqual({
      date: TOMORROW,
      timeOfDay: '08:00',
      dosage: '20 mg',
      instructions: null,
    });

    const twice = doseRows(TODAY, HORIZON, ['08:00', '20:00']);
    const dropped = planMed(medRegimen({ times: ['20:00'] }), twice);
    expect(dropped.delete).toContainEqual(
      expect.objectContaining({ id: 'dose-2026-11-30-08:00' }),
    );
    expect(dropped.insert.filter((row) => row.timeOfDay === '08:00')).toEqual(
      [],
    );
    expect(timesOn(dropped, TOMORROW)).toEqual(['20:00']);
  });

  it('criterion 4: raised to 20 mg after 8 AM is taken: 8 AM stays at 10 mg, 2 PM and 8 PM are 20 mg', () => {
    const rows = tick(doseRows(TODAY, HORIZON, THREE_TIMES), TODAY, ['08:00']);
    const plan = planMed(
      medRegimen({ times: THREE_TIMES, dosage: '20 mg' }),
      rows,
    );

    expect(dosesOn(plan, TODAY)).toEqual([
      { time: '08:00', dosage: '10 mg', taken: true },
      { time: '14:00', dosage: '20 mg', taken: false },
      { time: '20:00', dosage: '20 mg', taken: false },
    ]);
    expect(
      plan.delete.filter((row) => row.date === TODAY).map((row) => row.id),
    ).toEqual(['dose-2026-11-29-14:00', 'dose-2026-11-29-20:00']);
  });

  it('criterion 5: 8 AM moved to 9 AM after 8 AM is taken: today 8 AM, 2 PM, 8 PM; from tomorrow 9 AM, 2 PM, 8 PM', () => {
    const rows = tick(doseRows(TODAY, HORIZON, THREE_TIMES), TODAY, ['08:00']);
    const plan = planMed(
      medRegimen({ times: ['09:00', '14:00', '20:00'] }),
      rows,
    );

    expect(dosesOn(plan, TODAY)).toEqual([
      { time: '08:00', dosage: '10 mg', taken: true },
      { time: '14:00', dosage: '10 mg', taken: false },
      { time: '20:00', dosage: '10 mg', taken: false },
    ]);
    expect(plan.keep.filter((row) => row.date === TODAY)).toHaveLength(3);
    for (const date of datesFrom(TOMORROW, HORIZON)) {
      expect(timesOn(plan, date)).toEqual(['09:00', '14:00', '20:00']);
    }
  });

  it('criterion 6: once daily with 8 AM taken, changed to three times: 8 AM stays, 2 PM and 8 PM are added today', () => {
    const rows = tick(doseRows(TODAY, HORIZON, ['08:00']), TODAY, ['08:00']);
    const plan = planMed(medRegimen({ times: THREE_TIMES }), rows);

    expect(dosesOn(plan, TODAY)).toEqual([
      { time: '08:00', dosage: '10 mg', taken: true },
      { time: '14:00', dosage: '10 mg', taken: false },
      { time: '20:00', dosage: '10 mg', taken: false },
    ]);
    expect(
      plan.insert
        .filter((row) => row.date === TODAY)
        .map((row) => row.timeOfDay),
    ).toEqual(['14:00', '20:00']);
  });

  it('criterion 7: 8 AM and 2 PM taken, changed to 8 PM only: both stay, today 8 PM is deleted, then only 8 PM', () => {
    const rows = tick(doseRows(TODAY, HORIZON, THREE_TIMES), TODAY, [
      '08:00',
      '14:00',
    ]);
    const plan = planMed(medRegimen({ times: ['20:00'] }), rows);

    expect(dosesOn(plan, TODAY)).toEqual([
      { time: '08:00', dosage: '10 mg', taken: true },
      { time: '14:00', dosage: '10 mg', taken: true },
    ]);
    expect(plan.delete).toContainEqual(
      expect.objectContaining({ id: 'dose-2026-11-29-20:00' }),
    );
    for (const date of datesFrom(TOMORROW, HORIZON)) {
      expect(timesOn(plan, date)).toEqual(['20:00']);
    }
  });

  it('criterion 8: with nothing taken today, today has exactly the new schedule', () => {
    const rows = doseRows(TODAY, HORIZON, THREE_TIMES);
    for (const times of [
      ['09:00'],
      ['07:00', '12:00', '18:00', '22:00'],
      ['14:00'],
      THREE_TIMES,
    ]) {
      const plan = planMed(medRegimen({ times, dosage: '5 mg' }), rows);
      expect(timesOn(plan, TODAY)).toEqual([...times].sort());
      expect(dosesOn(plan, TODAY).every((dose) => dose.dosage === '5 mg')).toBe(
        true,
      );
    }
  });

  it('criterion 15: a new medication starting 24 November backfills unticked rows from 24 November', () => {
    const plan = planMed(medRegimen({ startDate: '2026-11-24' }), [], null);

    expect(plan.startDate).toBe('2026-11-24');
    const past = plan.insert.filter((row) => row.date < TODAY);
    expect(past.map((row) => row.date)).toEqual(
      datesFrom('2026-11-24', '2026-11-28'),
    );
    expect(plan.insert.map((row) => row.date)).toEqual(
      datesFrom('2026-11-24', HORIZON),
    );
    expect(
      plan.insert.every(
        (row) => row.timeOfDay === '08:00' && row.dosage === '10 mg',
      ),
    ).toBe(true);
    expect(plan.keep).toEqual([]);
    expect(plan.delete).toEqual([]);
  });

  it('criterion 18: without history the start may move to 30 November (no backfill) or 20 November (backfill)', () => {
    const stored: StoredMedication = {
      startDate: '2026-12-01',
      generatedThrough: HORIZON,
    };
    const rows = doseRows('2026-12-01', HORIZON, ['08:00']);

    const later = planMed(medRegimen({ startDate: TOMORROW }), rows, stored);
    expect(later.startDate).toBe(TOMORROW);
    expect(later.insert).toEqual([
      {
        date: TOMORROW,
        timeOfDay: '08:00',
        dosage: '10 mg',
        instructions: null,
      },
    ]);
    expect(later.delete).toEqual([]);

    const earlier = planMed(
      medRegimen({ startDate: '2026-11-20' }),
      rows,
      stored,
    );
    expect(earlier.startDate).toBe('2026-11-20');
    expect(earlier.insert.map((row) => row.date)).toEqual(
      datesFrom('2026-11-20', TOMORROW),
    );
    expect(earlier.keep).toEqual(rows);
  });

  it('criterion 18: with history the start date cannot change', () => {
    const rows = doseRows(TODAY, HORIZON, ['08:00']);
    const message = 'The start date cannot change once there is history.';
    expectRefused(
      () => planMed(medRegimen({ startDate: '2026-11-02' }), rows),
      message,
    );
    expectRefused(
      () => planMed(medRegimen({ startDate: TOMORROW }), rows),
      message,
    );
    expect(() =>
      planMed(medRegimen({ startDate: '2026-11-01' }), rows),
    ).not.toThrow();
  });

  it('criterion 20: a label-only medication edit keeps every row and adds or deletes nothing', () => {
    const rows = tick(doseRows(TODAY, HORIZON, THREE_TIMES), TODAY, ['08:00']);
    const plan = planMed(medRegimen({ times: THREE_TIMES }), rows);
    expect(plan.insert).toEqual([]);
    expect(plan.delete).toEqual([]);
    expect(plan.keep).toEqual(rows);
  });

  it('returns the start date, the next dose day and the horizon to store', () => {
    const plan = planMed(medRegimen(), doseRows(TODAY, HORIZON, ['08:00']));
    expect(plan).toMatchObject({
      today: TODAY,
      startDate: '2026-11-01',
      nextOccurrence: TOMORROW,
      generatedThrough: HORIZON,
    });
  });

  it('keeps a stored generatedThrough later than the horizon and plans rows through it', () => {
    const stored: StoredMedication = {
      ...MED_STORED,
      generatedThrough: '2027-04-01',
    };
    const plan = planMed(
      medRegimen({ dosage: '20 mg' }),
      doseRows(TODAY, '2027-04-01', ['08:00']),
      stored,
    );
    expect(plan.generatedThrough).toBe('2027-04-01');
    expect(plan.insert[plan.insert.length - 1]?.date).toBe('2027-04-01');
    expect(plan.keep).toEqual([]);
  });

  it('treats null and missing instructions as equal, and a changed instruction as a change', () => {
    const rows = doseRows(TODAY, HORIZON, ['08:00']).map((row) => {
      const copy: ExistingDose = { ...row };
      delete copy.instructions;
      return copy;
    });
    expect(planMed(medRegimen({ instructions: null }), rows).insert).toEqual(
      [],
    );
    const changed = planMed(medRegimen({ instructions: 'With food' }), rows);
    expect(changed.delete).toHaveLength(rows.length);
    expect(
      changed.insert.every((row) => row.instructions === 'With food'),
    ).toBe(true);
  });

  it('refuses times that are missing, not a list, untrimmed or repeated with the medication time message', () => {
    const rows = doseRows(TODAY, TODAY, ['08:00']);
    const message =
      'A medication needs at least one time, each HH:MM and different.';
    expectRefused(
      () => planMed(medRegimen({ times: ['08:00:00'] }), rows),
      message,
    );
    expectRefused(() => planMed(medRegimen({ times: [] }), rows), message);
    expectRefused(
      () => planMed(medRegimen({ times: ['08:00', '08:00'] }), rows),
      message,
    );
    expectRefused(
      () =>
        planMed(medRegimen({ times: '08:00' as unknown as string[] }), rows),
      message,
    );
    const noTimes = {
      ...medRegimen(),
      times: undefined,
    } as unknown as MedicationRegimen;
    expectRefused(() => planMed(noTimes, rows), message);
  });
});

describe('the R12 cap on a re-save', () => {
  it('R12: a re-save that changes nothing still caps today: a taken dose the schedule dropped counts first, so the unticked 8 AM is removed', () => {
    // Today holds a ticked 07:00 the schedule has since dropped, plus 08:00, 12:00 and 20:00
    // unticked (reachable by un-ticking 07:00, saving, and ticking it again). The schedule is
    // still 08:00, 12:00, 20:00 and the save changes nothing. R12: never more doses today than the
    // schedule, taken doses count first, the rest are the latest times, so 08:00 is removed.
    const times = ['08:00', '12:00', '20:00'];
    const taken: ExistingDose = {
      id: 'dose-2026-11-29-07:00',
      date: TODAY,
      timeOfDay: '07:00',
      dosage: '10 mg',
      instructions: null,
      takenAt: `${TODAY}T07:05:00.000Z`,
    };
    const rows = [taken, ...doseRows(TODAY, HORIZON, times)];
    const plan = planMed(medRegimen({ times }), rows);

    expect(dosesOn(plan, TODAY)).toEqual([
      { time: '07:00', dosage: '10 mg', taken: true },
      { time: '12:00', dosage: '10 mg', taken: false },
      { time: '20:00', dosage: '10 mg', taken: false },
    ]);
    expect(plan.delete.map((row) => row.id)).toEqual(['dose-2026-11-29-08:00']);
    expect(plan.insert).toEqual([]);
    expect(timesOn(plan, TOMORROW)).toEqual(times);

    // Saving again is stable: nothing more is deleted or added.
    const again = planMed(medRegimen({ times }), [...plan.keep]);
    expect(again.delete).toEqual([]);
    expect(again.insert).toEqual([]);
  });
});

// ---------- care routines ----------

const DAILY: RepeatRule = { frequency: 'daily', interval: 1 };
const ROUTINE_STORED: StoredSchedule = {
  startDate: '2026-11-01',
  scheduleFrom: '2026-11-01',
  generatedThrough: HORIZON,
};

function routineRegimen(
  extra: Partial<CareRoutineRegimen> = {},
): CareRoutineRegimen {
  return {
    scheduleFrom: '2026-11-01',
    rule: DAILY,
    timeOfDay: '09:00',
    durationMinutes: 20,
    instructions: null,
    ...extra,
  };
}

function sessionRows(
  rule: RepeatRule,
  anchor: string,
  from: string,
  to: string,
  timeOfDay = '09:00',
): ExistingSession[] {
  return occurrencesInRange(rule, anchor, from, to).map((date) => ({
    id: `session-${date}`,
    date,
    timeOfDay,
    durationMinutes: 20,
    instructions: null,
    done: false,
    note: null,
  }));
}

function withToday<T extends { date: string }>(
  rows: T[],
  change: Partial<T>,
): T[] {
  return rows.map((row) => (row.date === TODAY ? { ...row, ...change } : row));
}

function planRoutine(
  regimen: CareRoutineRegimen,
  rows: ExistingSession[],
  stored: StoredSchedule | null = ROUTINE_STORED,
) {
  return planCareRoutineEdit({ today: TODAY, stored, regimen, rows });
}

describe('planCareRoutineEdit', () => {
  it('criterion 1 (day slot): sessions before today are never touched', () => {
    const rows = sessionRows(DAILY, '2026-11-01', '2026-11-27', HORIZON);
    const plan = planRoutine(routineRegimen({ timeOfDay: '18:00' }), rows);
    expect(
      [...plan.keep, ...plan.delete].every((row) => row.date >= TODAY),
    ).toBe(true);
    expect(plan.insert.every((row) => row.date >= TODAY)).toBe(true);
  });

  it('criterion 2 (day slot): an unchanged schedule keeps every session with its id', () => {
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, HORIZON);
    const plan = planRoutine(routineRegimen(), rows);
    expect(plan).toMatchObject({ keep: rows, delete: [], insert: [] });
  });

  it('criterion 3 (day slot): a future session at a new duration is replaced', () => {
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, HORIZON);
    const plan = planRoutine(routineRegimen({ durationMinutes: 30 }), rows);
    expect(plan.delete).toContainEqual(
      expect.objectContaining({ id: 'session-2026-11-30' }),
    );
    expect(plan.insert).toContainEqual({
      date: TOMORROW,
      timeOfDay: '09:00',
      durationMinutes: 30,
      instructions: null,
    });
  });

  it('criterion 9: a done session today stays at 9 AM, none is added today, 6 PM from tomorrow; the same with a note', () => {
    const base = sessionRows(DAILY, '2026-11-01', TODAY, HORIZON);
    for (const logged of [{ done: true }, { done: false, note: 'Too tired' }]) {
      const rows = withToday(base, logged);
      const plan = planRoutine(routineRegimen({ timeOfDay: '18:00' }), rows);

      expect(plan.keep).toEqual([rows[0]]);
      expect(plan.keep[0]).toMatchObject({ date: TODAY, timeOfDay: '09:00' });
      expect(plan.insert.filter((row) => row.date === TODAY)).toEqual([]);
      expect(plan.insert.map((row) => row.date)).toEqual(
        datesFrom(TOMORROW, HORIZON),
      );
      expect(plan.insert.every((row) => row.timeOfDay === '18:00')).toBe(true);
    }
  });

  it('criterion 10: an unlogged session today is replaced at 6 PM; with no session today in the new schedule it is deleted', () => {
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, HORIZON);
    const moved = planRoutine(routineRegimen({ timeOfDay: '18:00' }), rows);
    expect(moved.delete).toContainEqual(
      expect.objectContaining({ id: 'session-2026-11-29' }),
    );
    expect(moved.insert).toContainEqual(
      expect.objectContaining({ date: TODAY, timeOfDay: '18:00' }),
    );

    const mondays: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 1,
    };
    const skipped = planRoutine(
      routineRegimen({ rule: mondays, timeOfDay: '18:00' }),
      rows,
    );
    expect(skipped.delete).toContainEqual(
      expect.objectContaining({ id: 'session-2026-11-29' }),
    );
    expect(skipped.keep.filter((row) => row.date === TODAY)).toEqual([]);
    expect(skipped.insert.filter((row) => row.date === TODAY)).toEqual([]);
    expect(skipped.insert[0]?.date).toBe(TOMORROW); // Monday 30 November
  });

  it('criterion 18: with history a schedule restarted before today is refused; today or later is accepted', () => {
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, HORIZON);
    expectRefused(
      () => planRoutine(routineRegimen({ scheduleFrom: '2026-11-28' }), rows),
      'A schedule with history can only restart today or later.',
    );
    for (const restart of [TODAY, '2026-12-03']) {
      const plan = planRoutine(routineRegimen({ scheduleFrom: restart }), rows);
      expect(plan.scheduleFrom).toBe(restart);
      expect(plan.startDate).toBe('2026-11-01');
      expect(plan.insert.every((row) => row.date >= restart)).toBe(true);
    }
  });

  it('criterion 20: a label-only routine edit keeps every session and adds or deletes nothing', () => {
    const rows = withToday(sessionRows(DAILY, '2026-11-01', TODAY, HORIZON), {
      done: true,
    });
    const plan = planRoutine(routineRegimen(), rows);
    expect(plan).toMatchObject({ keep: rows, delete: [], insert: [] });
  });

  it('returns the normalized rule: a weekly rule with no weekdays gets the anchor weekday', () => {
    const weekly: RepeatRule = { frequency: 'weekly', interval: 1 };
    const plan = planRoutine(routineRegimen({ rule: weekly }), []);
    // 1 November 2026 is a Sunday: bit 0.
    expect(plan.rule).toEqual({
      frequency: 'weekly',
      interval: 1,
      weekdays: 1,
      endsOn: null,
      occurrenceCount: null,
    });
  });

  it('refuses a yearly rule, a rule with an end, or no rule with the care routine message', () => {
    const message =
      'A care routine repeats daily, weekly or monthly and has no end.';
    const bad: unknown[] = [
      { frequency: 'yearly', interval: 1 },
      { frequency: 'daily', interval: 1, endsOn: '2026-12-31' },
      { frequency: 'daily', interval: 1, occurrenceCount: 5 },
      null,
      undefined,
    ];
    for (const rule of bad) {
      expectRefused(
        () => planRoutine(routineRegimen({ rule: rule as RepeatRule }), []),
        message,
      );
    }
  });

  it('refuses a duration that is not a whole number of minutes, at least 1', () => {
    const message =
      'The duration must be a whole number of minutes, at least 1.';
    for (const durationMinutes of [0, -5, 1.5, '30']) {
      expectRefused(
        () =>
          planRoutine(
            routineRegimen({ durationMinutes: durationMinutes as number }),
            [],
          ),
        message,
      );
    }
    for (const durationMinutes of [null, undefined, 1]) {
      expect(() =>
        planRoutine(routineRegimen({ durationMinutes }), []),
      ).not.toThrow();
    }
  });

  it('refuses an untrimmed time in the regimen or a row', () => {
    const message = 'A time must be HH:MM.';
    expectRefused(
      () => planRoutine(routineRegimen({ timeOfDay: '09:00:00' }), []),
      message,
    );
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, TODAY, '09:00:00');
    expectRefused(() => planRoutine(routineRegimen(), rows), message);
  });

  it('refuses two sessions on the same day', () => {
    const rows = sessionRows(DAILY, '2026-11-01', TODAY, TODAY);
    const twin = { ...rows[0]!, id: 'other', timeOfDay: '18:00' };
    expectRefused(
      () => planRoutine(routineRegimen(), [...rows, twin]),
      'Two rows share the same slot.',
    );
  });

  it('caps the plan at a stored end date', () => {
    const stored: StoredSchedule = { ...ROUTINE_STORED, endDate: '2026-12-05' };
    const plan = planRoutine(
      routineRegimen({ timeOfDay: '18:00' }),
      [],
      stored,
    );
    expect(plan.insert.map((row) => row.date)).toEqual(
      datesFrom(TODAY, '2026-12-05'),
    );
    expect(plan.nextOccurrence).toBe(TOMORROW);
    const ended = planRoutine(routineRegimen(), [], {
      ...ROUTINE_STORED,
      endDate: TODAY,
    });
    expect(ended.nextOccurrence).toBeNull();
  });
});

// ---------- appointments ----------

const FRIDAYS: RepeatRule = {
  frequency: 'weekly',
  interval: 1,
  weekdays: 1 << 5,
};
const THURSDAYS: RepeatRule = {
  frequency: 'weekly',
  interval: 1,
  weekdays: 1 << 4,
};
// The series started on Friday 6 November; the stored anchor is kept (no restart).
const SERIES_STORED: StoredSchedule = {
  startDate: '2026-11-06',
  scheduleFrom: '2026-11-06',
  generatedThrough: HORIZON,
};

function seriesRegimen(
  extra: Partial<AppointmentRegimen> = {},
): AppointmentRegimen {
  return {
    scheduleFrom: '2026-11-06',
    rule: FRIDAYS,
    timeOfDay: '14:00',
    providerName: 'Dr Lee',
    location: 'Clinic',
    modality: 'in_person',
    ...extra,
  };
}

function visitRows(
  rule: RepeatRule | null,
  anchor: string,
  from: string,
  to: string,
): ExistingVisit[] {
  return occurrencesInRange(rule, anchor, from, to).map((date) => ({
    id: `visit-${date}`,
    date,
    timeOfDay: '14:00',
    providerName: 'Dr Lee',
    location: 'Clinic',
    modality: 'in_person',
    outcome: null,
    visitSummary: null,
    prepNotes: null,
  }));
}

function withNotes(
  rows: ExistingVisit[],
  notes: Record<string, string>,
): ExistingVisit[] {
  return rows.map((row) =>
    notes[row.date] ? { ...row, prepNotes: notes[row.date] } : row,
  );
}

function planSeries(
  regimen: AppointmentRegimen,
  rows: ExistingVisit[],
  stored: StoredSchedule | null = SERIES_STORED,
) {
  return planAppointmentEdit({ today: TODAY, stored, regimen, rows });
}

const FRIDAY_ROWS = visitRows(FRIDAYS, '2026-11-06', TODAY, HORIZON);

describe('planAppointmentEdit', () => {
  it('criterion 1 (visits): a past visit is never touched', () => {
    const past = visitRows(FRIDAYS, '2026-11-06', '2026-11-27', '2026-11-27');
    const plan = planSeries(seriesRegimen({ timeOfDay: '15:00' }), [
      ...past,
      ...FRIDAY_ROWS,
    ]);
    expect(
      [...plan.keep, ...plan.delete].every((row) => row.date >= TODAY),
    ).toBe(true);
    expect(plan.insert.every((row) => row.date >= TODAY)).toBe(true);
  });

  it('criterion 11: a time change carries the prep note to the new visit on the same date', () => {
    const rows = withNotes(FRIDAY_ROWS, { '2026-12-04': 'Bring band' });
    const plan = planSeries(seriesRegimen({ timeOfDay: '15:00' }), rows);

    expect(plan.insert).toContainEqual({
      date: '2026-12-04',
      timeOfDay: '15:00',
      providerName: 'Dr Lee',
      location: 'Clinic',
      modality: 'in_person',
      prepNotes: 'Bring band',
    });
    expect(plan.insert.filter((row) => row.prepNotes !== null)).toHaveLength(1);
    expect(plan.prepNotesMoves).toEqual([]);
    expect(plan.prepNotesUpdates).toEqual([]);
    expect(plan.scheduleFrom).toBe('2026-11-06');
  });

  it('criterion 12: moved from Fridays to Thursdays, the 4 December note moves to 3 December and is listed', () => {
    const rows = withNotes(FRIDAY_ROWS, { '2026-12-04': 'Bring band' });
    const plan = planSeries(seriesRegimen({ rule: THURSDAYS }), rows);

    expect(plan.delete).toEqual(rows);
    expect(plan.insert[0]).toMatchObject({
      date: '2026-12-03',
      prepNotes: 'Bring band',
    });
    expect(plan.prepNotesMoves).toEqual([
      { fromDate: '2026-12-04', toDate: '2026-12-03', notes: 'Bring band' },
    ]);
  });

  it('criterion 13: notes "A" and "B" both move to the first new visit, joined oldest first', () => {
    const rows = withNotes(FRIDAY_ROWS, {
      '2026-12-04': 'A',
      '2026-12-11': 'B',
    });
    const plan = planSeries(seriesRegimen({ rule: THURSDAYS }), rows);

    expect(plan.insert[0]).toMatchObject({
      date: '2026-12-03',
      prepNotes: 'A\n\nB',
    });
    expect(plan.insert.filter((row) => row.prepNotes !== null)).toHaveLength(1);
    expect(plan.prepNotesMoves).toEqual([
      { fromDate: '2026-12-04', toDate: '2026-12-03', notes: 'A' },
      { fromDate: '2026-12-11', toDate: '2026-12-03', notes: 'B' },
    ]);
  });

  it('criterion 14: ending the series on 28 November deletes the 4 December visit and lists its note as deleted', () => {
    const rows = withNotes(
      visitRows(FRIDAYS, '2026-11-06', TODAY, '2026-12-04'),
      {
        '2026-12-04': 'A',
      },
    );
    const plan = planSeries(
      seriesRegimen({ rule: { ...FRIDAYS, endsOn: '2026-11-28' } }),
      rows,
      {
        ...SERIES_STORED,
        generatedThrough: '2026-12-04',
      },
    );

    expect(plan.delete).toEqual(rows);
    expect(plan.insert).toEqual([]);
    expect(plan.prepNotesMoves).toEqual([
      { fromDate: '2026-12-04', toDate: null, notes: 'A' },
    ]);
    expect(plan.nextOccurrence).toBeNull();
    expect(plan.rule).toMatchObject({ endsOn: '2026-11-28' });
  });

  it('criterion 20: a label-only appointment edit keeps every visit and changes nothing', () => {
    const rows = withNotes(FRIDAY_ROWS, { '2026-12-04': 'Bring band' });
    const plan = planSeries(seriesRegimen(), rows);
    expect(plan).toMatchObject({
      keep: rows,
      delete: [],
      insert: [],
      prepNotesUpdates: [],
      prepNotesMoves: [],
    });
  });

  it('moves notes to a kept visit when the series is only shortened, joined with its own notes', () => {
    const until31: RepeatRule = { ...FRIDAYS, endsOn: '2026-12-31' };
    const rows = withNotes(visitRows(until31, '2026-11-06', TODAY, HORIZON), {
      '2026-12-04': 'Own',
      '2026-12-18': 'Ask about MRI',
    });
    const plan = planSeries(
      seriesRegimen({ rule: { ...FRIDAYS, endsOn: '2026-12-11' } }),
      rows,
    );

    expect(plan.keep.map((row) => row.date)).toEqual([
      '2026-12-04',
      '2026-12-11',
    ]);
    expect(plan.delete.map((row) => row.date)).toEqual([
      '2026-12-18',
      '2026-12-25',
    ]);
    expect(plan.insert).toEqual([]);
    expect(plan.prepNotesUpdates).toEqual([
      { id: 'visit-2026-12-04', prepNotes: 'Own\n\nAsk about MRI' },
    ]);
    expect(plan.prepNotesMoves).toEqual([
      { fromDate: '2026-12-18', toDate: '2026-12-04', notes: 'Ask about MRI' },
    ]);
  });

  it('skips a logged visit when choosing where moved notes go', () => {
    const rows = withNotes(visitRows(FRIDAYS, '2026-11-06', TODAY, HORIZON), {
      '2026-12-11': 'B',
    }).map((row) =>
      row.date === '2026-12-04' ? { ...row, visitSummary: 'Early notes' } : row,
    );
    const plan = planSeries(
      seriesRegimen({ rule: { ...FRIDAYS, endsOn: '2026-12-04' } }),
      rows,
    );
    expect(plan.keep.map((row) => row.date)).toEqual(['2026-12-04']);
    expect(plan.prepNotesMoves).toEqual([
      { fromDate: '2026-12-11', toDate: null, notes: 'B' },
    ]);
  });

  it("a yearly series whose visit today is logged plans through next year's visit", () => {
    const yearly: RepeatRule = { frequency: 'yearly', interval: 1 };
    const stored: StoredSchedule = {
      startDate: '2025-11-29',
      scheduleFrom: '2025-11-29',
      generatedThrough: TODAY,
    };
    const rows = visitRows(yearly, '2025-11-29', TODAY, TODAY).map((row) => ({
      ...row,
      outcome: 'attended' as const,
    }));
    const plan = planSeries(
      seriesRegimen({
        scheduleFrom: '2025-11-29',
        rule: yearly,
        timeOfDay: '10:00',
      }),
      rows,
      stored,
    );
    expect(plan.keep).toEqual(rows);
    expect(plan.nextOccurrence).toBe('2027-11-29');
    expect(plan.generatedThrough).toBe('2027-11-29');
    expect(plan.insert.map((row) => row.date)).toEqual(['2027-11-29']);
  });

  it('a one-off has a null rule; moving one without history into the past backfills one visit', () => {
    const stored: StoredSchedule = {
      startDate: '2026-12-02',
      scheduleFrom: '2026-12-02',
      generatedThrough: HORIZON,
    };
    const rows = visitRows(null, '2026-12-02', TODAY, HORIZON);
    const plan = planSeries(
      seriesRegimen({ scheduleFrom: '2026-11-28', rule: null }),
      rows,
      stored,
    );
    expect(plan.rule).toBeNull();
    expect(plan.startDate).toBe('2026-11-28');
    expect(plan.delete).toEqual(rows);
    expect(plan.insert.map((row) => row.date)).toEqual(['2026-11-28']);
    expect(plan.nextOccurrence).toBeNull();
  });

  it('refuses a visit with an outcome outside the three values', () => {
    const rows = FRIDAY_ROWS.map((row) => ({
      ...row,
      outcome: 'done' as never,
    }));
    expectRefused(
      () => planSeries(seriesRegimen(), rows),
      'The visit outcome must be attended, cancelled or missed.',
    );
  });
});

// ---------- start date and anchor (A) ----------

describe('start date and anchor', () => {
  it('without history startDate is scheduleFrom, even when that day is not an occurrence; restart and kept anchor keep startDate <= scheduleFrom', () => {
    const saturday = '2026-12-05';
    const fridays: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 5,
    };

    const routine = planRoutine(
      routineRegimen({ scheduleFrom: saturday, rule: fridays }),
      [],
      null,
    );
    const series = planSeries(
      seriesRegimen({ scheduleFrom: saturday }),
      [],
      null,
    );
    for (const plan of [routine, series]) {
      expect(plan.startDate).toBe(saturday);
      expect(plan.scheduleFrom).toBe(saturday);
      expect(plan.insert[0]?.date).toBe('2026-12-11');
    }

    const restart = planSeries(
      seriesRegimen({ scheduleFrom: '2026-12-03', rule: THURSDAYS }),
      FRIDAY_ROWS,
    );
    expect(restart.startDate).toBe('2026-11-06');
    expect(restart.scheduleFrom).toBe('2026-12-03');

    const kept = planSeries(seriesRegimen({ timeOfDay: '15:00' }), FRIDAY_ROWS);
    expect(kept.startDate).toBe('2026-11-06');
    expect(kept.scheduleFrom).toBe('2026-11-06');

    for (const plan of [routine, series, restart, kept]) {
      expect(plan.startDate <= plan.scheduleFrom).toBe(true);
    }
  });
});

// ---------- a logged row today stops the start moving past today (B) ----------

describe('a logged row today', () => {
  const message =
    'Today is already logged, so the start cannot move past today.';

  it('stops a medication with no history moving its start past today', () => {
    const stored: StoredMedication = {
      startDate: TODAY,
      generatedThrough: HORIZON,
    };
    const unlogged = doseRows(TODAY, HORIZON, ['08:00']);
    const logged = tick(unlogged, TODAY, ['08:00']);

    expectRefused(
      () => planMed(medRegimen({ startDate: TOMORROW }), logged, stored),
      message,
    );
    expect(() =>
      planMed(medRegimen({ startDate: TOMORROW }), unlogged, stored),
    ).not.toThrow();
    for (const startDate of [TODAY, '2026-11-20']) {
      const plan = planMed(medRegimen({ startDate }), logged, stored);
      expect(plan.keep).toContainEqual(logged[0]);
    }
  });

  it('stops a care routine with no history moving its start past today', () => {
    const stored: StoredSchedule = {
      startDate: TODAY,
      scheduleFrom: TODAY,
      generatedThrough: HORIZON,
    };
    const unlogged = sessionRows(DAILY, TODAY, TODAY, HORIZON);
    const logged = withToday(unlogged, { done: true });

    expectRefused(
      () =>
        planRoutine(routineRegimen({ scheduleFrom: TOMORROW }), logged, stored),
      message,
    );
    expect(() =>
      planRoutine(routineRegimen({ scheduleFrom: TOMORROW }), unlogged, stored),
    ).not.toThrow();
    for (const scheduleFrom of [TODAY, '2026-11-20']) {
      const plan = planRoutine(
        routineRegimen({ scheduleFrom }),
        logged,
        stored,
      );
      expect(plan.keep).toContainEqual(logged[0]);
    }
  });

  it('stops a one-off visit with no history moving past today once it is attended', () => {
    const stored: StoredSchedule = {
      startDate: TODAY,
      scheduleFrom: TODAY,
      generatedThrough: HORIZON,
    };
    const unlogged = visitRows(null, TODAY, TODAY, TODAY);
    const logged = withToday(unlogged, { outcome: 'attended' });

    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ scheduleFrom: TOMORROW, rule: null }),
          logged,
          stored,
        ),
      message,
    );
    expect(() =>
      planSeries(
        seriesRegimen({ scheduleFrom: TOMORROW, rule: null }),
        unlogged,
        stored,
      ),
    ).not.toThrow();
    const earlier = planSeries(
      seriesRegimen({ scheduleFrom: '2026-11-20', rule: null }),
      logged,
      stored,
    );
    expect(earlier.keep).toEqual(logged);
  });
});

// ---------- inputs ----------

describe('input checks', () => {
  it('refuses missing or non-list rows, a missing regimen and an undefined stored, never with a TypeError', () => {
    const med = (
      args: Partial<
        PlanEditArgs<StoredMedication, MedicationRegimen, ExistingDose>
      >,
    ) =>
      planMedicationEdit({
        today: TODAY,
        stored: MED_STORED,
        regimen: medRegimen(),
        rows: [],
        ...args,
      });

    expectRefused(() => med({ rows: undefined }), 'rows must be a list.');
    expectRefused(
      () => med({ rows: {} as unknown as ExistingDose[] }),
      'rows must be a list.',
    );
    expectRefused(
      () => med({ rows: [null as unknown as ExistingDose] }),
      'rows must be a list.',
    );
    expectRefused(() => med({ regimen: undefined }), 'regimen is missing.');
    expectRefused(
      () => med({ stored: undefined }),
      'stored must be the stored template or null.',
    );
    expectRefused(
      () => planRoutine(undefined as unknown as CareRoutineRegimen, []),
      'regimen is missing.',
    );
    expectRefused(
      () =>
        planCareRoutineEdit({
          today: TODAY,
          stored: undefined as unknown as null,
          regimen: routineRegimen(),
          rows: [],
        }),
      'stored must be the stored template or null.',
    );
    expectRefused(
      () => planSeries(seriesRegimen(), 'rows' as unknown as ExistingVisit[]),
      'rows must be a list.',
    );
  });

  it('refuses a today, start or row date that is not a real date', () => {
    expectRefused(
      () =>
        planMedicationEdit({
          today: '2026-11-31',
          stored: null,
          regimen: medRegimen(),
          rows: [],
        }),
      'today is not a valid date.',
    );
    expectRefused(
      () => planMed(medRegimen({ startDate: '29/11/2026' }), []),
      'startDate is not a valid date.',
    );
    const rows = doseRows(TODAY, TODAY, ['08:00']).map((row) => ({
      ...row,
      date: '2026-13-01',
    }));
    expectRefused(
      () => planMed(medRegimen(), rows),
      'date is not a valid date.',
    );
  });

  it('refuses a missing argument object with InvalidInputError, never a TypeError', () => {
    const message = 'The plan arguments are missing.';
    const missing = undefined as never;
    expectRefused(() => planMedicationEdit(missing), message);
    expectRefused(() => planCareRoutineEdit(missing), message);
    expectRefused(() => planAppointmentEdit(missing), message);
    expectRefused(() => planMedicationEnd(missing), message);
    expectRefused(() => planCareRoutineEnd(missing), message);
    expectRefused(() => planMedicationEdit(null as never), message);
  });

  it('refuses an appointment with no rule field instead of reading it as a one-off', () => {
    const message = 'rule must be a repeat rule, or null for a one-off.';
    const noRule: Partial<AppointmentRegimen> = seriesRegimen();
    delete noRule.rule;
    expectRefused(
      () => planSeries(noRule as AppointmentRegimen, FRIDAY_ROWS),
      message,
    );
    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ rule: undefined as unknown as null }),
          FRIDAY_ROWS,
        ),
      message,
    );
    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ rule: 'weekly' as unknown as RepeatRule }),
          FRIDAY_ROWS,
        ),
      message,
    );
    // null is still a one-off.
    expect(() =>
      planSeries(seriesRegimen({ rule: null }), FRIDAY_ROWS),
    ).not.toThrow();
  });

  it('refuses a missing or blank dosage', () => {
    const message = 'dosage must not be blank.';
    expectRefused(
      () => planMed(medRegimen({ dosage: undefined as unknown as string }), []),
      message,
    );
    expectRefused(() => planMed(medRegimen({ dosage: '  ' }), []), message);
    expectRefused(
      () => planMed(medRegimen({ dosage: 10 as unknown as string }), []),
      message,
    );
  });

  it('refuses instructions that are not text or null (medication and care routine)', () => {
    const message = 'instructions must be text or null.';
    expectRefused(
      () => planMed(medRegimen({ instructions: 5 as unknown as string }), []),
      message,
    );
    expectRefused(
      () =>
        planRoutine(
          routineRegimen({ instructions: {} as unknown as string }),
          [],
        ),
      message,
    );
    expect(() => planMed(medRegimen({ instructions: null }), [])).not.toThrow();
    expect(() =>
      planMed(medRegimen({ instructions: undefined }), []),
    ).not.toThrow();
    expect(() =>
      planMed(medRegimen({ instructions: 'With food' }), []),
    ).not.toThrow();
  });

  it('refuses a providerName that is not text', () => {
    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ providerName: undefined as unknown as string }),
          FRIDAY_ROWS,
        ),
      'providerName must be text.',
    );
  });

  it('refuses a location that is not text', () => {
    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ location: null as unknown as string }),
          FRIDAY_ROWS,
        ),
      'location must be text.',
    );
  });

  it('refuses a modality other than in_person or telehealth', () => {
    const message = 'modality must be in_person or telehealth.';
    expectRefused(
      () => planSeries(seriesRegimen({ modality: 'phone' }), FRIDAY_ROWS),
      message,
    );
    expectRefused(
      () =>
        planSeries(
          seriesRegimen({ modality: undefined as unknown as string }),
          FRIDAY_ROWS,
        ),
      message,
    );
    expect(() =>
      planSeries(seriesRegimen({ modality: 'telehealth' }), FRIDAY_ROWS),
    ).not.toThrow();
  });

  it('refuses an untrimmed row time and two doses in the same slot', () => {
    const rows = doseRows(TODAY, TODAY, ['08:00']);
    expectRefused(
      () => planMed(medRegimen(), [{ ...rows[0]!, timeOfDay: '08:00:00' }]),
      'A time must be HH:MM.',
    );
    expectRefused(
      () => planMed(medRegimen(), [...rows, { ...rows[0]!, id: 'twin' }]),
      'Two rows share the same slot.',
    );
    // Two doses on one day at different times are two slots.
    expect(() =>
      planMed(medRegimen(), doseRows(TODAY, TODAY, ['08:00', '20:00'])),
    ).not.toThrow();
  });
});

// ---------- history and ending ----------

describe('hasHistory', () => {
  it('criterion 17: only a template that started before today has history', () => {
    expect(hasHistory('2026-11-28', TODAY)).toBe(true);
    expect(hasHistory(TODAY, TODAY)).toBe(false);
    expect(hasHistory('2026-12-01', TODAY)).toBe(false);
  });

  it('checks both dates', () => {
    expectRefused(
      () => hasHistory('2026-02-30', TODAY),
      'startDate is not a valid date.',
    );
    expectRefused(
      () => hasHistory('2026-11-28', ''),
      'today is not a valid date.',
    );
  });
});

describe('stopAction', () => {
  it('criterion 2: removes only when nothing has started and nothing is logged', () => {
    for (const [start, logged, expected] of [
      ['2026-11-28', false, 'end'],
      ['2026-11-28', true, 'end'],
      [TODAY, false, 'remove'],
      [TODAY, true, 'end'],
      ['2026-12-01', false, 'remove'],
      ['2026-12-01', true, 'end'],
    ] as const) {
      expect(stopAction(start, TODAY, logged)).toBe(expected);
    }
  });

  it('criterion 2: exactly one of Remove and End is allowed for every start and logged state', () => {
    for (const startDate of ['2026-11-28', TODAY, '2026-12-01']) {
      for (const logged of [false, true]) {
        const rows = logged
          ? tick(
              doseRows(startDate, HORIZON, ['08:00']),
              startDate > TODAY ? startDate : TODAY,
              ['08:00'],
            )
          : doseRows(startDate, HORIZON, ['08:00']);
        let endAllowed = true;
        try {
          planMedicationEnd({
            today: TODAY,
            stored: { startDate, generatedThrough: HORIZON },
            rows,
          });
        } catch {
          endAllowed = false;
        }
        expect(endAllowed).toBe(stopAction(startDate, TODAY, logged) === 'end');
      }
    }
  });

  it('criterion 2: a medication starting today with a dose ticked today can be ended, keeping it', () => {
    const rows = tick(doseRows(TODAY, HORIZON, ['08:00', '20:00']), TODAY, [
      '08:00',
    ]);
    const plan = planMedicationEnd({
      today: TODAY,
      stored: { startDate: TODAY, generatedThrough: HORIZON },
      rows,
    });
    expect(plan.endDate).toBe('2026-11-28');
    expect(plan.keep.map((row) => row.id)).toEqual(['dose-2026-11-29-08:00']);
    expect(plan.delete.every((row) => row.takenAt == null)).toBe(true);
  });

  it('criterion 2: with the clock set back, End ends the day before the start and keeps the logged row', () => {
    const startDate = '2026-12-05';
    const rows = tick(doseRows(startDate, HORIZON, ['08:00']), startDate, [
      '08:00',
    ]);
    const plan = planMedicationEnd({
      today: TODAY,
      stored: { startDate, generatedThrough: HORIZON },
      rows,
    });
    expect(plan.endDate).toBe('2026-12-04');
    expect(plan.keep.map((row) => row.id)).toEqual(['dose-2026-12-05-08:00']);
  });

  it('criterion 2: a care routine with a session logged today (or after a set-back) can be ended', () => {
    for (const startDate of [TODAY, '2026-12-05']) {
      const rows = sessionRows(DAILY, startDate, startDate, '2026-12-08').map(
        (row) => (row.date === startDate ? { ...row, done: true } : row),
      );
      const plan = planCareRoutineEnd({
        today: TODAY,
        stored: {
          startDate,
          scheduleFrom: startDate,
          generatedThrough: HORIZON,
        },
        rows,
      });
      expect(plan.endDate).toBe(
        startDate === TODAY ? '2026-11-28' : '2026-12-04',
      );
      expect(plan.keep).toEqual([rows[0]]);
    }
  });
});

describe('planMedicationEnd and planCareRoutineEnd', () => {
  it("criterion 16: ending keeps today's taken dose, deletes the rest from today on, and leaves earlier rows alone", () => {
    const rows = tick(
      doseRows('2026-11-28', HORIZON, ['08:00', '20:00']),
      TODAY,
      ['08:00'],
    );
    const plan = planMedicationEnd({ today: TODAY, stored: MED_STORED, rows });

    expect(plan.endDate).toBe('2026-11-28');
    expect(plan.keep.map((row) => row.id)).toEqual(['dose-2026-11-29-08:00']);
    expect(plan.delete.map((row) => row.id)).toEqual(
      rows
        .filter((row) => row.date >= TODAY && row.takenAt == null)
        .map((row) => row.id),
    );
    expect(plan.delete[0]?.id).toBe('dose-2026-11-29-20:00');
    expect(
      [...plan.keep, ...plan.delete].some((row) => row.date === '2026-11-28'),
    ).toBe(false);
  });

  it('criterion 17: a template with no history is removed, not ended', () => {
    const message = 'This has no history, so it is removed, not ended.';
    for (const startDate of [TODAY, '2026-12-01']) {
      expectRefused(
        () =>
          planMedicationEnd({
            today: TODAY,
            stored: { startDate, generatedThrough: HORIZON },
            rows: [],
          }),
        message,
      );
      expectRefused(
        () =>
          planCareRoutineEnd({
            today: TODAY,
            stored: {
              startDate,
              scheduleFrom: startDate,
              generatedThrough: HORIZON,
            },
            rows: [],
          }),
        message,
      );
    }
    expect(() =>
      planMedicationEnd({
        today: TODAY,
        stored: { startDate: '2026-11-28', generatedThrough: HORIZON },
        rows: [],
      }),
    ).not.toThrow();
  });

  it('ending an already-ended medication keeps the earlier end date', () => {
    const plan = planMedicationEnd({
      today: TODAY,
      stored: { ...MED_STORED, endDate: '2026-11-20' },
      rows: [],
    });
    expect(plan.endDate).toBe('2026-11-20');
  });

  it('ending a care routine keeps a session done today and deletes the rest', () => {
    const rows = withToday(
      sessionRows(DAILY, '2026-11-01', TODAY, '2026-12-03'),
      { done: true },
    );
    const plan = planCareRoutineEnd({
      today: TODAY,
      stored: ROUTINE_STORED,
      rows,
    });
    expect(plan.endDate).toBe('2026-11-28');
    expect(plan.keep).toEqual([rows[0]]);
    expect(plan.delete).toEqual(rows.slice(1));
  });

  it('refuses a missing stored template or rows that are not a list, never with a TypeError', () => {
    const storedMessage = 'stored must be the stored template or null.';
    for (const stored of [null, undefined]) {
      expectRefused(
        () =>
          planMedicationEnd({
            today: TODAY,
            stored: stored as unknown as StoredMedication,
            rows: [],
          }),
        storedMessage,
      );
      expectRefused(
        () =>
          planCareRoutineEnd({
            today: TODAY,
            stored: stored as unknown as StoredSchedule,
            rows: [],
          }),
        storedMessage,
      );
    }
    expectRefused(
      () =>
        planMedicationEnd({
          today: TODAY,
          stored: MED_STORED,
          rows: undefined as unknown as ExistingDose[],
        }),
      'rows must be a list.',
    );
    expectRefused(
      () =>
        planCareRoutineEnd({
          today: TODAY,
          stored: ROUTINE_STORED,
          rows: 'x' as unknown as ExistingSession[],
        }),
      'rows must be a list.',
    );
  });
});
