import { getInitials } from '../initials';
import { usePatientGate } from './usePatientGate.local';

// The patient's initials for the shared header ("" until the name has loaded). Reads through the
// same live query as the app's gate, so the header and the Profile card can never disagree.
export function usePatientInitials(): string {
  const { data } = usePatientGate();
  return getInitials(data?.name ?? '');
}
