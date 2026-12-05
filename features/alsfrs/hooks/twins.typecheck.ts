// Typecheck only (tsconfig.twins.json): see features/profile/hooks/twins.typecheck.ts.
import { useAlsfrsVisits as connectedUseAlsfrsVisits } from './useAlsfrsVisits.connected';
import { useAlsfrsVisits as localUseAlsfrsVisits } from './useAlsfrsVisits.local';
import { useLatestAlsfrs as connectedUseLatestAlsfrs } from './useLatestAlsfrs.connected';
import { useLatestAlsfrs as localUseLatestAlsfrs } from './useLatestAlsfrs.local';
import { useCreateFunctionalAssessment as connectedUseCreateFunctionalAssessment } from './useCreateFunctionalAssessment.connected';
import { useCreateFunctionalAssessment as localUseCreateFunctionalAssessment } from './useCreateFunctionalAssessment.local';
import { useUpdateFunctionalAssessment as connectedUseUpdateFunctionalAssessment } from './useUpdateFunctionalAssessment.connected';
import { useUpdateFunctionalAssessment as localUseUpdateFunctionalAssessment } from './useUpdateFunctionalAssessment.local';
import { useDeleteFunctionalAssessment as connectedUseDeleteFunctionalAssessment } from './useDeleteFunctionalAssessment.connected';
import { useDeleteFunctionalAssessment as localUseDeleteFunctionalAssessment } from './useDeleteFunctionalAssessment.local';

export const twins = {
  useLatestAlsfrsLocalAsConnected:
    localUseLatestAlsfrs as typeof connectedUseLatestAlsfrs,
  useLatestAlsfrsConnectedAsLocal:
    connectedUseLatestAlsfrs as typeof localUseLatestAlsfrs,
  useAlsfrsVisitsLocalAsConnected:
    localUseAlsfrsVisits as typeof connectedUseAlsfrsVisits,
  useAlsfrsVisitsConnectedAsLocal:
    connectedUseAlsfrsVisits as typeof localUseAlsfrsVisits,
  useCreateFunctionalAssessmentLocalAsConnected:
    localUseCreateFunctionalAssessment as typeof connectedUseCreateFunctionalAssessment,
  useCreateFunctionalAssessmentConnectedAsLocal:
    connectedUseCreateFunctionalAssessment as typeof localUseCreateFunctionalAssessment,
  useUpdateFunctionalAssessmentLocalAsConnected:
    localUseUpdateFunctionalAssessment as typeof connectedUseUpdateFunctionalAssessment,
  useUpdateFunctionalAssessmentConnectedAsLocal:
    connectedUseUpdateFunctionalAssessment as typeof localUseUpdateFunctionalAssessment,
  useDeleteFunctionalAssessmentLocalAsConnected:
    localUseDeleteFunctionalAssessment as typeof connectedUseDeleteFunctionalAssessment,
  useDeleteFunctionalAssessmentConnectedAsLocal:
    connectedUseDeleteFunctionalAssessment as typeof localUseDeleteFunctionalAssessment,
};
