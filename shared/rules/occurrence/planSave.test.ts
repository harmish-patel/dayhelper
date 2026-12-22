import { InvalidInputError } from '../date/today';
import { weekdaysToMask } from './recurrence';
import {
  planAppointmentEdit,
  planCareRoutineEdit,
  type ExistingSession,
  type ExistingVisit,
} from './occurrencePlan';
import { summarizeOccurrencePlan } from './planSummary';
import {
  planAppointmentSave,
  planCareRoutineSave,
  repeatRuleOf,
  routineRuleOf,
  ruleOf,
  type AppointmentSaveInput,
  type CareRoutineSaveInput,
} from './planSave';

const now = new Date('2026-12-05T12:00:00Z');
const today = '2026-12-05';

const visitInput: AppointmentSaveInput = {
  title: 'Clinic',
  notes: null,
  scheduleFrom: today,
  timeOfDay: '09:00',
  providerName: 'Dr. Lee',
  location: 'Room 4',
  modality: 'in_person',
  repeat: { frequency: 'weekly', interval: 1, weekdays: [1, 3] },
};

const routineInput: CareRoutineSaveInput = {
  title: 'Stretching',
  category: 'physio',
  scheduleFrom: today,
  timeOfDay: '08:00',
  durationMinutes: 15,
  instructions: 'Slowly',
  repeat: { frequency: 'daily', interval: 1 },
};

function visit(
  id: string,
  date: string,
  extra: Partial<ExistingVisit> = {},
): ExistingVisit {
  return {
    id,
    date,
    timeOfDay: '08:00',
    providerName: 'Dr. Lee',
    location: 'Room 4',
    modality: 'in_person',
    outcome: null,
    visitSummary: null,
    prepNotes: null,
    ...extra,
  };
}

function session(id: string, date: string, done = false): ExistingSession {
  return {
    id,
    date,
    timeOfDay: '07:00',
    durationMinutes: 15,
    instructions: 'Slowly',
    done,
  };
}

const storedTemplate = {
  startDate: '2026-11-20',
  scheduleFrom: '2026-11-20',
  generatedThrough: '2027-12-05',
};
const routineTemplate = { ...storedTemplate, endDate: null };

const visitRows = [
  visit('before', '2026-12-04'),
  visit('t', today, { prepNotes: 'Bring list' }),
  visit('a1', '2026-12-06', { prepNotes: 'Ask about dose' }),
  visit('a2', '2026-12-07'),
  visit('a3', '2026-12-08', { outcome: 'attended' }),
];
const sessionRows = [
  session('before', '2026-12-04'),
  session('t', today, true),
  session('a1', '2026-12-06'),
  session('a2', '2026-12-07'),
];

describe('repeat rule helpers', () => {
  it('criterion 1: weekdays become the stored mask and the rule is returned', () => {
    expect(
      repeatRuleOf({ frequency: 'weekly', interval: 2, weekdays: [1, 3] }),
    ).toEqual({
      frequency: 'weekly',
      interval: 2,
      weekdays: weekdaysToMask([1, 3]),
      endsOn: null,
      occurrenceCount: null,
    });
    expect(repeatRuleOf(null)).toBeNull();
    expect(repeatRuleOf(undefined)).toBeNull();
  });

  it('criterion 1: seven weekdays are accepted, eight are refused with the service message', () => {
    expect(
      repeatRuleOf({
        frequency: 'weekly',
        interval: 1,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      })?.weekdays,
    ).toBe(127);
    expect(() =>
      repeatRuleOf({
        frequency: 'weekly',
        interval: 1,
        weekdays: [0, 1, 2, 3, 4, 5, 6, 0],
      }),
    ).toThrow('A repeat rule can name at most seven weekdays.');
  });

  it('ruleOf, routineRuleOf: stored columns become the rule', () => {
    expect(
      ruleOf({
        frequency: null,
        interval: null,
        weekdays: null,
        endsOn: null,
        occurrenceCount: null,
      }),
    ).toBeNull();
    expect(
      ruleOf({
        frequency: 'weekly',
        interval: 2,
        weekdays: 10,
        endsOn: '2027-01-01',
        occurrenceCount: 3,
      }),
    ).toEqual({
      frequency: 'weekly',
      interval: 2,
      weekdays: 10,
      endsOn: '2027-01-01',
      occurrenceCount: 3,
    });
    expect(
      routineRuleOf({ frequency: 'daily', interval: 2, weekdays: null }),
    ).toEqual({
      frequency: 'daily',
      interval: 2,
      weekdays: null,
      endsOn: null,
      occurrenceCount: null,
    });
  });
});

