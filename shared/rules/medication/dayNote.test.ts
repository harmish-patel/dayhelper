import { InvalidInputError } from '../date/errors';
import { normalizeMedicationNote } from './dayNote';

describe('normalizeMedicationNote', () => {
  it('trims the note', () => {
    expect(normalizeMedicationNote('  Took evening dose late  ')).toBe(
      'Took evening dose late',
    );
  });

  it('null or undefined becomes null', () => {
    expect(normalizeMedicationNote(null)).toBeNull();
    expect(normalizeMedicationNote(undefined)).toBeNull();
  });

  it('empty or whitespace-only becomes null', () => {
    expect(normalizeMedicationNote('')).toBeNull();
    expect(normalizeMedicationNote('   ')).toBeNull();
  });

  it('exactly 1000 characters is accepted and kept', () => {
    const note = 'a'.repeat(1000);
    expect(normalizeMedicationNote(note)).toBe(note);
  });

  it('1001 characters is refused with "The note is too long."', () => {
    const call = () => normalizeMedicationNote('a'.repeat(1001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The note is too long.');
  });

  it('the cap counts the trimmed text, not the outer whitespace', () => {
    const core = 'a'.repeat(1000);
    expect(normalizeMedicationNote(`  ${core}  `)).toBe(core);
  });
});
