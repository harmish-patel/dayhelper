import { InvalidInputError } from '../date/errors';
import {
  JOURNAL_NOTE_MAX_LENGTH,
  normalizeJournalEntryInput,
  parseTopics,
} from './reflection';

describe('parseTopics', () => {
  it('trims each part and drops blank parts, in order', () => {
    expect(parseTopics('Family, nutrition , , breathing')).toEqual([
      'Family',
      'nutrition',
      'breathing',
    ]);
  });

  it('an empty line, only spaces, or only commas gives an empty list', () => {
    expect(parseTopics('')).toEqual([]);
    expect(parseTopics('   ')).toEqual([]);
    expect(parseTopics(' , , ')).toEqual([]);
  });
});

describe('normalizeJournalEntryInput', () => {
  const base = { note: 'Sat in the garden.' };

  it('topics are trimmed, blanks dropped, order kept', () => {
    expect(
      normalizeJournalEntryInput({
        ...base,
        topics: [' Family', '  ', 'nutrition '],
      }).topics,
    ).toEqual(['Family', 'nutrition']);
  });

  it('null or left-out topics become an empty list', () => {
    expect(
      normalizeJournalEntryInput({ ...base, topics: null }).topics,
    ).toEqual([]);
    expect(normalizeJournalEntryInput(base).topics).toEqual([]);
  });

  it('an empty, whitespace or missing note is refused; a real note is kept as it is', () => {
    for (const note of ['', '   ', ' \n ', null, undefined]) {
      const run = () => normalizeJournalEntryInput({ note });
      expect(run).toThrow(InvalidInputError);
      expect(run).toThrow('Write a note before saving.');
    }
    expect(normalizeJournalEntryInput({ note: ' Cramps ' }).note).toBe(
      ' Cramps ',
    );
  });

  it('refuses a non-text topic with InvalidInputError, not a TypeError', () => {
    expect(() =>
      normalizeJournalEntryInput({ ...base, topics: ['ok', null] as never }),
    ).toThrow(InvalidInputError);
  });

  it('a note of 10,000 characters is kept whole, 10,001 is refused with the limit named', () => {
    expect(JOURNAL_NOTE_MAX_LENGTH).toBe(10000);
    const atCap = 'a'.repeat(10000);
    expect(normalizeJournalEntryInput({ note: atCap }).note).toBe(atCap);
    for (const note of ['a'.repeat(10001), ' ' + atCap]) {
      expect(() => normalizeJournalEntryInput({ note })).toThrow(
        'The note is too long (up to 10,000 characters).',
      );
    }
  });
});
