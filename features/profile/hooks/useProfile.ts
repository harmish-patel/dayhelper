import { useLiveQuery } from '../../../localdb/live';
import { photoFiles } from '../../../localdb/expoFiles';
import { getPatient } from '../../../localdb/profile';
import type { ProfileData } from '../../../shared/types';

// The profile card, read from the phone's database. `skip` holds the read back.
export function useProfile(skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery<ProfileData>(
    'profile',
    ['profile'],
    async (db) => {
      const patient = await getPatient(db);
      return {
        patient: patient && {
          __typename: 'Patient' as const,
          id: patient.id,
          name: patient.name,
          avatarUrl: photoFiles.photoUri(patient.photoFile),
          dateOfBirth: patient.dateOfBirth,
        },
      } as ProfileData;
    },
    { skip },
  );
  return { data, loading, error, refetch };
}
