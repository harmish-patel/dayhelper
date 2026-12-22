import { InvalidInputError } from '../date/errors';
import { normalizeMedicationNote } from './dayNote';

describe('normalizeMedicationNote', () => {
  it('criterion 1: trims the note', () => {
    expect(normalizeMedicationNote('  Took evening dose late  ')).toBe(
      'Took evening dose late',
    );
  });

  it('criterion 2: null or undefined becomes null', () => {
    expect(normalizeMedicationNote(null)).toBeNull();
    expect(normalizeMedicationNote(undefined)).toBeNull();
  });

  it('criterion 3: empty or whitespace-only becomes null', () => {
    expect(normalizeMedicationNote('')).toBeNull();
    expect(normalizeMedicationNote('   ')).toBeNull();
  });

  it('criterion 4: exactly 1000 characters is accepted and kept', () => {
    const note = 'a'.repeat(1000);
    expect(normalizeMedicationNote(note)).toBe(note);
  });

  it('criterion 5: 1001 characters is refused with "The note is too long."', () => {
    const call = () => normalizeMedicationNote('a'.repeat(1001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The note is too long.');
  });

  it('criterion 6: the cap counts the trimmed text, not the outer whitespace', () => {
    const core = 'a'.repeat(1000);
    expect(normalizeMedicationNote(`  ${core}  `)).toBe(core);
  });
});
