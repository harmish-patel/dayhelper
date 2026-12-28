import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { localToday } from '../../../localdb/clock';
import { importFiles } from '../../../localdb/expoFiles';
import * as databases from '../../../localdb/expoSqlite';
import {
  MAX_IMPORT_BYTES,
  MEDICATION_TABLES,
  checkImportSize,
  discardImport,
  prepareImport,
  type ImportCounts,
  type ImportRefusal,
  type PreparedImportFile,
} from '../../../localdb/importData';
import { hasMedications } from '../../../shared/platformFeatures';
import { reportError } from '../../../shared/utils/reportError';

export const CANT_IMPORT_TITLE = "This file can't be imported";
export const NEWER_FILE_TITLE =
  'This file was made by a newer version of DayHelper. Update the app first.';

export type ChooseResult =
  // The picker was closed with no file.
  | { status: 'cancelled' }
  | {
      status: 'refused';
      title: typeof CANT_IMPORT_TITLE | typeof NEWER_FILE_TITLE;
      // The kind of record and row, e.g. "Medications, row 3", where it applies.
      detail: string | null;
    }
  | { status: 'ready'; counts: ImportCounts; summary: string };

export type ConfirmResult = 'imported' | 'failed';

const KINDS: Record<string, string> = {
  profile: 'Profile',
  medications: 'Medications',
  medication_schedule_times: 'Medication times',
  medication_doses: 'Medication times',
  medication_day_notes: 'Medication notes',
  appointments: 'Appointments',
  appointment_occurrences: 'Appointments',
  care_routines: 'Tasks',
  care_routine_occurrences: 'Tasks',
  journal_entries: 'Journal entries',
};

const thousands = (n: number) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const plural = (n: number, one: string, many: string) =>
  `${thousands(n)} ${n === 1 ? one : many}`;

// "1 profile, 4 medications, 1,204 times ticked off, 12 appointments, ..."
export function summarizeCounts(c: ImportCounts): string {
  return [
    plural(c.profiles, 'profile', 'profiles'),
    ...(hasMedications()
      ? [
          plural(c.medications, 'medication', 'medications'),
          plural(c.doses, 'time ticked off', 'times ticked off'),
        ]
      : []),
    plural(c.appointments, 'appointment', 'appointments'),
    plural(c.careRoutines, 'task', 'tasks'),
    plural(c.sessions, 'task ticked off', 'tasks ticked off'),
    plural(c.reflections, 'journal entry', 'journal entries'),
  ].join(', ');
}

function refusedResult(refusal: ImportRefusal): ChooseResult {
  if (refusal.kind === 'newer') {
    return { status: 'refused', title: NEWER_FILE_TITLE, detail: null };
  }
  if (refusal.kind === 'bad-row') {
    // Where medications are not part of the app, a damaged one still refuses the file, but the
    // message does not name it.
    if (!hasMedications() && MEDICATION_TABLES.includes(refusal.table)) {
      return { status: 'refused', title: CANT_IMPORT_TITLE, detail: null };
    }
    const kind = KINDS[refusal.table] ?? 'Records';
    return {
      status: 'refused',
      title: CANT_IMPORT_TITLE,
      detail: `${kind}, row ${refusal.row}${refusal.reason ? `: ${refusal.reason}` : ''}`,
    };
  }
  if (refusal.kind === 'too-large' && refusal.what === 'file') {
    return {
      status: 'refused',
      title: CANT_IMPORT_TITLE,
      detail: `This file is too big (over ${MAX_IMPORT_BYTES / (1024 * 1024)} MB). Export again from DayHelper and try that file.`,
    };
  }
  if (refusal.kind === 'too-large' && refusal.what === 'photo') {
    return {
      status: 'refused',
      title: CANT_IMPORT_TITLE,
      detail: 'The profile photo in this file is too big.',
    };
  }
  // Not an export, and nesting no export has: the same words, from the same place.
  return { status: 'refused', title: CANT_IMPORT_TITLE, detail: null };
}

// "Import from a file": choose, check (nothing on the phone changes), then confirm or cancel.
// One import at a time. The temporary database is kept between `chooseFile` and the person's
// answer, and dropped on cancel, on a new choice and when the screen goes away.
export function useImportMyData() {
  const { replaceDatabase } = useLocalDb();
  const prepared = useRef<PreparedImportFile | null>(null);
  const busy = useRef(false);
  const [choosing, setChoosing] = useState(false);
  const [importing, setImporting] = useState(false);

  const drop = useCallback(async () => {
    const current = prepared.current;
    prepared.current = null;
    if (current) await discardImport(current, { databases });
  }, []);

  // Set when the screen goes away, so a choice still being checked drops its temporary file
  // instead of keeping it.
  const unmounted = useRef(false);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      void drop();
    };
  }, [drop]);

  const chooseFile = useCallback(async (): Promise<ChooseResult> => {
    if (busy.current) return { status: 'cancelled' };
    busy.current = true;
    setChoosing(true);
    try {
      await drop();
      const uri = await importFiles.pick();
      if (uri === null) return { status: 'cancelled' };
      const sizeBytes = await importFiles.size(uri);
      // Two checks, two units: this one counts bytes on disk, the one in prepareImport counts the
      // text's UTF-16 units. They differ for non-ASCII text; each is only a ceiling.
      const tooBig = checkImportSize(sizeBytes);
      if (tooBig) {
        // Which check fired, for whoever walks it on a device: this one is before the read.
        if (__DEV__) console.info('[import] refused before reading', sizeBytes);
        return refusedResult(tooBig);
      }
      // An unknown size is read with a byte cap, so a huge file is never built into a string.
      const text = await importFiles.readText(
        uri,
        sizeBytes === null ? MAX_IMPORT_BYTES : undefined,
      );
      if (text === null) {
        if (__DEV__) console.info('[import] refused while reading');
        return refusedResult({ kind: 'too-large', what: 'file' });
      }
      const result = await prepareImport(
        text,
        localToday(),
        { databases },
        { sizeBytes },
      );
      if (!result.ok && __DEV__ && result.refusal.kind === 'too-large') {
        console.info('[import] refused after reading', result.refusal.what);
      }
      if (!result.ok) return refusedResult(result.refusal);
      if (unmounted.current) {
        await discardImport(result, { databases });
        return { status: 'cancelled' };
      }
      prepared.current = result;
      return {
        status: 'ready',
        counts: result.counts,
        summary: summarizeCounts(result.counts),
      };
    } catch (error) {
      reportError(error, 'check import file');
      return { status: 'refused', title: CANT_IMPORT_TITLE, detail: null };
    } finally {
      busy.current = false;
      setChoosing(false);
    }
  }, [drop]);

  const confirmImport = useCallback(async (): Promise<ConfirmResult> => {
    const current = prepared.current;
    if (!current || busy.current) return 'failed';
    // Taking ownership: the swap moves the temporary file into place, so the screen going away
    // meanwhile (the store swap may remount it) must not delete it.
    prepared.current = null;
    busy.current = true;
    setImporting(true);
    try {
      await replaceDatabase(current);
      return 'imported';
    } catch {
      // Reported by the provider; the old data is back.
      await discardImport(current, { databases });
      return 'failed';
    } finally {
      busy.current = false;
      setImporting(false);
    }
  }, [replaceDatabase, drop]);

  return { chooseFile, confirmImport, cancelImport: drop, choosing, importing };
}
