import { InvalidInputError } from '../date/errors';
import { normalizeCareRoutineInput } from './careRoutineInput';

describe('normalizeCareRoutineInput', () => {
  it('criterion 1: trims the title', () => {
    expect(
      normalizeCareRoutineInput({ title: '  Seated leg exercises  ' }).title,
    ).toBe('Seated leg exercises');
  });

  it('criterion 2: refuses an empty, spaces-only or non-text title', () => {
    for (const title of ['', '   ', 5, null, undefined]) {
      expect(() => normalizeCareRoutineInput({ title })).toThrow(
        InvalidInputError,
      );
    }
  });

  it('criterion 3: blank instructions become null, text is trimmed, non-text is refused', () => {
    for (const instructions of [null, undefined, '', '   ']) {
      expect(
        normalizeCareRoutineInput({ title: 'A', instructions }).instructions,
      ).toBeNull();
    }
    expect(normalizeCareRoutineInput({ title: 'A' }).instructions).toBeNull();
    expect(
      normalizeCareRoutineInput({
        title: 'A',
        instructions: '  Keep a chair nearby  ',
      }).instructions,
    ).toBe('Keep a chair nearby');
    expect(() =>
      normalizeCareRoutineInput({ title: 'A', instructions: 7 }),
    ).toThrow(InvalidInputError);
  });

  it('criterion 4: normalising twice gives the same result and other fields are unchanged', () => {
    const input = {
      title: ' A ',
      instructions: ' b ',
      timeOfDay: '09:00',
      startDate: '2026-12-01',
    };
    const once = normalizeCareRoutineInput(input);
    expect(normalizeCareRoutineInput(once)).toEqual(once);
    expect(once.timeOfDay).toBe('09:00');
    expect(once.startDate).toBe('2026-12-01');
    expect(input.title).toBe(' A ');
  });
});
