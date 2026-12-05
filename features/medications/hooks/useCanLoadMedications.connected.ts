import { useSession } from '../../session/SessionContext';

// Whether the Medications tab may read yet: the connected app waits for the signed-in patient.
export function useCanLoadMedications(): boolean {
  return !!useSession().patientId;
}
