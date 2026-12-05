// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertNotAfter,
  assertPlausibleToday,
} from '@alsli-lite/shared/dist/date/today';
import {
  applyQuickCheckIn,
  type QuickCheckInPresetId,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';
import { normalizeJournalEntryInput } from '@alsli-lite/shared/dist/journal/reflection';

import type { OverallFeeling, SaveJournalEntryInput } from '../gql/graphql';
import { currentDate, localToday, nowIso } from './clock';
import { toLocalDataError } from './errors';
import { newId } from './ids';
import type { LocalDb } from './sqlite';

// The journal domain of the phone's database: one function per operation of the journal service
// (queries.ts, mutations.ts), with the service's rules from `@alsli-lite/shared` and the
// service's messages. Records carry the GraphQL field names and enum spellings the screens
// already use; SQLite stores the feeling in lowercase and the two lists as JSON text. `today` is
// always the phone's own date (`localToday()`, never input). Every failure leaves as a
// LocalDataError.

// The tables a write of the journal changes (store.ts re-runs the readers of these).
export const JOURNAL_TABLES = ['journal_entries'] as const;

// One day's reflection (GraphQL `JournalEntry`, apart from the patient id this app has no use for).
export type JournalEntry = {
  id: string;
  entryDate: string;
  overallFeeling: OverallFeeling;
  notes: string | null;
  energyLevel: number | null;
  symptoms: string[];
  topics: string[];
  createdAt: string;
  updatedAt: string;
};

type EntryRow = {
  id: string;
  entry_date: string;
  overall_feeling: string;
  energy_level: number | null;
  symptoms: string;
  topics: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export function toJournalEntry(row: EntryRow): JournalEntry {
  return {
    id: row.id,
    entryDate: row.entry_date,
    overallFeeling: row.overall_feeling.toUpperCase() as OverallFeeling,
    notes: row.notes,
    energyLevel: row.energy_level,
    symptoms: JSON.parse(row.symptoms) as string[],
    topics: JSON.parse(row.topics) as string[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// The entry of `date`, or null. Reads inside the caller's transaction or on the connection.
export async function readJournalEntry(
  db: LocalDb,
  date: string,
): Promise<JournalEntry | null> {
  const row = await db.get<EntryRow>(
    'SELECT * FROM journal_entries WHERE entry_date = ?',
    [date],
  );
  return row ? toJournalEntry(row) : null;
}

// The entries dated in `from`..`to`, inclusive, by date: the week strip's dots. Like the service,
// no range check and no top-up.
export async function getJournalEntriesInRange(
  db: LocalDb,
  from: string,
  to: string,
): Promise<JournalEntry[]> {
  try {
    const rows = await db.all<EntryRow>(
      `SELECT * FROM journal_entries WHERE entry_date BETWEEN ? AND ? ORDER BY entry_date ASC`,
      [from, to],
    );
    return rows.map(toJournalEntry);
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// What the shared rule returns, written whole: a new day inserts, a day that has an entry
// replaces every field (a cleared note really clears) and keeps its id and creation time, so
// there is only ever one entry per day (R-L20). Inside the caller's transaction.
async function upsertEntry(
  tx: LocalDb,
  entryDate: string,
  clean: ReturnType<typeof normalizeJournalEntryInput>,
): Promise<JournalEntry> {
  const now = nowIso();
  await tx.run(
    `INSERT INTO journal_entries
       (id, entry_date, overall_feeling, energy_level, symptoms, topics, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (entry_date) DO UPDATE SET
       overall_feeling = excluded.overall_feeling,
       energy_level = excluded.energy_level,
       symptoms = excluded.symptoms,
       topics = excluded.topics,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
    [
      newId(),
      entryDate,
      clean.feeling.toLowerCase(),
      clean.energy,
      JSON.stringify(clean.symptoms),
      JSON.stringify(clean.topics),
      clean.note,
      now,
      now,
    ],
  );
  const saved = await readJournalEntry(tx, entryDate);
  // Cannot be missing: the statement above just wrote it.
  return saved!;
}

// Saves a day's reflection ("Save entry" and "Update entry" are the same upsert), today or any
// earlier day; a day after today is refused with shared's message, and a note over 10,000
// characters with the shared rule's. The saved entry is read back in the same transaction.
export async function saveJournalEntry(
  db: LocalDb,
  input: SaveJournalEntryInput,
): Promise<JournalEntry> {
  try {
    const today = localToday();
    assertPlausibleToday(today, currentDate());
    assertNotAfter(input.entryDate, today);
    const clean = normalizeJournalEntryInput({
      feeling: input.overallFeeling,
      note: input.notes,
      energy: input.energyLevel,
      symptoms: input.symptoms,
      topics: input.topics,
    });
    return await db.transaction((tx) =>
      upsertEntry(tx, input.entryDate, clean),
    );
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The one-tap check-in: the day's entry (or none) merged with the preset by shared's rule and
// saved whole, in ONE transaction, so the read cannot go stale before the write. The connected
// app reads then saves in two calls; the saved entry is the same.
export async function quickCheckIn(
  db: LocalDb,
  date: string,
  presetId: QuickCheckInPresetId,
): Promise<JournalEntry> {
  try {
    const today = localToday();
    assertPlausibleToday(today, currentDate());
    assertNotAfter(date, today);
    return await db.transaction(async (tx) => {
      const current = await readJournalEntry(tx, date);
      const merged = applyQuickCheckIn(
        current && {
          feeling: current.overallFeeling,
          note: current.notes,
          energy: current.energyLevel,
          symptoms: current.symptoms,
          topics: current.topics,
        },
        presetId,
      );
      return upsertEntry(tx, date, normalizeJournalEntryInput(merged));
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}
