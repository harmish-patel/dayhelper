import { Alert } from 'react-native';

import { useSession } from '../../features/session/SessionContext';
import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { usePatientName } from '../../features/profile/hooks/usePatientName';
import { AppHeader } from '../ui';
import { useBackToSource } from '../navigation/useBackToSource';
import type { TabName } from '../store/prefStore';
import { useOpenProfile } from './useOpenProfile';

// The shared header with this app's data: the patient's initials and name, the avatar shortcut to Profile and the sign-out confirmation.
export default function TabHeader({ tab }: { tab?: TabName }) {
  const { logout } = useSession();
  const initials = usePatientInitials();
  const personName = usePatientName();
  const openProfile = useOpenProfile(tab);
  const back = useBackToSource(tab);

  function confirmSignOut() {
    Alert.alert('Log out?', 'You will need to sign in again to continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout() },
    ]);
  }

  return (
    <AppHeader
      initials={initials}
      personName={personName}
      onSignOut={confirmSignOut}
      onOpenProfile={openProfile}
      backLabel={back?.source}
      onBack={back?.goBack}
    />
  );
}
