// The edit planner: which occurrence rows a save keeps, deletes and inserts (ARCHITECTURE.md §7.1
// "Ending and removing", §7.3 the edit rule, the slot rules, prep notes, start date and anchor;
// §7.4; decisions R9, R11, R12, R14, R25, R31, R32, R37). The saves and the previews in every
// service call these same functions, so what a sheet promises is what the save does (R13, R24).
//
// Pure and dependency-free on purpose, like recurrence.ts: copied unchanged into the local-only app
// (§7.4, R37). No SQL, no locking: a service loads the template and its rows dated today or later,
// calls one function, and writes `insert`, `delete` and the template fields the plan returns.
//
// Conventions: a date is "YYYY-MM-DD", a time "HH:MM" (trim Postgres `time` first). Every returned
// list is sorted by date, then time. Bad input throws InvalidInputError, never a TypeError.

import { addDays } from '../date/calendar';
import { InvalidInputError } from '../date/today';
import {
  TIME_PATTERN,
  dosesInRange,
  generationHorizon,
  nextDoseDate,
} from './generation';
import {
  VisitOutcome,
  isDoseLogged,
  isSessionLogged,
  isVisitLogged,
} from './logged';
import {
  RepeatRule,
  assertDate,
  normalizeRule,
  nextOnOrAfter,
  occurrencesInRange,
} from './recurrence';

// ---------- rows as the service loads them (camelCase, extra fields allowed) ----------

/** A medication_doses row. */
export interface ExistingDose {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM"; the slot (R12). */
  timeOfDay: string;
  /** Copied field. */
  dosage: string;
  /** Copied field. */
  instructions?: string | null;
  /** Logged when set (isDoseLogged). */
  takenAt?: Date | string | null;
}

/** A care_routine_occurrences row. */
export interface ExistingSession {
  id: string;
  date: string;
  /** Copied field. */
  timeOfDay: string;
  /** Copied field. */
  durationMinutes?: number | null;
  /** Copied field. */
  instructions?: string | null;
  /** Logged: done, or a non-blank note (isSessionLogged). */
  done: boolean;
  note?: string | null;
}

/** An appointment_occurrences row. */
export interface ExistingVisit {
  id: string;
  date: string;
  /** Copied field. */
  timeOfDay: string;
  /** Copied field. */
  providerName: string;
  /** Copied field. */
  location: string;
  /** Copied field ('in_person' | 'telehealth'; the column CHECK enforces). */
  modality: string;
  /** Logged: an outcome or a non-blank summary (isVisitLogged). */
  outcome?: VisitOutcome | null;
  visitSummary?: string | null;
  /** Never counts as logged (R9); moves with an edit (R25). */
  prepNotes?: string | null;
}

// ---------- rows to insert (the slot plus the copied fields) ----------

export interface NewDose {
  date: string;
  timeOfDay: string;
  dosage: string;
  instructions: string | null;
}

export interface NewSession {
  date: string;
  timeOfDay: string;
  durationMinutes: number | null;
  instructions: string | null;
}

export interface NewVisit {
  date: string;
  timeOfDay: string;
  providerName: string;
  location: string;
  modality: string;
  /** Notes carried from deleted visits (R9, R25), else null. */
  prepNotes: string | null;
}

// ---------- the template as stored before the save (null = an add) ----------

export interface StoredMedication {
  /** medications.start_date */
  startDate: string;
  /** medications.end_date (only End sets it). */
  endDate?: string | null;
  /** medications.generated_through */
  generatedThrough: string;
}

/** A care routine or an appointment. */
export interface StoredSchedule {
  /** start_date */
  startDate: string;
  /** schedule_from: the stored anchor. */
  scheduleFrom: string;
  /** care_routines.end_date; always null for appointments. */
  endDate?: string | null;
  /** generated_through */
  generatedThrough: string;
}

// ---------- the copied fields and schedule from the input (labels are not passed) ----------

export interface MedicationRegimen {
  /** MedicationInput.startDate */
  startDate: string;
  /** MedicationInput.scheduleTimes; must be an array. */
  times: string[];
  dosage: string;
  instructions?: string | null;
}

