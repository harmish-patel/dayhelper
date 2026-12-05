import { usePatientInitials } from '../../features/profile/hooks/usePatientInitials';
import { AppHeader } from '../ui';

// The local app's header: the patient's initials and no sign-out (the local app has no account).
export default function TabHeader() {
  return <AppHeader initials={usePatientInitials()} />;
}
