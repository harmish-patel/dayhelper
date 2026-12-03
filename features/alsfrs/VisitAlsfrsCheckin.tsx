import { useCallback, useState, type ReactElement } from 'react';

import { alsfrsVisitLabel, type AlsfrsVisit } from './hooks/useAlsfrsVisits';
import { useLatestAlsfrs } from './hooks/useLatestAlsfrs';
import AlsfrsCheckinSheet from './AlsfrsCheckinSheet';

// A visit as the ALSFRS-R sheet is opened for it. `providerName` is absent where the screen does
// not have it (the Journal day); the sheet then shows the visit's own label from its list once
// that has loaded.
export type CheckinVisit = {
  id: string;
  date: string;
  providerName?: string;
  appointment: { id: string; title: string };
};

function toSheetVisit(visit: CheckinVisit): AlsfrsVisit {
  return {
    key: visit.id,
    date: visit.date,
    appointmentId: visit.appointment.id,
    label: visit.providerName
      ? alsfrsVisitLabel(visit.appointment.title, visit.providerName)
      : visit.appointment.title,
  };
}

// `key` changes on every open so the sheet starts fresh; `open` is false while it slides away.
type Request = { key: number; open: boolean; visit: AlsfrsVisit };

function Sheet({
  request,
  onClose,
  onDismissed,
}: {
  request: Request;
  onClose: () => void;
  onDismissed: () => void;
}) {
  const { latest, history, loading } = useLatestAlsfrs();
  // The sheet starts from the newest entry when it mounts, so it waits for that read.
  if (loading) return null;
  return (
    <AlsfrsCheckinSheet
      key={request.key}
      visible={request.open}
      latest={latest}
      history={history}
      visit={request.visit}
      onClose={onClose}
      onDismissed={onDismissed}
    />
  );
}

// "Update scores after a visit" opened for one visit from the Journal or the Appointments tab.
// `open(visit)` shows it with that visit chosen; render `sheet` once in the screen.
export function useVisitAlsfrsCheckin(): {
  open: (visit: CheckinVisit) => void;
  sheet: ReactElement | null;
} {
  const [request, setRequest] = useState<Request | null>(null);
  const open = useCallback(
    (visit: CheckinVisit) =>
      setRequest((prev) => ({
        key: (prev?.key ?? 0) + 1,
        open: true,
        visit: toSheetVisit(visit),
      })),
    [],
  );
  const close = useCallback(
    () => setRequest((prev) => (prev ? { ...prev, open: false } : prev)),
    [],
  );
  // Once the sheet has slid away it is unmounted, so its LatestAlsfrs read stops refetching on
  // later saves. A newer request (a different key) is left alone.
  const dismissed = useCallback(
    (key: number) =>
      setRequest((prev) => (prev && prev.key === key ? null : prev)),
    [],
  );
  return {
    open,
    sheet: request ? (
      <Sheet
        key={`alsfrs-${request.key}`}
        request={request}
        onClose={close}
        onDismissed={() => dismissed(request.key)}
      />
    ) : null,
  };
}
