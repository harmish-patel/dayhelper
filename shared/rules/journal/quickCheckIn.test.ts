import { InvalidInputError } from '../date/errors';
import {
  applyQuickCheckIn,
  QUICK_CHECK_IN_PRESETS,
  type QuickCheckInPresetId,
} from './quickCheckIn';

const EXPECTED: [
  QuickCheckInPresetId,
  string,
  string,
  number,
  string | null,
][] = [
  ['GOOD_ENERGY', 'Good energy today', 'GOOD', 4, null],
  ['FATIGUE', 'Fatigue higher than usual', 'MODERATE', 2, 'Fatigue'],
  ['BREATHING', 'Breathing felt harder', 'DIFFICULT', 2, 'Breathlessness'],
  [
    'SWALLOWING_SPEECH',
    'Swallowing / speech difficulty',
    'MODERATE',
    3,
    'Dysphagia',
  ],
  ['CRAMPS', 'Muscle cramps / stiffness', 'MODERATE', 2, 'Cramping'],
  ['HAND_WEAKNESS', 'Hand weakness noticed', 'MODERATE', 3, 'Hand weakness'],
];

describe('QUICK_CHECK_IN_PRESETS', () => {
  it('criterion 1: six presets with the exact labels, a feeling, energy 1-5, at most one symptom and a "Quick check-in: " note line', () => {
    expect(QUICK_CHECK_IN_PRESETS.map((p) => p.label)).toEqual(
      EXPECTED.map((e) => e[1]),
    );
    for (const preset of QUICK_CHECK_IN_PRESETS) {
      expect(['GOOD', 'MODERATE', 'DIFFICULT']).toContain(preset.feeling);
      expect(Number.isInteger(preset.energy)).toBe(true);
      expect(preset.energy).toBeGreaterThanOrEqual(1);
      expect(preset.energy).toBeLessThanOrEqual(5);
      expect(
        preset.symptom === null || typeof preset.symptom === 'string',
      ).toBe(true);
      expect(preset.noteLine.startsWith('Quick check-in: ')).toBe(true);
    }
  });
});

describe('applyQuickCheckIn', () => {
  it.each(EXPECTED)(
    'criterion 2: with no entry, %s gives the preset values and the note line alone',
    (id, _label, feeling, energy, symptom) => {
      const preset = QUICK_CHECK_IN_PRESETS.find((p) => p.id === id)!;
      const result = applyQuickCheckIn(null, id);
      expect(result.feeling).toBe(feeling);
      expect(result.energy).toBe(energy);
      expect(result.symptoms).toEqual(symptom === null ? [] : [symptom]);
      expect(result.note).toBe(preset.noteLine);
    },
  );

  it('criterion 3: adds the symptom without duplicates and the note line on a new line', () => {
    const entry = {
      feeling: 'GOOD',
      symptoms: ['Pain'],
      note: 'Slept badly',
    } as const;
    const result = applyQuickCheckIn(entry, 'FATIGUE');
    expect(result.symptoms).toEqual(['Pain', 'Fatigue']);
    expect(result.note).toBe(
      'Slept badly\nQuick check-in: Fatigue higher than usual.',
    );
    const again = applyQuickCheckIn(
      { feeling: 'GOOD', symptoms: ['Fatigue'] },
      'FATIGUE',
    );
    expect(again.symptoms).toEqual(['Fatigue']);
  });

  it('criterion 3: a blank note counts as no note', () => {
    expect(
      applyQuickCheckIn({ feeling: 'GOOD', note: '  \n ' }, 'CRAMPS').note,
    ).toBe('Quick check-in: Muscle cramps or stiffness noticed.');
  });

  it.each(EXPECTED)(
    'criterion 4: applying %s twice leaves note and symptoms unchanged',
    (id) => {
      const once = applyQuickCheckIn(
        { feeling: 'GOOD', note: 'Slept badly' },
        id,
      );
      const twice = applyQuickCheckIn(once, id);
      expect(twice.note).toBe(once.note);
      expect(twice.symptoms).toEqual(once.symptoms);
    },
  );

  it('criterion 5: topics are kept', () => {
    const entry = { feeling: 'GOOD', topics: ['Family', 'nutrition'] } as const;
    for (const preset of QUICK_CHECK_IN_PRESETS) {
      expect(applyQuickCheckIn(entry, preset.id).topics).toEqual([
        'Family',
        'nutrition',
      ]);
    }
  });

  it('does not change the entry passed in', () => {
    const entry = {
      feeling: 'GOOD',
      symptoms: ['Pain'],
      topics: ['A'],
      note: 'x',
    } as const;
    const snapshot = JSON.parse(JSON.stringify(entry));
    applyQuickCheckIn(entry, 'BREATHING');
    expect(entry).toEqual(snapshot);
  });

  it('refuses an unknown preset id with the shared invalid-input error', () => {
    const run = () => applyQuickCheckIn(null, 'NOPE' as QuickCheckInPresetId);
    expect(run).toThrow(InvalidInputError);
  });
});
