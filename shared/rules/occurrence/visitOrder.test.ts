import { InvalidInputError } from '../date/today';
import {
  OrderableCareRoutine,
  OrderableVisit,
  orderCareRoutines,
  orderVisits,
} from './visitOrder';

function v(title: string, date: string, timeOfDay: string): OrderableVisit {
  return { title, date, timeOfDay };
}

const titles = (list: readonly OrderableVisit[]) => list.map((x) => x.title);

describe('orderVisits', () => {
  it('criterion 1: orders by date, earliest first', () => {
    const list = [
      v('Speech', '2026-12-04', '10:30'),
      v('Neurology', '2026-12-12', '14:00'),
      v('Nutrition', '2026-11-29', '11:30'),
    ];
    expect(titles(orderVisits(list))).toEqual([
      'Nutrition',
      'Speech',
      'Neurology',
    ]);
  });

  it('criterion 2: on one date, earliest time first', () => {
    const list = [
      v('Physical Therapy', '2026-12-04', '14:00'),
      v('Speech', '2026-12-04', '10:30'),
    ];
    expect(titles(orderVisits(list))).toEqual(['Speech', 'Physical Therapy']);
  });

  it('criterion 3: on one date and time, orders title A to Z ignoring case', () => {
    const list = [
      v('b visit', '2026-12-04', '14:00'),
      v('C visit', '2026-12-04', '14:00'),
      v('A visit', '2026-12-04', '14:00'),
    ];
    expect(titles(orderVisits(list))).toEqual([
      'A visit',
      'b visit',
      'C visit',
    ]);
  });

  it('criterion 4: titles equal apart from case: uppercase first by code unit', () => {
    const list = [
      v('lab', '2026-12-04', '14:00'),
      v('Lab', '2026-12-04', '14:00'),
    ];
    expect(titles(orderVisits(list))).toEqual(['Lab', 'lab']);
    expect(titles(orderVisits([...list].reverse()))).toEqual(['Lab', 'lab']);
  });

  it('criterion 5: equal visits keep input order and the input is not changed', () => {
    const x = { ...v('Lab', '2026-12-04', '14:00'), id: 'X' };
    const y = { ...v('Lab', '2026-12-04', '14:00'), id: 'Y' };
    const input = Object.freeze([x, y]);
    const result = orderVisits(input);
    expect(result.map((r) => r.id)).toEqual(['X', 'Y']);
    expect(result[0]).toBe(x);
    expect(result).not.toBe(input);
    expect(input.map((r) => r.id)).toEqual(['X', 'Y']);
    expect(orderVisits([y, x]).map((r) => r.id)).toEqual(['Y', 'X']);
  });

  it('criterion 5: 1000 equal visits keep input order', () => {
    const list = Array.from({ length: 1000 }, (_, i) => ({
      ...v('Lab', '2026-12-04', '14:00'),
      i,
    }));
    expect(orderVisits(list).map((r) => r.i)).toEqual(list.map((r) => r.i));
  });

  it('criterion 6: newest first: latest date, then latest time', () => {
    const list = [
      v('Pulmonary', '2026-11-13', '13:30'),
      v('Lab Work', '2026-11-19', '08:30'),
      v('Check-in', '2026-11-27', '09:00'),
      v('Physical Therapy', '2026-11-27', '14:00'),
    ];
    expect(titles(orderVisits(list, 'newest_first'))).toEqual([
      'Physical Therapy',
      'Check-in',
      'Lab Work',
      'Pulmonary',
    ]);
  });

  it('criterion 6: newest first: titles stay A to Z', () => {
    const list = [
      v('b visit', '2026-11-27', '09:00'),
      v('A visit', '2026-11-27', '09:00'),
    ];
    expect(titles(orderVisits(list, 'newest_first'))).toEqual([
      'A visit',
      'b visit',
    ]);
    expect(titles(orderVisits([...list].reverse(), 'newest_first'))).toEqual([
      'A visit',
      'b visit',
    ]);
  });

  it('criterion 6: newest first: equal visits keep input order', () => {
    const x = { ...v('Lab', '2026-11-27', '09:00'), id: 'X' };
    const y = { ...v('Lab', '2026-11-27', '09:00'), id: 'Y' };
    expect(orderVisits([x, y], 'newest_first').map((r) => r.id)).toEqual([
      'X',
      'Y',
    ]);
  });

  it('gives [] for an empty list', () => {
    expect(orderVisits([])).toEqual([]);
    expect(orderVisits([], 'newest_first')).toEqual([]);
  });

  it('criterion 8: refuses a time that is not HH:MM and names it', () => {
    for (const time of ['14:00:00', '2:00 PM']) {
      const list = [v('A', '2026-12-04', '10:00'), v('B', '2026-12-04', time)];
      expect(() => orderVisits(list)).toThrow(InvalidInputError);
      expect(() => orderVisits(list)).toThrow(time);
    }
  });

  it('criterion 8: cuts a long time to 20 characters in the message', () => {
    const long = '9'.repeat(1000);
    const list = [v('A', '2026-12-04', long)];
    expect(() => orderVisits(list)).toThrow(`got "${'9'.repeat(20)}...".`);
    expect(() => orderVisits(list)).not.toThrow(long);
  });

  it('criterion 8: refuses a time that is not text with a fixed message', () => {
    for (const time of [1400, null, undefined, {}, Symbol('t')]) {
      const list = [
        {
          title: 'A',
          date: '2026-12-04',
          timeOfDay: time as unknown as string,
        },
      ];
      expect(() => orderVisits(list)).toThrow(InvalidInputError);
      expect(() => orderVisits(list)).toThrow(
        'A visit time must be text "HH:MM".',
      );
    }
  });

  it('refuses a date that is not real, a title that is not text, a bad direction', () => {
    expect(() => orderVisits([v('A', '2026-02-30', '10:00')])).toThrow(
      InvalidInputError,
    );
    expect(() => orderVisits([v('A', '2026-02-30', '10:00')])).toThrow(
      'A visit date is not a valid date.',
    );
    const noTitle = {
      title: 5 as unknown as string,
      date: '2026-12-04',
      timeOfDay: '10:00',
    };
    expect(() => orderVisits([noTitle])).toThrow('A visit title must be text.');
    expect(() => orderVisits([null as unknown as OrderableVisit])).toThrow(
      InvalidInputError,
    );
    expect(() => orderVisits([], 'sideways' as never)).toThrow(
      InvalidInputError,
    );
  });
});

