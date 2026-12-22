import type {
  MedicationInput,
  MedicationChangeData,
} from '../../../shared/types';
import {
  formatDate,
  formatTimeOfDay,
  parseDate,
  toISODateString,
} from '../../../shared/utils/date';
import { SHOW_MEDICATION_DOSE } from '../../../shared/featureFlags';

type Preview = MedicationChangeData['previewMedicationChange'];
type Planned = Preview['today'][number];

export const NO_CHANGE_YET =
  'No change to doses or times yet. Past days in your Journal keep the doses that applied then.';
export const LABELS_ONLY =
  'No change to doses or times. The new details show on every day, past days included.';

const WEEKDAY_DATE = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
} as const;
const SHORT_DATE = { month: 'short', day: 'numeric' } as const;
function removedLine(taken: number, removed: Planned[], date: string): string {
  const gone = list(removed.map((row) => row.timeOfDay));
  return `${taken} ${taken === 1 ? 'dose' : 'doses'} already taken today, so the new schedule starts tomorrow, ${date}. Today's ${gone} ${removed.length === 1 ? 'dose is' : 'doses are'} removed.`;
}

// The live line above the name: what saving now would do, from the data layer's dry run of the same
// rule the save uses. Null until the dry run has answered.
export function startLine(
  startDate: string,
  today: string,
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  if (startDate === today) {
    const first = preview.today[0];
    return first
      ? `Starts today: the ${formatTimeOfDay(first.timeOfDay)} dose is the first one.`
      : 'Starts today.';
  }
  const start = `Starts ${formatDate(startDate, WEEKDAY_DATE)}.`;
  if (startDate > today) return `${start} Nothing changes before then.`;
  if (preview.backfillFrom) {
    return `${start} Doses from ${formatDate(preview.backfillFrom, SHORT_DATE)} to yesterday will show as not taken until you tick them.`;
  }
  return start;
}

// "7:00 AM", "7:00 AM and 1:00 PM", "7:00 AM, 1:00 PM and 7:00 PM".
function list(times: string[]): string {
  const labels = times.map(formatTimeOfDay);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

const sorted = (rows: Planned[]) =>
  [...rows].sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay));

// The doses (or times) of a medication, in the form the dry run compares: the dose and the sorted
// times, the two things a change to which affects the Journal.
export function doseSignature(input: MedicationInput): string {
  return JSON.stringify([input.dosage, [...input.scheduleTimes].sort()]);
}

// The edit sheet's live line: what saving would do, from the data layer's dry run of the same planner
// the save uses (the words are the app's, the decision is the data layer's). `original` is the
// medication as stored; null until the dry run has answered.
export function editLine(
  input: MedicationInput,
  original: MedicationInput,
  today: string,
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  // A medication that has not started can have its start date moved: say that, not the dose rules.
  if (input.startDate !== original.startDate) {
    return startLine(input.startDate, today, preview);
  }
  const rows = sorted(preview.today);
  const of = (change: Planned['change']) =>
    rows.filter((row) => row.change === change);
  const kept = of('KEPT_LOGGED');
  const replaced = of('REPLACED');
  const added = of('ADDED');
  const removed = of('REMOVED');
  const times = (list: Planned[]) => list.map((row) => row.timeOfDay);

  // The first change of dose rows is after today: a dose already taken pins today.
  const first = preview.firstChangedDate;
  if (first && first > today) {
    const date = formatDate(first, WEEKDAY_DATE);
    // Nothing of this medication is due today (it has not started): nothing was taken.
    if (rows.length === 0) {
      return `Nothing changes today: the new dose and times start ${date}.`;
    }
    if (removed.length > 0) {
      return removedLine(kept.length, removed, date);
    }
    const known = rows.map((row) => row.timeOfDay);
    const moved = input.scheduleTimes.filter((time) => !known.includes(time));
    const pinned = kept.filter(
      (row) => !input.scheduleTimes.includes(row.timeOfDay),
    );
    // Every dose of today is taken and none moves: the new dose starts tomorrow.
    if (moved.length === 0) {
      return `Nothing changes today: the doses already taken stay as they were, and the new dose starts tomorrow, ${date}.`;
    }
    const was = pinned.length > 0 ? pinned : kept;
    return `${list(times(was))} ${was.length === 1 ? 'was' : 'were'} already taken today, so ${list([...moved].sort())} ${moved.length === 1 ? 'starts' : 'start'} tomorrow, ${date}.`;
  }

  // Doses already taken today and the rest of today's doses go away: the new schedule starts
  // tomorrow (today + 1), whether or not the data layer dates the first change as today.
  if (
    kept.length > 0 &&
    removed.length > 0 &&
    replaced.length + added.length === 0
  ) {
    const next = parseDate(today);
    next.setDate(next.getDate() + 1);
    return removedLine(
      kept.length,
      removed,
      formatDate(toISODateString(next), WEEKDAY_DATE),
    );
  }

  const parts: string[] = [];
  const takenByDose = new Map<string, Planned[]>();
  for (const row of kept) {
    takenByDose.set(row.dosage, [...(takenByDose.get(row.dosage) ?? []), row]);
  }
  for (const [dosage, group] of takenByDose) {
    const at =
      !SHOW_MEDICATION_DOSE || dosage === input.dosage ? '' : ` at ${dosage}`;
    parts.push(
      `${list(times(group))} ${group.length === 1 ? 'was' : 'were'} already taken${at}`,
    );
  }
  if (replaced.length > 0) {
    parts.push(
      `${list(times(replaced))} today ${replaced.length === 1 ? 'changes' : 'change'}${SHOW_MEDICATION_DOSE ? ` to ${input.dosage}` : ''}`,
    );
  }
  if (added.length > 0) {
    parts.push(
      `${list(times(added))} ${added.length === 1 ? 'is' : 'are'} added today`,
    );
  }
  if (removed.length > 0) {
    parts.push(
      `${list(times(removed))} ${removed.length === 1 ? 'is' : 'are'} removed today`,
    );
  }
  if (replaced.length + added.length + removed.length > 0) {
    return `Takes effect today: ${parts.join('; ')}.`;
  }
  if (doseSignature(input) === doseSignature(original)) return LABELS_ONLY;
  // Every dose of today is already taken: the new regimen starts with tomorrow's.
  return 'Nothing changes today: the doses already taken stay as they were, and the new dose and times start tomorrow.';
}
