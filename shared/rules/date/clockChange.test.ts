// alsli-lite-docs#109, R1: the phone's time zone or clock changes with data in place. Shared holds
// only dates ("YYYY-MM-DD") and wall-clock times ("HH:MM") and gets the client's `today` as a string,
// so a zone move or a clock set-back reaches these rules as a different `today`. Each scenario
// asserts: what the person recorded is kept, no (date, time) slot is listed twice, nothing is lost.

import { addDays } from './calendar';
import {
  assertNotAfter,
  assertPlausibleToday,
  InvalidInputError,
} from './today';
import { assertStartDate, readLimit } from './limits';
import { DoseSlot, dosesInRange } from '../occurrence/generation';
import {
  isVisitUpcoming,
  splitVisits,
  visitNeedsOutcome,
} from '../occurrence/logged';
import {
  ExistingDose,
  hasHistory,
  planMedicationEdit,
} from '../occurrence/occurrencePlan';
import type { RepeatRule } from '../occurrence/recurrence';
import {
  planAppointmentTopUp,
  planCareRoutineTopUp,
  planDoseTopUp,
} from '../occurrence/topUp';
import { assertRemovable } from '../medication/removable';

const key = (s: DoseSlot) => `${s.date} ${s.timeOfDay}`;
const noDuplicates = (slots: DoseSlot[]) =>
  expect(new Set(slots.map(key)).size).toBe(slots.length);

const medication = (generatedThrough: string, times = ['08:00', '20:00']) => ({
  startDate: '2026-11-01',
  times,
  dosage: '10 mg',
  generatedThrough,
});

