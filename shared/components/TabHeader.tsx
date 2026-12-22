import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { usePatientAvatarUrl } from '../../features/profile/hooks/usePatientAvatarUrl';
import { usePatientName } from '../../features/profile/hooks/usePatientName';
import { AppHeader } from '../ui';
import { useBackToSource } from '../navigation/useBackToSource';
import type { TabName } from '../store/prefStore';
import { useOpenProfile } from './useOpenProfile';

// The local app's header: the patient's photo or initials and no sign-out (the local app has no account).
export default function TabHeader({ tab }: { tab?: TabName }) {
  const initials = usePatientInitials();
  const avatarUrl = usePatientAvatarUrl();
  const personName = usePatientName();
  const openProfile = useOpenProfile(tab);
  const back = useBackToSource(tab);
  return (
    <AppHeader
      initials={initials}
      avatarUrl={avatarUrl}
      personName={personName}
      onOpenProfile={openProfile}
      backLabel={back?.source}
      onBack={back?.goBack}
    />
  );
}
