import { InvalidInputError } from '../date/errors';
import {
  applyQuickCheckIn,
  QUICK_CHECK_IN_PRESETS,
  type QuickCheckInPresetId,
} from './quickCheckIn';

const EXPECTED: [QuickCheckInPresetId, string, number, string | null][] = [
  ['GOOD_ENERGY', 'Good energy today', 4, null],
  ['TIRED', 'Tired today', 2, 'Fatigue'],
  ['SLEPT_BADLY', 'Slept badly', 2, 'Poor sleep'],
  ['STRESSED', 'Stressed today', 3, 'Stress'],
  ['HEADACHE', 'Headache', 3, 'Headache'],
  ['PAIN', 'Pain or soreness', 3, 'Pain'],
];

describe('QUICK_CHECK_IN_PRESETS', () => {
  it('criterion 1: exactly these six check-ins, each with its line, energy level and symptom, and no feeling', () => {
    expect(QUICK_CHECK_IN_PRESETS).toEqual(
      EXPECTED.map(([id, label, energy, symptom]) => ({
        id,
        label,
        energy,
        symptom,
        noteLine: `Quick check-in: ${label}.`,
      })),
    );
  });
});

describe('applyQuickCheckIn', () => {
  it.each(EXPECTED)(
    'criterion 1: with no entry, %s gives the line, energy and symptom, and no feeling',
    (id, label, energy, symptom) => {
      expect(applyQuickCheckIn(null, id)).toEqual({
        energy,
        symptoms: symptom === null ? [] : [symptom],
        note: `Quick check-in: ${label}.`,
      });
    },
  );

  it('adds the symptom without duplicates and the note line on a new line', () => {
    const result = applyQuickCheckIn(
      { symptoms: ['Pain'], note: 'A long day' },
      'TIRED',
    );
    expect(result.symptoms).toEqual(['Pain', 'Fatigue']);
    expect(result.note).toBe('A long day\nQuick check-in: Tired today.');
    expect(
      applyQuickCheckIn({ symptoms: ['Fatigue'] }, 'TIRED').symptoms,
    ).toEqual(['Fatigue']);
  });

  it('a blank note counts as no note', () => {
    expect(applyQuickCheckIn({ note: '  \n ' }, 'HEADACHE').note).toBe(
      'Quick check-in: Headache.',
    );
  });

  it.each(EXPECTED)(
    'criterion 6: applying %s twice leaves note, symptoms and energy unchanged',
    (id) => {
      const once = applyQuickCheckIn({ note: 'A long day' }, id);
      expect(applyQuickCheckIn(once, id)).toEqual(once);
    },
  );

  it('does not change the entry passed in', () => {
    const entry = { symptoms: ['Pain'], note: 'x' };
    const snapshot = JSON.parse(JSON.stringify(entry));
    applyQuickCheckIn(entry, 'STRESSED');
    expect(entry).toEqual(snapshot);
  });

  it('refuses an unknown preset id with InvalidInputError', () => {
    const run = () => applyQuickCheckIn(null, 'NOPE' as QuickCheckInPresetId);
    expect(run).toThrow(InvalidInputError);
  });
});