describe('orderCareRoutines', () => {
  const r = (title: string, timeOfDay: string) => ({ title, timeOfDay });
  const names = (list: readonly { title: string }[]) =>
    list.map((x) => x.title);

  it('criterion 1: orders by time of day, earliest first', () => {
    const list = [
      r('Evening calf stretch', '18:00'),
      r('Physiotherapy home program', '10:30'),
      r('Diaphragmatic breathing', '09:00'),
      r('Speech and voice exercises', '14:00'),
    ];
    expect(names(orderCareRoutines(list))).toEqual([
      'Diaphragmatic breathing',
      'Physiotherapy home program',
      'Speech and voice exercises',
      'Evening calf stretch',
    ]);
  });

  it('criterion 2: at one time, orders title A to Z ignoring case', () => {
    const list = [
      r('b routine', '09:00'),
      r('C routine', '09:00'),
      r('A routine', '09:00'),
    ];
    expect(names(orderCareRoutines(list))).toEqual([
      'A routine',
      'b routine',
      'C routine',
    ]);
  });

  it('criterion 3: titles equal apart from case: uppercase first by code unit', () => {
    expect(
      names(orderCareRoutines([r('stretch', '09:00'), r('Stretch', '09:00')])),
    ).toEqual(['Stretch', 'stretch']);
  });

  it('criterion 4: equal routines keep input order and the input is not changed', () => {
    const x = { ...r('Stretch', '09:00'), id: 'X' };
    const y = { ...r('Stretch', '09:00'), id: 'Y' };
    const list = [x, y];
    const out = orderCareRoutines(list);
    expect(out.map((o) => o.id)).toEqual(['X', 'Y']);
    expect(out[0]).toBe(x);
    expect(list).toEqual([x, y]);
    expect(out).not.toBe(list);
  });

  it('criterion 5: follows the same comparator as orderVisits (time, then title, then input)', () => {
    const base = [
      { title: 'b', timeOfDay: '10:00' },
      { title: 'A', timeOfDay: '10:00' },
      { title: 'z', timeOfDay: '08:00' },
      { title: 'stretch', timeOfDay: '10:00' },
      { title: 'Stretch', timeOfDay: '10:00' },
    ];
    const viaVisits = orderVisits(
      base.map((b) => ({ ...b, date: '2026-12-04' })),
    );
    expect(orderCareRoutines(base).map((b) => b.title)).toEqual(
      viaVisits.map((b) => b.title),
    );
  });

  it('criterion 6: refuses a time that is not HH:MM and names it', () => {
    for (const time of ['09:00:00', '9:00 AM']) {
      expect(() => orderCareRoutines([r('A', time)])).toThrow(
        InvalidInputError,
      );
      expect(() => orderCareRoutines([r('A', time)])).toThrow(
        `A routine time must be HH:MM, got ${JSON.stringify(time)}.`,
      );
    }
  });

  it('criterion 6: cuts a long time to 20 characters in the message', () => {
    const long = '9'.repeat(1000);
    expect(() => orderCareRoutines([r('A', long)])).toThrow(
      `got "${'9'.repeat(20)}...".`,
    );
    expect(() => orderCareRoutines([r('A', long)])).not.toThrow(long);
  });

  it('criterion 6: refuses a time or title that is not text, and a non-object', () => {
    for (const time of [900, null, undefined, {}, Symbol('t')]) {
      const bad = { title: 'A', timeOfDay: time as unknown as string };
      expect(() => orderCareRoutines([bad])).toThrow(
        'A routine time must be text "HH:MM".',
      );
    }
    const noTitle = { title: 5 as unknown as string, timeOfDay: '10:00' };
    expect(() => orderCareRoutines([noTitle])).toThrow(
      'A routine title must be text.',
    );
    expect(() =>
      orderCareRoutines([null as unknown as OrderableCareRoutine]),
    ).toThrow('A routine must be an object.');
  });

  it('validates every routine before sorting, and an empty list gives []', () => {
    expect(() => orderCareRoutines([r('A', '09:00'), r('B', 'late')])).toThrow(
      InvalidInputError,
    );
    expect(orderCareRoutines([])).toEqual([]);
  });
});

