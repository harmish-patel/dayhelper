// The one-tap check-in (alsli-lite-docs#61, R37): the six presets as data, and what a day's entry
// becomes when one is tapped. Pure and dependency-free: copied unchanged into the local-only app
// (§7.4), so it throws the shared plain InvalidInputError, never a GraphQLError.

import { InvalidInputError } from '../date/errors';
import type { JournalEntryInput, JournalFeeling } from './reflection';

export type QuickCheckInPresetId =
  | 'GOOD_ENERGY'
  | 'FATIGUE'
  | 'BREATHING'
  | 'SWALLOWING_SPEECH'
  | 'CRAMPS'
  | 'HAND_WEAKNESS';

export interface QuickCheckInPreset {
  id: QuickCheckInPresetId;
  label: string;
  feeling: JournalFeeling;
  energy: number;
  symptom: string | null;
  noteLine: string;
}

export const QUICK_CHECK_IN_PRESETS: readonly QuickCheckInPreset[] = [
  {
    id: 'GOOD_ENERGY',
    label: 'Good energy today',
    feeling: 'GOOD',
    energy: 4,
    symptom: null,
    noteLine: 'Quick check-in: Good energy today.',
  },
  {
    id: 'FATIGUE',
    label: 'Fatigue higher than usual',
    feeling: 'MODERATE',
    energy: 2,
    symptom: 'Fatigue',
    noteLine: 'Quick check-in: Fatigue higher than usual.',
  },
  {
    id: 'BREATHING',
    label: 'Breathing felt harder',
    feeling: 'DIFFICULT',
    energy: 2,
    symptom: 'Breathlessness',
    noteLine: 'Quick check-in: Breathing felt harder today.',
  },
  {
    id: 'SWALLOWING_SPEECH',
    label: 'Swallowing / speech difficulty',
    feeling: 'MODERATE',
    energy: 3,
    symptom: 'Dysphagia',
    noteLine: 'Quick check-in: Swallowing or speech difficulty noticed.',
  },
  {
    id: 'CRAMPS',
    label: 'Muscle cramps / stiffness',
    feeling: 'MODERATE',
    energy: 2,
    symptom: 'Cramping',
    noteLine: 'Quick check-in: Muscle cramps or stiffness noticed.',
  },
  {
    id: 'HAND_WEAKNESS',
    label: 'Hand weakness noticed',
    feeling: 'MODERATE',
    energy: 3,
    symptom: 'Hand weakness',
    noteLine: 'Quick check-in: Hand weakness noticed.',
  },
];

/**
 * What a day's entry becomes when a preset is tapped. The preset's feeling and energy replace the
 * entry's. Its symptom (if any) is added without duplicates, existing order kept. Its note line is
 * added once: alone when the note is null or blank, otherwise after the existing note on a new
 * line, and not at all when the note already contains it. Topics are kept. Returns a new object;
 * `entry` is null for a day with no entry. Throws InvalidInputError for an unknown preset id.
 */
export function applyQuickCheckIn(
  entry: JournalEntryInput | null,
  presetId: QuickCheckInPresetId,
): JournalEntryInput {
  const preset = QUICK_CHECK_IN_PRESETS.find(
    (candidate) => candidate.id === presetId,
  );
  if (!preset) {
    throw new InvalidInputError('Unknown quick check-in preset.');
  }
  const symptoms = [...(entry?.symptoms ?? [])];
  if (preset.symptom !== null && !symptoms.includes(preset.symptom)) {
    symptoms.push(preset.symptom);
  }
  const existing = entry?.note ?? '';
  let note: string;
  if (existing.trim() === '') {
    note = preset.noteLine;
  } else if (existing.includes(preset.noteLine)) {
    note = existing;
  } else {
    note = `${existing}\n${preset.noteLine}`;
  }
  return {
    ...(entry ?? {}),
    feeling: preset.feeling,
    energy: preset.energy,
    symptoms,
    note,
    topics: entry?.topics ? [...entry.topics] : entry?.topics,
  };
}