describe('criterion 1: the time zone moves between two days of logs', () => {
  // Chicago evening 2026-12-05 is already 2026-12-06 in Auckland: `today` jumps a day east.
  const stored = (through: string): DoseSlot[] =>
    dosesInRange(medication('2026-11-01'), '2026-11-01', through);

  it('east (today +1 day): tops up only the missing day, never a stored slot twice', () => {
    const existing = stored('2027-03-05');
    const plan = planDoseTopUp({
      medication: medication('2027-03-05'),
      through: '2027-03-06',
      today: '2026-12-06',
      existing,
    });
    expect(plan?.rows.map(key)).toEqual([
      '2027-03-06 08:00',
      '2027-03-06 20:00',
    ]);
    noDuplicates([...existing, ...(plan?.rows ?? [])]);
  });

  it('west (today -1 day): rows already generated past the new today are not re-planned', () => {
    // generated through today(east) + 90; the zone moves west so today is a day earlier.
    const plan = planDoseTopUp({
      medication: medication('2027-03-06'),
      through: '2027-03-05',
      today: '2026-12-05',
      existing: stored('2027-03-06'),
    });
    expect(plan).toBeNull();
  });

  it('generatedThrough never moves backwards when today moves back', () => {
    const plan = planDoseTopUp({
      medication: medication('2026-12-10'),
      through: '2026-12-12',
      today: '2026-12-05',
    });
    expect(plan?.generatedThrough).toBe('2026-12-12');
    const back = planDoseTopUp({
      medication: medication('2026-12-10'),
      through: '2026-12-08',
      today: '2026-12-05',
    });
    expect(back).toBeNull();
  });

  it('a care routine and an appointment keep the same guarantees on both sides of the jump', () => {
    const rule: RepeatRule = { frequency: 'daily', interval: 1 };
    for (const today of ['2026-12-05', '2026-12-06']) {
      const care = planCareRoutineTopUp({
        routine: {
          scheduleFrom: '2026-12-01',
          rule,
          timeOfDay: '09:00',
          durationMinutes: null,
          instructions: null,
          generatedThrough: '2026-12-06',
        },
        through: '2026-12-08',
        today,
        existing: ['2026-12-05', '2026-12-06'],
      });
      expect(care?.rows.map((r) => r.date)).toEqual([
        '2026-12-07',
        '2026-12-08',
      ]);
      const visit = planAppointmentTopUp({
        appointment: {
          scheduleFrom: '2026-12-01',
          rule,
          timeOfDay: '09:00',
          providerName: 'Dr A',
          location: 'Clinic',
          modality: 'in_person',
          generatedThrough: '2026-12-06',
        },
        through: '2026-12-08',
        today,
        existing: ['2026-12-06'],
      });
      expect(visit?.rows.map((r) => r.date)).toEqual([
        '2026-12-07',
        '2026-12-08',
      ]);
    }
  });

  it('a visit logged on 2026-12-05 stays past once today moves east or west', () => {
    const visit = { date: '2026-12-05', outcome: 'attended' as const };
    for (const today of ['2026-12-04', '2026-12-05', '2026-12-06']) {
      expect(visitNeedsOutcome(visit, today)).toBe(false);
    }
    expect(isVisitUpcoming(visit, '2026-12-05')).toBe(false);
    expect(isVisitUpcoming(visit, '2026-12-04')).toBe(true); // dated after a westward today
  });

  it('an unlogged visit moves between the lists exactly with today, none lost or doubled', () => {
    const visits = [
      { date: '2026-12-05', outcome: null },
      { date: '2026-12-06', outcome: null },
    ];
    const west = splitVisits(visits, '2026-12-05');
    const east = splitVisits(visits, '2026-12-07');
    expect(west.upcoming).toHaveLength(2);
    expect(east.past).toHaveLength(2);
    expect(east.upcoming.length + east.past.length).toBe(visits.length);
  });

  it('"applies from today" edit: a day ahead or behind keeps logged doses and does not duplicate', () => {
    const rows: ExistingDose[] = [
      {
        id: 'a',
        date: '2026-12-06',
        timeOfDay: '08:00',
        dosage: '10 mg',
        takenAt: '2026-12-06T08:05:00Z',
      },
      {
        id: 'b',
        date: '2026-12-06',
        timeOfDay: '20:00',
        dosage: '10 mg',
        takenAt: null,
      },
      {
        id: 'c',
        date: '2026-12-07',
        timeOfDay: '08:00',
        dosage: '10 mg',
        takenAt: null,
      },
      {
        id: 'd',
        date: '2026-12-07',
        timeOfDay: '20:00',
        dosage: '10 mg',
        takenAt: null,
      },
    ];
    for (const today of ['2026-12-05', '2026-12-06', '2026-12-07']) {
      const plan = planMedicationEdit({
        today,
        stored: { startDate: '2026-11-01', generatedThrough: '2027-03-07' },
        regimen: {
          startDate: '2026-11-01',
          times: ['08:00', '20:00'],
          dosage: '20 mg',
        },
        rows: rows.filter((r) => r.date >= today), // the caller loads rows from today on
      });
      if (today <= '2026-12-06') {
        expect(plan.keep.map((r) => r.id)).toContain('a'); // the ticked dose is never deleted
        expect(plan.delete.map((r) => r.id)).not.toContain('a');
      }
      noDuplicates([...plan.keep, ...plan.insert]);
    }
  });
});

describe('criterion 1: daylight saving on a dose time', () => {
  // Doses are wall-clock times, so a dose day on a clock-change date looks like any other day.
  const dstDays = [
    '2026-03-08', // US spring forward: 02:00 -> 03:00
    '2026-11-01', // US fall back: 02:00 -> 01:00
    '2026-09-27', // New Zealand spring forward
    '2027-04-04', // New Zealand fall back
    '2026-03-29', // Europe spring forward
    '2026-10-25', // Europe fall back
  ];
  const times = ['00:00', '01:30', '02:30', '23:30'];

  it.each(dstDays)(
    '%s lists each time once, in order, like any other day',
    (day) => {
      const slots = dosesInRange({ startDate: '2026-01-01', times }, day, day);
      expect(slots.map((s) => s.timeOfDay)).toEqual(times);
      expect(slots.every((s) => s.date === day)).toBe(true);
      const ordinary = dosesInRange(
        { startDate: '2026-01-01', times },
        '2026-06-15',
        '2026-06-15',
      );
      expect(slots.map((s) => s.timeOfDay)).toEqual(
        ordinary.map((s) => s.timeOfDay),
      );
    },
  );

  it.each(dstDays)(
    'a range across %s has one slot per time per day and no gap',
    (day) => {
      const from = addDays(day, -2);
      const to = addDays(day, 2);
      const slots = dosesInRange({ startDate: '2026-01-01', times }, from, to);
      expect(slots).toHaveLength(5 * times.length);
      noDuplicates(slots);
    },
  );

  it.each(dstDays)('a top-up across %s fills the day exactly once', (day) => {
    const before = addDays(day, -1);
    const existing = dosesInRange(
      { startDate: '2026-01-01', times },
      '2026-01-01',
      before,
    );
    const plan = planDoseTopUp({
      medication: { ...medication(before), startDate: '2026-01-01', times },
      through: addDays(day, 1),
      today: before,
      existing,
    });
    const all = [...existing, ...(plan?.rows ?? [])];
    noDuplicates(all);
    expect(all.filter((s) => s.date === day).map((s) => s.timeOfDay)).toEqual(
      times,
    );
  });
});

