import { useSession } from '../../session/SessionContext';

// Whether the Profile screen may read yet: the connected app waits for the signed-in patient.
export function useCanLoadProfile(): boolean {
  return !!useSession().patientId;
}