export interface CareRoutineRegimen {
  /** CareRoutineInput.scheduleFrom ("Starts"); the stored anchor when the user left it alone. */
  scheduleFrom: string;
  /** Daily / weekly / monthly, no endsOn / occurrenceCount. */
  rule: RepeatRule;
  timeOfDay: string;
  /** A whole number >= 1, or null / undefined. */
  durationMinutes?: number | null;
  instructions?: string | null;
}

export interface AppointmentRegimen {
  /** AppointmentInput.scheduleFrom; the stored anchor when the user left it alone. */
  scheduleFrom: string;
  /** null = one-off. */
  rule: RepeatRule | null;
  timeOfDay: string;
  providerName: string;
  location: string;
  modality: string;
}

// ---------- the plan ----------

export interface EditPlan<Row, New> {
  today: string;
  /** start_date to store. */
  startDate: string;
  /** generated_through to store. */
  generatedThrough: string;
  /** The first occurrence after today, after the save; null = none. */
  nextOccurrence: string | null;
  /**
   * Existing rows NOT deleted: left in place. A kept visit may still get a prepNotesUpdates entry.
   * Rows dated before today are never touched and are not listed here.
   */
  keep: Row[];
  /** Existing rows to delete. */
  delete: Row[];
  /** Rows to insert. */
  insert: New[];
}

/** Routines and appointments also return what to store for the schedule. */
export interface ScheduleEditPlan<Row, New> extends EditPlan<Row, New> {
  /** schedule_from to store: the stored anchor, or the restart / new date. */
  scheduleFrom: string;
  /** The repeat columns to store: normalizeRule(regimen.rule, scheduleFrom); null = one-off. */
  rule: RepeatRule | null;
}

export type DoseEditPlan = EditPlan<ExistingDose, NewDose>;
export type SessionEditPlan = ScheduleEditPlan<ExistingSession, NewSession>;

export interface PrepNotesMove {
  /** The deleted visit's date. */
  fromDate: string;
  /** The visit that receives them; null = deleted with the row (R25). */
  toDate: string | null;
  /** The text that moves or is deleted. */
  notes: string;
}

export interface VisitEditPlan extends ScheduleEditPlan<
  ExistingVisit,
  NewVisit
> {
  /** Kept rows to UPDATE by id with their new prep notes; every id is also in keep. */
  prepNotesUpdates: { id: string; prepNotes: string }[];
  /** Moves to another date, and deletions; same-date carries are not listed. */
  prepNotesMoves: PrepNotesMove[];
}

export interface PlanEditArgs<Stored, Regimen, Row> {
  /** The client's today; the service has already called assertPlausibleToday. */
  today: string;
  /** null = add; undefined is refused (a forgotten load must not plan an add). */
  stored: Stored | null;
  /** The regimen after the save. */
  regimen: Regimen;
  /** The template's rows dated today or later; earlier rows are ignored if passed. */
  rows: Row[];
}

export interface EndPlan<Row> {
  /** end_date to store: today - 1, or the earlier end date if already ended. */
  endDate: string;
  /** Logged rows from today on (today's ticked doses, done sessions). */
  keep: Row[];
  /** Every unlogged row from today on. */
  delete: Row[];
}

// ---------- validation ----------

const ROUTINE_FREQUENCIES: readonly string[] = ['daily', 'weekly', 'monthly'];

type Slot = 'time' | 'day';

interface SlotRow {
  date: string;
  timeOfDay: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function assertTime(value: unknown): void {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) {
    throw new InvalidInputError('A time must be HH:MM.');
  }
}

function slotKey(row: SlotRow, slot: Slot): string {
  return slot === 'time' ? `${row.date} ${row.timeOfDay}` : row.date;
}

function byDateThenTime(a: SlotRow, b: SlotRow): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.timeOfDay !== b.timeOfDay) return a.timeOfDay < b.timeOfDay ? -1 : 1;
  return 0;
}

