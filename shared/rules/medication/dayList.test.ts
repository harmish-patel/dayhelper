import { InvalidInputError } from '../date/errors';
import { isActiveOn, medicationsOnDate, orderMedications } from './dayList';

const med = (id: string, startDate: string, createdAt: string) => ({
  id,
  startDate,
  createdAt,
  name: `med ${id}`,
});
const dose = (medicationId: string, date: string, timeOfDay: string) => ({
  medicationId,
  date,
  timeOfDay,
});

describe('medicationsOnDate', () => {
  const a = med('a', '2026-01-01', '2026-01-01T08:00:00.000Z');
  const b = med('b', '2026-02-01', '2026-02-01T08:00:00.000Z');

  it('criterion 1: lists only medications with a dose row that day, doses in time order, with the note', () => {
    const doses = [
      dose('a', '2026-03-10', '20:00'),
      dose('a', '2026-03-10', '08:00'),
      dose('a', '2026-03-11', '09:00'),
      dose('b', '2026-03-11', '09:00'),
    ];
    const notes = [
      { medicationId: 'a', date: '2026-03-10', note: 'felt dizzy' },
      { medicationId: 'a', date: '2026-03-11', note: 'other day' },
    ];
    const day = medicationsOnDate([a, b], doses, notes, '2026-03-10');
    expect(day.map((m) => m.id)).toEqual(['a']);
    expect(day[0]?.doses.map((d) => d.timeOfDay)).toEqual(['08:00', '20:00']);
    expect(day[0]?.note).toBe('felt dizzy');
    expect(day[0]?.name).toBe('med a');
  });

  it('criterion 1: a listed medication with no note that day has note null', () => {
    const day = medicationsOnDate(
      [a],
      [dose('a', '2026-03-10', '08:00')],
      [],
      '2026-03-10',
    );
    expect(day[0]?.note).toBeNull();
  });

  it('criterion 2: a medication that has not started or that ended before the date has no row, so is not listed', () => {
    const notStarted = med('n', '2026-06-01', '2026-01-01T00:00:00.000Z');
    const ended = med('e', '2026-01-01', '2026-01-01T00:00:00.000Z');
    // Rows exist only on the days each medication was active.
    const doses = [
      dose('e', '2026-02-01', '08:00'),
      dose('n', '2026-06-01', '08:00'),
    ];
    expect(
      medicationsOnDate([notStarted, ended], doses, [], '2026-03-10'),
    ).toEqual([]);
  });

  it('criterion 1: the day list is in orderMedications order, whatever order the caller passes', () => {
    const doses = [
      dose('a', '2026-03-10', '08:00'),
      dose('b', '2026-03-10', '08:00'),
    ];
    expect(
      medicationsOnDate([b, a], doses, [], '2026-03-10').map((m) => m.id),
    ).toEqual(['a', 'b']);
  });

  it('does not change its inputs', () => {
    const doses = [
      dose('a', '2026-03-10', '20:00'),
      dose('a', '2026-03-10', '08:00'),
    ];
    const copy = JSON.stringify(doses);
    medicationsOnDate([a], doses, [], '2026-03-10');
    expect(JSON.stringify(doses)).toBe(copy);
  });

  it('refuses a date that is not real', () => {
    expect(() => medicationsOnDate([a], [], [], '2026-02-30')).toThrow(
      InvalidInputError,
    );
  });
});

describe('orderMedications', () => {
  it('criterion 3: sorts by start date, then created time, then id', () => {
    const rows = [
      med('c', '2026-02-01', '2026-01-01T00:00:00.000Z'),
      med('b', '2026-01-01', '2026-01-02T00:00:00.000Z'),
      med('z', '2026-01-01', '2026-01-01T00:00:00.000Z'),
      med('a', '2026-01-01', '2026-01-01T00:00:00.000Z'),
    ];
    expect(orderMedications(rows).map((m) => m.id)).toEqual([
      'a',
      'z',
      'b',
      'c',
    ]);
  });

  it('criterion 3: the same result every time, whatever the input order', () => {
    const rows = [
      med('a', '2026-01-01', '2026-01-01T00:00:00.000Z'),
      med('b', '2026-01-01', '2026-01-01T00:00:00.000Z'),
      med('c', '2026-01-01', '2026-01-01T00:00:00.000Z'),
    ];
    const expected = ['a', 'b', 'c'];
    expect(orderMedications(rows).map((m) => m.id)).toEqual(expected);
    expect(orderMedications([...rows].reverse()).map((m) => m.id)).toEqual(
      expected,
    );
  });

  it('criterion 3: compares plain text, so uppercase sorts before lowercase', () => {
    const rows = [
      med('b', '2026-01-01', '2026-01-01T00:00:00.000Z'),
      med('B', '2026-01-01', '2026-01-01T00:00:00.000Z'),
    ];
    expect(orderMedications(rows).map((m) => m.id)).toEqual(['B', 'b']);
  });

  it('returns a new array and leaves the input unchanged', () => {
    const rows = [
      med('b', '2026-02-01', '2026-01-01T00:00:00.000Z'),
      med('a', '2026-01-01', '2026-01-01T00:00:00.000Z'),
    ];
    const out = orderMedications(rows);
    expect(out).not.toBe(rows);
    expect(rows.map((m) => m.id)).toEqual(['b', 'a']);
  });
});

describe('isActiveOn', () => {
  const today = '2026-03-10';

  it('criterion 4: an end date before today is not active', () => {
    expect(isActiveOn('2026-03-09', today)).toBe(false);
  });

  it('criterion 4: an end date of today is active', () => {
    expect(isActiveOn('2026-03-10', today)).toBe(true);
  });

  it('criterion 4: an end date after today, or none, is active', () => {
    expect(isActiveOn('2026-03-11', today)).toBe(true);
    expect(isActiveOn(null, today)).toBe(true);
  });

  it('criterion 4: a start date in the future does not hide it (the rule reads the end date only)', () => {
    // A medication starting next year with no end date: still active, still shown.
    expect(isActiveOn(null, today)).toBe(true);
    expect(isActiveOn('2027-12-31', today)).toBe(true);
  });

  it('refuses a today or an end date that is not real', () => {
    expect(() => isActiveOn(null, '2026-02-30')).toThrow(InvalidInputError);
    expect(() => isActiveOn('2026-13-01', today)).toThrow(InvalidInputError);
    expect(() => isActiveOn(undefined as unknown as null, today)).toThrow(
      InvalidInputError,
    );
  });
});
