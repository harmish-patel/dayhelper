import { addDays } from '../date/calendar';
import { dosesInRange } from './generation';
import {
  AppointmentRegimen,
  CareRoutineRegimen,
  ExistingDose,
  ExistingSession,
  ExistingVisit,
  MedicationRegimen,
  StoredMedication,
  StoredSchedule,
  planAppointmentEdit,
  planCareRoutineEdit,
  planMedicationEdit,
} from './occurrencePlan';
import { summarizeDosePlan, summarizeOccurrencePlan } from './planSummary';
import { RepeatRule, occurrencesInRange } from './recurrence';

// Sunday 29 November 2026, as in occurrencePlan.test.ts.
const TODAY = '2026-11-29';
const TOMORROW = '2026-11-30';
const HORIZON = addDays(TODAY, 90);
const THREE_TIMES = ['08:00', '14:00', '20:00'];

const MED_STORED: StoredMedication = {
  startDate: '2026-11-01',
  generatedThrough: HORIZON,
};

function medRegimen(extra: Partial<MedicationRegimen> = {}): MedicationRegimen {
  return {
    startDate: '2026-11-01',
    times: THREE_TIMES,
    dosage: '10 mg',
    ...extra,
  };
}

function doseRows(times: string[], taken: string[] = []): ExistingDose[] {
  return dosesInRange(
    { startDate: TODAY, endDate: HORIZON, times },
    TODAY,
    HORIZON,
  ).map((slot) => ({
    id: `dose-${slot.date}-${slot.timeOfDay}`,
    ...slot,
    dosage: '10 mg',
    instructions: null,
    takenAt:
      slot.date === TODAY && taken.includes(slot.timeOfDay)
        ? `${TODAY}T08:05:00Z`
        : null,
  }));
}

function planMed(
  regimen: MedicationRegimen,
  rows: ExistingDose[],
  stored: StoredMedication | null = MED_STORED,
) {
  return planMedicationEdit({ today: TODAY, stored, regimen, rows });
}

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
    ...extra,
  };
}

function sessionRows(done = false): ExistingSession[] {
  return occurrencesInRange(DAILY, '2026-11-01', TODAY, HORIZON).map(
    (date) => ({
      id: `session-${date}`,
      date,
      timeOfDay: '09:00',
      durationMinutes: 20,
      instructions: null,
      done: done && date === TODAY,
      note: null,
    }),
  );
}

function planRoutine(
  regimen: CareRoutineRegimen,
  rows: ExistingSession[],
  stored: StoredSchedule | null = ROUTINE_STORED,
) {
  return planCareRoutineEdit({ today: TODAY, stored, regimen, rows });
}

const FRIDAYS: RepeatRule = {
  frequency: 'weekly',
  interval: 1,
  weekdays: 1 << 5,
};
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
  rule: RepeatRule,
  notes: Record<string, string> = {},
): ExistingVisit[] {
  return occurrencesInRange(rule, '2026-11-06', TODAY, HORIZON).map((date) => ({
    id: `visit-${date}`,
    date,
    timeOfDay: '14:00',
    providerName: 'Dr Lee',
    location: 'Clinic',
    modality: 'in_person',
    prepNotes: notes[date] ?? null,
  }));
}

function planSeries(
  regimen: AppointmentRegimen,
  rows: ExistingVisit[],
  stored: StoredSchedule | null = SERIES_STORED,
) {
  return planAppointmentEdit({ today: TODAY, stored, regimen, rows });
}

