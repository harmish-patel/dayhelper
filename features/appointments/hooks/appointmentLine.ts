import type {
  AppointmentInput,
  AppointmentChangeData,
} from '../../../shared/types';
import { formatDate, formatTimeOfDay } from '../../../shared/utils/date';
import { WEEKDAYS, type AppointmentForm } from './appointmentForm';

type Preview = AppointmentChangeData['previewAppointmentChange'];

export const PREVIEW_ERROR = 'Could not check when this change takes effect.';
export const NO_CHANGE_YET =
  'No change to dates or times yet. Past appointments keep their details and outcomes.';
export const LABELS_ONLY =
  'No change to dates or times. The new title shows on every appointment, past ones included.';

const WEEKDAY_DATE = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
} as const;
const SHORT_DATE = { month: 'short', day: 'numeric' } as const;

const day = (date: string) => formatDate(date, WEEKDAY_DATE);

const FREQUENCY_WORDS = {
  DAILY: ['daily', 'day'],
  WEEKLY: ['weekly', 'week'],
  MONTHLY: ['monthly', 'month'],
  YEARLY: ['yearly', 'year'],
} as const;

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// The repeat in words: "weekly on Tuesday until Jan 26", "every 2 days, 3 occurrences".
function repeatPhrase(form: AppointmentForm, weekdays: string[]): string {
  if (form.frequency === 'NEVER') return '';
  const [name, unit] = FREQUENCY_WORDS[form.frequency];
  const interval = Number(form.interval);
  const every = interval > 1 ? `every ${interval} ${unit}s` : name;
  const days =
    form.frequency === 'WEEKLY'
      ? ` on ${joinNames(
          WEEKDAYS.filter((entry) => weekdays.includes(entry.value)).map(
            (entry) => entry.name,
          ),
        )}`
      : '';
  const ending =
    form.endType === 'DATE'
      ? ` until ${formatDate(form.endsOn, SHORT_DATE)}`
      : form.endType === 'COUNT'
        ? `, ${form.count} ${Number(form.count) === 1 ? 'occurrence' : 'occurrences'}`
        : '';
  return `${every}${days}${ending}`;
}

// The add sheet's live line: when the series starts and what it repeats ("Starts Tue, Dec 1:
// weekly on Tuesday until Jan 26."), or the one visit of a one-off. The words are the app's, the
// first date is the data layer's dry run of the same rule the save uses. Null until it has answered.
export function addLine(
  form: AppointmentForm,
  weekdays: string[],
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  if (form.frequency === 'NEVER') {
    return `One appointment on ${day(form.date)} at ${formatTimeOfDay(form.time)}.`;
  }
  const first = preview.firstChangedDate ?? form.date;
  return `Starts ${day(first)}: ${repeatPhrase(form, weekdays)}.`;
}

// The edit sheet's live line: what saving now would do, from the data layer's dry run of the same
// planner the save uses (the words are the app's, the decision is the data layer's). `original` is
// the appointment as stored, in the same shape as `input`; null until the dry run has answered.
export function editLine(
  input: AppointmentInput,
  original: AppointmentInput,
  today: string,
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  const moves = preview.prepNotesMoves;
  const deleted = moves.filter((move) => !move.toDate);
  const moved = moves.filter((move) => move.toDate);
  const movedSentences = moved
    .map(
      (move) =>
        `Notes for ${day(move.fromDate)} move to ${day(move.toDate as string)}.`,
    )
    .join(' ');

  if (deleted.length > 0) {
    const dates = joinNames(deleted.map((move) => day(move.fromDate)));
    const line = `No appointment is left in this series, so the notes for ${dates} will be deleted when you save.`;
    return movedSentences ? `${line} ${movedSentences}` : line;
  }

  const first = preview.firstChangedDate;
  let main: string;
  if (!first) {
    const label =
      input.title !== original.title ||
      input.providerName !== original.providerName ||
      input.location !== original.location ||
      input.modality !== original.modality ||
      input.notes !== original.notes;
    main = label ? LABELS_ONLY : NO_CHANGE_YET;
  } else if (preview.today?.logged && preview.today.change === 'KEPT_LOGGED') {
    main = `Today's appointment is already filled in, so changes start with the next one: ${day(first)}.`;
  } else {
    const start = first === today ? 'today' : day(first);
    main =
      input.timeOfDay !== original.timeOfDay
        ? `Changes start ${start}: appointments from then on are at ${formatTimeOfDay(input.timeOfDay)}.`
        : `Changes start ${start}.`;
  }
  return movedSentences ? `${main} ${movedSentences}` : main;
}