/** rows is a list of row objects with a real date and an HH:MM time, one per slot. */
function assertRows<Row extends SlotRow>(
  rows: unknown,
  slot: Slot,
): asserts rows is Row[] {
  if (!Array.isArray(rows)) throw new InvalidInputError('rows must be a list.');
  const seen = new Set<string>();
  for (const row of rows) {
    if (!isObject(row)) throw new InvalidInputError('rows must be a list.');
    assertDate(row.date, 'date');
    assertTime(row.timeOfDay);
    const key = slotKey(row as unknown as SlotRow, slot);
    if (seen.has(key))
      throw new InvalidInputError('Two rows share the same slot.');
    seen.add(key);
  }
}

function assertStoredPresent(
  stored: unknown,
): asserts stored is Record<string, unknown> {
  if (!isObject(stored)) {
    throw new InvalidInputError('stored must be the stored template or null.');
  }
}

/** stored is null (an add) or the stored template with real dates. */
function assertStored(stored: unknown, withAnchor: boolean): void {
  if (stored === null) return;
  assertStoredPresent(stored);
  assertDate(stored.startDate, 'stored.startDate');
  if (withAnchor) assertDate(stored.scheduleFrom, 'stored.scheduleFrom');
  if (stored.endDate != null) assertDate(stored.endDate, 'stored.endDate');
  assertDate(stored.generatedThrough, 'stored.generatedThrough');
}

/** The argument object itself; a missing one is refused before anything is read from it. */
function assertArgs(args: unknown): void {
  if (!isObject(args))
    throw new InvalidInputError('The plan arguments are missing.');
}

function assertRegimen(
  regimen: unknown,
): asserts regimen is Record<string, unknown> {
  if (!isObject(regimen)) throw new InvalidInputError('regimen is missing.');
}

/** A copied text field the row columns require (NOT NULL): refused here, not by Postgres. */
function assertText(value: unknown, message: string): void {
  if (typeof value !== 'string') throw new InvalidInputError(message);
}

/** A copied optional text field: a string, null or undefined. */
function assertOptionalText(value: unknown, message: string): void {
  if (value != null && typeof value !== 'string')
    throw new InvalidInputError(message);
}

const MODALITIES: readonly string[] = ['in_person', 'telehealth'];

/** An appointment's rule is a repeat or null (one-off); undefined is a forgotten field, refused. */
function assertAppointmentRule(rule: unknown): void {
  if (rule !== null && !isObject(rule)) {
    throw new InvalidInputError(
      'rule must be a repeat rule, or null for a one-off.',
    );
  }
}

function assertCareRoutineRule(rule: unknown): void {
  if (
    !isObject(rule) ||
    !ROUTINE_FREQUENCIES.includes(rule.frequency as string) ||
    rule.endsOn != null ||
    rule.occurrenceCount != null
  ) {
    throw new InvalidInputError(
      'A care routine repeats daily, weekly or monthly and has no end.',
    );
  }
}

function assertDuration(value: unknown): void {
  if (value == null) return;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new InvalidInputError(
      'The duration must be a whole number of minutes, at least 1.',
    );
  }
}

// ---------- history and start ----------

/** "Has history" (§7.1): startDate < today. true = Discontinue / End; false = Remove. */
export function hasHistory(startDate: string, today: string): boolean {
  assertDate(startDate, 'startDate');
  assertDate(today, 'today');
  return startDate < today;
}

/**
 * Which way to stop a medication or care routine (§7.1, alsli-lite-docs#109): 'end' when it has
 * history (startDate < today) or any of its rows is logged, else 'remove'. Exactly one of Remove and
 * End is allowed, so stopping is never a dead end, at any clock. `hasLoggedRow` is true when any
 * row of the item, on any date, is logged (isDoseLogged / isSessionLogged). hasHistory itself still
 * pins the start date for edits.
 */
export function stopAction(
  startDate: string,
  today: string,
  hasLoggedRow: boolean,
): 'remove' | 'end' {
  return hasHistory(startDate, today) || hasLoggedRow ? 'end' : 'remove';
}

/**
 * Without history, a logged row today stops the start moving past today (§7.1 "rows exist from
 * start_date"): otherwise has-history stays false tomorrow and Remove would delete that logged row.
 */
