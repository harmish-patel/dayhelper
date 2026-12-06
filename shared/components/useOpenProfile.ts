import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import type { TabName } from '../store/prefStore';
import { requestProfileScrollTop } from '../utils/profileScroll';

// What the header avatar does: open the Profile tab, scrolled to the top (also when already there).
export function useOpenProfile(): () => void {
  const navigation =
    useNavigation<BottomTabNavigationProp<Record<TabName, undefined>>>();
  return () => {
    navigation.navigate('Profile');
    requestProfileScrollTop();
  };
}