describe('criterion 1: the clock is set back a day', () => {
  it('top-up returns null when rows already cover the earlier today', () => {
    const plan = planDoseTopUp({
      medication: medication('2027-03-06'),
      through: '2026-12-05',
      today: '2026-12-05',
    });
    expect(plan).toBeNull();
  });

  it('reads and writes bounded by the earlier today still accept existing data', () => {
    expect(() => assertStartDate('2026-11-01', '2026-12-05')).not.toThrow();
    expect(readLimit('2026-12-05') < readLimit('2026-12-06')).toBe(true);
    // a ticked dose on the real today is after the set-back today: only new ticks are refused
    expect(() => assertNotAfter('2026-12-06', '2026-12-05')).toThrow(
      InvalidInputError,
    );
    expect(() => assertNotAfter('2026-12-05', '2026-12-05')).not.toThrow();
  });

  it('a set-back clock outside the plausible window is refused without touching data', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    expect(() => assertPlausibleToday('2026-12-04', now)).toThrow(
      InvalidInputError,
    );
  });

  it('forward two days then back: the same slots, nothing regenerated', () => {
    const base = dosesInRange(
      medication('2026-12-06'),
      '2026-11-01',
      '2026-12-06',
    );
    const forward = planDoseTopUp({
      medication: medication('2026-12-06'),
      through: '2026-12-08',
      today: '2026-12-08',
      existing: base,
    });
    const afterBack = planDoseTopUp({
      medication: medication(forward?.generatedThrough ?? ''),
      through: '2026-12-06',
      today: '2026-12-06',
      existing: [...base, ...(forward?.rows ?? [])],
    });
    expect(afterBack).toBeNull();
    noDuplicates([...base, ...(forward?.rows ?? [])]);
  });

  it('hasHistory follows today, and a logged dose is kept by an edit with today set back', () => {
    expect(hasHistory('2026-12-06', '2026-12-05')).toBe(false);
    const rows: ExistingDose[] = [
      {
        id: 'a',
        date: '2026-12-06',
        timeOfDay: '08:00',
        dosage: '10 mg',
        takenAt: '2026-12-06T08:00:00Z',
      },
    ];
    const plan = planMedicationEdit({
      today: '2026-12-05',
      stored: { startDate: '2026-12-06', generatedThrough: '2027-03-05' },
      regimen: { startDate: '2026-12-06', times: ['08:00'], dosage: '10 mg' },
      rows,
    });
    expect(plan.delete.map((r) => r.id)).not.toContain('a');
  });

  // The bug this story found: with the clock set back, a medication that started on the real today
  // and has a ticked dose passed "starts today or later", so removing it wiped the recorded dose.
  it('removal is refused when a dose was ticked, even if startDate is not before today', () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const ticked = [{ takenAt: '2026-12-06T08:00:00Z' }];
    expect(() =>
      assertRemovable('2026-12-06', '2026-12-05', ticked, now),
    ).toThrow(InvalidInputError);
    expect(() =>
      assertRemovable('2026-12-06', '2026-12-05', [{ takenAt: null }], now),
    ).not.toThrow();
    expect(() =>
      assertRemovable('2026-12-06', '2026-12-05', [], now),
    ).not.toThrow();
  });
});
