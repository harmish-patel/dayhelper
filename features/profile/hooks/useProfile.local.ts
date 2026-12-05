import { useLiveQuery } from '../../../localdb/live';
import { photoFiles } from '../../../localdb/expoFiles';
import { getPatient } from '../../../localdb/profile';
import type { ProfileScreenQuery } from '../../../gql/graphql';

// The profile card, the ALSFRS-R history and the upcoming visits, read from the phone's database
// with the connected hook's return shape. `skip` holds the read back, as in Apollo. The ALSFRS-R
// history and the upcoming visits are empty until "Local: ALSFRS-R" and "Local: Appointments" read
// their own tables (the latter owns the "next visit" rule).
export function useProfile(skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery<ProfileScreenQuery>(
    'profile',
    ['patient', 'functional_assessments', 'appointment_occurrences'],
    async (db) => {
      const patient = await getPatient(db);
      return {
        patient: patient && {
          __typename: 'Patient' as const,
          id: patient.id,
          name: patient.name,
          avatarUrl: photoFiles.photoUri(patient.photoFile),
          dateOfBirth: patient.dateOfBirth,
          condition: patient.condition,
          diagnosisYearMonth: patient.diagnosisYearMonth,
          underEvaluation: patient.underEvaluation,
          physicianName: patient.physicianName,
          careCenterName: patient.careCenterName,
          physicianPhone: patient.physicianPhone,
          carePartnerName: patient.carePartnerName,
          carePartnerRelation: patient.carePartnerRelation,
        },
        functionalAssessments: [],
        upcomingAppointments: [],
      } as ProfileScreenQuery;
    },
    { skip },
  );
  return { data, loading, error, refetch };
}
