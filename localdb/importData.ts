// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { InvalidInputError } from '../shared/rules/date/errors';
import { assertNotAfter } from '../shared/rules/date/today';
import { normalizeJournalEntryInput } from '../shared/rules/journal/reflection';
import { normalizeMedicationNote } from '../shared/rules/medication/dayNote';
import { assertMedicationLabels } from '../shared/rules/medication/planSave';
import { normalizeCareRoutineInput } from '../shared/rules/occurrence/careRoutineInput';
import {
  isSessionLogged,
  isVisitLogged,
} from '../shared/rules/occurrence/logged';
import { normalizePrepNotes } from '../shared/rules/occurrence/prepNotes';
import { normalizeRule } from '../shared/rules/occurrence/recurrence';
import { normalizeSessionNote } from '../shared/rules/occurrence/sessionNote';
import { normalizeVisitSummary } from '../shared/rules/occurrence/visitSummary';
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
} from '../shared/rules/profile/patientProfile';
import { hasMedications } from '../shared/platformFeatures';

import { EXPORT_FORMAT, EXPORT_FORMAT_VERSION } from './exportData';
import type { ExportFile } from './exportData';
import { newId } from './ids';
import { toJournalEntry } from './journal';
import { migrate, readUserVersion } from './migrate';
import { MIGRATIONS, type Migration } from './migrations';
import { getPatient } from './profile';
import { DATABASE_FILE, type DatabaseFiles, type LocalDb } from './sqlite';

// Import. Four steps, and nothing live is touched
// until the last: parse the file, build a separate temporary database from it, validate it, and
// (after the person confirms) swap the files, keeping the old one until the new one has opened.

// What the phone's files give the import (expoFiles.ts on the phone, testing/nodeFiles.ts in Jest).
export interface ImportFiles {
  // Opens the system file picker (any file type); the picked file's URI, or null when closed.
  pick(): Promise<string | null>;
  // The text of the picked file. With `maxBytes`, a file over it is never built into a string
  // (it is counted as it streams in) and the answer is null: for a size that could not be told.
  readText(uri: string, maxBytes?: number): Promise<string | null>;
  // The picked file's size in bytes, read without reading the file; null when the platform cannot
  // tell (never 0 for a file it could not measure).
  size(uri: string): Promise<number | null>;
  // Writes `profile/<fileName>` from base64.
  writePhoto(fileName: string, base64: string): Promise<void>;
  // Deletes `profile/<fileName>`; a missing file is not an error.
  removePhoto(fileName: string): Promise<void>;
}

export type ImportDatabases = Pick<
  DatabaseFiles,
  | 'openDatabase'
  | 'renameDatabase'
  | 'deleteDatabase'
  | 'databaseExists'
  | 'listDatabases'
>;

export interface ImportCounts {
  profiles: number;
  medications: number;
  // Times ticked off (dose rows with a `taken_at`), not every dose row.
  doses: number;
  appointments: number;
  careRoutines: number;
  // Tasks ticked off (`done`).
  sessions: number;
  reflections: number;
  hasPhoto: boolean;
  // Set when the file holds medication records and this platform leaves them out.
  medicationsLeftOut?: true;
}

export type ImportRefusal =
  // Not JSON, wrong `format`, wrong shape, cut in half, incomplete.
  | { kind: 'not-an-export' }
  // `formatVersion` or `schemaVersion` above what this app knows.
  | { kind: 'newer'; what: 'format' | 'schema' }
  // A row that breaks a rule: its table, its 1-based row, and (for a rule of shared) why.
  | { kind: 'bad-row'; table: string; row: number; reason?: string }
  // Over a limit: the file, the photo inside it, or JSON nested deeper than any export is.
  | { kind: 'too-large'; what: 'file' | 'photo' | 'nesting' };

export interface PreparedImportFile {
  counts: ImportCounts;
  // The temporary database (a file beside the live one) holding the data, already at the latest
  // version and valid.
  tempDbName: string;
  // The photo to write under its own new name before the swap; null for no photo.
  photo: { fileName: string; base64: string } | null;
}

export type PreparedImport =
  ({ ok: true } & PreparedImportFile) | { ok: false; refusal: ImportRefusal };

// Every table that holds medication records.
export const MEDICATION_TABLES: readonly string[] = [
  'medications',
  'medication_schedule_times',
  'medication_doses',
  'medication_day_notes',
];

