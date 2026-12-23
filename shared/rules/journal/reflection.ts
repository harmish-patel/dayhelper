// The rules for a day's journal entry: how a topics line is split, and how a saved entry is cleaned
// and checked. Pure: it throws the plain InvalidInputError.

import { InvalidInputError } from '../date/errors';

export interface JournalEntryInput {
  note?: string | null;
  topics?: readonly string[] | null;
}

export interface NormalizedJournalEntry {
  note: string;
  topics: string[];
}

/** The longest a note may be, as sent (UTF-16 units, like the other caps). */
export const JOURNAL_NOTE_MAX_LENGTH = 10000;

function cleanList(list: readonly string[] | null | undefined): string[] {
  return (list ?? [])
    .map((item) => {
      if (typeof item !== 'string') {
        throw new InvalidInputError('Topics must be text.');
      }
      return item.trim();
    })
    .filter((item) => item !== '');
}

/** Splits the topics line on commas: each part trimmed, blank parts dropped, order kept. */
export function parseTopics(line: string): string[] {
  return cleanList(line.split(','));
}

/**
 * Cleans an entry for storing: topics trimmed with blanks dropped (null becomes an empty list).
 * Throws InvalidInputError unless there is a note that is not blank, the note is at most
 * JOURNAL_NOTE_MAX_LENGTH characters and every topic is text. The note is kept and counted as
 * sent, not trimmed.
 */
export function normalizeJournalEntryInput(
  input: JournalEntryInput,
): NormalizedJournalEntry {
  const note = input.note ?? '';
  if (note.trim() === '') {
    throw new InvalidInputError('Write a note before saving.');
  }
  if (note.length > JOURNAL_NOTE_MAX_LENGTH) {
    throw new InvalidInputError(
      'The note is too long (up to 10,000 characters).',
    );
  }
  return { note, topics: cleanList(input.topics) };
}