describe('orderCareRoutines with dates', () => {
  const d = (title: string, date: string, timeOfDay: string) => ({
    title,
    date,
    timeOfDay,
  });
  const r = (title: string, timeOfDay: string) => ({ title, timeOfDay });

  it('criterion 7: orders by date, then time, then title ignoring case, then input order', () => {
    const list = [
      d('b', '2026-12-02', '08:00'),
      d('Zed', '2026-12-01', '10:00'),
      d('apple', '2026-12-01', '10:00'),
      d('Apple', '2026-12-01', '10:00'),
      d('same', '2026-12-01', '09:00'),
      d('same', '2026-12-01', '09:00'),
    ];
    const copy = [...list];
    const ordered = orderCareRoutines(list);
    expect(ordered.map((x) => `${x.date} ${x.timeOfDay} ${x.title}`)).toEqual([
      '2026-12-01 09:00 same',
      '2026-12-01 09:00 same',
      '2026-12-01 10:00 Apple',
      '2026-12-01 10:00 apple',
      '2026-12-01 10:00 Zed',
      '2026-12-02 08:00 b',
    ]);
    expect(ordered[0]).toBe(list[4]);
    expect(ordered[1]).toBe(list[5]);
    expect(list).toEqual(copy);
  });

  it('criterion 7: refuses a bad time or date, and a mix of dated and undated', () => {
    expect(() => orderCareRoutines([d('A', '2026-12-01', '9:00')])).toThrow(
      InvalidInputError,
    );
    expect(() => orderCareRoutines([d('A', '2026-11-31', '09:00')])).toThrow(
      InvalidInputError,
    );
    expect(() =>
      orderCareRoutines([
        d('A', '2026-12-01', '09:00'),
        { title: 'B', timeOfDay: '08:00' },
      ]),
    ).toThrow(InvalidInputError);
  });

  it('criterion 8: routines with no date keep the order #40 gave', () => {
    const list = [r('b', '10:00'), r('a', '10:00'), r('c', '08:00')];
    expect(orderCareRoutines(list).map((x) => x.title)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });
});
