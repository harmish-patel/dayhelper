import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { usePatientAvatarUrl } from '../../features/profile/hooks/usePatientAvatarUrl';
import { usePatientName } from '../../features/profile/hooks/usePatientName';
import { AppHeader } from '../ui';
import { useOpenProfile } from './useOpenProfile';

// The local app's header: the patient's photo or initials and no sign-out (the local app has no account).
export default function TabHeader() {
  const initials = usePatientInitials();
  const avatarUrl = usePatientAvatarUrl();
  const personName = usePatientName();
  const openProfile = useOpenProfile();
  return (
    <AppHeader
      initials={initials}
      avatarUrl={avatarUrl}
      personName={personName}
      onOpenProfile={openProfile}
    />
  );
}
