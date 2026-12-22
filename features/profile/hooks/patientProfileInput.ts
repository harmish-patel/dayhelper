// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { normalizePatientProfileInput } from '@alsli-lite/shared/dist/profile/patientProfile';
import type { CarePartnerRelation } from '../../../shared/types';

// A change to the profile photo (local app only): a new picture (the picker's resized JPEG), or
// none. Absent on a form means keep what is there. Same shape as localdb/photoFiles.ts's
// `PhotoChange` (this shared file may not import localdb/); useSavePatientProfile.local.ts passes
// one to the other, so the compiler catches a drift.
export type PhotoChange = { kind: 'replace'; uri: string } | { kind: 'remove' };

// What the edit sheet holds, one value per field.
export type PatientProfileForm = {
  name: string;
  dateOfBirth: string | null;
  diagnosisYear: string | null;
  diagnosisMonth: string | null;
  underEvaluation: boolean;
  physicianName: string;
  careCenterName: string;
  physicianPhone: string;
  carePartnerName: string;
  carePartnerRelation: CarePartnerRelation;
  // The photo change, when one was made. The connected save ignores it.
  photo?: PhotoChange;
};

// The form as the server takes it, cleaned by the shared normalizer (the server runs the same
// one). A ticked "under evaluation" sends no month; a year without a month is no diagnosis.
// Throws when the form cannot be sent.
export function toPatientProfileInput(form: PatientProfileForm) {
  const month =
    !form.underEvaluation && form.diagnosisYear && form.diagnosisMonth
      ? `${form.diagnosisYear}-${form.diagnosisMonth}`
      : null;
  return normalizePatientProfileInput({
    name: form.name,
    dateOfBirth: form.dateOfBirth,
    diagnosisYearMonth: month,
    underEvaluation: form.underEvaluation,
    physicianName: form.physicianName,
    careCenterName: form.careCenterName,
    physicianPhone: form.physicianPhone,
    carePartnerName: form.carePartnerName,
    carePartnerRelation: form.carePartnerRelation,
  });
}
