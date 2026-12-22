import { InvalidInputError } from '../date/errors';
import { normalizePrepNotes, PREP_NOTES_MAX_LENGTH } from './prepNotes';

describe('normalizePrepNotes', () => {
  it('criterion 1: trims the prep note', () => {
    expect(normalizePrepNotes('  Ask about feeding tube timing  ')).toBe(
      'Ask about feeding tube timing',
    );
  });

  it('criterion 2: null, undefined, empty or spaces-only becomes null', () => {
    expect(normalizePrepNotes(null)).toBeNull();
    expect(normalizePrepNotes(undefined)).toBeNull();
    expect(normalizePrepNotes('')).toBeNull();
    expect(normalizePrepNotes('   ')).toBeNull();
  });

  it('criterion 3: 2000 characters after trimming is accepted, 2001 is refused', () => {
    expect(PREP_NOTES_MAX_LENGTH).toBe(2000);
    const core = 'a'.repeat(2000);
    expect(normalizePrepNotes(core)).toBe(core);
    expect(normalizePrepNotes(`  ${core}  `)).toBe(core);
    const call = () => normalizePrepNotes('a'.repeat(2001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The prep notes are too long.');
  });

  it('criterion 4: a prep note that is not text is refused with InvalidInputError', () => {
    const call = () => normalizePrepNotes(42);
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The prep notes must be text.');
    expect(() => normalizePrepNotes({})).toThrow(InvalidInputError);
  });
});