describe('planAppointmentSave', () => {
  it('criterion 1: a weekly add stores the weekday mask in the planned rule', () => {
    const { plan } = planAppointmentSave({
      input: visitInput,
      stored: null,
      today,
      now,
    });
    expect(plan.rule).toEqual({
      frequency: 'weekly',
      interval: 1,
      weekdays: weekdaysToMask([1, 3]),
      endsOn: null,
      occurrenceCount: null,
    });
    expect(plan.insert.length).toBeGreaterThan(0);
  });

  it('criterion 1: more than seven weekdays is refused', () => {
    const repeat = {
      frequency: 'weekly' as const,
      interval: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6, 1],
    };
    expect(() =>
      planAppointmentSave({
        input: { ...visitInput, repeat },
        stored: null,
        today,
        now,
      }),
    ).toThrow('A repeat rule can name at most seven weekdays.');
  });

  it('criterion 2: a start over 365 days back is refused on an add, and a one-off is exempt', () => {
    const scheduleFrom = '2025-11-01';
    expect(() =>
      planAppointmentSave({
        input: { ...visitInput, scheduleFrom },
        stored: null,
        today,
        now,
      }),
    ).toThrow('The start date can be at most one year before today.');
    const oneOff = planAppointmentSave({
      input: { ...visitInput, scheduleFrom, repeat: null },
      stored: null,
      today,
      now,
    });
    expect(oneOff.plan.rule).toBeNull();
  });

  it('criterion 2: with history the start-date check runs on the stored start, not the form date', () => {
    // Started 2025-09-01 (over a year back), restarted from 2025-10-01. The form repeats the stored
    // restart date, which the planner accepts. A check on the form date would refuse it (it is over
    // a year back and is not the current start); a check on the stored start exempts it.
    const stored = {
      appointment: {
        startDate: '2025-09-01',
        scheduleFrom: '2025-10-01',
        generatedThrough: '2027-12-05',
      },
      rows: [],
    };
    expect(() =>
      planAppointmentSave({
        input: { ...visitInput, scheduleFrom: '2025-10-01' },
        stored,
        today,
        now,
      }),
    ).not.toThrow();
  });

  it('criterion 2: without history the start-date check runs on the form date', () => {
    // The stored start is in the future, so there is no history and the form's date is the start.
    const stored = {
      appointment: {
        startDate: '2027-01-01',
        scheduleFrom: '2027-01-01',
        generatedThrough: '2027-12-05',
      },
      rows: [],
    };
    expect(() =>
      planAppointmentSave({
        input: { ...visitInput, scheduleFrom: '2025-01-01' },
        stored,
        today,
        now,
      }),
    ).toThrow('The start date can be at most one year before today.');
  });

  // The second check on the planned start (assertStartDate(plan.startDate)) cannot fail on its own:
  // the planner's start is the stored start with history and the form's date without, which is the
  // date the first check already looked at. It stays in the function as a guard, so no test is
  // named for it.

  it('criterion 4: an edit deletes, inserts and moves prep notes as the edit planner does, for rows dated today or later', () => {
    const input = { ...visitInput, timeOfDay: '10:30' };
    const { plan } = planAppointmentSave({
      input,
      stored: { appointment: storedTemplate, rows: visitRows },
      today,
      now,
    });
    const expected = planAppointmentEdit({
      today,
      stored: storedTemplate,
      regimen: {
        scheduleFrom: input.scheduleFrom,
        rule: repeatRuleOf(input.repeat),
        timeOfDay: input.timeOfDay,
        providerName: input.providerName,
        location: input.location,
        modality: input.modality,
      },
      rows: visitRows.filter((r) => r.date >= today),
    });
    expect(plan).toEqual(expected);
    expect(plan.delete.map((r) => r.id)).not.toContain('before');
    expect(plan.delete.length).toBeGreaterThan(0);
    expect(plan.insert.length).toBeGreaterThan(0);
    expect(
      plan.prepNotesUpdates.length +
        plan.insert.filter((v) => v.prepNotes).length,
    ).toBeGreaterThan(0);
  });

  it('criterion 5: the preview summary and the plan agree on the counts', () => {
    const { plan } = planAppointmentSave({
      input: { ...visitInput, timeOfDay: '10:30' },
      stored: { appointment: storedTemplate, rows: visitRows },
      today,
      now,
    });
    const summary = summarizeOccurrencePlan(plan);
    const changed = [...plan.delete, ...plan.insert]
      .map((row) => row.date)
      .sort();
    expect(summary.firstChangedDate).toBe(changed[0] ?? null);
    expect(summary.nextOccurrence).toBe(plan.nextOccurrence);
    expect(summary.prepNotesMoves).toEqual(plan.prepNotesMoves);
  });

  it('refuses an implausible today', () => {
    expect(() =>
      planAppointmentSave({
        input: visitInput,
        stored: null,
        today: '2020-01-01',
        now,
      }),
    ).toThrow(InvalidInputError);
  });
});

