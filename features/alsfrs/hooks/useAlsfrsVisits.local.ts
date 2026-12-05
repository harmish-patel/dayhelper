// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  alsfrsVisitChoices,
  FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
} from '@alsli-lite/shared/dist/alsfrs/assessment';

import { getAlsfrsVisits } from '../../../localdb/alsfrs';
import { APPOINTMENT_TABLES } from '../../../localdb/appointments';
import { useLiveQuery } from '../../../localdb/live';

// One visit the picker offers. `label` is what the entry stores as its visit label.
export type AlsfrsVisit = {
  key: string;
  date: string;
  label: string;
  appointmentId: string;
};

// What an entry stores as its visit label: "<title> · <provider>", capped at the stored length.
export function alsfrsVisitLabel(title: string, providerName: string): string {
  return `${title} · ${providerName}`.slice(
    0,
    FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
  );
}

// The visits an entry can be linked to, newest first: today's and past ones that were not
// cancelled or missed (the shared rule, as in the connected app). Read again on every change of
// the appointments and when `today` changes.
export function useAlsfrsVisits(today: string, skip = false) {
  const { data, loading } = useLiveQuery(
    ['alsfrsVisits', today],
    APPOINTMENT_TABLES,
    (db) => getAlsfrsVisits(db, today),
    { skip },
  );
  // A visit logged today is in both lists: keep it once.
  const seen = new Set<string>();
  const raw = [
    ...(data?.todayVisits ?? []),
    ...(data?.pastVisits ?? []),
  ].filter((visit) =>
    seen.has(visit.id) ? false : (seen.add(visit.id), true),
  );
  const all = raw.map((visit) => ({
    title: visit.appointment.title,
    date: visit.date,
    timeOfDay: visit.timeOfDay,
    outcome: visit.outcome
      ? (visit.outcome.toLowerCase() as 'attended' | 'cancelled' | 'missed')
      : null,
    key: visit.id,
    appointmentId: visit.appointment.id,
    label: alsfrsVisitLabel(visit.appointment.title, visit.providerName),
  }));
  const visits: AlsfrsVisit[] = alsfrsVisitChoices(all, today).map((v) => ({
    key: v.key,
    date: v.date,
    label: v.label,
    appointmentId: v.appointmentId,
  }));
  return { visits, loading };
}
