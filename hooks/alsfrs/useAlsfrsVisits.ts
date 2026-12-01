import { useQuery } from '@apollo/client/react';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { alsfrsVisitChoices } from '@alsli-lite/shared/dist/alsfrs/assessment';

import type { VisitOutcome } from '../../gql/graphql';
import { ALSFRS_VISITS_QUERY } from './alsfrsOperations';

// One visit the picker offers. `label` is what the entry stores as its visit label.
export type AlsfrsVisit = {
  key: string;
  date: string;
  label: string;
  appointmentId: string;
};

const SHARED_OUTCOME: Record<
  VisitOutcome,
  'attended' | 'cancelled' | 'missed'
> = {
  ATTENDED: 'attended',
  CANCELLED: 'cancelled',
  MISSED: 'missed',
};

// The visits an entry can be linked to, newest first: today's and past ones that were not
// cancelled or missed (the shared rule, so the list is the same in every client). Empty while
// loading or when the read failed, so the sheet still works through "Other clinic visit".
export function useAlsfrsVisits(today: string, skip = false) {
  const { data, loading } = useQuery(ALSFRS_VISITS_QUERY, {
    variables: { today },
    skip,
    // Read again on every open: an appointment added since the last one must be offered.
    fetchPolicy: 'cache-and-network',
  });
  const all = [...(data?.todayVisits ?? []), ...(data?.pastVisits ?? [])].map(
    (visit) => ({
      title: visit.appointment.title,
      date: visit.date,
      timeOfDay: visit.timeOfDay,
      outcome: visit.outcome ? SHARED_OUTCOME[visit.outcome] : null,
      key: visit.id,
      appointmentId: visit.appointment.id,
      label: `${visit.appointment.title} · ${visit.providerName}`,
    }),
  );
  const visits: AlsfrsVisit[] = alsfrsVisitChoices(all, today).map((v) => ({
    key: v.key,
    date: v.date,
    label: v.label,
    appointmentId: v.appointmentId,
  }));
  return { visits, loading };
}
