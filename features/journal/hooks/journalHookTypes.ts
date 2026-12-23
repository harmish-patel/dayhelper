// What the Journal hooks and the screens share.
import {
  normalizeJournalEntryInput,
  parseTopics,
} from '../../../shared/rules/journal/reflection';

export const JOURNAL_SAVE_ERROR = 'Could not save your entry. Try again.';

// What the entry form holds. `topicsLine` is the topics text field as typed.
export type ReflectionDraft = {
  note: string;
  topicsLine: string;
};

// The shared rules' refusal for a draft (its own words, e.g. a note over 10,000 characters), or
// null when the draft is fine. The form shows it before saving, so the person sees why.
export function reflectionDraftError(draft: ReflectionDraft): string | null {
  try {
    normalizeJournalEntryInput({
      note: draft.note,
      topics: parseTopics(draft.topicsLine),
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : JOURNAL_SAVE_ERROR;
  }
}
