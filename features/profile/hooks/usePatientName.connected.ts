import { useQuery } from '@apollo/client/react';

import { HEADER_PATIENT_QUERY } from './patientQueries';

// The patient's name for the shared header's "Open profile" label ("" until it has loaded).
export function usePatientName(): string {
  const { data } = useQuery(HEADER_PATIENT_QUERY);
  return data?.myPatient?.name ?? '';
}
