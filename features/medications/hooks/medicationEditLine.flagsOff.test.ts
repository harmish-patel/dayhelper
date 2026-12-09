import type { MedicationInput } from '../../../gql/graphql';
import { editLine } from './medicationEditLine';

// The release configuration (issue #142): no mock, so the dose flag is off. A stored dose never
// reaches the message, also when the rows of a day carry a dose that differs from the template.
const TODAY = '2026-11-29';
const ORIGINAL: MedicationInput = {
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  prescriber: null,
  refillDate: null,
  frequencyLabel: 'Three times daily',
  dosage: '10 mg',
  instructions: null,
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
};
const row = (
  timeOfDay: string,
  taken: boolean,
  change: string,
  dosage: string,
) => ({
  timeOfDay,
  taken,
  dosage,
  change: change as never,
});

describe('editLine with the dose flag off', () => {
  it('criterion 2: a taken dose and a changed dose name no dose in the message', () => {
    const line = editLine({ ...ORIGINAL, dosage: '20 mg' }, ORIGINAL, TODAY, {
      firstChangedDate: null,
      backfillFrom: null,
      today: [
        row('07:00', true, 'KEPT_LOGGED', '10 mg'),
        row('13:00', false, 'REPLACED', '20 mg'),
        row('19:00', false, 'REPLACED', '20 mg'),
      ],
    });
    expect(line).not.toMatch(/mg/);
    expect(line).toContain('7:00 AM was already taken');
    expect(line).toContain('1:00 PM and 7:00 PM today change');
  });
});
