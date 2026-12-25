// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { normalizePatientProfileInput } from '../../../shared/rules/profile/patientProfile';

// A change to the profile photo: a new picture (the picker's resized JPEG), or
// none. Absent on a form means keep what is there. Same shape as localdb/photoFiles.ts's
// `PhotoChange` (this shared file may not import localdb/); useSavePatientProfile.ts passes
// one to the other, so the compiler catches a drift.
export type PhotoChange = { kind: 'replace'; uri: string } | { kind: 'remove' };

// What the edit sheet holds, one value per field.
export type PatientProfileForm = {
  name: string;
  dateOfBirth: string | null;
  // The photo change, when one was made.
  photo?: PhotoChange;
};

// The form as the data layer takes it, cleaned by the shared normalizer (the data layer runs the same
// one).
// Throws when the form cannot be sent.
export function toPatientProfileInput(
  form: Pick<PatientProfileForm, 'name' | 'dateOfBirth'>,
) {
  return normalizePatientProfileInput({
    name: form.name,
    dateOfBirth: form.dateOfBirth,
  });
}
