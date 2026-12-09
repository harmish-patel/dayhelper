import type { MedicationInput } from '../../../gql/graphql';
import { editLine, LABELS_ONLY } from './medicationEditLine';

// The release build hides the dose and the category (issue #142); this file covers the behaviour with them on.
jest.mock('../../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

const TODAY = '2026-11-29';
const ORIGINAL: MedicationInput = {
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  prescriber: 'Care team',
  refillDate: null,
  frequencyLabel: 'Three times daily',
  dosage: '10 mg',
  instructions: null,
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
};

type Row = [string, boolean, string, string];
const preview = (
  rows: Row[],
  firstChangedDate: string | null = null,
  backfillFrom: string | null = null,
) => ({
  __typename: 'MedicationChangePreview' as const,
  firstChangedDate,
  backfillFrom,
  today: rows.map(([timeOfDay, taken, change, dosage]) => ({
    __typename: 'PlannedDose' as const,
    timeOfDay,
    taken,
    dosage,
    change: change as never,
  })),
});

describe('editLine', () => {
  it('criterion 4: a taken dose keeps its old dose, the rest change', () => {
    const input = { ...ORIGINAL, dosage: '20 mg' };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview([
        ['07:00', true, 'KEPT_LOGGED', '10 mg'],
        ['13:00', false, 'REPLACED', '20 mg'],
        ['19:00', false, 'REPLACED', '20 mg'],
      ]),
    );
    expect(line).toBe(
      'Takes effect today: 7:00 AM was already taken at 10 mg; 1:00 PM and 7:00 PM today change to 20 mg.',
    );
  });

  it('criterion 5: a taken time that moves starts tomorrow', () => {
    const input = { ...ORIGINAL, scheduleTimes: ['08:00', '13:00', '19:00'] };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview(
        [
          ['07:00', true, 'KEPT_LOGGED', '10 mg'],
          ['13:00', false, 'UNCHANGED', '10 mg'],
          ['19:00', false, 'UNCHANGED', '10 mg'],
        ],
        '2026-11-30',
      ),
    );
    expect(line).toBe(
      '7:00 AM was already taken today, so 8:00 AM starts tomorrow, Mon, Nov 30.',
    );
  });

  it('criterion 6: two taken doses, the new schedule starts tomorrow', () => {
    const input = {
      ...ORIGINAL,
      frequencyLabel: 'Once daily',
      scheduleTimes: ['19:00'],
    };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview(
        [
          ['07:00', true, 'KEPT_LOGGED', '10 mg'],
          ['13:00', true, 'KEPT_LOGGED', '10 mg'],
          ['19:00', false, 'REMOVED', '10 mg'],
        ],
        '2026-11-30',
      ),
    );
    expect(line).toBe(
      "2 doses already taken today, so the new schedule starts tomorrow, Mon, Nov 30. Today's 7:00 PM dose is removed.",
    );
  });

  it('criterion 6: same line when the server dates the first change as today', () => {
    const input = {
      ...ORIGINAL,
      frequencyLabel: 'Once daily',
      scheduleTimes: ['19:00'],
    };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview(
        [
          ['07:00', true, 'KEPT_LOGGED', '10 mg'],
          ['13:00', true, 'KEPT_LOGGED', '10 mg'],
          ['19:00', false, 'REMOVED', '10 mg'],
        ],
        TODAY,
      ),
    );
    expect(line).toBe(
      "2 doses already taken today, so the new schedule starts tomorrow, Mon, Nov 30. Today's 7:00 PM dose is removed.",
    );
  });

  it('criterion 7: doses added today next to a taken one', () => {
    const original = { ...ORIGINAL, scheduleTimes: ['09:00'] };
    const input = { ...original, scheduleTimes: ['09:00', '13:00', '21:00'] };
    const line = editLine(
      input,
      original,
      TODAY,
      preview([
        ['09:00', true, 'KEPT_LOGGED', '10 mg'],
        ['13:00', false, 'ADDED', '10 mg'],
        ['21:00', false, 'ADDED', '10 mg'],
      ]),
    );
    expect(line).toBe(
      'Takes effect today: 9:00 AM was already taken; 1:00 PM and 9:00 PM are added today.',
    );
  });

  it('criterion 8: labels only change no doses or times', () => {
    const input = { ...ORIGINAL, name: 'Baclofen (Lioresal)' };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview([
        ['07:00', false, 'UNCHANGED', '10 mg'],
        ['13:00', false, 'UNCHANGED', '10 mg'],
        ['19:00', false, 'UNCHANGED', '10 mg'],
      ]),
    );
    expect(line).toBe(LABELS_ONLY);
  });

  it('criterion 16: a start moved later shows the start line, not taken doses', () => {
    const original = { ...ORIGINAL, startDate: '2026-12-02' };
    const input = { ...original, startDate: '2026-12-01' };
    const line = editLine(input, original, TODAY, preview([], '2026-12-01'));
    expect(line).toBe('Starts Tue, Dec 1. Nothing changes before then.');
  });

  it('a start moved earlier names the days that show as not taken', () => {
    const original = { ...ORIGINAL, startDate: '2026-11-30' };
    const input = { ...original, startDate: '2026-11-25' };
    const p = preview(
      [['07:00', false, 'ADDED', '10 mg']],
      '2026-11-25',
      '2026-11-25',
    );
    expect(editLine(input, original, TODAY, p)).toBe(
      'Starts Wed, Nov 25. Doses from Nov 25 to yesterday will show as not taken until you tick them.',
    );
  });

  it('a dose change with every dose of today taken starts tomorrow', () => {
    const input = { ...ORIGINAL, dosage: '20 mg' };
    const line = editLine(
      input,
      ORIGINAL,
      TODAY,
      preview(
        [
          ['07:00', true, 'KEPT_LOGGED', '10 mg'],
          ['13:00', true, 'KEPT_LOGGED', '10 mg'],
          ['19:00', true, 'KEPT_LOGGED', '10 mg'],
        ],
        '2026-11-30',
      ),
    );
    expect(line).toBe(
      'Nothing changes today: the doses already taken stay as they were, and the new dose starts tomorrow, Mon, Nov 30.',
    );
  });

  it('a not-started medication with changed times has no taken doses to report', () => {
    const original = { ...ORIGINAL, startDate: '2026-12-05' };
    const input = { ...original, scheduleTimes: ['08:00'] };
    const line = editLine(input, original, TODAY, preview([], '2026-12-05'));
    expect(line).toBe(
      'Nothing changes today: the new dose and times start Sat, Dec 5.',
    );
  });
});