function assertStartNotPastLoggedToday<Row extends SlotRow>(
  rows: Row[],
  today: string,
  newStart: string,
  isLogged: (row: Row) => boolean,
): void {
  if (newStart <= today) return;
  if (rows.some((row) => row.date === today && isLogged(row))) {
    throw new InvalidInputError(
      'Today is already logged, so the start cannot move past today.',
    );
  }
}

function laterOf(a: string, b: string | undefined): string {
  return b !== undefined && b > a ? b : a;
}

// ---------- the core (unexported) ----------

interface CoreArgs<Row extends SlotRow, New extends SlotRow> {
  today: string;
  slot: Slot;
  rows: Row[];
  candidates: New[];
  isLogged: (row: Row) => boolean;
  isIdentical: (row: Row, candidate: New) => boolean;
}

interface CorePlan<Row, New> {
  keep: Row[];
  delete: Row[];
  insert: New[];
}

/**
 * The edit rule (§7.3), day by day. Past days: rows never touched, candidates inserted only into a
 * free slot (the backfill, R14). Logged rows are always kept. Other days: an unlogged row identical
 * to its candidate is kept, other unlogged rows are deleted, candidates in a free slot are inserted.
 * With the time slot, today is capped (R12): taken doses count first and only the latest
 * max(0, |N| - |T|) new times not held by a taken dose are planned today.
 */
function planEdit<Row extends SlotRow, New extends SlotRow>(
  args: CoreArgs<Row, New>,
): CorePlan<Row, New> {
  const { today, slot, rows, candidates, isLogged, isIdentical } = args;
  const keep: Row[] = [];
  const del: Row[] = [];
  const insert: New[] = [];

  const pastSlots = new Set<string>();
  const rowsByDate = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.date < today) {
      pastSlots.add(slotKey(row, slot));
      continue;
    }
    const list = rowsByDate.get(row.date) ?? [];
    list.push(row);
    rowsByDate.set(row.date, list);
  }
  const candidatesByDate = new Map<string, New[]>();
  for (const candidate of candidates) {
    if (candidate.date < today) {
      if (!pastSlots.has(slotKey(candidate, slot))) insert.push(candidate);
      continue;
    }
    const list = candidatesByDate.get(candidate.date) ?? [];
    list.push(candidate);
    candidatesByDate.set(candidate.date, list);
  }

  const dates = new Set([...rowsByDate.keys(), ...candidatesByDate.keys()]);
  for (const date of dates) {
    const dayRows = rowsByDate.get(date) ?? [];
    let dayCandidates = candidatesByDate.get(date) ?? [];

    if (slot === 'time' && date === today) {
      const takenTimes = new Set(
        dayRows.filter(isLogged).map((row) => row.timeOfDay),
      );
      const openSlots = Math.max(0, dayCandidates.length - takenTimes.size);
      const available = dayCandidates
        .filter((candidate) => !takenTimes.has(candidate.timeOfDay))
        .sort(byDateThenTime);
      dayCandidates = available.slice(available.length - openSlots);
    }

    const candidateBySlot = new Map(
      dayCandidates.map((c) => [slotKey(c, slot), c] as const),
    );
    const held = new Set<string>();
    for (const row of dayRows) {
      const key = slotKey(row, slot);
      const candidate = candidateBySlot.get(key);
      if (
        isLogged(row) ||
        (candidate !== undefined && isIdentical(row, candidate))
      ) {
        keep.push(row);
        held.add(key);
      } else {
        del.push(row);
      }
    }
    for (const candidate of dayCandidates) {
      if (!held.has(slotKey(candidate, slot))) insert.push(candidate);
    }
  }

  return {
    keep: keep.sort(byDateThenTime),
    delete: del.sort(byDateThenTime),
    insert: insert.sort(byDateThenTime),
  };
}

function same(a: unknown, b: unknown): boolean {
  return (a ?? null) === (b ?? null);
}

// ---------- medications ----------

