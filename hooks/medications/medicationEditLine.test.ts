import type { MedicationInput } from '../../gql/graphql';
import { editLine, LABELS_ONLY } from './medicationEditLine';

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
const preview = (rows: Row[], firstChangedDate: string | null = null) => ({
  __typename: 'MedicationChangePreview' as const,
  firstChangedDate,
  backfillFrom: null,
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
});
