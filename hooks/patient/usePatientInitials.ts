import { useQuery } from '@apollo/client/react';

import { getInitials } from '../../utils/initials';
import { HEADER_PATIENT_QUERY } from './patientQueries';

// The patient's initials for the shared header ("" until the name has loaded).
export function usePatientInitials(): string {
  const { data } = useQuery(HEADER_PATIENT_QUERY);
  return getInitials(data?.myPatient?.name ?? '');
}
