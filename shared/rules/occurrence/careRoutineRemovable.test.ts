import { InvalidInputError } from '../date/errors';
import { assertCareRoutineRemovable } from './careRoutineRemovable';

describe('assertCareRoutineRemovable ()', () => {
  it('passes for a routine with no sessions', () => {
    expect(() => assertCareRoutineRemovable([])).not.toThrow();
  });

  it('passes when no session is logged', () => {
    expect(() =>
      assertCareRoutineRemovable([
        { done: false },
        { done: false, note: null },
        { done: false, note: '  ' },
      ]),
    ).not.toThrow();
  });

  it('refuses a done session', () => {
    expect(() =>
      assertCareRoutineRemovable([{ done: false }, { done: true }]),
    ).toThrow(InvalidInputError);
  });

  it('refuses a skipped session with a note, and SQLite 1', () => {
    expect(() =>
      assertCareRoutineRemovable([{ done: false, note: 'Too tired' }]),
    ).toThrow('A task that has been ticked off or noted cannot be removed.');
    expect(() =>
      assertCareRoutineRemovable([{ done: 1 as unknown as boolean }]),
    ).toThrow(InvalidInputError);
  });
});
