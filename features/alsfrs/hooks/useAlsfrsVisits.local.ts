// Placeholder until "Local: ALSFRS-R": the Profile screen is shared and mounts the check-in sheet,
// whose hooks must exist in the local app. No entries can be made yet (the sheet's buttons are
// drawn only for an existing entry), so these offer nothing and refuse to save.
import { FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH } from '@alsli-lite/shared/dist/alsfrs/assessment';

export type AlsfrsVisit = {
  key: string;
  date: string;
  label: string;
  appointmentId: string;
};

export function alsfrsVisitLabel(title: string, providerName: string): string {
  return `${title} · ${providerName}`.slice(
    0,
    FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function useAlsfrsVisits(today: string, skip = false) {
  const visits: AlsfrsVisit[] = [];
  return { visits, loading: false };
}