/** The edit rule (§7.3) for a medication: the time is the slot, capped on today (R12). */
export function planMedicationEdit(
  args: PlanEditArgs<StoredMedication, MedicationRegimen, ExistingDose>,
): DoseEditPlan {
  assertArgs(args);
  const { today, stored, regimen, rows } = args;
  assertDate(today, 'today');
  assertStored(stored, false);
  assertRegimen(regimen);
  assertDate(regimen.startDate, 'startDate');
  if (!hasText(regimen.dosage))
    throw new InvalidInputError('dosage must not be blank.');
  assertOptionalText(
    regimen.instructions,
    'instructions must be text or null.',
  );
  assertRows<ExistingDose>(rows, 'time');

  const history = stored !== null && stored.startDate < today;
  if (history && regimen.startDate !== stored.startDate) {
    throw new InvalidInputError(
      'The start date cannot change once there is history.',
    );
  }
  if (!history)
    assertStartNotPastLoggedToday(rows, today, regimen.startDate, isDoseLogged);

  const startDate = history ? stored.startDate : regimen.startDate;
  const schedule = {
    startDate,
    endDate: stored?.endDate ?? null,
    times: regimen.times,
  };
  // nextDoseDate validates the times (missing, non-array, not HH:MM, repeated) before anything else.
  const nextOccurrence = nextDoseDate(schedule, addDays(today, 1));
  const generatedThrough = laterOf(
    generationHorizon(today, nextOccurrence),
    stored?.generatedThrough,
  );
  const instructions = regimen.instructions ?? null;
  const candidates: NewDose[] = dosesInRange(
    schedule,
    history ? today : startDate,
    generatedThrough,
  ).map((slot) => ({ ...slot, dosage: regimen.dosage, instructions }));

  const plan = planEdit({
    today,
    slot: 'time',
    rows,
    candidates,
    isLogged: isDoseLogged,
    isIdentical: (row, c) =>
      row.dosage === c.dosage && same(row.instructions, c.instructions),
  });
  return { today, startDate, generatedThrough, nextOccurrence, ...plan };
}

// ---------- routines and appointments (the day is the slot, R11) ----------

interface ScheduleBasis {
  history: boolean;
  startDate: string;
  scheduleFrom: string;
  rule: RepeatRule | null;
  nextOccurrence: string | null;
  generatedThrough: string;
  dates: string[];
}

/** History, anchor and start rules shared by routines and appointments, then the candidate dates. */
function scheduleBasis<Row extends SlotRow>(
  today: string,
  stored: StoredSchedule | null,
  scheduleFrom: string,
  inputRule: RepeatRule | null,
  rows: Row[],
  isLogged: (row: Row) => boolean,
): ScheduleBasis {
  const history = stored !== null && stored.startDate < today;
  if (history && scheduleFrom !== stored.scheduleFrom && scheduleFrom < today) {
    throw new InvalidInputError(
      'A schedule with history can only restart today or later.',
    );
  }
  if (!history)
    assertStartNotPastLoggedToday(rows, today, scheduleFrom, isLogged);

  const rule =
    inputRule == null ? null : normalizeRule(inputRule, scheduleFrom);
  const startDate = history ? stored.startDate : scheduleFrom;
  const endDate = stored?.endDate ?? null;

  const next = nextOnOrAfter(rule, scheduleFrom, addDays(today, 1));
  const nextOccurrence =
    next !== null && endDate !== null && next > endDate ? null : next;
  const generatedThrough = laterOf(
    generationHorizon(today, nextOccurrence),
    stored?.generatedThrough,
  );
  const to =
    endDate !== null && endDate < generatedThrough ? endDate : generatedThrough;
  const dates = occurrencesInRange(
    rule,
    scheduleFrom,
    history ? today : startDate,
    to,
  );
  return {
    history,
    startDate,
    scheduleFrom,
    rule,
    nextOccurrence,
    generatedThrough,
    dates,
  };
}

