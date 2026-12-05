import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { usePatientAvatarUrl } from '../../features/profile/hooks/usePatientAvatarUrl';
import { AppHeader } from '../ui';

// The local app's header: the patient's photo or initials and no sign-out (the local app has no account).
export default function TabHeader() {
  const initials = usePatientInitials();
  const avatarUrl = usePatientAvatarUrl();
  return <AppHeader initials={initials} avatarUrl={avatarUrl} />;
}
