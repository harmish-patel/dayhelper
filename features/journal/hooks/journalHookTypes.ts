// What both halves of the Journal hooks share (the Apollo ones, *.connected.ts, and the SQLite
// ones, *.local.ts), so neither half imports the other and the screens import from one place.
// No data code lives here.
// The reflection rules only (not the package index, which pulls in Node-only code).
import {
  normalizeJournalEntryInput,
  parseTopics,
} from '@alsli-lite/shared/dist/journal/reflection';
// The one-tap preset rule, also by its own file path.
import {
  QUICK_CHECK_IN_PRESETS,
  type QuickCheckInPreset,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';

export type Feeling = 'GOOD' | 'MODERATE' | 'DIFFICULT';

export const JOURNAL_SAVE_ERROR = 'Could not save your reflection. Try again.';

// What the reflection form holds. `topicsLine` is the topics text field as typed.
export type ReflectionDraft = {
  feeling: Feeling;
  energy: number;
  symptoms: string[];
  note: string;
  topicsLine: string;
};

// The shared rules' refusal for a draft (its own words, e.g. a note over 10,000 characters), or
// null when the draft is fine. The form shows it before saving, so the person sees why.
export function reflectionDraftError(draft: ReflectionDraft): string | null {
  try {
    normalizeJournalEntryInput({
      feeling: draft.feeling,
      note: draft.note,
      energy: draft.energy,
      symptoms: draft.symptoms,
      topics: parseTopics(draft.topicsLine),
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : JOURNAL_SAVE_ERROR;
  }
}

export const QUICK_CHECK_IN_ERROR =
  'Could not save the check-in. Check your connection and try again.';

export { QUICK_CHECK_IN_PRESETS, type QuickCheckInPreset };