/** The edit rule for a care routine: the day is the slot (R11). */
export function planCareRoutineEdit(
  args: PlanEditArgs<StoredSchedule, CareRoutineRegimen, ExistingSession>,
): SessionEditPlan {
  assertArgs(args);
  const { today, stored, regimen, rows } = args;
  assertDate(today, 'today');
  assertStored(stored, true);
  assertRegimen(regimen);
  assertDate(regimen.scheduleFrom, 'scheduleFrom');
  assertCareRoutineRule(regimen.rule);
  assertTime(regimen.timeOfDay);
  assertDuration(regimen.durationMinutes);
  assertOptionalText(
    regimen.instructions,
    'instructions must be text or null.',
  );
  assertRows<ExistingSession>(rows, 'day');

  const basis = scheduleBasis(
    today,
    stored,
    regimen.scheduleFrom,
    regimen.rule,
    rows,
    isSessionLogged,
  );
  const durationMinutes = regimen.durationMinutes ?? null;
  const instructions = regimen.instructions ?? null;
  const candidates: NewSession[] = basis.dates.map((date) => ({
    date,
    timeOfDay: regimen.timeOfDay,
    durationMinutes,
    instructions,
  }));

  const plan = planEdit({
    today,
    slot: 'day',
    rows,
    candidates,
    isLogged: isSessionLogged,
    isIdentical: (row, c) =>
      row.timeOfDay === c.timeOfDay &&
      same(row.durationMinutes, c.durationMinutes) &&
      same(row.instructions, c.instructions),
  });
  return {
    today,
    startDate: basis.startDate,
    generatedThrough: basis.generatedThrough,
    nextOccurrence: basis.nextOccurrence,
    scheduleFrom: basis.scheduleFrom,
    rule: basis.rule,
    ...plan,
  };
}

/** The edit rule for an appointment (one-off or series): the day is the slot (R11); prep notes move (R9, R25). */
export function planAppointmentEdit(
  args: PlanEditArgs<StoredSchedule, AppointmentRegimen, ExistingVisit>,
): VisitEditPlan {
  assertArgs(args);
  const { today, stored, regimen, rows } = args;
  assertDate(today, 'today');
  assertStored(stored, true);
  assertRegimen(regimen);
  assertDate(regimen.scheduleFrom, 'scheduleFrom');
  assertAppointmentRule(regimen.rule);
  assertTime(regimen.timeOfDay);
  assertText(regimen.providerName, 'providerName must be text.');
  assertText(regimen.location, 'location must be text.');
  if (!MODALITIES.includes(regimen.modality as string)) {
    throw new InvalidInputError('modality must be in_person or telehealth.');
  }
  assertRows<ExistingVisit>(rows, 'day');
  // Validates every outcome up front, so a bad row is refused before anything is planned.
  for (const row of rows) isVisitLogged(row);

  const basis = scheduleBasis(
    today,
    stored,
    regimen.scheduleFrom,
    regimen.rule,
    rows,
    isVisitLogged,
  );
  const candidates: NewVisit[] = basis.dates.map((date) => ({
    date,
    timeOfDay: regimen.timeOfDay,
    providerName: regimen.providerName,
    location: regimen.location,
    modality: regimen.modality,
    prepNotes: null,
  }));

  const plan = planEdit({
    today,
    slot: 'day',
    rows,
    candidates,
    isLogged: isVisitLogged,
    isIdentical: (row, c) =>
      row.timeOfDay === c.timeOfDay &&
      row.providerName === c.providerName &&
      row.location === c.location &&
      row.modality === c.modality,
  });
  const { prepNotesUpdates, prepNotesMoves } = movePrepNotes(today, plan);
  return {
    today,
    startDate: basis.startDate,
    generatedThrough: basis.generatedThrough,
    nextOccurrence: basis.nextOccurrence,
    scheduleFrom: basis.scheduleFrom,
    rule: basis.rule,
    ...plan,
    prepNotesUpdates,
    prepNotesMoves,
  };
}

/**
 * R9, R25: a deleted visit's prep notes go to the new visit on the same date (carried in its
 * prepNotes, not listed as a move); else to the series' first unlogged visit from today on after
 * the save, new or kept, even when it is earlier than the deleted date; else they are deleted and
 * listed with toDate null. Notes on one visit are joined oldest first with a blank line, the
 * target's own notes in date order with them. Mutates plan.insert's prepNotes.
 */