export const PRE_IMPORT_FILE = 'dayhelper.pre-import.db';
// The most text accepted before parsing (the backup size ceiling). A second check after the read,
// for a reader that reported no size.
export const MAX_IMPORT_CHARS = 25 * 1024 * 1024;
// The file's size on disk, checked before it is read (about 4 times two years of daily data).
export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
// A photo's base64 length: 10 MiB decoded. The app stores a 512 px JPEG, far below this.
export const MAX_IMPORT_PHOTO_BASE64 = Math.ceil((10 * 1024 * 1024) / 3) * 4;
// Brackets deep: an export is 4 (root, tables, a table, a row). The limit is far above that so a
// newer export format that nests a little deeper is still read as "newer" (the version checks
// come after the parse), and far below what could overflow the parser's stack.
export const MAX_IMPORT_DEPTH = 64;

// The one place the size decision is made, before the file is read: a refusal, or null to go on
// (also for an unknown size: the text is checked after the read).
export function checkImportSize(
  sizeBytes: number | null,
): ImportRefusal | null {
  return sizeBytes !== null && sizeBytes > MAX_IMPORT_BYTES
    ? { kind: 'too-large', what: 'file' }
    : null;
}

// True when brackets nest deeper than `limit`. Iterative (so a hostile file cannot overflow the
// stack) and string-aware: brackets inside strings, and escaped quotes, do not count. One pass
// over the text with no allocation (a few tens of milliseconds for 25 MB on a desktop; it ends
// early on the first excess bracket, and the file is bounded by MAX_IMPORT_BYTES either way).
export function isNestedTooDeep(text: string, limit: number): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 92)
        i += 1; // backslash: skip the escaped character
      else if (c === 34) inString = false;
    } else if (c === 34) {
      inString = true;
    } else if (c === 91 || c === 123) {
      depth += 1;
      if (depth > limit) return true;
    } else if (c === 93 || c === 125) {
      depth -= 1;
    }
  }
  return false;
}

type Row = Record<string, unknown>;

class Refused extends Error {
  constructor(readonly refusal: ImportRefusal) {
    super('import refused');
  }
}

const notAnExport = () => new Refused({ kind: 'not-an-export' });
const tooLarge = (what: 'file' | 'photo' | 'nesting') =>
  new Refused({ kind: 'too-large', what });

// Standard padded base64 (what the export writes); anything else would fail at the photo write,
// after the old file was moved aside, instead of being refused here.
function isBase64(text: string): boolean {
  return text.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(text);
}
const badRow = (table: string, row: number, reason?: string) =>
  new Refused({ kind: 'bad-row', table, row, ...(reason ? { reason } : {}) });

const isObject = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isWholeNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

// What the file holds, shape-checked. Newer versions are reported before anything else is judged,
// because a newer file may be shaped differently.
function parseFile(
  text: string,
  latestSchema: number,
  sizeBytes: number | null,
): ExportFile {
  const tooBig = checkImportSize(sizeBytes);
  if (tooBig) throw new Refused(tooBig);
  if (text.length > MAX_IMPORT_CHARS) throw tooLarge('file');
  if (isNestedTooDeep(text, MAX_IMPORT_DEPTH)) throw tooLarge('nesting');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw notAnExport();
  }
  if (!isObject(value) || value.format !== EXPORT_FORMAT) throw notAnExport();
  if (!isWholeNumber(value.formatVersion)) throw notAnExport();
  if (value.formatVersion > EXPORT_FORMAT_VERSION) {
    throw new Refused({ kind: 'newer', what: 'format' });
  }
  if (!isWholeNumber(value.schemaVersion)) throw notAnExport();
  if (value.schemaVersion > latestSchema) {
    throw new Refused({ kind: 'newer', what: 'schema' });
  }
  // An oversized photo is named as such even when a row is also bad.
  if (isObject(value.photo) && typeof value.photo.base64 === 'string') {
    if (value.photo.base64.length > MAX_IMPORT_PHOTO_BASE64) {
      throw tooLarge('photo');
    }
  }
  if (!isObject(value.tables)) throw notAnExport();
  if (
    value.unreadableTables !== undefined &&
    !(
      Array.isArray(value.unreadableTables) &&
      value.unreadableTables.length === 0
    )
  ) {
    // A damaged phone's dump is incomplete: replacing everything with part of the data is wrong.
    throw notAnExport();
  }
  for (const rows of Object.values(value.tables)) {
    if (!Array.isArray(rows)) throw notAnExport();
    for (const row of rows) {
      if (!isObject(row)) throw notAnExport();
      for (const cell of Object.values(row)) {
        if (
          cell !== null &&
          typeof cell !== 'string' &&
          typeof cell !== 'number'
        ) {
          throw notAnExport();
        }
      }
    }
  }
  if (value.photo !== null && value.photo !== undefined) {
    const photo = value.photo;
    if (
      !isObject(photo) ||
      typeof photo.fileName !== 'string' ||
      typeof photo.base64 !== 'string' ||
      photo.base64 === '' ||
      !isBase64(photo.base64) ||
      photo.mimeType !== 'image/jpeg'
    ) {
      throw notAnExport();
    }
  }
  return value as unknown as ExportFile;
}