describe('summarizeDosePlan', () => {
  it('criterion 15: a new medication starting 24 November gives 24 November as where the past rows start', () => {
    const plan = planMed(
      medRegimen({ startDate: '2026-11-24', times: ['08:00'] }),
      [],
      null,
    );
    const summary = summarizeDosePlan(plan);
    expect(summary.backfillFrom).toBe('2026-11-24');
    expect(summary.firstChangedDate).toBe('2026-11-24');
    expect(summary.today).toEqual([
      { timeOfDay: '08:00', dosage: '10 mg', taken: false, change: 'added' },
    ]);
  });

  it('criterion 19: raised to 20 mg: changes from today, 8 AM kept-logged, 2 PM and 8 PM replaced', () => {
    const plan = planMed(
      medRegimen({ dosage: '20 mg' }),
      doseRows(THREE_TIMES, ['08:00']),
    );
    const summary = summarizeDosePlan(plan);

    expect(summary.firstChangedDate).toBe(TODAY);
    expect(summary.today).toEqual([
      {
        timeOfDay: '08:00',
        dosage: '10 mg',
        taken: true,
        change: 'kept_logged',
      },
      { timeOfDay: '14:00', dosage: '20 mg', taken: false, change: 'replaced' },
      { timeOfDay: '20:00', dosage: '20 mg', taken: false, change: 'replaced' },
    ]);
    expect(summary.nextOccurrence).toBe(TOMORROW);
    expect(summary.backfillFrom).toBeNull();
  });

  it('criterion 19: 8 AM moved to 9 AM: changes from 30 November, 8 AM kept-logged, 2 PM and 8 PM unchanged', () => {
    const plan = planMed(
      medRegimen({ times: ['09:00', '14:00', '20:00'] }),
      doseRows(THREE_TIMES, ['08:00']),
    );
    const summary = summarizeDosePlan(plan);

    expect(summary.firstChangedDate).toBe(TOMORROW);
    expect(summary.today).toEqual([
      {
        timeOfDay: '08:00',
        dosage: '10 mg',
        taken: true,
        change: 'kept_logged',
      },
      {
        timeOfDay: '14:00',
        dosage: '10 mg',
        taken: false,
        change: 'unchanged',
      },
      {
        timeOfDay: '20:00',
        dosage: '10 mg',
        taken: false,
        change: 'unchanged',
      },
    ]);
  });

  it('criterion 20: a label-only medication edit has no first changed date', () => {
    const plan = planMed(medRegimen(), doseRows(THREE_TIMES, ['08:00']));
    expect(plan.insert).toEqual([]);
    expect(plan.delete).toEqual([]);
    const summary = summarizeDosePlan(plan);
    expect(summary.firstChangedDate).toBeNull();
    expect(summary.today.map((dose) => dose.change)).toEqual([
      'kept_logged',
      'unchanged',
      'unchanged',
    ]);
  });

  it('lists a dose deleted today with nothing in its slot as removed, at its old dosage', () => {
    const plan = planMed(
      medRegimen({ times: ['20:00'], dosage: '20 mg' }),
      doseRows(THREE_TIMES, ['08:00', '14:00']),
    );
    expect(summarizeDosePlan(plan).today).toEqual([
      {
        timeOfDay: '08:00',
        dosage: '10 mg',
        taken: true,
        change: 'kept_logged',
      },
      {
        timeOfDay: '14:00',
        dosage: '10 mg',
        taken: true,
        change: 'kept_logged',
      },
      { timeOfDay: '20:00', dosage: '10 mg', taken: false, change: 'removed' },
    ]);
  });

  it('lists doses added into free slots today as added', () => {
    const plan = planMed(medRegimen(), doseRows(['08:00'], ['08:00']));
    expect(
      summarizeDosePlan(plan).today.map((dose) => [
        dose.timeOfDay,
        dose.change,
      ]),
    ).toEqual([
      ['08:00', 'kept_logged'],
      ['14:00', 'added'],
      ['20:00', 'added'],
    ]);
  });
});

