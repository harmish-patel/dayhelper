import { photoFiles } from '../../../localdb/expoFiles';
import { usePatientGate } from './usePatientGate.local';

// The profile photo's file:// URI for the shared header, or null for the initials. Reads through
// the app's gate query, so the header and the Profile card cannot disagree.
export function usePatientAvatarUrl(): string | null {
  const { data } = usePatientGate();
  return photoFiles.photoUri(data?.photoFile ?? null);
}
