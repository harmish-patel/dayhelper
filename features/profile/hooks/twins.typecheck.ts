// Typecheck only (tsconfig.twins.json, part of `npm run typecheck`): each hook pair is assigned
// to the other half's type, both ways, so the two flavors cannot drift apart in parameters or
// return shape. Never imported by the app.
// useCanLoadProfile is not here: its connected half reaches SessionContext, which needs the flavor
// suffixes this check turns off. Both halves are `() => boolean`; each flavor's own typecheck
// covers them.
import { useProfile as connectedUseProfile } from './useProfile.connected';
import { useProfile as localUseProfile } from './useProfile.local';
import { useSavePatientProfile as connectedUseSavePatientProfile } from './useSavePatientProfile.connected';
import { useSavePatientProfile as localUseSavePatientProfile } from './useSavePatientProfile.local';
import { usePickPhoto as connectedUsePickPhoto } from './usePickPhoto.connected';
import { usePickPhoto as localUsePickPhoto } from './usePickPhoto.local';
import { usePhotoSupported as connectedUsePhotoSupported } from './usePhotoSupported.connected';
import { usePhotoSupported as localUsePhotoSupported } from './usePhotoSupported.local';
import { usePatientAvatarUrl as connectedUsePatientAvatarUrl } from './usePatientAvatarUrl.connected';
import { usePatientAvatarUrl as localUsePatientAvatarUrl } from './usePatientAvatarUrl.local';
import { usePatientInitials as connectedUsePatientInitials } from './usePatientInitials.connected';
import { usePatientInitials as localUsePatientInitials } from './usePatientInitials.local';
import { usePatientName as connectedUsePatientName } from './usePatientName.connected';
import { usePatientName as localUsePatientName } from './usePatientName.local';
import ConnectedYourDataRow from '../YourDataRow.connected';
import LocalYourDataRow from '../YourDataRow.local';

export const twins = {
  useProfileLocalAsConnected: localUseProfile as typeof connectedUseProfile,
  useProfileConnectedAsLocal: connectedUseProfile as typeof localUseProfile,
  useSavePatientProfileLocalAsConnected:
    localUseSavePatientProfile as typeof connectedUseSavePatientProfile,
  useSavePatientProfileConnectedAsLocal:
    connectedUseSavePatientProfile as typeof localUseSavePatientProfile,
  usePickPhotoLocalAsConnected:
    localUsePickPhoto as typeof connectedUsePickPhoto,
  usePickPhotoConnectedAsLocal:
    connectedUsePickPhoto as typeof localUsePickPhoto,
  usePhotoSupportedLocalAsConnected:
    localUsePhotoSupported as typeof connectedUsePhotoSupported,
  usePhotoSupportedConnectedAsLocal:
    connectedUsePhotoSupported as typeof localUsePhotoSupported,
  usePatientAvatarUrlLocalAsConnected:
    localUsePatientAvatarUrl as typeof connectedUsePatientAvatarUrl,
  usePatientAvatarUrlConnectedAsLocal:
    connectedUsePatientAvatarUrl as typeof localUsePatientAvatarUrl,
  usePatientInitialsLocalAsConnected:
    localUsePatientInitials as typeof connectedUsePatientInitials,
  usePatientInitialsConnectedAsLocal:
    connectedUsePatientInitials as typeof localUsePatientInitials,
  usePatientNameLocalAsConnected:
    localUsePatientName as typeof connectedUsePatientName,
  usePatientNameConnectedAsLocal:
    connectedUsePatientName as typeof localUsePatientName,
  YourDataRowLocalAsConnected: LocalYourDataRow as typeof ConnectedYourDataRow,
  YourDataRowConnectedAsLocal: ConnectedYourDataRow as typeof LocalYourDataRow,
};
