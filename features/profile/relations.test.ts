import { RELATION_LABELS, relationOptions } from './relations';

describe('relationship choices (issue #144)', () => {
  it('criterion 5: "Care professional" is not offered to a new or other patient', () => {
    for (const current of [null, undefined, 'FAMILY_MEMBER' as const]) {
      const options = relationOptions(current);
      expect(options).not.toContain('CARE_PROFESSIONAL');
      expect(options.map((o) => RELATION_LABELS[o])).toEqual([
        'Spouse / Partner',
        'Family member',
        'Friend / Advocate',
      ]);
    }
  });

  it('criterion 5: a patient saved with "Care professional" still sees it, and it still has a label', () => {
    expect(relationOptions('CARE_PROFESSIONAL')).toContain('CARE_PROFESSIONAL');
    expect(RELATION_LABELS.CARE_PROFESSIONAL).toBe('Care professional');
  });
});
