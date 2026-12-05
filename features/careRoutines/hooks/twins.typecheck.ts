// Typecheck only (tsconfig.twins.json): see features/profile/hooks/twins.typecheck.ts.
import { useCanLoadCareRoutines as connectedUseCanLoadCareRoutines } from './useCanLoadCareRoutines.connected';
import { useCanLoadCareRoutines as localUseCanLoadCareRoutines } from './useCanLoadCareRoutines.local';
import { useCareRoutines as connectedUseCareRoutines } from './useCareRoutines.connected';
import { useCareRoutines as localUseCareRoutines } from './useCareRoutines.local';
import { useCreateCareRoutine as connectedUseCreateCareRoutine } from './useCreateCareRoutine.connected';
import { useCreateCareRoutine as localUseCreateCareRoutine } from './useCreateCareRoutine.local';
import { useUpdateCareRoutine as connectedUseUpdateCareRoutine } from './useUpdateCareRoutine.connected';
import { useUpdateCareRoutine as localUseUpdateCareRoutine } from './useUpdateCareRoutine.local';
import { useStopCareRoutine as connectedUseStopCareRoutine } from './useStopCareRoutine.connected';
import { useStopCareRoutine as localUseStopCareRoutine } from './useStopCareRoutine.local';
import { usePreviewCareRoutineChange as connectedUsePreviewCareRoutineChange } from './usePreviewCareRoutineChange.connected';
import { usePreviewCareRoutineChange as localUsePreviewCareRoutineChange } from './usePreviewCareRoutineChange.local';
import { useSetCareRoutineDone as connectedUseSetCareRoutineDone } from './useSetCareRoutineDone.connected';
import { useSetCareRoutineDone as localUseSetCareRoutineDone } from './useSetCareRoutineDone.local';
import { useSetCareRoutineNote as connectedUseSetCareRoutineNote } from './useSetCareRoutineNote.connected';
import { useSetCareRoutineNote as localUseSetCareRoutineNote } from './useSetCareRoutineNote.local';

export const twins = {
  useCanLoadCareRoutinesLocalAsConnected:
    localUseCanLoadCareRoutines as typeof connectedUseCanLoadCareRoutines,
  useCanLoadCareRoutinesConnectedAsLocal:
    connectedUseCanLoadCareRoutines as typeof localUseCanLoadCareRoutines,
  useCareRoutinesLocalAsConnected:
    localUseCareRoutines as typeof connectedUseCareRoutines,
  useCareRoutinesConnectedAsLocal:
    connectedUseCareRoutines as typeof localUseCareRoutines,
  useCreateCareRoutineLocalAsConnected:
    localUseCreateCareRoutine as typeof connectedUseCreateCareRoutine,
  useCreateCareRoutineConnectedAsLocal:
    connectedUseCreateCareRoutine as typeof localUseCreateCareRoutine,
  useUpdateCareRoutineLocalAsConnected:
    localUseUpdateCareRoutine as typeof connectedUseUpdateCareRoutine,
  useUpdateCareRoutineConnectedAsLocal:
    connectedUseUpdateCareRoutine as typeof localUseUpdateCareRoutine,
  useStopCareRoutineLocalAsConnected:
    localUseStopCareRoutine as typeof connectedUseStopCareRoutine,
  useStopCareRoutineConnectedAsLocal:
    connectedUseStopCareRoutine as typeof localUseStopCareRoutine,
  usePreviewCareRoutineChangeLocalAsConnected:
    localUsePreviewCareRoutineChange as typeof connectedUsePreviewCareRoutineChange,
  usePreviewCareRoutineChangeConnectedAsLocal:
    connectedUsePreviewCareRoutineChange as typeof localUsePreviewCareRoutineChange,
  useSetCareRoutineDoneLocalAsConnected:
    localUseSetCareRoutineDone as typeof connectedUseSetCareRoutineDone,
  useSetCareRoutineDoneConnectedAsLocal:
    connectedUseSetCareRoutineDone as typeof localUseSetCareRoutineDone,
  useSetCareRoutineNoteLocalAsConnected:
    localUseSetCareRoutineNote as typeof connectedUseSetCareRoutineNote,
  useSetCareRoutineNoteConnectedAsLocal:
    connectedUseSetCareRoutineNote as typeof localUseSetCareRoutineNote,
};
