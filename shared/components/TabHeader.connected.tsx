import { Alert } from 'react-native';

import { useSession } from '../../features/session/SessionContext';
import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { AppHeader } from '../ui';

// The shared header with this app's data: the patient's initials and the sign-out confirmation.
export default function TabHeader() {
  const { logout } = useSession();
  const initials = usePatientInitials();

  function confirmSignOut() {
    Alert.alert('Log out?', 'You will need to sign in again to continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout() },
    ]);
  }

  return <AppHeader initials={initials} onSignOut={confirmSignOut} />;
}
