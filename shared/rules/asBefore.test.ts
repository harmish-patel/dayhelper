// The date and repeat rules the screens rely on. The expected values were recorded from the package
// these files were copied from (version 0.32.0), so a change here is a change in behaviour.
import { dosesInRange, nextDoseDate } from './occurrence/generation';
import { editAppointmentSchedule } from './occurrence/editAppointmentSchedule';
import { editScheduleFrom } from './occurrence/editScheduleFrom';
import { planMedicationEdit } from './occurrence/occurrencePlan';
import {
  nextOnOrAfter,
  occurrencesInRange,
  type RepeatRule,
} from './occurrence/recurrence';

const every = (
  frequency: RepeatRule['frequency'],
  more: Partial<RepeatRule> = {},
): RepeatRule => ({ frequency, interval: 1, ...more });

describe('dates and repeats behave as before', () => {
  it('criterion 4: next occurrences of daily, weekly and every-second-week repeats', () => {
    expect(
      occurrencesInRange(
        every('daily'),
        '2026-12-22',
        '2026-12-01',
        '2026-12-25',
      ),
    ).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
    // Monday and Thursday (bit 0 is Sunday), from a Tuesday.
    expect(
      occurrencesInRange(
        every('weekly', { weekdays: 0b0010010 }),
        '2026-12-22',
        '2026-12-22',
        '2027-01-04',
      ),
    ).toEqual(['2026-12-24', '2026-12-28', '2026-12-31', '2027-01-04']);
    expect(
      nextOnOrAfter(
        every('weekly', { interval: 2 }),
        '2026-12-22',
        '2026-12-23',
      ),
    ).toBe('2027-01-05');
  });

  it('criterion 4: month ends and year ends skip the months without that day', () => {
    expect(
      occurrencesInRange(
        every('monthly'),
        '2026-12-31',
        '2026-12-31',
        '2027-05-31',
      ),
    ).toEqual(['2026-12-31', '2027-01-31', '2027-03-31', '2027-05-31']);
    expect(
      occurrencesInRange(
        every('daily'),
        '2026-12-30',
        '2026-12-30',
        '2027-01-02',
      ),
    ).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('criterion 4: a yearly repeat on leap day occurs only in leap years', () => {
    expect(
      occurrencesInRange(
        every('yearly'),
        '2028-02-29',
        '2028-01-01',
        '2036-12-31',
      ),
    ).toEqual(['2028-02-29', '2032-02-29', '2036-02-29']);
  });

  it('criterion 4: a daylight-saving change neither skips nor repeats a day or a time', () => {
    for (const [from, to, days] of [
      ['2026-03-07', '2026-03-09', ['2026-03-07', '2026-03-08', '2026-03-09']],
      ['2026-10-31', '2026-11-02', ['2026-10-31', '2026-11-01', '2026-11-02']],
      ['2026-09-26', '2026-09-28', ['2026-09-26', '2026-09-27', '2026-09-28']],
    ] as const) {
      expect(
        dosesInRange({ startDate: from, times: ['02:30'] }, from, to),
      ).toEqual(days.map((date) => ({ date, timeOfDay: '02:30' })));
    }
  });

  it('criterion 4: several times a day come out in time order, up to the end date', () => {
    const schedule = {
      startDate: '2026-12-22',
      endDate: '2026-12-23',
      times: ['20:00', '08:00', '14:00'],
    };
    expect(
      dosesInRange(schedule, '2026-12-20', '2026-12-31').map(
        (s) => `${s.date} ${s.timeOfDay}`,
      ),
    ).toEqual([
      '2026-12-22 08:00',
      '2026-12-22 14:00',
      '2026-12-22 20:00',
      '2026-12-23 08:00',
      '2026-12-23 14:00',
      '2026-12-23 20:00',
    ]);
    expect(nextDoseDate(schedule, '2026-12-24')).toBeNull();
  });

  it('criterion 4: editing one time of a medication keeps the taken dose and replaces the changed one', () => {
    const row = (timeOfDay: string, takenAt: string | null = null) => ({
      id: timeOfDay,
      date: '2026-12-22',
      timeOfDay,
      dosage: '10 mg',
      instructions: null,
      takenAt,
    });
    const plan = planMedicationEdit({
      today: '2026-12-22',
      stored: {
        startDate: '2026-12-22',
        endDate: null,
        dosage: '10 mg',
        instructions: null,
        generatedThrough: '2026-12-22',
      },
      regimen: {
        startDate: '2026-12-22',
        times: ['08:00', '15:00', '20:00'],
        dosage: '10 mg',
        instructions: null,
      },
      rows: [row('08:00', '2026-12-22T08:05:00Z'), row('14:00'), row('20:00')],
    });
    expect(plan.delete.map((r) => r.id)).toEqual(['14:00']);
    expect(plan.keep.map((r) => r.id).sort()).toEqual(['08:00', '20:00']);
    expect(
      plan.insert
        .filter((r) => r.date === '2026-12-22')
        .map((r) => r.timeOfDay),
    ).toEqual(['15:00']);
  });

  it('criterion 4: editing a repeating item keeps its start and count unless the repeat changed', () => {
    const stored = {
      storedScheduleFrom: '2026-12-01',
      storedRule: every('weekly', { occurrenceCount: 10 }),
      nextVisit: '2026-12-22',
      today: '2026-12-22',
      todayLogged: false,
      shownCount: 7,
    };
    // Only the time or title changed.
    expect(
      editAppointmentSchedule({ ...stored, repeatChanged: false }),
    ).toEqual({
      scheduleFrom: '2026-12-01',
      occurrenceCount: 10,
      endsOn: null,
    });
    // The repeat changed: it restarts today, or tomorrow once today's visit is logged.
    expect(
      editAppointmentSchedule({ ...stored, repeatChanged: true }).scheduleFrom,
    ).toBe('2026-12-22');
    expect(
      editAppointmentSchedule({
        ...stored,
        repeatChanged: true,
        todayLogged: true,
      }).scheduleFrom,
    ).toBe('2026-12-23');

    const task = { storedScheduleFrom: '2026-12-01', today: '2026-12-22' };
    expect(editScheduleFrom({ ...task, repeatChanged: false })).toBe(
      '2026-12-01',
    );
    expect(editScheduleFrom({ ...task, repeatChanged: true })).toBe(
      '2026-12-22',
    );
  });
});
