import { CARE_PARTNER_RELATIONS } from '@alsli-lite/shared/dist/profile/patientProfile';

import type { CarePartnerRelation } from '../../gql/graphql';

// One label map for every screen that shows a relationship (labels keep the retired value, so a
// patient saved earlier still reads right).
export const RELATION_LABELS: Record<CarePartnerRelation, string> = {
  SPOUSE_PARTNER: 'Spouse / Partner',
  FAMILY_MEMBER: 'Family member',
  CARE_PROFESSIONAL: 'Care professional',
  FRIEND_ADVOCATE: 'Friend / Advocate',
};

// Story #144: "Care professional" is no longer offered. It stays a valid stored value (the
// database CHECK and the save rule in @alsli-lite/shared accept it), so a patient saved with it
// keeps seeing it as the selected choice.
const RETIRED: readonly CarePartnerRelation[] = ['CARE_PROFESSIONAL'];

// The relationships a person can pick from: the shared list minus the retired ones, plus the
// retired value only when it is the one currently saved.
export function relationOptions(
  current: CarePartnerRelation | null | undefined,
): CarePartnerRelation[] {
  return (CARE_PARTNER_RELATIONS as readonly CarePartnerRelation[]).filter(
    (relation) => !RETIRED.includes(relation) || relation === current,
  );
}
