import { useLiveQuery } from '../../../localdb/live';
import { localToday } from '../../../localdb/clock';
import { photoFiles } from '../../../localdb/expoFiles';
import {
  APPOINTMENT_TABLES,
  getUpcomingAppointments,
} from '../../../localdb/appointments';
import { getFunctionalAssessments } from '../../../localdb/alsfrs';
import { getPatient } from '../../../localdb/profile';
import type { ProfileScreenQuery } from '../../../gql/graphql';

// The profile card, the ALSFRS-R history and the upcoming visits, read from the phone's database
// with the connected hook's return shape. `skip` holds the read back, as in Apollo. The ALSFRS-R
// history is every entry, oldest first. The upcoming visits are the
// Appointments tab's (one per appointment, soonest first; the card shows the first).
export function useProfile(skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery<ProfileScreenQuery>(
    ['profile', localToday()],
    ['patient', 'functional_assessments', ...APPOINTMENT_TABLES],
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
        functionalAssessments: (await getFunctionalAssessments(db)).map(
          ({ createdAt, updatedAt, ...entry }) => ({
            __typename: 'FunctionalAssessment' as const,
            ...entry,
          }),
        ),
        upcomingAppointments: await getUpcomingAppointments(db),
      } as ProfileScreenQuery;
    },
    { skip },
  );
  return { data, loading, error, refetch };
}
