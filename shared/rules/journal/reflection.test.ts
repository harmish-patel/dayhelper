import { InvalidInputError } from '../date/errors';
import {
  JOURNAL_NOTE_MAX_LENGTH,
  normalizeJournalEntryInput,
  parseTopics,
} from './reflection';

describe('parseTopics', () => {
  it('criterion 1: trims each part and drops blank parts, in order', () => {
    expect(parseTopics('Family, nutrition , , breathing')).toEqual([
      'Family',
      'nutrition',
      'breathing',
    ]);
  });

  it('criterion 2: an empty line, only spaces, or only commas gives an empty list', () => {
    expect(parseTopics('')).toEqual([]);
    expect(parseTopics('   ')).toEqual([]);
    expect(parseTopics(' , , ')).toEqual([]);
  });
});

describe('normalizeJournalEntryInput', () => {
  const base = { feeling: 'GOOD' } as const;

  it('criterion 3: energy 1, 3 or 5 is accepted and kept', () => {
    for (const energy of [1, 3, 5]) {
      expect(normalizeJournalEntryInput({ ...base, energy }).energy).toBe(
        energy,
      );
    }
  });

  it('criterion 4: energy 0, 6, -1 or 2.5 is refused with the shared invalid-input error', () => {
    for (const energy of [0, 6, -1, 2.5]) {
      const run = () => normalizeJournalEntryInput({ ...base, energy });
      expect(run).toThrow(InvalidInputError);
      try {
        run();
      } catch (error) {
        expect((error as InvalidInputError).code).toBe('BAD_USER_INPUT');
      }
    }
  });

  it('criterion 5: no energy (null or left out) is accepted and stays null', () => {
    expect(
      normalizeJournalEntryInput({ ...base, energy: null }).energy,
    ).toBeNull();
    expect(normalizeJournalEntryInput(base).energy).toBeNull();
  });

  it('criterion 6: symptoms and topics are trimmed, blanks dropped, order kept', () => {
    const result = normalizeJournalEntryInput({
      ...base,
      symptoms: ['  Fatigue ', '', 'Pain'],
      topics: [' Family', '  ', 'nutrition '],
    });
    expect(result.symptoms).toEqual(['Fatigue', 'Pain']);
    expect(result.topics).toEqual(['Family', 'nutrition']);
  });

  it('criterion 7: null or left-out symptoms and topics become empty lists', () => {
    expect(
      normalizeJournalEntryInput({ ...base, symptoms: null, topics: null }),
    ).toMatchObject({
      symptoms: [],
      topics: [],
    });
    expect(normalizeJournalEntryInput(base)).toMatchObject({
      symptoms: [],
      topics: [],
    });
  });

  it('criterion 8: an empty or whitespace note becomes null; a real note is kept as it is', () => {
    expect(normalizeJournalEntryInput({ ...base, note: '' }).note).toBeNull();
    expect(
      normalizeJournalEntryInput({ ...base, note: '   ' }).note,
    ).toBeNull();
    expect(normalizeJournalEntryInput({ ...base, note: null }).note).toBeNull();
    expect(
      normalizeJournalEntryInput({ ...base, note: 'Cramps after lunch' }).note,
    ).toBe('Cramps after lunch');
  });

  it('criterion 9: GOOD, MODERATE and DIFFICULT come back unchanged', () => {
    for (const feeling of ['GOOD', 'MODERATE', 'DIFFICULT'] as const) {
      expect(normalizeJournalEntryInput({ feeling }).feeling).toBe(feeling);
    }
  });

  it('refuses a feeling other than GOOD, MODERATE or DIFFICULT', () => {
    for (const feeling of ['good', 'BAD', '', null, undefined]) {
      const run = () => normalizeJournalEntryInput({ feeling } as never);
      expect(run).toThrow(InvalidInputError);
    }
    for (const feeling of ['GOOD', 'MODERATE', 'DIFFICULT'] as const) {
      expect(normalizeJournalEntryInput({ feeling }).feeling).toBe(feeling);
    }
  });

  it('refuses a non-text symptom or topic with the shared invalid-input error, not a TypeError', () => {
    expect(() =>
      normalizeJournalEntryInput({ ...base, symptoms: [1] as never }),
    ).toThrow(InvalidInputError);
    expect(() =>
      normalizeJournalEntryInput({ ...base, topics: ['ok', null] as never }),
    ).toThrow(InvalidInputError);
  });

  it('criterion 5: a note of 10,000 characters is kept whole, 10,001 is refused with the limit named', () => {
    expect(JOURNAL_NOTE_MAX_LENGTH).toBe(10000);
    const atCap = 'a'.repeat(10000);
    expect(normalizeJournalEntryInput({ ...base, note: atCap }).note).toBe(
      atCap,
    );
    const run = () =>
      normalizeJournalEntryInput({ ...base, note: 'a'.repeat(10001) });
    expect(run).toThrow(InvalidInputError);
    expect(run).toThrow('The note is too long (up to 10,000 characters).');
  });

  it('counts the note as sent: surrounding spaces count, and an all-blank note is null, not refused', () => {
    const padded = ' ' + 'a'.repeat(10000);
    expect(() => normalizeJournalEntryInput({ ...base, note: padded })).toThrow(
      InvalidInputError,
    );
    expect(
      normalizeJournalEntryInput({ ...base, note: ' '.repeat(10001) }).note,
    ).toBeNull();
  });
});
