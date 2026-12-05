import { useSession } from '../../session/SessionContext';

// Whether the Journal may read yet: the connected app waits for the signed-in patient.
export function useCanLoadJournal(): boolean {
  return !!useSession().patientId;
}
