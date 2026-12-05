import { useSession } from '../../session/SessionContext';

// Whether the Tasks tab may read yet: the connected app waits for the signed-in patient.
export function useCanLoadCareRoutines(): boolean {
  return !!useSession().patientId;
}
