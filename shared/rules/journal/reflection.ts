// The rules for a daily reflection (alsli-lite-docs#36, R37): how a topics line is split, and how a
// saved reflection is cleaned and checked. Pure and dependency-free: copied unchanged into the
// local-only app (§7.4), so it throws the shared plain InvalidInputError, never a GraphQLError.

import { InvalidInputError } from '../date/errors';

export type JournalFeeling = 'GOOD' | 'MODERATE' | 'DIFFICULT';

export interface JournalEntryInput {
  feeling: JournalFeeling;
  note?: string | null;
  energy?: number | null;
  symptoms?: readonly string[] | null;
  topics?: readonly string[] | null;
}

export interface NormalizedJournalEntry {
  feeling: JournalFeeling;
  note: string | null;
  energy: number | null;
  symptoms: string[];
  topics: string[];
}

/** The longest a reflection note may be, as sent (UTF-16 units, like the other caps; L-D12). */
export const JOURNAL_NOTE_MAX_LENGTH = 10000;

const FEELINGS: readonly string[] = ['GOOD', 'MODERATE', 'DIFFICULT'];
const MIN_ENERGY = 1;
const MAX_ENERGY = 5;

function cleanList(list: readonly string[] | null | undefined): string[] {
  return (list ?? [])
    .map((item) => {
      if (typeof item !== 'string') {
        throw new InvalidInputError('Symptoms and topics must be text.');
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
 * Cleans a reflection for storing: symptoms and topics trimmed with blanks dropped (null becomes an
 * empty list), a blank note becomes null, the feeling is kept. Throws InvalidInputError unless the
 * feeling is GOOD, MODERATE or DIFFICULT, every symptom and topic is text, the energy is null,
 * left out, or a whole number from 1 to 5, and the note is at most JOURNAL_NOTE_MAX_LENGTH
 * characters. The note is counted as sent, not trimmed; a blank note becomes null first, so a note
 * of only spaces never hits the cap.
 */
export function normalizeJournalEntryInput(
  input: JournalEntryInput,
): NormalizedJournalEntry {
  if (!FEELINGS.includes(input.feeling)) {
    throw new InvalidInputError('Feeling must be GOOD, MODERATE or DIFFICULT.');
  }
  const energy = input.energy ?? null;
  if (
    energy !== null &&
    (!Number.isInteger(energy) || energy < MIN_ENERGY || energy > MAX_ENERGY)
  ) {
    throw new InvalidInputError('Energy must be a whole number from 1 to 5.');
  }
  const note = input.note ?? null;
  if (
    note !== null &&
    note.trim() !== '' &&
    note.length > JOURNAL_NOTE_MAX_LENGTH
  ) {
    throw new InvalidInputError(
      'The note is too long (up to 10,000 characters).',
    );
  }
  return {
    feeling: input.feeling,
    note: note === null || note.trim() === '' ? null : note,
    energy,
    symptoms: cleanList(input.symptoms),
    topics: cleanList(input.topics),
  };
}
