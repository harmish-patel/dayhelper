// Typecheck only (tsconfig.twins.json): see features/profile/hooks/twins.typecheck.ts.
import { useCanLoadAppointments as connectedUseCanLoadAppointments } from './useCanLoadAppointments.connected';
import { useCanLoadAppointments as localUseCanLoadAppointments } from './useCanLoadAppointments.local';
import { useAppointments as connectedUseAppointments } from './useAppointments.connected';
import { useAppointments as localUseAppointments } from './useAppointments.local';
import { useSaveAppointment as connectedUseSaveAppointment } from './useSaveAppointment.connected';
import { useSaveAppointment as localUseSaveAppointment } from './useSaveAppointment.local';
import { useLogVisitOutcome as connectedUseLogVisitOutcome } from './useLogVisitOutcome.connected';
import { useLogVisitOutcome as localUseLogVisitOutcome } from './useLogVisitOutcome.local';
import { useSetAppointmentPrepNotes as connectedUseSetAppointmentPrepNotes } from './useSetAppointmentPrepNotes.connected';
import { useSetAppointmentPrepNotes as localUseSetAppointmentPrepNotes } from './useSetAppointmentPrepNotes.local';
import { usePreviewAppointmentChange as connectedUsePreviewAppointmentChange } from './usePreviewAppointmentChange.connected';
import { usePreviewAppointmentChange as localUsePreviewAppointmentChange } from './usePreviewAppointmentChange.local';

export const twins = {
  useCanLoadAppointmentsLocalAsConnected:
    localUseCanLoadAppointments as typeof connectedUseCanLoadAppointments,
  useCanLoadAppointmentsConnectedAsLocal:
    connectedUseCanLoadAppointments as typeof localUseCanLoadAppointments,
  useAppointmentsLocalAsConnected:
    localUseAppointments as typeof connectedUseAppointments,
  useAppointmentsConnectedAsLocal:
    connectedUseAppointments as typeof localUseAppointments,
  useSaveAppointmentLocalAsConnected:
    localUseSaveAppointment as typeof connectedUseSaveAppointment,
  useSaveAppointmentConnectedAsLocal:
    connectedUseSaveAppointment as typeof localUseSaveAppointment,
  useLogVisitOutcomeLocalAsConnected:
    localUseLogVisitOutcome as typeof connectedUseLogVisitOutcome,
  useLogVisitOutcomeConnectedAsLocal:
    connectedUseLogVisitOutcome as typeof localUseLogVisitOutcome,
  useSetAppointmentPrepNotesLocalAsConnected:
    localUseSetAppointmentPrepNotes as typeof connectedUseSetAppointmentPrepNotes,
  useSetAppointmentPrepNotesConnectedAsLocal:
    connectedUseSetAppointmentPrepNotes as typeof localUseSetAppointmentPrepNotes,
  usePreviewAppointmentChangeLocalAsConnected:
    localUsePreviewAppointmentChange as typeof connectedUsePreviewAppointmentChange,
  usePreviewAppointmentChangeConnectedAsLocal:
    connectedUsePreviewAppointmentChange as typeof localUsePreviewAppointmentChange,
};