// Steps 1-3 of 5.2: nothing live is touched. The temporary database is built at the file's own
// schema version (so unknown tables and columns are told apart from the file's own), filled in one
// transaction, migrated to the latest version by the same runner a phone uses (without its
// snapshot), then every row is checked. Where the app has no medications, a file that holds them
// is checked whole like any other, and then the database to swap in is built without them: they
// are never written to it (not even as deleted pages).
export async function prepareImport(
  text: string,
  today: string,
  deps: { databases: ImportDatabases; migrations?: readonly Migration[] },
  // The file's size in bytes, when known before it was read.
  options: { sizeBytes?: number | null } = {},
): Promise<PreparedImport> {
  const migrations = deps.migrations ?? MIGRATIONS;
  const latest = migrations[migrations.length - 1]?.version ?? 0;
  let tempDbName = '';
  let temp: LocalDb | null = null;

  // Fills a new temporary database from `file` and checks it; leaves it open in `temp`.
  async function build(file: ExportFile) {
    tempDbName = `import-${Date.now()}-${newId().slice(0, 8)}.db`;
    temp = await deps.databases.openDatabase(tempDbName);
    await migrate(
      temp,
      migrations.filter((m) => m.version <= file.schemaVersion),
      { snapshot: false },
    );
    if ((await readUserVersion(temp)) !== file.schemaVersion) {
      throw notAnExport();
    }
    const photo = await insertAll(temp, file);
    const result = await migrate(temp, migrations, { snapshot: false });
    if (result.status !== 'ready') {
      throw result.status === 'failed'
        ? result.error
        : new Error('The file is newer than this app');
    }
    await checkIntegrity(temp);
    await validate(temp, today);
    return { db: temp, photo };
  }

  try {
    const file = parseFile(text, latest, options.sizeBytes ?? null);
    let built = await build(file);
    const leftOut =
      !hasMedications() &&
      MEDICATION_TABLES.some((name) => (file.tables[name]?.length ?? 0) > 0);
    if (leftOut) {
      await built.db.close();
      temp = null;
      await deps.databases.deleteDatabase(tempDbName);
      built = await build(withoutMedications(file));
    }
    const { photo } = built;
    const counts = await countRows(built.db, photo !== null);
    await built.db.close();
    temp = null;
    return {
      ok: true,
      counts: leftOut ? { ...counts, medicationsLeftOut: true } : counts,
      tempDbName,
      photo,
    };
  } catch (error) {
    await closeQuietly(temp);
    // No name yet (refused while parsing): nothing was made, and there is nothing to delete.
    if (tempDbName) {
      await deps.databases.deleteDatabase(tempDbName).catch(() => undefined);
    }
    if (error instanceof Refused) return { ok: false, refusal: error.refusal };
    throw error;
  }
}

// The same file with its medication tables empty. The tables stay listed, as in any export.
function withoutMedications(file: ExportFile): ExportFile {
  const tables = { ...file.tables };
  for (const name of MEDICATION_TABLES) {
    if (name in tables) tables[name] = [];
  }
  return { ...file, tables };
}

async function closeQuietly(db: LocalDb | null) {
  try {
    await db?.close();
  } catch {
    // Nothing more to do.
  }
}

