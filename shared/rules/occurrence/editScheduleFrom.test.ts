import { InvalidInputError } from '../date/errors';
import { editScheduleFrom } from './editScheduleFrom';

const base = {
  storedScheduleFrom: '2026-11-15',
  today: '2026-12-01',
  repeatChanged: false,
};

describe('editScheduleFrom', () => {
  it('criterion 1: no pick and repeat unchanged keeps the stored anchor', () => {
    expect(editScheduleFrom(base)).toBe('2026-11-15');
    expect(editScheduleFrom({ ...base, pickedDate: null })).toBe('2026-11-15');
  });

  it('criterion 2: a picked date wins whether or not the repeat changed', () => {
    expect(editScheduleFrom({ ...base, pickedDate: '2026-12-10' })).toBe(
      '2026-12-10',
    );
    expect(
      editScheduleFrom({
        ...base,
        pickedDate: '2026-12-10',
        repeatChanged: true,
      }),
    ).toBe('2026-12-10');
  });

  it('criterion 3: no pick and a changed repeat restarts at today', () => {
    expect(editScheduleFrom({ ...base, repeatChanged: true })).toBe(
      '2026-12-01',
    );
    expect(
      editScheduleFrom({ ...base, repeatChanged: true, pickedDate: undefined }),
    ).toBe('2026-12-01');
  });

  it('criterion 4: a pick equal to today beats the stored anchor', () => {
    expect(editScheduleFrom({ ...base, pickedDate: '2026-12-01' })).toBe(
      '2026-12-01',
    );
  });

  it('criterion 5: a future stored anchor stays when nothing changes', () => {
    expect(
      editScheduleFrom({ ...base, storedScheduleFrom: '2026-12-20' }),
    ).toBe('2026-12-20');
  });

  it('criterion 6: a date that is not real is refused with InvalidInputError', () => {
    expect(() =>
      editScheduleFrom({ ...base, storedScheduleFrom: '2026-02-30' }),
    ).toThrow(InvalidInputError);
    expect(() => editScheduleFrom({ ...base, today: 'soon' })).toThrow(
      InvalidInputError,
    );
    expect(() =>
      editScheduleFrom({ ...base, pickedDate: '2026-02-30' }),
    ).toThrow(InvalidInputError);
    expect(() => editScheduleFrom({ ...base, pickedDate: 'soon' })).toThrow(
      InvalidInputError,
    );
  });

  it('criterion 7: the input is not changed and the result is stable', () => {
    const input = Object.freeze({
      ...base,
      pickedDate: '2026-12-10',
      repeatChanged: true,
    });
    const copy = { ...input };
    const first = editScheduleFrom(input);
    expect(editScheduleFrom(input)).toBe(first);
    expect(input).toEqual(copy);
  });
});
