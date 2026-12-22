import { getPatient } from '../../../localdb/profile';
import { useLiveQuery } from '../../../localdb/live';

export type PatientGate = {
  id: string;
  name: string;
  photoFile: string | null;
};

// The app's gate: the patient (id and name) once the first-launch setup has made one, null before
// it, undefined while it reads. `useQuery` semantics: a write to `patient` re-runs it.
export function usePatientGate() {
  return useLiveQuery<PatientGate | null>(
    'patient',
    ['patient'],
    async (db) => {
      const patient = await getPatient(db);
      return patient
        ? { id: patient.id, name: patient.name, photoFile: patient.photoFile }
        : null;
    },
  );
}