describe('planCareRoutineSave', () => {
  it('criterion 3: a blank title is refused, before any date error', () => {
    for (const title of ['', '   ', '\t']) {
      expect(() =>
        planCareRoutineSave({
          input: { ...routineInput, title, scheduleFrom: '2020-01-01' },
          stored: null,
          today,
          now,
        }),
      ).toThrow('The title is required.');
    }
  });

  it('criterion 3: blank instructions become null and the title is trimmed', () => {
    const { template, plan } = planCareRoutineSave({
      input: { ...routineInput, title: ' Stretching ', instructions: '   ' },
      stored: null,
      today,
      now,
    });
    expect(template.title).toBe('Stretching');
    expect(template.instructions).toBeNull();
    expect(plan.insert.every((s) => s.instructions === null)).toBe(true);
  });

  it('criterion 3: a repeat with an end date or a count is refused', () => {
    for (const extra of [{ endsOn: '2027-01-01' }, { occurrenceCount: 4 }]) {
      expect(() =>
        planCareRoutineSave({
          input: {
            ...routineInput,
            repeat: { frequency: 'daily', interval: 1, ...extra },
          },
          stored: null,
          today,
          now,
        }),
      ).toThrow(
        'A care routine repeats daily, weekly or monthly and has no end.',
      );
    }
  });

  it('criterion 1: more than seven weekdays is refused with the service message', () => {
    expect(() =>
      planCareRoutineSave({
        input: {
          ...routineInput,
          repeat: {
            frequency: 'weekly',
            interval: 1,
            weekdays: [0, 1, 2, 3, 4, 5, 6, 1],
          },
        },
        stored: null,
        today,
        now,
      }),
    ).toThrow('A repeat rule can name at most seven weekdays.');
  });

  it('criterion 2: a start over 365 days back is refused', () => {
    expect(() =>
      planCareRoutineSave({
        input: { ...routineInput, scheduleFrom: '2025-11-01' },
        stored: null,
        today,
        now,
      }),
    ).toThrow('The start date can be at most one year before today.');
  });

  it('criterion 2: with history the check runs on the stored start; without it, on the form date', () => {
    const history = {
      routine: {
        startDate: '2025-09-01',
        scheduleFrom: '2025-10-01',
        generatedThrough: '2027-12-05',
        endDate: null,
      },
      rows: [],
    };
    expect(() =>
      planCareRoutineSave({
        input: { ...routineInput, scheduleFrom: '2025-10-01' },
        stored: history,
        today,
        now,
      }),
    ).not.toThrow();
    const future = {
      routine: {
        startDate: '2027-01-01',
        scheduleFrom: '2027-01-01',
        generatedThrough: '2027-12-05',
        endDate: null,
      },
      rows: [],
    };
    expect(() =>
      planCareRoutineSave({
        input: { ...routineInput, scheduleFrom: '2025-01-01' },
        stored: future,
        today,
        now,
      }),
    ).toThrow('The start date can be at most one year before today.');
  });

  it('refuses a routine sent without a repeat', () => {
    const input = {
      ...routineInput,
      repeat: undefined,
    } as unknown as CareRoutineSaveInput;
    expect(() =>
      planCareRoutineSave({ input, stored: null, today, now }),
    ).toThrow('A care routine needs a repeat.');
  });

  it('criterion 4: an edit plans the same rows as the edit planner, for rows dated today or later', () => {
    const input = { ...routineInput, timeOfDay: '09:30' };
    const { plan, template } = planCareRoutineSave({
      input,
      stored: { routine: routineTemplate, rows: sessionRows },
      today,
      now,
    });
    const expected = planCareRoutineEdit({
      today,
      stored: routineTemplate,
      regimen: {
        scheduleFrom: input.scheduleFrom,
        rule: repeatRuleOf(input.repeat)!,
        timeOfDay: input.timeOfDay,
        durationMinutes: input.durationMinutes,
        instructions: template.instructions,
      },
      rows: sessionRows.filter((r) => r.date >= today),
    });
    expect(plan).toEqual(expected);
    expect(plan.delete.map((r) => r.id)).not.toContain('before');
    expect(plan.delete.map((r) => r.id)).not.toContain('t');
    expect(plan.insert.length).toBeGreaterThan(0);
  });

  it('criterion 5: the preview summary and the plan agree on the counts', () => {
    const { plan } = planCareRoutineSave({
      input: { ...routineInput, timeOfDay: '09:30' },
      stored: { routine: routineTemplate, rows: sessionRows },
      today,
      now,
    });
    const summary = summarizeOccurrencePlan(plan);
    const changed = [...plan.delete, ...plan.insert]
      .map((row) => row.date)
      .sort();
    expect(summary.firstChangedDate).toBe(changed[0] ?? null);
    expect(summary.nextOccurrence).toBe(plan.nextOccurrence);
    expect(summary.prepNotesMoves).toEqual([]);
  });
});
