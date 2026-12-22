import { InvalidInputError } from '../date/errors';
import { normalizePrepNotes, PREP_NOTES_MAX_LENGTH } from './prepNotes';

describe('normalizePrepNotes', () => {
  it('trims the prep note', () => {
    expect(normalizePrepNotes('  Ask about flu shot timing  ')).toBe(
      'Ask about flu shot timing',
    );
  });

  it('null, undefined, empty or spaces-only becomes null', () => {
    expect(normalizePrepNotes(null)).toBeNull();
    expect(normalizePrepNotes(undefined)).toBeNull();
    expect(normalizePrepNotes('')).toBeNull();
    expect(normalizePrepNotes('   ')).toBeNull();
  });

  it('2000 characters after trimming is accepted, 2001 is refused', () => {
    expect(PREP_NOTES_MAX_LENGTH).toBe(2000);
    const core = 'a'.repeat(2000);
    expect(normalizePrepNotes(core)).toBe(core);
    expect(normalizePrepNotes(`  ${core}  `)).toBe(core);
    const call = () => normalizePrepNotes('a'.repeat(2001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The prep notes are too long.');
  });

  it('a prep note that is not text is refused with InvalidInputError', () => {
    const call = () => normalizePrepNotes(42);
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The prep notes must be text.');
    expect(() => normalizePrepNotes({})).toThrow(InvalidInputError);
  });
});