// Fills the temporary database from the file in one transaction; returns the photo to write (under
// its new name, which the profile row now names) or null.
async function insertAll(
  db: LocalDb,
  file: ExportFile,
): Promise<PreparedImportFile['photo']> {
  const known = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const names = known.map((t) => t.name).sort();
  const given = Object.keys(file.tables).sort();
  // An honest dump lists every table, and no table the file's version does not have.
  if (names.length !== given.length || names.some((n, i) => n !== given[i])) {
    throw notAnExport();
  }
  const profiles = file.tables.profile;
  if (profiles.length !== 1) throw notAnExport();
  const photoName = profiles[0].photo_file;
  if (file.photo) {
    if (photoName !== file.photo.fileName) throw notAnExport();
  }
  // (No photo in the file but a name on the row: the export could not read it. Import without one;
  // the counts say so.)

  // Table and column names come from the file, so they are checked against the database's own.
  const columns = new Map<string, Set<string>>();
  for (const name of names) {
    const info = await db.all<{ name: string }>(
      `PRAGMA table_info(${quote(name)})`,
    );
    columns.set(name, new Set(info.map((c) => c.name)));
  }
  for (const name of names) {
    for (const row of file.tables[name]) {
      if (Object.keys(row).some((key) => !columns.get(name)!.has(key))) {
        throw notAnExport();
      }
    }
  }

  // Foreign keys are checked after the fill (any table order), so a broken link names its row.
  let newPhotoName: string | null = null;
  await db.exec('PRAGMA foreign_keys = OFF');
  await db.transaction(async (tx) => {
    for (const name of names) {
      let index = 0;
      for (const row of file.tables[name]) {
        index += 1;
        const keys = Object.keys(row);
        if (keys.length === 0) throw notAnExport();
        try {
          await tx.run(
            `INSERT INTO ${quote(name)} (${keys.map(quote).join(', ')}) VALUES (${keys
              .map(() => '?')
              .join(', ')})`,
            keys.map((key) => row[key] as string | number | null),
          );
        } catch {
          throw badRow(name, index);
        }
      }
    }
    const broken = await tx.all<{ table: string; rowid: number | null }>(
      'PRAGMA foreign_key_check',
    );
    if (broken.length > 0) {
      // Rows were filled in file order into fresh tables, so a rowid is the row number.
      throw badRow(broken[0].table, Number(broken[0].rowid ?? 0));
    }
    // The photo lives under its own new name, never the file's (and never the old phone's).
    if (file.photo) {
      newPhotoName = `photo-${newId()}.jpg`;
      await tx.run('UPDATE profile SET photo_file = ?', [newPhotoName]);
    } else {
      await tx.run('UPDATE profile SET photo_file = NULL');
    }
  });
  await db.exec('PRAGMA foreign_keys = ON');
  return file.photo && newPhotoName
    ? { fileName: newPhotoName, base64: file.photo.base64 }
    : null;
}

async function checkIntegrity(db: LocalDb) {
  const check = await db.get<{ integrity_check: string }>(
    'PRAGMA integrity_check',
  );
  if (check?.integrity_check !== 'ok') throw notAnExport();
  const broken = await db.all<{ table: string; rowid: number | null }>(
    'PRAGMA foreign_key_check',
  );
  if (broken.length > 0) {
    throw badRow(broken[0].table, Number(broken[0].rowid ?? 0));
  }
}

function sameValues(expected: Row, stored: Row): boolean {
  return Object.keys(expected).every((key) => {
    const a = expected[key];
    const b = stored[key];
    if (Array.isArray(a)) return JSON.stringify(a) === JSON.stringify(b);
    return a === b;
  });
}

// Runs a shared rule on a row: its refusal becomes that row's `bad-row` (with the rule's words),
// and a result that differs from what is stored means the stored row was not clean.
function onRow(table: string, row: number, fn: () => void) {
  try {
    fn();
  } catch (error) {
    if (error instanceof InvalidInputError) {
      throw badRow(table, row, error.message);
    }
    throw error;
  }
}

function notAfter(
  table: string,
  row: number,
  date: string,
  today: string,
  what: string,
) {
  try {
    assertNotAfter(date, today);
  } catch (error) {
    if (error instanceof InvalidInputError) {
      throw badRow(table, row, `${what} is dated after today`);
    }
    throw error;
  }
}

function mustMatch(table: string, row: number, same: boolean) {
  if (!same) throw badRow(table, row);
}

