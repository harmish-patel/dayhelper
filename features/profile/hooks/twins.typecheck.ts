// Typecheck only (tsconfig.twins.json, part of `npm run typecheck`): each hook pair is assigned
// to the other half's type, both ways, so the two flavors cannot drift apart in parameters or
// return shape. Never imported by the app.
import { usePatientInitials as connectedUsePatientInitials } from './usePatientInitials.connected';
import { usePatientInitials as localUsePatientInitials } from './usePatientInitials.local';

export const twins = {
  usePatientInitialsLocalAsConnected:
    localUsePatientInitials as typeof connectedUsePatientInitials,
  usePatientInitialsConnectedAsLocal:
    connectedUsePatientInitials as typeof localUsePatientInitials,
};
