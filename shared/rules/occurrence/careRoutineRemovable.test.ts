import { InvalidInputError } from '../date/errors';
import { assertCareRoutineRemovable } from './careRoutineRemovable';

describe('assertCareRoutineRemovable (alsli-lite-docs#109)', () => {
  it('criterion 2: passes for a routine with no sessions', () => {
    expect(() => assertCareRoutineRemovable([])).not.toThrow();
  });

  it('criterion 2: passes when no session is logged', () => {
    expect(() =>
      assertCareRoutineRemovable([
        { done: false },
        { done: false, note: null },
        { done: false, note: '  ' },
      ]),
    ).not.toThrow();
  });

  it('criterion 2: refuses a done session', () => {
    expect(() =>
      assertCareRoutineRemovable([{ done: false }, { done: true }]),
    ).toThrow(InvalidInputError);
  });

  it('criterion 2: refuses a skipped session with a note, and SQLite 1', () => {
    expect(() =>
      assertCareRoutineRemovable([{ done: false, note: 'Too tired' }]),
    ).toThrow('A care routine with a logged session cannot be removed.');
    expect(() =>
      assertCareRoutineRemovable([{ done: 1 as unknown as boolean }]),
    ).toThrow(InvalidInputError);
  });
});
