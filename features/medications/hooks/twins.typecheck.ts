// Typecheck only (tsconfig.twins.json): see features/profile/hooks/twins.typecheck.ts.
// useCanLoadMedications is not here: its connected half reaches SessionContext, which needs the
// flavor suffixes this check turns off. Both halves are `() => boolean`.
import { useCreateMedication as connectedUseCreateMedication } from './useCreateMedication.connected';
import { useCreateMedication as localUseCreateMedication } from './useCreateMedication.local';
import { useMedications as connectedUseMedications } from './useMedications.connected';
import { useMedications as localUseMedications } from './useMedications.local';
import { useMedicationsForDay as connectedUseMedicationsForDay } from './useMedicationsForDay.connected';
import { useMedicationsForDay as localUseMedicationsForDay } from './useMedicationsForDay.local';
import { usePhysicianName as connectedUsePhysicianName } from './usePhysicianName.connected';
import { usePhysicianName as localUsePhysicianName } from './usePhysicianName.local';
import { usePreviewMedicationChange as connectedUsePreviewMedicationChange } from './usePreviewMedicationChange.connected';
import { usePreviewMedicationChange as localUsePreviewMedicationChange } from './usePreviewMedicationChange.local';
import { useSetDoseTaken as connectedUseSetDoseTaken } from './useSetDoseTaken.connected';
import { useSetDoseTaken as localUseSetDoseTaken } from './useSetDoseTaken.local';
import { useSetMedicationNote as connectedUseSetMedicationNote } from './useSetMedicationNote.connected';
import { useSetMedicationNote as localUseSetMedicationNote } from './useSetMedicationNote.local';
import { useStopMedication as connectedUseStopMedication } from './useStopMedication.connected';
import { useStopMedication as localUseStopMedication } from './useStopMedication.local';
import { useUpdateMedication as connectedUseUpdateMedication } from './useUpdateMedication.connected';
import { useUpdateMedication as localUseUpdateMedication } from './useUpdateMedication.local';

export const twins = {
  useCreateMedicationLocalAsConnected:
    localUseCreateMedication as typeof connectedUseCreateMedication,
  useCreateMedicationConnectedAsLocal:
    connectedUseCreateMedication as typeof localUseCreateMedication,
  useMedicationsLocalAsConnected:
    localUseMedications as typeof connectedUseMedications,
  useMedicationsConnectedAsLocal:
    connectedUseMedications as typeof localUseMedications,
  useMedicationsForDayLocalAsConnected:
    localUseMedicationsForDay as typeof connectedUseMedicationsForDay,
  useMedicationsForDayConnectedAsLocal:
    connectedUseMedicationsForDay as typeof localUseMedicationsForDay,
  usePhysicianNameLocalAsConnected:
    localUsePhysicianName as typeof connectedUsePhysicianName,
  usePhysicianNameConnectedAsLocal:
    connectedUsePhysicianName as typeof localUsePhysicianName,
  usePreviewMedicationChangeLocalAsConnected:
    localUsePreviewMedicationChange as typeof connectedUsePreviewMedicationChange,
  usePreviewMedicationChangeConnectedAsLocal:
    connectedUsePreviewMedicationChange as typeof localUsePreviewMedicationChange,
  useSetDoseTakenLocalAsConnected:
    localUseSetDoseTaken as typeof connectedUseSetDoseTaken,
  useSetDoseTakenConnectedAsLocal:
    connectedUseSetDoseTaken as typeof localUseSetDoseTaken,
  useSetMedicationNoteLocalAsConnected:
    localUseSetMedicationNote as typeof connectedUseSetMedicationNote,
  useSetMedicationNoteConnectedAsLocal:
    connectedUseSetMedicationNote as typeof localUseSetMedicationNote,
  useStopMedicationLocalAsConnected:
    localUseStopMedication as typeof connectedUseStopMedication,
  useStopMedicationConnectedAsLocal:
    connectedUseStopMedication as typeof localUseStopMedication,
  useUpdateMedicationLocalAsConnected:
    localUseUpdateMedication as typeof connectedUseUpdateMedication,
  useUpdateMedicationConnectedAsLocal:
    connectedUseUpdateMedication as typeof localUseUpdateMedication,
};
