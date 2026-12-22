import { InvalidInputError } from '../date/errors';
import { editAppointmentSchedule } from './editAppointmentSchedule';
import {
  AppointmentRegimen,
  ExistingVisit,
  StoredSchedule,
  planAppointmentEdit,
} from './occurrencePlan';
import { summarizeOccurrencePlan } from './planSummary';
import { RepeatRule, occurrencesInRange } from './recurrence';

// Friday 6 November 2026 start, ten Fridays; the next visit is 4 December, with 6 left from it
// (4, 11, 18, 25 December, 1 and 8 January). Today is Tuesday 1 December.
const FRIDAYS_10: RepeatRule = {
  frequency: 'weekly',
  interval: 1,
  weekdays: 1 << 5,
  occurrenceCount: 10,
};
const base = {
  storedScheduleFrom: '2026-11-06',
  storedRule: FRIDAYS_10,
  nextVisit: '2026-12-04',
  today: '2026-12-01',
  todayLogged: false,
  repeatChanged: false,
  shownCount: 6,
};

describe('editAppointmentSchedule', () => {
  it('criterion 1: nothing changed keeps the start and restores the total count', () => {
    expect(editAppointmentSchedule(base)).toEqual({
      scheduleFrom: '2026-11-06',
      occurrenceCount: 10,
      endsOn: null,
    });
    expect(
      editAppointmentSchedule({ ...base, pickedDate: null }).scheduleFrom,
    ).toBe('2026-11-06');
  });

  it('criterion 1: a series that has ended keeps its stored total', () => {
    const out = editAppointmentSchedule({
      ...base,
      nextVisit: null,
      shownCount: 0,
    });
    expect(out).toEqual({
      scheduleFrom: '2026-11-06',
      occurrenceCount: 10,
      endsOn: null,
    });
  });

  it('criterion 2: a changed repeat with no date starts today and keeps the shown count', () => {
    const out = editAppointmentSchedule({ ...base, repeatChanged: true });
    expect(out).toEqual({
      scheduleFrom: '2026-12-01',
      occurrenceCount: 6,
      endsOn: null,
    });
  });

  it("criterion 3: a changed repeat starts tomorrow when today's visit is logged", () => {
    const out = editAppointmentSchedule({
      ...base,
      repeatChanged: true,
      todayLogged: true,
    });
    expect(out.scheduleFrom).toBe('2026-12-02');
    expect(out.occurrenceCount).toBe(6);
  });

  it('criterion 4: a picked date is the start, repeat changed or not', () => {
    for (const repeatChanged of [false, true]) {
      const out = editAppointmentSchedule({
        ...base,
        pickedDate: '2026-12-10',
        repeatChanged,
      });
      expect(out).toEqual({
        scheduleFrom: '2026-12-10',
        occurrenceCount: 6,
        endsOn: null,
      });
    }
  });

  it("criterion 5: a one-off starts on the form's date and has no count", () => {
    const oneOff = {
      ...base,
      storedRule: null,
      nextVisit: '2026-11-06',
      shownCount: null,
    };
    expect(
      editAppointmentSchedule({ ...oneOff, pickedDate: '2026-12-15' }),
    ).toEqual({
      scheduleFrom: '2026-12-15',
      occurrenceCount: null,
      endsOn: null,
    });
    expect(editAppointmentSchedule(oneOff).scheduleFrom).toBe('2026-11-06');
  });

  it('criterion 6: a rule that does not end after a count returns no count and the date end', () => {
    const never: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 5,
    };
    expect(
      editAppointmentSchedule({
        ...base,
        storedRule: never,
        shownCount: null,
        endsOn: null,
      }),
    ).toEqual({
      scheduleFrom: '2026-11-06',
      occurrenceCount: null,
      endsOn: null,
    });
    const until = editAppointmentSchedule({
      ...base,
      storedRule: { ...never, endsOn: '2027-01-29' },
      shownCount: null,
      endsOn: '2027-01-29',
    });
    expect(until).toEqual({
      scheduleFrom: '2026-11-06',
      occurrenceCount: null,
      endsOn: '2027-01-29',
    });
    const changed = editAppointmentSchedule({
      ...base,
      repeatChanged: true,
      shownCount: null,
      endsOn: '2027-01-29',
    });
    expect(changed).toEqual({
      scheduleFrom: '2026-12-01',
      occurrenceCount: null,
      endsOn: '2027-01-29',
    });
  });

  describe('alsli-lite-docs#50: a shown count is kept for any stored end', () => {
    const never: RepeatRule = {
      frequency: 'weekly',
      interval: 1,
      weekdays: 1 << 5,
    };

    it('criterion 1: a rule that never ends gets the shown count plus what was used up', () => {
      expect(
        editAppointmentSchedule({
          ...base,
          storedRule: never,
          shownCount: 5,
          endsOn: null,
        }),
      ).toEqual({
        scheduleFrom: '2026-11-06',
        occurrenceCount: 9,
        endsOn: null,
      });
    });

    it('criterion 2: a rule that ends on a date gets the same count and the end passes through', () => {
      const out = editAppointmentSchedule({
        ...base,
        storedRule: { ...never, endsOn: '2027-01-29' },
        shownCount: 5,
        endsOn: '2027-01-29',
      });
      expect(out).toEqual({
        scheduleFrom: '2026-11-06',
        occurrenceCount: 9,
        endsOn: '2027-01-29',
      });
    });

    it('criterion 3: a rule that ends after a count is unchanged', () => {
      expect(editAppointmentSchedule(base).occurrenceCount).toBe(10);
      expect(
        editAppointmentSchedule({ ...base, nextVisit: null, shownCount: 0 }),
      ).toEqual({
        scheduleFrom: '2026-11-06',
        occurrenceCount: 10,
        endsOn: null,
      });
    });

    it('criterion 4: an ended series does not ignore the shown count', () => {
      // Ended on 20 November 2026: Fridays 6, 13 and 20 November are used up.
      const ended = editAppointmentSchedule({
        ...base,
        storedRule: { ...never, endsOn: '2026-11-20' },
        nextVisit: null,
        shownCount: 4,
        endsOn: '2026-11-20',
      });
      expect(ended.occurrenceCount).toBe(7);
      const open = editAppointmentSchedule({
        ...base,
        storedRule: never,
        nextVisit: null,
        shownCount: 4,
      });
      expect(open.occurrenceCount).toBe(4);
    });

    it('criterion 5: a shown count of null returns no count', () => {
      expect(
        editAppointmentSchedule({
          ...base,
          storedRule: never,
          shownCount: null,
        }).occurrenceCount,
      ).toBeNull();
      expect(
        editAppointmentSchedule({ ...base, shownCount: null }).occurrenceCount,
      ).toBeNull();
    });
  });

  it('criterion 7: a title-only edit planned with the result changes nothing', () => {
    const today = base.today;
    const stored: StoredSchedule = {
      startDate: '2026-11-06',
      scheduleFrom: '2026-11-06',
      generatedThrough: '2027-03-01',
    };
    const rows: ExistingVisit[] = occurrencesInRange(
      FRIDAYS_10,
      '2026-11-06',
      today,
      '2027-03-01',
    ).map((date) => ({
      id: `visit-${date}`,
      date,
      timeOfDay: '14:00',
      providerName: 'Dr Lee',
      location: 'Clinic',
      modality: 'in_person',
      prepNotes: null,
    }));
    const sent = editAppointmentSchedule(base);
    const regimen: AppointmentRegimen = {
      scheduleFrom: sent.scheduleFrom,
      rule: { ...FRIDAYS_10, occurrenceCount: sent.occurrenceCount },
      timeOfDay: '14:00',
      providerName: 'Dr Lee',
      location: 'Clinic',
      modality: 'in_person',
    };
    const plan = planAppointmentEdit({ today, stored, regimen, rows });
    expect(summarizeOccurrencePlan(plan).firstChangedDate).toBeNull();
    expect(plan.scheduleFrom).toBe('2026-11-06');
    expect(plan.rule?.occurrenceCount).toBe(10);
  });

  it('criterion 8: dates that are not real and a bad shown count are refused', () => {
    const refused = (extra: object) =>
      expect(() => editAppointmentSchedule({ ...base, ...extra })).toThrow(
        InvalidInputError,
      );
    refused({ storedScheduleFrom: '2026-02-30' });
    refused({ today: 'soon' });
    refused({ pickedDate: '2026-13-01' });
    refused({ nextVisit: '2026-12-32' });
    refused({ shownCount: -1 });
    refused({ shownCount: 1.5 });
    expect(
      editAppointmentSchedule({ ...base, pickedDate: undefined }).scheduleFrom,
    ).toBe('2026-11-06');
  });

  it('criterion 9: the input is not changed and the same input gives the same result', () => {
    const input = { ...base, storedRule: { ...FRIDAYS_10 } };
    const copy = JSON.parse(JSON.stringify(input));
    const first = editAppointmentSchedule(input);
    expect(input).toEqual(copy);
    expect(editAppointmentSchedule(input)).toEqual(first);
  });
});
