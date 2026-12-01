import type { PreviewCareRoutineChangeQuery } from '../../gql/graphql';
import { formatDate, formatTimeOfDay } from '../../utils/date';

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
