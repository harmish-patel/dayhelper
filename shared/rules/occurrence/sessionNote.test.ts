import { InvalidInputError } from '../date/errors';
import { normalizeSessionNote } from './sessionNote';

describe('normalizeSessionNote', () => {
  it('criterion 1: trims the note', () => {
    expect(normalizeSessionNote('  Short of breath on cycle 4  ')).toBe(
      'Short of breath on cycle 4',
    );
  });

  it('criterion 2: null, undefined, empty or spaces-only becomes null', () => {
    expect(normalizeSessionNote(null)).toBeNull();
    expect(normalizeSessionNote(undefined)).toBeNull();
    expect(normalizeSessionNote('')).toBeNull();
    expect(normalizeSessionNote('   ')).toBeNull();
  });

  it('criterion 3: 1000 characters after trimming is accepted, 1001 is refused', () => {
    const core = 'a'.repeat(1000);
    expect(normalizeSessionNote(core)).toBe(core);
    expect(normalizeSessionNote(`  ${core}  `)).toBe(core);
    const call = () => normalizeSessionNote('a'.repeat(1001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The note is too long.');
  });

  it('criterion 4: a note that is not text is refused with InvalidInputError', () => {
    expect(() => normalizeSessionNote(42)).toThrow(InvalidInputError);
    expect(() => normalizeSessionNote({})).toThrow(InvalidInputError);
  });
});
