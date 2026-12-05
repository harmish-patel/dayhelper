import { useSession } from '../../session/SessionContext';

// Whether the Appointments tab may read yet: the connected app waits for the signed-in patient.
export function useCanLoadAppointments(): boolean {
  return !!useSession().patientId;
}