// Every row through the shared rule its table has (the CHECKs already held at insert):
// it must come back unchanged, and no logged row may be dated after today.
async function validate(db: LocalDb, today: string): Promise<void> {
  const rows = (table: string) =>
    db.all<Row>(`SELECT * FROM ${quote(table)} ORDER BY rowid`);

  const patient = await getPatient(db);
  if (patient) {
    onRow('profile', 1, () => {
      const clean = normalizePatientProfileInput(patient);
      assertPatientProfileDates(clean, today);
      mustMatch('profile', 1, sameValues({ ...clean }, { ...patient }));
    });
  }

  const medications = await rows('medications');
  for (const [i, r] of medications.entries()) {
    const times = await db.all<{ time_of_day: string }>(
      'SELECT time_of_day FROM medication_schedule_times WHERE medication_id = ? ORDER BY time_of_day',
      [r.id as string],
    );
    onRow('medications', i + 1, () =>
      assertMedicationLabels({
        name: r.name as string,
        frequencyLabel: r.frequency_label as string | null,
        scheduleTimes: times.map((t) => t.time_of_day),
        startDate: r.start_date as string,
      }),
    );
  }

  (await rows('medication_day_notes')).forEach((r, i) => {
    onRow('medication_day_notes', i + 1, () =>
      mustMatch(
        'medication_day_notes',
        i + 1,
        normalizeMedicationNote(r.note as string) === r.note,
      ),
    );
  });

  (await rows('medication_doses')).forEach((r, i) => {
    if (r.taken_at !== null) {
      notAfter('medication_doses', i + 1, r.date as string, today, 'a time');
    }
  });

  (await rows('appointments')).forEach((r, i) => {
    if (r.repeat_frequency === null) return;
    onRow('appointments', i + 1, () => {
      const rule = {
        frequency: r.repeat_frequency as 'daily',
        interval: r.repeat_interval as number,
        weekdays: r.repeat_weekdays as number | null,
        endsOn: r.repeat_ends_on as string | null,
        occurrenceCount: r.repeat_count as number | null,
      };
      const clean = normalizeRule(rule, r.schedule_from as string);
      mustMatch(
        'appointments',
        i + 1,
        clean.frequency === rule.frequency &&
          clean.interval === rule.interval &&
          (clean.weekdays ?? null) === rule.weekdays &&
          (clean.endsOn ?? null) === rule.endsOn &&
          (clean.occurrenceCount ?? null) === rule.occurrenceCount,
      );
    });
  });

  (await rows('appointment_occurrences')).forEach((r, i) => {
    onRow('appointment_occurrences', i + 1, () => {
      mustMatch(
        'appointment_occurrences',
        i + 1,
        normalizePrepNotes(r.prep_notes) === r.prep_notes &&
          normalizeVisitSummary(r.visit_summary) === r.visit_summary,
      );
    });
    if (
      isVisitLogged({
        outcome: r.outcome as 'attended' | null,
        visitSummary: r.visit_summary as string | null,
      })
    ) {
      notAfter(
        'appointment_occurrences',
        i + 1,
        r.date as string,
        today,
        'an appointment',
      );
    }
  });

  (await rows('care_routines')).forEach((r, i) => {
    onRow('care_routines', i + 1, () => {
      const clean = normalizeCareRoutineInput({
        title: r.title,
        instructions: r.instructions,
      });
      mustMatch(
        'care_routines',
        i + 1,
        clean.title === r.title && clean.instructions === r.instructions,
      );
    });
  });

  (await rows('care_routine_occurrences')).forEach((r, i) => {
    onRow('care_routine_occurrences', i + 1, () =>
      mustMatch(
        'care_routine_occurrences',
        i + 1,
        normalizeSessionNote(r.note) === r.note,
      ),
    );
    if (
      isSessionLogged({ done: r.done === 1, note: r.note as string | null })
    ) {
      notAfter(
        'care_routine_occurrences',
        i + 1,
        r.date as string,
        today,
        'a task',
      );
    }
  });

  (await rows('journal_entries')).forEach((r, i) => {
    onRow('journal_entries', i + 1, () => {
      const entry = toJournalEntry(r as Parameters<typeof toJournalEntry>[0]);
      const clean = normalizeJournalEntryInput({
        note: entry.notes,
        topics: entry.topics,
      });
      mustMatch(
        'journal_entries',
        i + 1,
        clean.note === entry.notes &&
          sameValues({ topics: clean.topics }, { topics: entry.topics }),
      );
    });
    notAfter(
      'journal_entries',
      i + 1,
      r.entry_date as string,
      today,
      'a journal entry',
    );
  });
}

