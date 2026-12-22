// The one-tap check-in: the six presets as data, and what a day's entry becomes when one is tapped.
// Pure: it throws the plain InvalidInputError.

import { InvalidInputError } from '../date/errors';
import type { JournalEntryInput } from './reflection';

export type QuickCheckInPresetId =
  'GOOD_ENERGY' | 'TIRED' | 'SLEPT_BADLY' | 'STRESSED' | 'HEADACHE' | 'PAIN';

export interface QuickCheckInPreset {
  id: QuickCheckInPresetId;
  label: string;
  energy: number;
  symptom: string | null;
  noteLine: string;
}

// The parts of a day's entry a preset may change. The feeling is not one of them: only the person
// rates the day.
export type QuickCheckInDraft = Pick<
  JournalEntryInput,
  'note' | 'energy' | 'symptoms'
>;

function preset(
  id: QuickCheckInPresetId,
  label: string,
  energy: number,
  symptom: string | null,
): QuickCheckInPreset {
  return {
    id,
    label,
    energy,
    symptom,
    noteLine: `Quick check-in: ${label}.`,
  };
}

export const QUICK_CHECK_IN_PRESETS: readonly QuickCheckInPreset[] = [
  preset('GOOD_ENERGY', 'Good energy today', 4, null),
  preset('TIRED', 'Tired today', 2, 'Fatigue'),
  preset('SLEPT_BADLY', 'Slept badly', 2, 'Poor sleep'),
  preset('STRESSED', 'Stressed today', 3, 'Stress'),
  preset('HEADACHE', 'Headache', 3, 'Headache'),
  preset('PAIN', 'Pain or soreness', 3, 'Pain'),
];

/**
 * What a day's entry becomes when a preset is tapped. The preset's energy replaces the draft's. Its
 * symptom (if any) is added without duplicates, existing order kept. Its note line is added once:
 * alone when the note is null or blank, otherwise after the existing note on a new line, and not at
 * all when the note already contains it. Returns a new object; `entry` is null for a day with no
 * entry. Throws InvalidInputError for an unknown preset id.
 */
export function applyQuickCheckIn(
  entry: QuickCheckInDraft | null,
  presetId: QuickCheckInPresetId,
): QuickCheckInDraft {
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
  return { energy: preset.energy, symptoms, note };
}