function movePrepNotes(
  today: string,
  plan: CorePlan<ExistingVisit, NewVisit>,
): Pick<VisitEditPlan, 'prepNotesUpdates' | 'prepNotesMoves'> {
  const insertByDate = new Map(
    plan.insert.map((visit) => [visit.date, visit] as const),
  );
  const moving: { date: string; notes: string }[] = [];
  for (const row of plan.delete) {
    if (!hasText(row.prepNotes)) continue;
    const sameDate = insertByDate.get(row.date);
    if (sameDate !== undefined) sameDate.prepNotes = row.prepNotes;
    else moving.push({ date: row.date, notes: row.prepNotes });
  }
  if (moving.length === 0) return { prepNotesUpdates: [], prepNotesMoves: [] };

  const keptTarget = plan.keep.find(
    (row) => row.date >= today && !isVisitLogged(row),
  );
  const newTarget = plan.insert.find((visit) => visit.date >= today);
  const target =
    keptTarget !== undefined &&
    (newTarget === undefined || keptTarget.date < newTarget.date)
      ? keptTarget
      : newTarget;

  if (target === undefined) {
    return {
      prepNotesUpdates: [],
      prepNotesMoves: moving.map((m) => ({
        fromDate: m.date,
        toDate: null,
        notes: m.notes,
      })),
    };
  }

  const parts = [...moving];
  if (hasText(target.prepNotes))
    parts.push({ date: target.date, notes: target.prepNotes });
  parts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const joined = parts.map((part) => part.notes).join('\n\n');

  const prepNotesUpdates: VisitEditPlan['prepNotesUpdates'] = [];
  if (target === keptTarget)
    prepNotesUpdates.push({ id: keptTarget.id, prepNotes: joined });
  else target.prepNotes = joined;

  return {
    prepNotesUpdates,
    prepNotesMoves: moving.map((m) => ({
      fromDate: m.date,
      toDate: target.date,
      notes: m.notes,
    })),
  };
}

// ---------- ending ----------

function planEnd<Row extends SlotRow>(
  args: {
    today: string;
    stored: { startDate: string; endDate?: string | null };
    rows: Row[];
  },
  slot: Slot,
  isLogged: (row: Row) => boolean,
): EndPlan<Row> {
  assertArgs(args);
  const { today, stored, rows } = args;
  assertDate(today, 'today');
  assertStoredPresent(stored);
  assertDate(stored.startDate, 'stored.startDate');
  if (stored.endDate != null) assertDate(stored.endDate, 'stored.endDate');
  assertRows<Row>(rows, slot);
  const current = rows.filter((row) => row.date >= today).sort(byDateThenTime);
  // `rows` are the loader's rows dated today or later. That is enough to see a logged row: one
  // dated before today implies startDate < today, which is history already.
  if (
    stopAction(
      stored.startDate,
      today,
      current.some((row) => isLogged(row)),
    ) === 'remove'
  ) {
    throw new InvalidInputError(
      'This has no history, so it is removed, not ended.',
    );
  }

  // The day before today, but never before the day before the start: with the clock set back
  // (today < start) the column CHECK end_date >= start_date - 1 would otherwise fail.
  const yesterday = addDays(today, -1);
  const dayBeforeStart = addDays(stored.startDate, -1);
  const lastDay = yesterday > dayBeforeStart ? yesterday : dayBeforeStart;
  const endDate =
    stored.endDate != null && stored.endDate < lastDay
      ? stored.endDate
      : lastDay;
  return {
    endDate,
    keep: current.filter((row) => isLogged(row)),
    delete: current.filter((row) => !isLogged(row)),
  };
}

/**
 * Discontinue (§7.1, G22). Refuses a medication that stopAction says to remove (no history, nothing
 * logged). A logged row today keeps it endable even when it started today.
 */
export function planMedicationEnd(args: {
  today: string;
  stored: StoredMedication;
  rows: ExistingDose[];
}): EndPlan<ExistingDose> {
  return planEnd(args, 'time', isDoseLogged);
}

/** End a care routine; same rule. Appointments end only through their repeat rule (§7.1). */
export function planCareRoutineEnd(args: {
  today: string;
  stored: StoredSchedule;
  rows: ExistingSession[];
}): EndPlan<ExistingSession> {
  return planEnd(args, 'day', isSessionLogged);
}