describe('summarizeOccurrencePlan', () => {
  it('criterion 20: a label-only routine or appointment edit has no first changed date', () => {
    const routine = summarizeOccurrencePlan(
      planRoutine(routineRegimen(), sessionRows(true)),
    );
    expect(routine.firstChangedDate).toBeNull();
    expect(routine.today).toEqual({
      date: TODAY,
      timeOfDay: '09:00',
      logged: true,
      change: 'kept_logged',
    });
    expect(routine.prepNotesMoves).toEqual([]);

    const series = summarizeOccurrencePlan(
      planSeries(
        seriesRegimen(),
        visitRows(FRIDAYS, { '2026-12-04': 'Bring band' }),
      ),
    );
    expect(series.firstChangedDate).toBeNull();
    expect(series.today).toBeNull();
    expect(series.prepNotesMoves).toEqual([]);
  });

  it('criterion 21: the weekly Friday series gives Friday 4 December as the next occurrence', () => {
    const plan = planSeries(
      seriesRegimen({ timeOfDay: '15:00' }),
      visitRows(FRIDAYS, { '2026-12-04': 'Bring band' }),
    );
    const summary = summarizeOccurrencePlan(plan);
    expect(summary.nextOccurrence).toBe('2026-12-04');
    expect(summary.firstChangedDate).toBe('2026-12-04');
    expect(summary.today).toBeNull();
    expect(summary.prepNotesMoves).toEqual([]);
  });

  it("gives today's session as replaced, removed or added", () => {
    const replaced = summarizeOccurrencePlan(
      planRoutine(routineRegimen({ timeOfDay: '18:00' }), sessionRows()),
    );
    expect(replaced.today).toEqual({
      date: TODAY,
      timeOfDay: '18:00',
      logged: false,
      change: 'replaced',
    });
    expect(replaced.firstChangedDate).toBe(TODAY);

    const mondays: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 1,
    };
    const removed = summarizeOccurrencePlan(
      planRoutine(routineRegimen({ rule: mondays }), sessionRows()),
    );
    expect(removed.today).toEqual({
      date: TODAY,
      timeOfDay: '09:00',
      logged: false,
      change: 'removed',
    });
    expect(removed.nextOccurrence).toBe(TOMORROW);

    const added = summarizeOccurrencePlan(
      planRoutine(routineRegimen({ scheduleFrom: '2026-11-25' }), [], null),
    );
    expect(added.today).toMatchObject({ change: 'added', timeOfDay: '09:00' });
    expect(added.backfillFrom).toBe('2026-11-25');
  });

  it('passes the prep-note moves through, and counts a kept visit that receives notes as a change', () => {
    const thursdays: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 4,
    };
    const moved = summarizeOccurrencePlan(
      planSeries(
        seriesRegimen({ rule: thursdays }),
        visitRows(FRIDAYS, { '2026-12-04': 'Bring band' }),
      ),
    );
    expect(moved.prepNotesMoves).toEqual([
      { fromDate: '2026-12-04', toDate: '2026-12-03', notes: 'Bring band' },
    ]);

    // Fridays to 31 December, shortened to 11 December: 18 December's note goes to the kept 4 December.
    const until31: RepeatRule = { ...FRIDAYS, endsOn: '2026-12-31' };
    const rows = visitRows(until31, { '2026-12-18': 'Ask about MRI' });
    const shortened = planSeries(
      seriesRegimen({ rule: { ...FRIDAYS, endsOn: '2026-12-11' } }),
      rows,
    );
    expect(shortened.prepNotesUpdates).toEqual([
      { id: 'visit-2026-12-04', prepNotes: 'Ask about MRI' },
    ]);
    const summary = summarizeOccurrencePlan(shortened);
    expect(summary.firstChangedDate).toBe('2026-12-04');
    expect(summary.prepNotesMoves).toEqual([
      { fromDate: '2026-12-18', toDate: '2026-12-04', notes: 'Ask about MRI' },
    ]);
  });

  it('gives a kept visit today as kept-logged, or unchanged when nothing is logged', () => {
    const oneOff: StoredSchedule = {
      startDate: TODAY,
      scheduleFrom: TODAY,
      generatedThrough: HORIZON,
    };
    const visit: ExistingVisit = {
      id: 'visit-today',
      date: TODAY,
      timeOfDay: '14:00',
      providerName: 'Dr Lee',
      location: 'Clinic',
      modality: 'in_person',
    };
    const regimen = seriesRegimen({ scheduleFrom: TODAY, rule: null });

    const unchanged = summarizeOccurrencePlan(
      planSeries(regimen, [visit], oneOff),
    );
    expect(unchanged.today).toMatchObject({
      change: 'unchanged',
      logged: false,
    });
    expect(unchanged.nextOccurrence).toBeNull();

    const attended = summarizeOccurrencePlan(
      planSeries(
        { ...regimen, timeOfDay: '16:00' },
        [{ ...visit, outcome: 'attended' }],
        oneOff,
      ),
    );
    expect(attended.today).toEqual({
      date: TODAY,
      timeOfDay: '14:00',
      logged: true,
      change: 'kept_logged',
    });
    expect(attended.firstChangedDate).toBeNull();
  });
});
