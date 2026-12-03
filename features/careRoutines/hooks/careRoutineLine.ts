import type {
  CareRoutineInput,
  PreviewCareRoutineChangeQuery,
} from '../../../gql/graphql';
import { formatDate, formatTimeOfDay } from '../../../shared/utils/date';

type Preview = PreviewCareRoutineChangeQuery['previewCareRoutineChange'];

export const PREVIEW_ERROR = 'Could not check when this change takes effect.';

const WEEKDAY_DATE = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
} as const;
const SHORT_DATE = { month: 'short', day: 'numeric' } as const;

// The live line above the title: what saving now would do, from the server's dry run of the same
// rule the save uses (the words are the app's, the decision is the server's). Null until the dry
// run has answered.
export function startLine(
  startDate: string,
  today: string,
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  if (startDate === today) {
    return preview.today
      ? `Starts today: the first session is today at ${formatTimeOfDay(preview.today.timeOfDay)}.`
      : 'Starts today.';
  }
  const start = `Starts ${formatDate(startDate, WEEKDAY_DATE)}.`;
  if (startDate > today) return `${start} Nothing changes before then.`;
  if (preview.backfillFrom) {
    return `${start} Sessions from ${formatDate(preview.backfillFrom, SHORT_DATE)} to yesterday will show as skipped until you tick them.`;
  }
  return start;
}

export const NO_CHANGE_YET =
  'No change to times or days yet. Past sessions keep what was prescribed then.';
export const LABELS_ONLY =
  'No change to times or days. The new title shows on every day, past days included.';

// The edit sheet's live line: what saving now would do, from the server's dry run of the same
// planner the save uses (the words are the app's, the decision is the server's). `original` is
// the routine as stored, in the same shape as `input`; null until the dry run has answered.
export function editLine(
  input: CareRoutineInput,
  original: CareRoutineInput,
  today: string,
  preview: Preview | undefined,
  options: { hasHistory: boolean; pickedDate: string | null },
): string | null {
  if (!preview) return null;
  // A routine that has not started can have its start date moved: say that, as the add sheet does.
  if (options.pickedDate && !options.hasHistory) {
    return startLine(input.scheduleFrom, today, preview);
  }
  const first = preview.firstChangedDate;
  if (!first) {
    const label =
      input.title !== original.title || input.category !== original.category;
    return label ? LABELS_ONLY : NO_CHANGE_YET;
  }
  const row = preview.today;
  if (row?.logged && row.change === 'KEPT_LOGGED') {
    return `Today's session is already logged, so changes start with the next one: ${formatDate(first, WEEKDAY_DATE)}.`;
  }
  if (row?.change === 'REPLACED') {
    // Only a new time is a move; a change to duration or instructions just takes effect.
    return input.timeOfDay === original.timeOfDay
      ? 'Takes effect today.'
      : `Takes effect today: today's session moves to ${formatTimeOfDay(row.timeOfDay)}.`;
  }
  return `Changes start ${formatDate(first, WEEKDAY_DATE)}.`;
}