async function countRows(
  db: LocalDb,
  hasPhoto: boolean,
): Promise<ImportCounts> {
  const count = async (table: string, where = '1') =>
    (await db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM ${quote(table)} WHERE ${where}`,
    ))!.n;
  return {
    profiles: await count('profile'),
    medications: await count('medications'),
    doses: await count('medication_doses', 'taken_at IS NOT NULL'),
    appointments: await count('appointments'),
    careRoutines: await count('care_routines'),
    sessions: await count('care_routine_occurrences', 'done = 1'),
    reflections: await count('journal_entries'),
    hasPhoto,
  };
}

export interface SwapDeps {
  databases: Pick<
    ImportDatabases,
    'renameDatabase' | 'deleteDatabase' | 'databaseExists'
  >;
  files: Pick<ImportFiles, 'writePhoto' | 'removePhoto'>;
  // The photo the live database names now; deleted once the new file has opened.
  oldPhotoFile: string | null;
  // Closes the live connection (the caller has drained its queue).
  closeLive(): Promise<void>;
  // Opens the file now at the live name and brings it to `ready`; if it cannot, closes it again
  // and throws.
  openLive(): Promise<void>;
  // A cleanup step that failed after the import was in place (reported, never thrown).
  onCleanupError?(error: unknown, step: string): void;
}

// Step 5: the new photo under its own name, close, live -> pre-import, temporary -> live, reopen.
// Any failure puts the old file back (and removes the new photo) and rethrows. The old file, its
// photo and the pre-import copy go only once the new file has opened.
export async function swapImport(
  prepared: { tempDbName: string; photo: PreparedImportFile['photo'] },
  deps: SwapDeps,
): Promise<void> {
  const { databases, files } = deps;
  // A copy left by an import whose cleanup failed; the live file is whole, so it is not needed.
  await databases.deleteDatabase(PRE_IMPORT_FILE);
  if (prepared.photo) {
    await files.writePhoto(prepared.photo.fileName, prepared.photo.base64);
  }
  try {
    await deps.closeLive();
    await databases.renameDatabase(DATABASE_FILE, PRE_IMPORT_FILE);
    await databases.renameDatabase(prepared.tempDbName, DATABASE_FILE);
    await deps.openLive();
  } catch (error) {
    try {
      if (await databases.databaseExists(PRE_IMPORT_FILE)) {
        await databases.deleteDatabase(DATABASE_FILE);
        await databases.renameDatabase(PRE_IMPORT_FILE, DATABASE_FILE);
      }
    } catch (restoreError) {
      deps.onCleanupError?.(restoreError, 'restore the old data');
    }
    if (prepared.photo) {
      await files
        .removePhoto(prepared.photo.fileName)
        .catch((e) => deps.onCleanupError?.(e, 'remove the new photo'));
    }
    throw error;
  }
  if (deps.oldPhotoFile && deps.oldPhotoFile !== prepared.photo?.fileName) {
    try {
      await files.removePhoto(deps.oldPhotoFile);
    } catch (error) {
      deps.onCleanupError?.(error, 'remove the old photo');
    }
  }
  try {
    await databases.deleteDatabase(PRE_IMPORT_FILE);
  } catch (error) {
    deps.onCleanupError?.(error, 'remove the pre-import copy');
  }
}

// Drops a prepared import (cancel, a refusal, the screen closing). Never throws.
export async function discardImport(
  prepared: { tempDbName: string },
  deps: { databases: Pick<ImportDatabases, 'deleteDatabase'> },
): Promise<void> {
  try {
    await deps.databases.deleteDatabase(prepared.tempDbName);
  } catch {
    // Left for the next launch's sweep.
  }
}

// At launch, before the database is opened (it would otherwise create an empty one): a swap the
// app was killed in the middle of has moved the live file aside and not yet put the new one in
// place, so the old data comes back.
export async function repairInterruptedSwap(
  databases: Pick<ImportDatabases, 'renameDatabase' | 'databaseExists'>,
): Promise<void> {
  if (
    !(await databases.databaseExists(DATABASE_FILE)) &&
    (await databases.databaseExists(PRE_IMPORT_FILE))
  ) {
    await databases.renameDatabase(PRE_IMPORT_FILE, DATABASE_FILE);
  }
}

// At launch, once the database is ready: the old data's copy and any temporary import database.
// Best effort.
export async function cleanupAfterImport(
  databases: Pick<ImportDatabases, 'deleteDatabase' | 'listDatabases'>,
): Promise<void> {
  try {
    await databases.deleteDatabase(PRE_IMPORT_FILE);
    for (const name of await databases.listDatabases()) {
      if (/^import-.*\.db$/.test(name)) await databases.deleteDatabase(name);
    }
  } catch {
    // Tried again next launch.
  }
}
